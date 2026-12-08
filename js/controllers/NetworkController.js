/*
 * CONTROLLER – Online multiplayer via PeerJS: skapa/ansluta rum, lobby,
 * meddelanden mellan värd och gäster, återanslutning och start av onlinespel.
 *
 * Värden (host) fungerar som server: all spellogik körs hos värden och
 * gästerna får det aktuella spelläget skickat till sig.
 *
 * Återanslutning: varje gäst får en hemlig nyckel (rejoinToken) när den går med.
 * Tappar gästen anslutningen mitt i ett spel håller värden platsen i REJOIN_GRACE_MS,
 * och gästen försöker automatiskt ansluta igen med nyckeln. Nyckeln sparas även i
 * sessionStorage så att det fungerar om mobilen laddar om fliken.
 *
 * Flytt av värdskapet: försvinner värden mitt i en match (stänger fliken, laddar om, tappar
 * nätet eller klickar "Lämna") tar en av gästerna över som värd och matchen fortsätter i ett
 * nytt rum. Den nya koden räknas fram ur den gamla (SessionModel.successorRoomCode), så alla
 * hittar dit utan att någon behöver berätta den. Gästerna går med igen med sina namn. Kommer den
 * gamla värden tillbaka letar den upp det nya rummet och fortsätter där som vanlig spelare.
 */
const NetworkController = {
    // Hur länge en gäst väntar på svar från värden innan försöket avbryts.
    JOIN_TIMEOUT_MS: 20000,
    // Väntetid innan värden försöker återansluta till PeerJS-servern.
    RECONNECT_DELAY_MS: 3000,
    // Hur länge värden håller platsen åt en gäst som tappat anslutningen mitt i ett spel.
    REJOIN_GRACE_MS: 60000,
    // Gästen försöker återansluta så här ofta och så många gånger. Det är lite längre än värdens
    // väntetid: tappar värden nätet dröjer det upp till en minut innan PeerJS-servern släpper värden
    // och gästerna kan se att den är borta (och flytta matchen).
    REJOIN_RETRY_MS: 4000,
    REJOIN_ATTEMPTS: 20,
    // Livstecken: värden skickar PING, gästen svarar PONG. Efter så många missade
    // intervall i rad räknas anslutningen som död, även om WebRTC inte har märkt det.
    HEARTBEAT_MS: 5000,
    HEARTBEAT_MAX_MISSED: 6,

    // PeerJS-fel som betyder att kontakten med signalservern (PeerJS-servern) har tappats.
    SERVER_ERROR_TYPES: ['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'],
    // Värden öppnar sitt förra rum: så många försök med samma kod, med så lång väntan emellan.
    REOPEN_ATTEMPTS: 4,
    REOPEN_RETRY_MS: 2500,
    // Anslutningsfel som betyder att rummet inte svarar (fel kod eller stängt rum).
    ROOM_UNAVAILABLE_KEYS: ['status.roomNotFound', 'status.noAnswer'],
    // Värd: om en match pågick när lobbyn senast fick veta det.
    matchRunning: false,
    // Gäst: så länge väntar vi på att värden ska börja visa matchen.
    SPECTATE_TIMEOUT_MS: 5000,
    spectateTimer: null,

    // Flytt av värdskapet (se kommentaren överst). false stänger av funktionen helt.
    HOST_MIGRATION_ENABLED: true,
    // Så många gånger i rad ska PeerJS-servern ha svarat att värden inte finns innan matchen flyttas.
    MIGRATE_AFTER_UNAVAILABLE: 2,
    // Gästerna försöker bli ny värd i turordning: nummer n väntar n gånger så här länge.
    MIGRATION_CLAIM_STAGGER_MS: 8000,
    MIGRATION_CLAIM_TIMEOUT_MS: 10000,
    // Så många försök (med REJOIN_RETRY_MS emellan) att ansluta till den nya värden.
    MIGRATION_ATTEMPTS: 15,
    // Ny värd: så länge får spelarna på sig att hitta till det nya rummet innan deras tur hoppas över.
    MIGRATION_SETTLE_MS: 20000,
    // Leta efter ett rum som matchen har flyttat till: så länge väntar vi på svar, och så ofta
    // letar en värd vars alla spelare är borta.
    MOVED_ROOM_TIMEOUT_MS: 9000,
    PROBE_INTERVAL_MS: 5000,
    // Gäst: pågående flytt, { from, to, oldHostName, hostLeft, canClaim, claimAt, claiming }.
    migration: null,
    // Gäst: så många gånger i rad har servern svarat att värden inte finns.
    unavailableCount: 0,
    // Gäst: rummet som vi försöker återansluta till, och hur många försök som har gjorts.
    rejoinRoom: null,
    rejoinAttemptNo: 0,
    // Gäst: försöker följa med till en ny värd utan att ha en plats i matchen (åskådare, väntande).
    rejoinAsFollower: false,
    // Gäst: värdens inställningar och om en match pågick, enligt värdens senaste besked.
    lastHostSettings: null,
    lastMatchInProgress: false,
    // Ny värd: timer som hoppar över spelare som inte har hittat hit.
    migrationSettleTimer: null,
    // Värd vars spelare är borta: letar efter den nya värden.
    probeBusy: false,
    probeTimer: null,
    // "Tillbaka till matchen": letar efter matchen hos en ny värd.
    searchingMovedRoom: false,

    joinTimeout: null,
    reconnectTimer: null,
    heartbeatTimer: null,
    hostMissedBeats: 0,
    rejoinTimer: null,
    rejoinAttemptsLeft: 0,
    rejoinAttemptId: 0,
    // Värd: spelarnamn -> timer som tar bort spelaren om den inte kommer tillbaka.
    awayTimers: {},

    /* ---------- Rum (värd) ---------- */

    /*
     * VÄRDEN: Skapar rum med standard PeerJS (direkt P2P).
     * reopen: värdens förra rum ({ code, stats, chronological }, se StatsModel.loadHostRoom).
     * Rummet får då samma kod igen, så att gamla länkar fungerar, och statistiken finns kvar.
     * Är koden upptagen försöker vi igen en stund (servern kan ännu inte ha släppt den gamla
     * anslutningen) och tar sedan en ny kod, men behåller statistiken.
     */
    createOnlineRoom(reopen = null) {
        const S = SessionModel;
        let nick = SetupView.getNickname() || I18n.t('common.player1');
        const wantedCode = reopen && reopen.code;
        if (wantedCode) SetupView.setStatus('status.reopening', { code: wantedCode });
        else SetupView.setStatus('status.creatingRoom');

        let shortRoomId = wantedCode || S.generateRoomCode();

        try {
            if (S.peer && !S.peer.destroyed) S.peer.destroy();

            const peer = new Peer(shortRoomId);
            S.peer = peer;
            let roomOpened = false;

            peer.on('open', (id) => {
                if (S.peer !== peer) return;

                // 'open' kommer igen när värden har återanslutit till PeerJS-servern.
                // Rummet och alla anslutningar finns kvar, så inget ska nollställas.
                if (roomOpened) {
                    SetupView.setStatus('');
                    return;
                }
                roomOpened = true;

                S.isHost = true;
                S.myPlayerId = 0;
                S.myPeerId = id;
                S.currentRoomId = id;
                S.guestTokens = {};
                S.kickedNames = new Set();
                S.mutedNames = new Set();
                S.connectedPlayersList = [{ id: 0, name: nick, isHost: true, isReady: true, peerId: id, color: Config.PLAYER_COLORS[0] }];

                if (reopen) StatsModel.restoreHostRoomStats(reopen, nick);
                else StatsModel.initOnlinePlayers([nick]);
                // Det här är nu värdens förra rum (som kan öppnas igen senare).
                StatsModel.saveHostRoom(id, nick, false);

                SetupView.showHostLobby(id);

                this.updateLobbyUI();
                ChatController.appendSystemMessage(reopen ? 'sys.roomReopened' : 'sys.roomCreated', { name: nick });
                if (reopen && reopen.codeTaken) SetupView.setStatus('status.reopenCodeTaken', { code: reopen.codeTaken });
                else SetupView.setStatus('');
                this.startHeartbeat();
            });

            peer.on('connection', (conn) => {
                if (S.peer !== peer) return;
                // Registrera lyssnaren DIREKT på anslutningsobjektet för att inte missa paket
                conn.on('data', (data) => this.handleIncomingData(data, conn));
                conn.on('close', () => this.handleGuestDisconnected(conn));
            });

            // Kontakten med PeerJS-servern tappades (t.ex. Wi-Fi-avbrott, datorn sov eller fliken låg
            // länge i bakgrunden). Befintliga spelare är fortfarande anslutna, men nya gäster kan inte
            // hitta rummet förrän värden har återanslutit, så vi återansluter automatiskt.
            peer.on('disconnected', () => {
                if (S.peer === peer && roomOpened) this.scheduleReconnect(peer);
            });

            peer.on('error', (err) => {
                if (S.peer !== peer) return;

                if (!roomOpened) {
                    if (err.type === 'unavailable-id' && wantedCode) {
                        const attempt = (reopen.attempt || 0) + 1;
                        if (attempt < this.REOPEN_ATTEMPTS) {
                            setTimeout(() => {
                                // Spelaren kan ha gått tillbaka till menyn under tiden.
                                if (S.peer === peer) this.createOnlineRoom(Object.assign({}, reopen, { attempt }));
                            }, this.REOPEN_RETRY_MS);
                        } else {
                            this.createOnlineRoom(Object.assign({}, reopen, { code: null, codeTaken: wantedCode }));
                        }
                    } else if (err.type === 'unavailable-id') {
                        this.createOnlineRoom(reopen);
                    } else {
                        SetupView.setStatus('status.createError', { type: err.type });
                    }
                    return;
                }

                // Rummet finns redan. 'unavailable-id' här betyder att servern ännu inte har släppt
                // vår gamla anslutning; då försöker vi igen i stället för att skapa ett nytt rum.
                if (err.type === 'unavailable-id' || this.SERVER_ERROR_TYPES.includes(err.type)) {
                    SetupView.setStatus('status.serverLost');
                    this.scheduleReconnect(peer);
                }
            });
        } catch (e) {
            SetupView.setStatus('status.createErrorGeneric');
        }
    },

    scheduleReconnect(peer) {
        if (this.reconnectTimer) return;
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (SessionModel.peer !== peer || peer.destroyed || !peer.disconnected) return;
            try {
                peer.reconnect();
            } catch (e) {
                this.scheduleReconnect(peer);
            }
        }, this.RECONNECT_DELAY_MS);
    },

    /* Värd: spelplatsen (index i spelläget) för ett namn, eller -1. */
    findSeat(playerName) {
        return GameModel.state.players.findIndex(pl => pl.name === playerName);
    },

    /* Värd: tar bort en spelare ur ett pågående spel. Returnerar true om spelaren var med i spelet. */
    removePlayerFromGame(playerName) {
        if (!GameController.isGameActive()) return false;
        const players = GameModel.state.players;
        let targetPl = players.find(pl => pl.name === playerName);
        if (!targetPl) return false;
        if (!targetPl.isLeft) {
            GameController.handlePlayerLeft(playerName, players.indexOf(targetPl));
        }
        return true;
    },

    /* Värd: tar bort en spelare ur lobbylistan, inklusive nyckel och väntetimer. */
    removeLobbyEntry(entry) {
        const S = SessionModel;
        S.connectedPlayersList = S.connectedPlayersList.filter(p => p !== entry);
        delete S.guestTokens[entry.name];
        clearTimeout(this.awayTimers[entry.name]);
        delete this.awayTimers[entry.name];
    },

    handleGuestDisconnected(conn) {
        const S = SessionModel;
        // Värden har gått över till en ny värd som gäst; de gamla anslutningarna stängs.
        if (!S.isHost) return;
        // Spelaren identifieras via anslutningen (inte peer-id): samma gäst kan ha haft flera
        // anslutningar, t.ex. efter "namnet är upptaget", och då ska bara rätt spelare tas bort.
        let leftPlayer = S.findPlayerByConnection(conn);
        S.connections = S.connections.filter(c => c !== conn);
        if (!leftPlayer) return;

        // Mitt i ett spel hålls platsen en stund så att gästen kan komma tillbaka.
        const seat = this.findSeat(leftPlayer.name);
        if (GameController.isGameActive() && seat !== -1 && !GameModel.state.players[seat].isLeft) {
            this.markGuestAway(leftPlayer, seat);
            return;
        }

        this.removeLobbyEntry(leftPlayer);
        this.broadcastLobby();
        if (!this.removePlayerFromGame(leftPlayer.name)) {
            this.broadcastSystemMessage('sys.leftLobby', { name: leftPlayer.name });
        }
    },

    /* Värd: gästen tappade anslutningen mitt i spelet. Turen hoppas över tills den är tillbaka. */
    markGuestAway(entry, seat) {
        entry.disconnected = true;
        entry.connectionId = null;
        GameModel.setPlayerAway(seat, true);

        const seconds = Math.round(this.REJOIN_GRACE_MS / 1000);
        this.broadcastLobby();
        this.broadcastSystemMessage('sys.away', { name: entry.name, seconds });

        if (GameModel.state.turnIndex === seat && !GameModel.state.gameOver) {
            GameController.nextTurn();
        }
        this.broadcastState();
        GameController.updateUI();

        clearTimeout(this.awayTimers[entry.name]);
        this.awayTimers[entry.name] = setTimeout(() => this.expireAwayPlayer(entry.name), this.REJOIN_GRACE_MS);
    },

    /* Värd: gästen kom inte tillbaka i tid och tas bort ur spelet. */
    expireAwayPlayer(name) {
        delete this.awayTimers[name];
        const S = SessionModel;
        const entry = S.connectedPlayersList.find(p => p.name === name && p.disconnected);
        if (!entry) return;

        this.removeLobbyEntry(entry);
        this.broadcastLobby();
        if (!this.removePlayerFromGame(name)) {
            this.broadcastSystemMessage('sys.leftLobby', { name });
        }
    },

    /* Värd: en gäst vill ta tillbaka sin plats med sin nyckel. */
    handleRejoin(data, conn) {
        const S = SessionModel;
        const entry = S.findPlayerByToken(data.token);
        const seat = entry ? this.findSeat(entry.name) : -1;
        const gameShown = !SetupView.isModalVisible();

        if (!entry || !gameShown || seat === -1 || GameModel.state.players[seat].isLeft) {
            try { conn.send({ type: 'REJOIN_DENIED' }); } catch(e){}
            setTimeout(() => { try { conn.close(); } catch(e){} }, 200);
            return;
        }

        // Den gamla anslutningen kan finnas kvar om värden ännu inte har märkt att den dog.
        const oldConn = entry.connectionId ? S.connections.find(c => c.connectionId === entry.connectionId) : null;
        const wasAway = !!entry.disconnected;
        entry.connectionId = conn.connectionId;
        entry.peerId = data.peerId;
        entry.disconnected = false;
        if (oldConn && oldConn !== conn) {
            S.connections = S.connections.filter(c => c !== oldConn);
            try { oldConn.close(); } catch(e){}
        }
        if (!S.connections.includes(conn)) S.connections.push(conn);

        clearTimeout(this.awayTimers[entry.name]);
        delete this.awayTimers[entry.name];
        GameModel.setPlayerAway(seat, false);

        const settings = SetupView.getOnlineSettings();
        conn.send({
            type: 'REJOIN_ACCEPTED',
            seat: seat,
            gameState: GameModel.state,
            gameMode: GameModel.gameMode,
            blitzTimeLimit: GameModel.blitzTimeLimit,
            blitzTimeRemaining: GameModel.blitzTimeRemaining,
            settings: settings
        });

        this.broadcastLobby();
        this.broadcastStatsSync();
        if (wasAway) this.broadcastSystemMessage('sys.back', { name: entry.name });
        this.broadcastState();
        GameController.updateUI();
    },

    /* ---------- Lobby: botar (värd) ---------- */

    addBot() {
        const S = SessionModel;
        if (!S.isHost || S.connectedPlayersList.length >= Config.MAX_PLAYERS) return;
        const name = S.nextFreeBotName();
        if (!name) return;
        const id = S.nextLobbyId();
        S.connectedPlayersList.push({
            id: id,
            name: name,
            isHost: false,
            isBot: true,
            isReady: true,
            color: S.nextFreeColor(id)
        });
        StatsModel.ensurePlayer(name);
        this.broadcastLobby();
        this.broadcastStatsSync();
        this.broadcastSystemMessage('sys.botAdded', { name });
    },

    removeBot(id) {
        const S = SessionModel;
        if (!S.isHost) return;
        const bot = S.connectedPlayersList.find(p => p.id === id && p.isBot);
        if (!bot) return;
        this.removeLobbyEntry(bot);
        this.broadcastLobby();
        this.broadcastSystemMessage('sys.botRemoved', { name: bot.name });
    },

    /* ---------- Rum (gäst) ---------- */

    /* Gäst: en fungerande peer (en peer som tappat kontakten med servern kan inte ansluta). */
    ensureGuestPeer(forceNew = false) {
        const S = SessionModel;
        if (forceNew || !S.peer || S.peer.destroyed || S.peer.disconnected) {
            if (S.peer && !S.peer.destroyed) {
                try { S.peer.destroy(); } catch(e){}
            }
            S.peer = new Peer();
            this.attachGuestPeerHandlers(S.peer);
        }
        return S.peer;
    },

    /* Gäst: öppna en anslutning till värden. hello() ger det första meddelandet som skickas. */
    openHostConnection(peer, roomId, hello) {
        const S = SessionModel;
        // reliable: true ger en ordnad datakanal. Standard i PeerJS är oordnad, och då kan
        // ett äldre spelläge komma fram efter ett nyare så att spelet verkar hänga sig.
        let conn = peer.connect(roomId, { reliable: true });
        if (!conn) return null;
        S.isHost = false;
        S.hostConnection = conn;
        S.currentRoomId = roomId;
        S.myPeerId = peer.id;
        this.hostMissedBeats = 0;

        // Registrera datalyssnaren omedelbart. Data från en gammal anslutning ignoreras.
        conn.on('data', (data) => {
            if (conn === S.hostConnection) this.handleIncomingData(data, conn);
        });

        conn.on('open', () => {
            if (conn !== S.hostConnection) return;
            S.connections = [conn];
            conn.send(hello());
        });

        conn.on('error', () => {
            // Under återanslutning tar nästa försök över.
            if (conn !== S.hostConnection || S.rejoining) return;
            if (S.pendingJoin) {
                this.failJoin('status.connectFailed');
            } else {
                SetupView.setStatus('status.connectFailed');
            }
        });

        conn.on('close', () => {
            if (conn !== S.hostConnection) return;
            this.handleHostConnectionLost();
        });
        return conn;
    },

    /* GÄSTEN: Ansluter rent med peer.connect(roomId) */
    connectToRoom() {
        const S = SessionModel;
        let roomId = SetupView.getRoomIdInput();
        let nick = SetupView.getNickname();

        if (!roomId || roomId.length !== 5) {
            SetupView.setStatus('status.invalidRoomCode');
            return;
        }
        if (!nick) {
            SetupView.setStatus('status.enterNameFirst');
            return;
        }

        // Ett försök pågår redan (t.ex. dubbelklick). Ett andra försök skulle stänga det första
        // och kunde göra att värden kastade ut gästen.
        if (S.pendingJoin || S.rejoining) return;

        SetupView.setStatus('status.connecting');

        if (S.hostConnection) {
            const oldConn = S.hostConnection;
            S.hostConnection = null;
            try { oldConn.close(); } catch(e){}
        }

        try {
            const peer = this.ensureGuestPeer();

            S.pendingJoin = true;
            clearTimeout(this.joinTimeout);
            this.joinTimeout = setTimeout(() => {
                if (S.pendingJoin) {
                    this.failJoin('status.noAnswer');
                }
            }, this.JOIN_TIMEOUT_MS);

            let executeConnect = () => {
                if (S.peer !== peer || !S.pendingJoin) return;
                S.isMyReadyStatus = false;
                const conn = this.openHostConnection(peer, roomId, () => ({ type: 'JOIN_LOBBY', name: nick, peerId: S.myPeerId }));
                if (!conn) this.failJoin('status.connectFailed');
            };

            if (peer.open) {
                executeConnect();
            } else {
                peer.once('open', () => executeConnect());
            }
        } catch (e) {
            this.failJoin('status.connectFailed');
        }
    },

    attachGuestPeerHandlers(peer) {
        // Fel som "rummet finns inte" skickas av PeerJS på Peer-objektet, inte på anslutningen.
        // Under återanslutning ignoreras de: nästa försök görs ändå efter en stund.
        peer.on('error', (err) => {
            if (SessionModel.peer !== peer) return;
            // Under återanslutning: servern svarar att värden (eller den nya värden) inte finns.
            if (err.type === 'peer-unavailable' && SessionModel.rejoining) {
                this.onRejoinTargetUnavailable(this.unavailablePeerId(err));
                return;
            }
            if (!SessionModel.pendingJoin) return;
            if (err.type === 'peer-unavailable') {
                this.failJoin('status.roomNotFound', { room: SessionModel.currentRoomId });
            } else if (this.SERVER_ERROR_TYPES.includes(err.type)) {
                this.failJoin('status.noServer');
            } else {
                this.failJoin('status.connectFailedType', { type: err.type });
            }
        });
    },

    /*
     * Gäst: avbryt ett anslutningsförsök så att man kan försöka igen. key/params: texten i menyn.
     * Svarar rummet inte (fel kod eller stängt rum) visas också knappen "Skapa ett eget rum".
     */
    failJoin(key, params) {
        const S = SessionModel;
        S.pendingJoin = false;
        clearTimeout(this.joinTimeout);
        this.joinTimeout = null;
        const conn = S.hostConnection;
        S.hostConnection = null;
        S.connections = [];
        if (conn) {
            try { conn.close(); } catch(e){}
        }
        SetupView.setStatus(key, params);
        SetupView.setJoinFailedActionsVisible(this.ROOM_UNAVAILABLE_KEYS.includes(key));
    },

    joinSucceeded() {
        SessionModel.pendingJoin = false;
        clearTimeout(this.joinTimeout);
        this.joinTimeout = null;
    },

    /* Gäst: anslutningen till värden stängdes (värden stängde fliken, nätverket bröts osv.). */
    handleHostConnectionLost() {
        const S = SessionModel;
        if (S.pendingJoin) {
            this.failJoin('status.connectFailed');
            return;
        }
        S.hostConnection = null;
        // Ett återanslutningsförsök misslyckades: timern startar nästa försök.
        if (S.rejoining) return;
        if (S.hasLeftGame) return;

        // Mitt i ett spel: försök ta tillbaka platsen i stället för att lämna.
        // En åskådare har ingen plats att ta tillbaka.
        if (S.rejoinToken && !SetupView.isModalVisible() && !S.spectating) {
            this.startRejoin();
            return;
        }
        // Åskådare och gäster som väntar på nästa match följer med om matchen flyttar.
        if (this.canFollowMigration()) {
            this.startRejoin(true);
            return;
        }

        GameController.stopBlitzTimer();
        SetupView.setStatus('status.hostLeftRoom');
        if (!SetupView.isModalVisible()) {
            GameView.showToast(I18n.t('toast.hostConnLost'));
        }
        setTimeout(() => SetupController.returnToMainMenu(), 1500);
    },

    /* ---------- Återanslutning (gäst) ---------- */

    /*
     * asFollower: åskådare eller gäst som väntar på nästa match (har ingen plats att ta tillbaka,
     * men följer med om matchen flyttar). migrateNow: värden lämnade själv, så matchen flyttas direkt.
     */
    startRejoin(asFollower = false, migrateNow = false) {
        const S = SessionModel;
        if (S.rejoining) return;
        S.rejoining = true;
        S.awaitingHost = false;
        this.rejoinAsFollower = asFollower;
        this.migration = null;
        this.unavailableCount = 0;
        this.rejoinRoom = S.currentRoomId;
        this.rejoinAttemptNo = 0;
        this.rejoinAttemptsLeft = this.REJOIN_ATTEMPTS;
        GameController.stopBlitzTimer();
        GameView.setConnectionNotice(I18n.t('notice.reconnecting'));
        if (SetupView.isModalVisible() && SetupView.isLobbyVisible()) SetupView.setStatus('notice.reconnecting');
        GameController.updateUI();
        if (migrateNow) this.beginMigration(true);
        else this.attemptRejoin();
    },

    attemptRejoin() {
        const S = SessionModel;
        clearTimeout(this.rejoinTimer);
        this.rejoinTimer = null;
        if (!S.rejoining) return;

        // Vi försöker just bli ny värd: vänta på svaret.
        if (this.migration && this.migration.claiming) {
            this.rejoinTimer = setTimeout(() => this.attemptRejoin(), this.REJOIN_RETRY_MS);
            return;
        }
        if (this.rejoinAttemptsLeft <= 0) {
            this.giveUpRejoin(this.migration ? 'status.migrationFailed'
                : (this.rejoinAsFollower ? 'status.hostLeftRoom' : 'status.rejoinFailed'));
            return;
        }
        const firstAttempt = this.rejoinAttemptsLeft === this.REJOIN_ATTEMPTS;
        this.rejoinAttemptsLeft--;

        // Stäng förra försöket.
        if (S.hostConnection) {
            const old = S.hostConnection;
            S.hostConnection = null;
            try { old.close(); } catch(e){}
        }

        const attemptId = ++this.rejoinAttemptId;
        const attemptNo = this.rejoinAttemptNo++;
        try {
            // En peer som inte ens hann öppnas vid förra försöket ersätts med en ny.
            const stuck = !firstAttempt && S.peer && !S.peer.open;
            const peer = this.ensureGuestPeer(stuck);
            const go = () => {
                if (!S.rejoining || S.peer !== peer || attemptId !== this.rejoinAttemptId) return;
                // Under en flytt ansluter vi till den nya värden och berättar vem vi är.
                const m = this.migration;
                const room = this.rejoinRoom || S.currentRoomId;
                // Varannan gång provar vi också rummet som matchen flyttar till: har någon annan redan
                // sett att värden är borta och tagit över hittar vi dit direkt. Den som står först i
                // kön för att bli värd provar bara det gamla rummet, så att den märker snabbare att
                // värden är borta.
                const trySuccessor = !m && this.HOST_MIGRATION_ENABLED && attemptNo % 2 === 1 && this.myMigrationRank() !== 0;
                if (m || trySuccessor) {
                    const to = m ? m.to : S.successorRoomCode(room);
                    this.openHostConnection(peer, to, () => ({ type: 'MIGRATE_REJOIN', name: SetupView.getNickname(), peerId: peer.id, from: room }));
                } else {
                    this.openHostConnection(peer, room, () => ({ type: 'REJOIN', token: S.rejoinToken, peerId: peer.id }));
                }
            };
            if (peer.open) go();
            else peer.once('open', go);
        } catch (e) {}

        this.rejoinTimer = setTimeout(() => this.attemptRejoin(), this.REJOIN_RETRY_MS);
    },

    finishRejoin() {
        SessionModel.rejoining = false;
        clearTimeout(this.rejoinTimer);
        this.rejoinTimer = null;
        this.migration = null;
        this.unavailableCount = 0;
        this.rejoinAsFollower = false;
        this.rejoinRoom = null;
        GameView.setConnectionNotice(null);
    },

    giveUpRejoin(key) {
        this.finishRejoin();
        SetupController.returnToMainMenu();
        SetupController.showOnlineSetup();
        SetupView.setStatus(key);
    },

    /* Sidan laddades om mitt i ett spel: anslut igen med den sparade nyckeln. */
    resumeSavedSeat(seat) {
        const S = SessionModel;
        SetupController.showOnlineSetup();
        SetupView.setNickname(seat.name || '');
        SetupView.setStatus('status.rejoining', { room: seat.room });
        S.currentRoomId = seat.room;
        S.rejoinToken = seat.token;
        this.startRejoin();
    },

    handleRejoinAccepted(data) {
        const S = SessionModel;
        // rejoinToken: svaret kommer från en ny värd (matchen har flyttat) med en ny nyckel.
        const movedTo = data.rejoinToken ? data.newHost : null;
        if (data.rejoinToken) S.rejoinToken = data.rejoinToken;
        if (data.settings) this.lastHostSettings = data.settings;
        this.finishRejoin();
        this.joinSucceeded();
        S.isHost = false;
        S.myPlayerId = data.seat;
        S.awaitingHost = false;
        S.hasLeftGame = false;
        S.isMyReadyStatus = false;
        S.spectating = false;
        this.startHeartbeat();
        this.syncRoomInAddress();

        // Lobbyn förbereds bakom spelet så att "Tillbaka till lobby" fungerar efter spelet.
        if (data.settings) {
            SetupView.renderGuestSettings(data.settings.mode, data.settings.blitzTime, data.settings.stockSize, data.settings.botLevel);
        }
        SetupView.showGuestLobby(S.currentRoomId);
        SetupView.setStatus('');
        SetupView.hideModal();
        StatsView.hide();
        GameView.hideWinnerModal();
        GameView.showGameChat();

        GameModel.gameMode = data.gameMode;
        GameModel.blitzTimeLimit = data.blitzTimeLimit;
        GameModel.setState(data.gameState);
        GameView.resetMoveTracking(GameModel.state);
        this.saveMySeat();

        if (GameModel.state.gameOver) {
            GameController.updateUI();
            GameController.showWinnerModal();
        } else {
            GameController.startBlitzTimerIfNeeded();
            if (typeof data.blitzTimeRemaining === 'number') GameModel.blitzTimeRemaining = data.blitzTimeRemaining;
            GameController.updateUI();
        }
        GameView.showToast(movedTo ? I18n.t('toast.newHost', { name: movedTo }) : I18n.t('toast.rejoined'));
    },

    saveMySeat() {
        const S = SessionModel;
        if (!S.rejoinToken) return;
        S.saveSeat({ room: S.currentRoomId, name: SetupView.getNickname(), token: S.rejoinToken });
    },

    /* ---------- Flytt av värdskapet ---------- */

    /* Gäst: följ med till en ny värd utan egen plats (åskådare, eller väntar på nästa match i lobbyn). */
    canFollowMigration() {
        const S = SessionModel;
        if (!this.HOST_MIGRATION_ENABLED || !S.rejoinToken) return false;
        return S.spectating || (SetupView.isModalVisible() && SetupView.isLobbyVisible() && this.lastMatchInProgress);
    },

    /* PeerJS-felet "Could not connect to peer XXXXX": rumskoden som inte fanns. */
    unavailablePeerId(err) {
        const match = /peer\s+(\S+)\s*$/.exec(String((err && err.message) || ''));
        return match ? match[1] : null;
    },

    /*
     * Gäst under återanslutning: servern svarade att rummet inte finns. Svarar den så om värden
     * flera gånger i rad är värden borta, och matchen flyttas. Under en flytt betyder svaret att
     * den nya värden inte finns än; då kan det vara vår tur att bli värd.
     */
    onRejoinTargetUnavailable(id) {
        const S = SessionModel;
        if (!this.HOST_MIGRATION_ENABLED || !id) return;
        const m = this.migration;
        if (!m) {
            if (id !== this.rejoinRoom) return;
            this.unavailableCount++;
            if (this.unavailableCount >= this.MIGRATE_AFTER_UNAVAILABLE) this.beginMigration(false);
            return;
        }
        if (id === m.to && m.canClaim && !m.claiming && Date.now() >= m.claimAt) this.claimHost();
    },

    /*
     * Gäst: min plats i kön för att bli ny värd (0 = först), eller -1. Bara spelare som har matchen
     * framför sig kan bli värd: åskådare, de som väntar i lobbyn och de vars sida laddades om
     * saknar ett aktuellt spelläge. Kön är spelarnas turordning, utan botar och borta-spelare.
     */
    myMigrationRank() {
        const S = SessionModel;
        const state = GameModel.state;
        if (S.spectating || SetupView.isModalVisible() || !this.isMeInState(state)) return -1;
        const host = S.connectedPlayersList.find(p => p.isHost);
        const hostName = host ? host.name : null;
        const nick = SetupView.getNickname().toLowerCase();
        const queue = state.players.filter(pl => pl && !pl.isBot && !pl.isLeft && !pl.isAway && pl.name !== hostName);
        return queue.findIndex(pl => String(pl.name).toLowerCase() === nick);
    },

    /* Gäst: värden är borta. hostLeft: värden klickade "Lämna" (och kommer inte tillbaka). */
    beginMigration(hostLeft) {
        const S = SessionModel;
        if (!this.HOST_MIGRATION_ENABLED || this.migration || !S.rejoining) return;
        const rank = this.myMigrationRank();
        const host = S.connectedPlayersList.find(p => p.isHost);
        const from = this.rejoinRoom || S.currentRoomId;
        this.migration = {
            from: from,
            to: S.successorRoomCode(from),
            oldHostName: host ? host.name : null,
            hostLeft: !!hostLeft,
            canClaim: rank !== -1,
            claimAt: Date.now() + Math.max(rank, 0) * this.MIGRATION_CLAIM_STAGGER_MS,
            claiming: false
        };
        this.rejoinAttemptsLeft = this.MIGRATION_ATTEMPTS;
        GameController.stopBlitzTimer();
        GameView.setConnectionNotice(I18n.t('notice.migrating'));
        if (SetupView.isModalVisible()) SetupView.setStatus('notice.migrating');
        if (rank === 0) this.claimHost();
        else this.attemptRejoin();
    },

    /*
     * Gäst: försök bli ny värd genom att ta det nya rummets kod. PeerJS-servern ger koden till
     * en enda, så två gäster kan aldrig bli värd samtidigt. Hann någon annan före ansluter vi dit.
     */
    claimHost() {
        const S = SessionModel;
        const m = this.migration;
        if (!m || m.claiming || !m.canClaim) return;
        m.claiming = true;
        clearTimeout(this.rejoinTimer);
        this.rejoinTimer = null;
        if (S.hostConnection) {
            const old = S.hostConnection;
            S.hostConnection = null;
            try { old.close(); } catch(e){}
        }

        let peer = null;
        let opened = false;
        let timer = null;
        const failed = (taken) => {
            if (opened || this.migration !== m || !m.claiming) return;
            clearTimeout(timer);
            m.claiming = false;
            if (taken) m.canClaim = false;
            else m.claimAt = Date.now() + this.MIGRATION_CLAIM_STAGGER_MS;
            try { if (peer) peer.destroy(); } catch(e){}
            this.attemptRejoin();
        };
        timer = setTimeout(() => failed(false), this.MIGRATION_CLAIM_TIMEOUT_MS);
        try {
            peer = new Peer(m.to);
        } catch (e) {
            failed(true);
            return;
        }
        peer.on('open', () => {
            // 'open' kommer igen när värden återansluter till servern; då är vi redan värd.
            if (opened) return;
            if (this.migration !== m || !m.claiming || !S.rejoining) {
                try { peer.destroy(); } catch(e){}
                return;
            }
            opened = true;
            clearTimeout(timer);
            this.becomeHostAfterMigration(peer, m);
        });
        peer.on('error', (err) => failed(err.type === 'unavailable-id'));
    },

    /* Gäst som blev ny värd: ta över rummet, lobbyn och matchen där den var. */
    becomeHostAfterMigration(peer, m) {
        const S = SessionModel;
        const myName = SetupView.getNickname();
        const guestPeer = S.peer;
        this.finishRejoin();
        this.joinSucceeded();
        if (guestPeer && guestPeer !== peer) {
            try { guestPeer.destroy(); } catch(e){}
        }

        S.peer = peer;
        S.isHost = true;
        S.myPeerId = peer.id;
        S.currentRoomId = peer.id;
        S.hostConnection = null;
        S.connections = [];
        S.guestTokens = {};
        S.rejoinToken = null;
        S.awaitingHost = false;
        S.clearSavedSeat();
        this.bindMigratedHostPeer(peer);

        // Lobbyn: jag är värd. Alla andra (utom botarna) ska ansluta till det nya rummet.
        const lower = myName.toLowerCase();
        const list = S.connectedPlayersList.map(p => Object.assign({}, p));
        let me = list.find(p => String(p.name).toLowerCase() === lower);
        if (!me) {
            me = { id: S.nextLobbyId(), name: myName, color: Config.PLAYER_COLORS[0] };
            list.push(me);
        }
        list.forEach(p => {
            delete p.connectionId;
            delete p.spectating;
            if (p === me) {
                p.isHost = true;
                p.isReady = true;
                p.peerId = peer.id;
                delete p.disconnected;
                delete p.muted;
            } else if (!p.isBot) {
                p.isHost = false;
                p.disconnected = true;
            }
        });
        // Värden står först i listan, som när ett rum skapas (se startOnlineGameHost).
        S.connectedPlayersList = [me].concat(list.filter(p => p !== me));
        // Mutade och kickade spelare (kickedNames har gästen fått med lobbyuppdateringarna).
        S.mutedNames = new Set(S.connectedPlayersList.filter(p => p.muted).map(p => S.nameKey(p.name)));
        S.kickedNames.delete(S.nameKey(myName));
        S.connectedPlayersList.forEach(p => StatsModel.ensurePlayer(p.name));

        SetupView.applyOnlineSettings(this.lastHostSettings);
        GameModel.botLevel = SetupView.getOnlineSettings().botLevel;
        SetupView.showHostLobby(peer.id);
        SetupView.setStatus('');
        SetupView.setMatchInProgressVisible(false);
        this.syncRoomInAddress();
        this.startHeartbeat();

        const state = GameModel.state;
        StatsModel.saveHostRoom(peer.id, myName, !state.gameOver);
        ChatController.appendSystemMessage('sys.hostMigrated', { name: myName, code: peer.id });
        GameView.showToast(I18n.t('toast.youAreHost'));

        // Den gamla värdens plats: hålls som för en gäst som tappat anslutningen,
        // utom när värden själv klickade "Lämna".
        const oldHost = m.oldHostName ? S.connectedPlayersList.find(p => p !== me && !p.isBot && p.name === m.oldHostName) : null;
        if (oldHost) {
            const seat = this.findSeat(oldHost.name);
            if (m.hostLeft) {
                this.removeLobbyEntry(oldHost);
                this.removePlayerFromGame(oldHost.name);
            } else if (seat !== -1 && !state.gameOver && !state.players[seat].isLeft) {
                this.markGuestAway(oldHost, seat);
            } else {
                this.awayTimers[oldHost.name] = setTimeout(() => this.expireAwayPlayer(oldHost.name), this.REJOIN_GRACE_MS);
            }
        }
        clearTimeout(this.migrationSettleTimer);
        this.migrationSettleTimer = setTimeout(() => this.settleMigration(), this.MIGRATION_SETTLE_MS);
        this.matchRunning = this.isMatchRunning();

        if (GameModel.state.gameOver) {
            GameController.updateUI();
            GameController.showWinnerModal();
        } else {
            GameController.startBlitzTimerIfNeeded();
            GameController.resumeBotTurnIfNeeded();
            GameController.updateUI();
        }
    },

    /* Ny värd: händelser för det nya rummets peer (som i createOnlineRoom när rummet är öppet). */
    bindMigratedHostPeer(peer) {
        const S = SessionModel;
        peer.on('connection', (conn) => {
            if (S.peer !== peer) return;
            conn.on('data', (data) => this.handleIncomingData(data, conn));
            conn.on('close', () => this.handleGuestDisconnected(conn));
        });
        peer.on('disconnected', () => {
            if (S.peer === peer) this.scheduleReconnect(peer);
        });
        peer.on('error', (err) => {
            if (S.peer !== peer) return;
            if (err.type === 'unavailable-id' || this.SERVER_ERROR_TYPES.includes(err.type)) {
                SetupView.setStatus('status.serverLost');
                this.scheduleReconnect(peer);
            }
        });
    },

    /* Ny värd: spelare som inte har hittat till det nya rummet behandlas som frånkopplade. */
    settleMigration() {
        this.migrationSettleTimer = null;
        const S = SessionModel;
        if (!S.isHost) return;
        S.connectedPlayersList.slice().forEach(p => {
            if (!p.disconnected || p.isBot || this.awayTimers[p.name]) return;
            const seat = this.findSeat(p.name);
            if (GameController.isGameActive() && seat !== -1 && !GameModel.state.players[seat].isLeft) {
                this.markGuestAway(p, seat);
            } else {
                this.awayTimers[p.name] = setTimeout(() => this.expireAwayPlayer(p.name), this.REJOIN_GRACE_MS);
            }
        });
    },

    /* Värd: ta bort alla som fortfarande är frånkopplade (innan en ny match eller lobbyn). */
    expireDisconnectedPlayers() {
        SessionModel.connectedPlayersList
            .filter(p => p.disconnected)
            .map(p => p.name)
            .forEach(name => {
                clearTimeout(this.awayTimers[name]);
                this.expireAwayPlayer(name);
            });
    },

    /*
     * Ny värd: en spelare från det gamla rummet hittade hit. Spelaren känns igen på namnet och
     * får en ny nyckel. Har den en plats i matchen fortsätter den där, annars hamnar den i lobbyn.
     * Även den gamla värden kommer hit om den kommer tillbaka.
     */
    handleMigrateRejoin(data, conn) {
        const S = SessionModel;
        const name = String(data.name || '').trim();
        const lower = name.toLowerCase();
        if (S.kickedNames.has(S.nameKey(name))) {
            this.rejectKicked(conn);
            return;
        }
        let entry = lower ? S.connectedPlayersList.find(p => !p.isBot && !p.isHost && String(p.name).toLowerCase() === lower) : null;
        let newcomer = false;
        if (entry && !entry.disconnected) entry = null;
        if (!entry) {
            // Okänd eller redan ansluten: går med i lobbyn som en ny spelare om namnet är ledigt.
            const taken = S.connectedPlayersList.some(p => String(p.name).trim().toLowerCase() === lower);
            if (!lower || taken || S.connectedPlayersList.length >= Config.MAX_PLAYERS) {
                try { conn.send({ type: 'REJOIN_DENIED' }); } catch(e){}
                setTimeout(() => { try { conn.close(); } catch(e){} }, 200);
                return;
            }
            const id = S.nextLobbyId();
            entry = { id, name, isHost: false, isReady: false, color: S.nextFreeColor(id) };
            if (S.mutedNames.has(S.nameKey(name))) entry.muted = true;
            S.connectedPlayersList.push(entry);
            StatsModel.ensurePlayer(name);
            newcomer = true;
        }

        const token = S.generateToken();
        S.guestTokens[entry.name] = token;
        entry.connectionId = conn.connectionId;
        entry.peerId = data.peerId;
        delete entry.disconnected;
        if (!S.connections.includes(conn)) S.connections.push(conn);
        clearTimeout(this.awayTimers[entry.name]);
        delete this.awayTimers[entry.name];

        const me = S.findMe();
        const hostName = me ? me.name : '';
        const settings = SetupView.getOnlineSettings();
        const seat = this.findSeat(entry.name);
        const state = GameModel.state;
        if (!SetupView.isModalVisible() && seat !== -1 && !state.players[seat].isLeft) {
            const wasAway = !!state.players[seat].isAway;
            GameModel.setPlayerAway(seat, false);
            conn.send({
                type: 'REJOIN_ACCEPTED',
                seat: seat,
                gameState: GameModel.state,
                gameMode: GameModel.gameMode,
                blitzTimeLimit: GameModel.blitzTimeLimit,
                blitzTimeRemaining: GameModel.blitzTimeRemaining,
                settings: settings,
                rejoinToken: token,
                newHost: hostName
            });
            this.sendSystemMessage(conn, 'sys.hostMigrated', { name: hostName, code: S.currentRoomId });
            this.broadcastLobby();
            this.broadcastStatsSync();
            if (wasAway) this.broadcastSystemMessage('sys.back', { name: entry.name });
            this.broadcastState();
            GameController.updateUI();
            return;
        }

        entry.isReady = false;
        conn.send({ type: 'MIGRATE_LOBBY', rejoinToken: token, newHost: hostName });
        conn.send({
            type: 'SETTINGS_UPDATE',
            gameMode: settings.mode,
            blitzTimeLimit: settings.blitzTime,
            stockSize: settings.stockSize,
            botLevel: settings.botLevel
        });
        this.sendSystemMessage(conn, 'sys.hostMigrated', { name: hostName, code: S.currentRoomId });
        this.broadcastLobby();
        this.broadcastStatsSync();
        if (newcomer) {
            this.broadcastSystemMessage(this.isMatchRunning() ? 'sys.joinedWaiting' : 'sys.joined', { name: entry.name });
        }
    },

    /* Gäst: den nya värden tog emot oss, men vi har ingen plats i matchen. Vänta i lobbyn. */
    handleMigrateLobby(data) {
        const S = SessionModel;
        this.finishRejoin();
        this.joinSucceeded();
        S.isHost = false;
        S.rejoinToken = data.rejoinToken || null;
        this.startHeartbeat();
        SetupView.showGuestLobby(S.currentRoomId);
        this.returnToLobbyLocal();
        SetupView.setStatus('');
        this.syncRoomInAddress();
        if (data.newHost) GameView.showToast(I18n.t('toast.newHost', { name: data.newHost }));
    },

    /* Systemmeddelande till en enda spelare (som broadcastSystemMessage). */
    sendSystemMessage(conn, key, params = {}) {
        try { conn.send({ type: 'SYSTEM_MESSAGE', key: key, params: params, text: I18n.t(key, params), time: ChatModel.getTimestamp() }); } catch(e){}
    },

    /* Står en gammal rumskod i adressen (inbjudningslänk) byts den mot den nya. */
    syncRoomInAddress() {
        try {
            const params = new URLSearchParams(window.location.search);
            const room = params.get('room');
            if (!room || room.toUpperCase() === SessionModel.currentRoomId || !window.history.replaceState) return;
            params.set('room', SessionModel.currentRoomId);
            window.history.replaceState(null, null, window.location.pathname + '?' + params.toString());
        } catch (e) {}
    },

    /*
     * Leta efter rummet som matchen flyttade till och gå med där med vårt namn. done(found) anropas
     * en gång: found = { peer, conn, data } om den nya värden tog emot oss, annars null.
     */
    tryJoinMovedRoom(target, done) {
        const S = SessionModel;
        let finished = false;
        let peer = null;
        let conn = null;
        let timer = null;
        const finish = (found) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            if (!found) {
                try { if (conn) conn.close(); } catch(e){}
                try { if (peer) peer.destroy(); } catch(e){}
            }
            done(found);
        };
        timer = setTimeout(() => finish(null), this.MOVED_ROOM_TIMEOUT_MS);
        try {
            peer = new Peer();
            peer.on('error', () => finish(null));
            peer.on('open', () => {
                if (finished) return;
                conn = peer.connect(target, { reliable: true });
                if (!conn) {
                    finish(null);
                    return;
                }
                conn.on('open', () => {
                    if (!finished) conn.send({ type: 'MIGRATE_REJOIN', name: SetupView.getNickname(), peerId: peer.id });
                });
                conn.on('data', (data) => {
                    // När vi har gått med hanteras allt som vanligt.
                    if (conn === S.hostConnection) {
                        this.handleIncomingData(data, conn);
                        return;
                    }
                    if (finished || !data) return;
                    if (data.type === 'REJOIN_ACCEPTED' || data.type === 'MIGRATE_LOBBY') finish({ peer, conn, data });
                    else if (data.type === 'REJOIN_DENIED' || data.type === 'KICKED') finish(null);
                });
                conn.on('close', () => {
                    if (conn === S.hostConnection) this.handleHostConnectionLost();
                    else finish(null);
                });
            });
        } catch (e) {
            finish(null);
        }
    },

    /* Släpp ett rum som hittades men inte ska användas. */
    dropMovedRoom(found) {
        if (!found) return;
        try { found.conn.close(); } catch(e){}
        try { found.peer.destroy(); } catch(e){}
    },

    /*
     * Gå med i rummet som matchen flyttade till. Var vi värd stängs vårt gamla rum först
     * (spelarna där har redan flyttat).
     */
    adoptMovedRoom(found) {
        const S = SessionModel;
        const { peer, conn, data } = found;
        const oldPeer = S.peer;
        S.isHost = false;
        Object.keys(this.awayTimers).forEach(name => clearTimeout(this.awayTimers[name]));
        this.awayTimers = {};
        clearTimeout(this.migrationSettleTimer);
        this.migrationSettleTimer = null;
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        clearTimeout(this.probeTimer);
        this.probeTimer = null;
        GameController.cancelPendingBotTurn();
        GameController.stopBlitzTimer();
        const oldConnections = S.connections;
        S.connections = [conn];
        oldConnections.forEach(c => {
            if (c !== conn) {
                try { c.close(); } catch(e){}
            }
        });
        S.peer = peer;
        if (oldPeer && oldPeer !== peer) {
            try { oldPeer.destroy(); } catch(e){}
        }
        this.attachGuestPeerHandlers(peer);
        S.gameType = 'online';
        S.hostConnection = conn;
        S.currentRoomId = conn.peer;
        S.myPeerId = peer.id;
        S.guestTokens = {};
        S.pendingJoin = false;
        this.matchRunning = false;
        S.rejoining = true;
        if (data.type === 'REJOIN_ACCEPTED') this.handleRejoinAccepted(data);
        else this.handleMigrateLobby(data);
    },

    /*
     * "Tillbaka till matchen" / "Öppna mitt förra rum". Försvann värden mitt i en match kan
     * matchen ha fortsatt hos en ny värd (ett eller två steg bort); då går värden med där.
     * Annars öppnas rummet igen som vanligt.
     */
    reopenRoom(saved) {
        const S = SessionModel;
        if (!saved || !saved.inMatch || !this.HOST_MIGRATION_ENABLED) {
            this.createOnlineRoom(saved);
            return;
        }
        if (this.searchingMovedRoom) return;
        this.searchingMovedRoom = true;
        SetupView.setStatus('status.lookingForMatch', { code: saved.code });

        const first = S.successorRoomCode(saved.code);
        const targets = [first, S.successorRoomCode(first)];
        let pending = targets.length;
        let adopted = false;
        targets.forEach(target => this.tryJoinMovedRoom(target, (found) => {
            pending--;
            if (found && (adopted || !this.searchingMovedRoom)) {
                this.dropMovedRoom(found);
            } else if (found) {
                adopted = true;
                this.searchingMovedRoom = false;
                this.adoptMovedRoom(found);
            }
            if (pending === 0 && !adopted && this.searchingMovedRoom) {
                this.searchingMovedRoom = false;
                this.createOnlineRoom(saved);
            }
        }));
    },

    /*
     * Värd: alla andra spelare har tappat anslutningen mitt i matchen. Då kan det vara värden
     * som var borta (t.ex. tappade nätet), så att matchen redan har flyttat till en ny värd.
     */
    shouldProbeForMovedRoom() {
        const S = SessionModel;
        const state = GameModel.state;
        if (!this.HOST_MIGRATION_ENABLED || !S.isHost || S.gameType !== 'online' || SetupView.isModalVisible() || state.gameOver) return false;
        const others = state.players.filter((pl, i) => pl && !pl.isBot && !pl.isLeft && i !== S.myPlayerId);
        return others.length > 0 && others.every(pl => pl.isAway);
    },

    /* Värd: leta efter den nya värden; finns den fortsätter vi där som vanlig spelare. */
    updateSuccessorProbe() {
        if (this.probeBusy || this.probeTimer || !this.shouldProbeForMovedRoom()) return;
        const S = SessionModel;
        const from = S.currentRoomId;
        this.probeBusy = true;
        this.tryJoinMovedRoom(S.successorRoomCode(from), (found) => {
            this.probeBusy = false;
            if (found) {
                if (S.isHost && S.currentRoomId === from && this.shouldProbeForMovedRoom()) {
                    this.adoptMovedRoom(found);
                    return;
                }
                this.dropMovedRoom(found);
            }
            this.probeTimer = setTimeout(() => {
                this.probeTimer = null;
                this.updateSuccessorProbe();
            }, this.PROBE_INTERVAL_MS);
        });
    },

    /* ---------- Kicka och muta (värd) ---------- */

    /* Värd: lobbyspelaren (en gäst, inte en bot) med ett visst namn. */
    findGuestByName(name) {
        const S = SessionModel;
        const key = S.nameKey(name);
        return S.connectedPlayersList.find(p => !p.isBot && !p.isHost && S.nameKey(p.name) === key);
    },

    /* Namnet på gästen med ett visst lobby-id (lobbylistan) eller en viss plats (spelbordet). */
    guestNameByLobbyId(id) {
        const p = SessionModel.connectedPlayersList.find(pl => pl.id === id);
        return p ? p.name : null;
    },

    guestNameBySeat(seat) {
        const p = GameModel.state.players[seat];
        return p ? p.name : null;
    },

    /* Värd: fråga först, sedan ta bort spelaren. */
    requestKick(name) {
        if (!SessionModel.isHost || !name || !this.findGuestByName(name)) return;
        if (!SetupView.confirmKick(name)) return;
        this.kickPlayer(name);
    },

    /*
     * Värd: ta bort en spelare från rummet. Namnet spärras så länge rummet finns, så att spelaren
     * inte kan gå med igen. Mitt i en match är det som när spelaren lämnar: korten läggs i kasserade
     * högen, och är bara en spelare kvar vinner den.
     */
    kickPlayer(name) {
        const S = SessionModel;
        if (!S.isHost) return;
        const entry = this.findGuestByName(name);
        if (!entry) return;
        S.kickedNames.add(S.nameKey(entry.name));
        const conn = entry.connectionId ? S.connections.find(c => c.connectionId === entry.connectionId) : null;
        this.removeLobbyEntry(entry);
        if (conn) {
            // Anslutningen tas bort först, så att den inte räknas som ett avbrott när den stängs.
            S.connections = S.connections.filter(c => c !== conn);
            this.rejectKicked(conn);
        }
        this.broadcastLobby();
        this.broadcastSystemMessage('sys.kicked', { name: entry.name });
        this.removePlayerFromGame(entry.name);
        GameController.updateUI();
    },

    /* Värd: säg till att spelaren är borttagen och stäng anslutningen. */
    rejectKicked(conn) {
        try { conn.send({ type: 'KICKED' }); } catch(e){}
        setTimeout(() => { try { conn.close(); } catch(e){} }, 300);
    },

    /* Värd: muta spelaren i chatten, eller slå på chatten igen. */
    toggleMute(name) {
        const S = SessionModel;
        if (!S.isHost) return;
        const entry = this.findGuestByName(name);
        if (!entry) return;
        const muted = !entry.muted;
        const key = S.nameKey(entry.name);
        if (muted) {
            entry.muted = true;
            S.mutedNames.add(key);
        } else {
            delete entry.muted;
            S.mutedNames.delete(key);
        }
        this.broadcastLobby();
        this.broadcastSystemMessage(muted ? 'sys.muted' : 'sys.unmuted', { name: entry.name });
        GameController.updateUI();
    },

    /* Gäst: värden tog bort oss. Ingen återanslutning, och vi följer inte med till en ny värd. */
    handleKicked() {
        const S = SessionModel;
        if (S.pendingJoin) {
            this.failJoin('status.kicked');
            return;
        }
        S.hostConnection = null;
        S.rejoinToken = null;
        S.clearSavedSeat();
        this.finishRejoin();
        GameController.stopBlitzTimer();
        SetupController.returnToMainMenu();
        SetupController.showOnlineSetup();
        SetupView.setStatus('status.kicked');
    },

    /* Spelbordet: vilka som är mutade, och om jag (värden) kan kicka och muta. */
    getModerationView() {
        const S = SessionModel;
        if (S.gameType !== 'online') return null;
        return {
            canModerate: S.isHost,
            muted: S.connectedPlayersList.filter(p => p.muted).map(p => S.nameKey(p.name))
        };
    },

    /* ---------- Livstecken ---------- */

    startHeartbeat() {
        this.stopHeartbeat();
        this.hostMissedBeats = 0;
        this.heartbeatTimer = setInterval(() => this.heartbeatTick(), this.HEARTBEAT_MS);
    },

    stopHeartbeat() {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
    },

    heartbeatTick() {
        const S = SessionModel;
        if (S.isHost) {
            S.connections.slice().forEach(conn => {
                conn.missedBeats = (conn.missedBeats || 0) + 1;
                if (conn.missedBeats > this.HEARTBEAT_MAX_MISSED) {
                    S.connections = S.connections.filter(c => c !== conn);
                    try { conn.close(); } catch(e){}
                    this.handleGuestDisconnected(conn);
                } else {
                    try { conn.send({ type: 'PING' }); } catch(e){}
                }
            });
            this.updateSuccessorProbe();
        } else if (S.hostConnection && !S.rejoining && !S.pendingJoin) {
            this.hostMissedBeats++;
            if (this.hostMissedBeats > this.HEARTBEAT_MAX_MISSED) {
                const conn = S.hostConnection;
                this.handleHostConnectionLost();
                try { conn.close(); } catch(e){}
                return;
            }
            // Värdens timers kan vara strypta om värdens flik ligger i bakgrunden. Gästen frågar
            // då själv; värden svarar direkt eftersom inkommande meddelanden inte stryps.
            if (this.hostMissedBeats >= 2) this.sendToHost({ type: 'PING' });
            if (GameController.isGameActive()) S.touchSavedSeat();
        }
    },

    /*
     * Sidan blev synlig igen (t.ex. mobilen låstes upp). WebRTC-anslutningen kan ha dött
     * medan sidan sov utan att någon händelse kom, så gästen frågar värden direkt.
     * Kommer inget svar före nästa livstecken-kontroll räknas anslutningen som bruten.
     */
    onPageVisible() {
        const S = SessionModel;
        if (S.isHost || !S.hostConnection || S.rejoining || S.pendingJoin) return;
        this.sendToHost({ type: 'PING' });
        this.hostMissedBeats = this.HEARTBEAT_MAX_MISSED;
    },

    disconnect() {
        const S = SessionModel;
        S.pendingJoin = false;
        clearTimeout(this.joinTimeout);
        this.joinTimeout = null;
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        this.stopHeartbeat();
        S.rejoining = false;
        clearTimeout(this.rejoinTimer);
        this.rejoinTimer = null;
        Object.keys(this.awayTimers).forEach(name => clearTimeout(this.awayTimers[name]));
        this.awayTimers = {};
        this.migration = null;
        this.unavailableCount = 0;
        this.rejoinAsFollower = false;
        this.lastMatchInProgress = false;
        clearTimeout(this.migrationSettleTimer);
        this.migrationSettleTimer = null;
        clearTimeout(this.probeTimer);
        this.probeTimer = null;
        this.searchingMovedRoom = false;

        if (S.hostConnection) {
            const conn = S.hostConnection;
            S.hostConnection = null;
            try { conn.close(); } catch(e){}
        }

        if (S.peer) {
            try { S.peer.destroy(); } catch(e){}
            S.peer = null;
        }
        S.connections = [];
        S.connectedPlayersList = [];
        S.currentRoomId = '';
        S.isHost = false;
        S.myPeerId = null;
        S.rejoinToken = null;
        S.awaitingHost = false;
        S.guestTokens = {};
        S.kickedNames = new Set();
        S.mutedNames = new Set();
        S.clearSavedSeat();
        this.matchRunning = false;
        S.spectating = false;
        clearTimeout(this.spectateTimer);
        this.spectateTimer = null;
        SetupView.setMatchInProgressVisible(false);
    },

    /* ---------- Lobby ---------- */

    onChangeOnlineLobby() {
        SetupView.setOnlineBlitzVisible(SetupView.getOnlineMode() === 'blitz');

        if (SessionModel.isHost && SessionModel.gameType === 'online') {
            const settings = SetupView.getOnlineSettings();

            SessionModel.connections.forEach(c => {
                try {
                    c.send({
                        type: 'SETTINGS_UPDATE',
                        gameMode: settings.mode,
                        blitzTimeLimit: settings.blitzTime,
                        stockSize: settings.stockSize,
                        botLevel: settings.botLevel
                    });
                } catch(e){}
            });
        }
    },

    toggleReadyStatus() {
        if (SessionModel.isMyReadyStatus) return;
        SessionModel.isMyReadyStatus = true;

        StatsController.closeStatsModal();

        SetupView.setReadyButtonWaiting();

        this.sendToHost({ type: 'PLAYER_READY_STATUS', peerId: SessionModel.myPeerId, isReady: true });
    },

    copyRoomCode() {
        let code = SetupView.selectRoomCode();
        navigator.clipboard.writeText(code);
        SetupView.flashNotice('copy-code-notice');
    },

    copyRoomLink() {
        let roomCode = SetupView.getRoomCode();
        // location.origin är "null" när sidan öppnas som fil, så bygg länken från hela adressen.
        let baseUrl = window.location.href.split(/[?#]/)[0];
        let fullUrl = baseUrl + '?room=' + roomCode;
        navigator.clipboard.writeText(fullUrl);
        SetupView.flashNotice('copy-link-notice');
    },

    updateLobbyUI() {
        const S = SessionModel;
        let allReady = S.areAllGuestsReady();

        SetupView.renderPlayerList(S.connectedPlayersList, S.isHost);
        SetupView.setPlayerCountTitle(S.connectedPlayersList.length);

        if (S.isHost) {
            let count = S.connectedPlayersList.length;
            let canStart = count >= 2 && allReady;
            let key;
            if (count < 2) {
                key = 'lobby.waitingPlayers';
            } else if (!allReady) {
                key = 'lobby.waitingReady';
            } else {
                key = 'lobby.startCount';
            }
            SetupView.setStartButton(!canStart, key, { count });
            SetupView.setAddBotEnabled(count < Config.MAX_PLAYERS && !!S.nextFreeBotName());
        }
    },

    /* keepReady: gästens "redo" behålls (åskådaren som slutar titta; värden har inte nollställt något). */
    returnToLobbyLocal(keepReady = false) {
        const S = SessionModel;
        GameController.stopBlitzTimer();
        GameController.cancelPendingBotTurn();
        AnimationView.cancelAll();
        S.hasLeftGame = false;
        S.awaitingHost = false;
        StatsView.hide();

        if (!S.isHost) {
            if (S.spectating) {
                S.spectating = false;
                const me = S.findMe();
                if (me) S.myPlayerId = me.id;
            }
            if (!keepReady) {
                S.isMyReadyStatus = false;
                SetupView.resetReadyButton();
            }
            // Platsen i spelet finns inte längre, så en omladdning ska inte försöka återansluta.
            S.clearSavedSeat();
        }

        GameView.hideWinnerModal();
        SetupView.showModal();
        SetupView.showLobbyOnly();
        GameView.hideGameChat();
        GameView.setMenuButtonVisible(false);
        GameView.setLeaveButtonVisible(false);

        this.updateLobbyUI();
    },

    returnToLobbyFromWin() {
        if (SessionModel.gameType === 'online' && SessionModel.isHost) {
            // Spelare som fortfarande är frånkopplade tas bort, annars kan ingen ny match startas.
            this.expireDisconnectedPlayers();
            SessionModel.resetGuestsReady();
            this.clearSpectators();
            this.broadcastLobby();
            SessionModel.connections.forEach(c => {
                try { c.send({ type: 'RETURN_TO_LOBBY' }); } catch(e){}
            });
            this.returnToLobbyLocal();
        } else if (SessionModel.gameType === 'online') {
            this.returnToLobbyLocal();
        }
    },

    /* ---------- Skicka ---------- */

    sendToHost(data) {
        if (SessionModel.hostConnection) {
            try { SessionModel.hostConnection.send(data); } catch(e){}
        }
    },

    /* Gäst: skicka ett drag och vänta på värdens svar innan nästa drag tillåts. */
    sendAction(data) {
        SessionModel.awaitingHost = true;
        this.sendToHost(data);
    },

    /*
     * Systemmeddelanden skickas som nyckel + värden, så att varje spelare läser dem på sitt
     * eget språk. text (värdens språk) skickas med för gäster med en äldre version av spelet.
     */
    broadcastSystemMessage(key, params = {}) {
        const time = ChatModel.getTimestamp();
        ChatController.appendSystemMessage(key, params, time);
        SessionModel.connections.forEach(c => {
            try { c.send({ type: 'SYSTEM_MESSAGE', key: key, params: params, text: I18n.t(key, params), time: time }); } catch(e){}
        });
    },

    /*
     * matchInProgress: en match pågår. En gäst som anslöt under matchen väntar i lobbyn
     * och får veta att den är med från nästa match.
     */
    broadcastLobby() {
        const matchInProgress = this.isMatchRunning();
        SessionModel.connections.forEach(c => {
            try { c.send({ type: 'LOBBY_UPDATE', players: SessionModel.connectedPlayersList, matchInProgress, kicked: Array.from(SessionModel.kickedNames) }); } catch(e){}
        });
        this.updateLobbyUI();
    },

    /*
     * Spelläget skickas bara till dem som är med i matchen. En gäst som anslöt mitt i en
     * match väntar i lobbyn och ska inte få en match den inte är med i.
     */
    broadcastState() {
        SessionModel.connections.forEach(c => {
            if (!this.isConnectionInMatch(c)) return;
            try { c.send({ type: 'GAME_STATE_UPDATE', gameState: GameModel.state }); } catch(e){}
        });
        this.syncMatchStatus();
    },

    /* Värd: en match pågår (startad och inte avgjord). */
    isMatchRunning() {
        return SessionModel.isHost && GameController.isGameActive();
    },

    /* Värd: anslutningens spelare har en plats i den aktuella matchen eller tittar på den. */
    isConnectionInMatch(conn) {
        const player = SessionModel.findPlayerByConnection(conn);
        return !!player && (!!player.spectating || this.findSeat(player.name) !== -1);
    },

    /* ---------- Åskådare ---------- */

    /* Värd: ingen tittar längre (en ny match börjar eller alla går tillbaka till lobbyn). */
    clearSpectators() {
        SessionModel.connectedPlayersList.forEach(p => { delete p.spectating; });
    },

    /*
     * Värd: en gäst i lobbyn vill börja (on: true) eller sluta (on: false) titta på matchen.
     * Åskådaren får hela spelläget och sedan samma uppdateringar som spelarna, men kan
     * inte göra några drag: värden godtar bara drag från spelarnas egna platser.
     */
    handleSpectate(data, conn) {
        const entry = SessionModel.findPlayerByConnection(conn);
        if (!entry) return;
        if (!data.on) {
            if (!entry.spectating) return;
            delete entry.spectating;
            this.broadcastLobby();
            return;
        }
        if (!this.isMatchRunning() || this.findSeat(entry.name) !== -1) {
            try { conn.send({ type: 'SPECTATE_DENIED' }); } catch(e){}
            return;
        }
        entry.spectating = true;
        try {
            conn.send({
                type: 'SPECTATE_STATE',
                gameState: GameModel.state,
                gameMode: GameModel.gameMode,
                blitzTimeLimit: GameModel.blitzTimeLimit,
                blitzTimeRemaining: GameModel.blitzTimeRemaining
            });
        } catch(e){}
        this.broadcastLobby();
        this.broadcastSystemMessage('sys.spectating', { name: entry.name });
    },

    /* Gäst: be värden att få titta på matchen som pågår. */
    startSpectating() {
        const S = SessionModel;
        if (S.isHost || S.spectating || this.spectateTimer || !S.hostConnection) return;
        this.sendToHost({ type: 'SPECTATE', on: true });
        // En värd med en äldre version svarar inte.
        this.spectateTimer = setTimeout(() => {
            this.spectateTimer = null;
            SetupView.setStatus('status.spectateUnavailable');
        }, this.SPECTATE_TIMEOUT_MS);
    },

    /* Gäst: värden svarade. Visa matchen utan egen spelplan. */
    handleSpectateState(data) {
        const S = SessionModel;
        clearTimeout(this.spectateTimer);
        this.spectateTimer = null;
        if (S.isHost || !SetupView.isLobbyVisible() || this.isMeInState(data.gameState)) return;

        S.spectating = true;
        S.myPlayerId = -1;
        S.hasLeftGame = false;
        S.awaitingHost = false;
        SetupView.setStatus('');
        SetupView.hideModal();
        StatsView.hide();
        GameView.hideWinnerModal();
        GameView.showGameChat();

        GameModel.gameMode = data.gameMode;
        GameModel.blitzTimeLimit = data.blitzTimeLimit;
        GameModel.setState(data.gameState);
        // Dragen som redan har gjorts ska inte spelas upp som animationer.
        GameView.resetMoveTracking(GameModel.state);
        GameController.startBlitzTimerIfNeeded();
        if (typeof data.blitzTimeRemaining === 'number') GameModel.blitzTimeRemaining = data.blitzTimeRemaining;
        GameController.updateUI();
        GameView.showToast(I18n.t('lobby.matchInProgress'));
    },

    /* Gäst: sluta titta och gå tillbaka till lobbyn. */
    stopSpectating() {
        if (!SessionModel.spectating) return;
        this.sendToHost({ type: 'SPECTATE', on: false });
        this.returnToLobbyLocal(true);
    },

    /* Värd: säg till lobbyn när en match börjar eller tar slut, så att väntande gäster får veta. */
    syncMatchStatus() {
        const running = this.isMatchRunning();
        if (running === this.matchRunning) return;
        this.matchRunning = running;
        this.broadcastLobby();
    },

    /* Gäst: jag har en plats i spelläget (spelare matchas på namn, som vid GAME_START). */
    isMeInState(state) {
        const nick = SetupView.getNickname().toLowerCase();
        return !!state && Array.isArray(state.players) &&
            state.players.some(pl => pl && String(pl.name).toLowerCase() === nick);
    },

    broadcastStatsSync() {
        SessionModel.connections.forEach(c => {
            try { c.send({ type: 'SYNC_STATS', stats: StatsModel.roomStats, chronological: StatsModel.roomPlayersChronological }); } catch(e){}
        });
    },

    /* ---------- Starta onlinespel (värd) ---------- */

    startOnlineGameHost() {
        const S = SessionModel;
        if (!S.isHost || S.connectedPlayersList.length < 2) return;

        S.hasLeftGame = false;
        const settings = SetupView.getOnlineSettings();
        GameModel.gameMode = settings.mode;
        GameModel.blitzTimeLimit = settings.blitzTime;
        // Botarna körs hos värden, så nivån behöver inte skickas med till gästerna.
        GameModel.botLevel = settings.botLevel;

        let val = settings.stockSize;
        let stockSize = val === 'debug' ? 2 : parseInt(val);
        let numPlayers = S.connectedPlayersList.length;
        let deckMultiplier = numPlayers >= 5 ? 2 : 1;

        GameModel.resetForNewGame(numPlayers, deckMultiplier);

        // Värdens plats är dess plats i lobbylistan (efter en flytt av värdskapet är det inte alltid 0).
        S.myPlayerId = Math.max(0, S.connectedPlayersList.findIndex(p => p.isHost));
        GameModel.createOnlinePlayers(S.connectedPlayersList);

        // Rumsstatistiken ska ackumuleras mellan matcherna, så befintliga siffror behålls.
        S.connectedPlayersList.forEach(p => StatsModel.ensurePlayer(p.name));

        GameModel.dealStock(stockSize);

        for (let i = 0; i < GameModel.state.numPlayers; i++) GameModel.fillHand(i);

        SetupView.hideModal();
        StatsView.hide();
        GameView.showGameChat();
        GameView.setLeaveButtonVisible(true);

        GameController.startBlitzTimerIfNeeded();
        // Alla i lobbyn är med i matchen, så ingen behöver få veta att den har börjat.
        this.matchRunning = true;
        this.clearSpectators();

        S.connections.forEach(c => {
            try {
                c.send({
                    type: 'GAME_START',
                    gameState: GameModel.state,
                    gameMode: GameModel.gameMode,
                    blitzTimeLimit: GameModel.blitzTimeLimit
                });
            } catch(e){}
        });
        this.broadcastStatsSync();
        // Försvinner värden under matchen kan den leta upp matchen igen (se reopenRoom).
        StatsModel.saveHostRoom(S.currentRoomId, SetupView.getNickname(), true);
        GameController.updateUI();
        GameView.showToast(I18n.t('toast.gameStarting'));
    },

    /*
     * Värd: "Spela igen med samma spelare" direkt från vinnarrutan. Spelare som fortfarande
     * är frånkopplade tas bort först. Gästerna får GAME_START som vanligt och följer med.
     */
    startRematch() {
        const S = SessionModel;
        if (!S.isHost || S.gameType !== 'online') return;
        this.expireDisconnectedPlayers();
        if (S.connectedPlayersList.length < 2) {
            GameView.showToast(I18n.t('toast.rematchNeedPlayers'));
            return;
        }
        GameView.hideWinnerModal();
        this.broadcastSystemMessage('sys.rematch');
        this.startOnlineGameHost();
    },

    /* ---------- Ta emot ---------- */

    handleIncomingData(data, conn) {
        const S = SessionModel;
        if (!data || typeof data !== 'object') return;

        // All trafik räknas som livstecken.
        if (S.isHost) conn.missedBeats = 0;
        else this.hostMissedBeats = 0;

        if (data.type === 'PING') {
            try { conn.send({ type: 'PONG' }); } catch(e){}
        } else if (data.type === 'PONG') {
            // Bara ett livstecken.
        } else if (data.type === 'NAME_TAKEN') {
            this.failJoin('status.nameTaken', { name: String(data.name || '') });
            SetupView.showOnlineStep1();
        } else if (data.type === 'JOIN_ACCEPTED') {
            this.joinSucceeded();
            S.rejoinToken = data.rejoinToken || null;
            this.startHeartbeat();
            SetupView.setStatus('');
            SetupView.showGuestLobby(S.currentRoomId);
        } else if (data.type === 'REJOIN' && S.isHost) {
            this.handleRejoin(data, conn);
        } else if (data.type === 'REJOIN_ACCEPTED') {
            if (S.rejoining) this.handleRejoinAccepted(data);
        } else if (data.type === 'REJOIN_DENIED') {
            if (!S.rejoining) return;
            if (this.migration) {
                this.giveUpRejoin('status.migrationFailed');
            } else if (conn.peer === this.rejoinRoom) {
                this.giveUpRejoin(this.rejoinAsFollower ? 'status.hostLeftRoom' : 'status.seatGone');
            }
            // Annars svarade ett rum med samma kod som det matchen skulle ha flyttat till: försök igen.
        } else if (data.type === 'MIGRATE_REJOIN' && S.isHost) {
            this.handleMigrateRejoin(data, conn);
        } else if (data.type === 'MIGRATE_LOBBY') {
            if (S.rejoining) this.handleMigrateLobby(data);
        } else if (data.type === 'HOST_LEFT') {
            // Värden stänger rummet själv, så den kommande 'close'-händelsen ska inte hanteras igen.
            S.hostConnection = null;
            // Mitt i en match flyttar matchen direkt till en ny värd.
            if (data.migrate && this.HOST_MIGRATION_ENABLED && S.rejoinToken && !S.hasLeftGame && !S.rejoining) {
                if (!SetupView.isModalVisible() && !S.spectating) {
                    this.startRejoin(false, true);
                    return;
                }
                if (this.canFollowMigration()) {
                    this.startRejoin(true, true);
                    return;
                }
            }
            GameController.stopBlitzTimer();
            SetupView.setStatus('status.hostClosedRoom');
            if (!SetupView.isModalVisible()) {
                GameView.showToast(I18n.t('toast.hostLeft'));
            }
            setTimeout(() => SetupController.returnToMainMenu(), 1500);
        } else if (data.type === 'KICKED') {
            this.handleKicked();
        } else if (data.type === 'ROOM_FULL') {
            this.failJoin('status.roomFull');
            setTimeout(() => SetupController.returnToMainMenu(), 1500);
        } else if (data.type === 'JOIN_LOBBY' && S.isHost) {
            this.handleJoinLobby(data, conn);
        } else if (data.type === 'PLAYER_READY_STATUS' && S.isHost) {
            // Bara gästen själv kan ändra sin status: slå upp via anslutningen.
            let target = S.findPlayerByConnection(conn);
            if (target) {
                target.isReady = data.isReady;
                this.broadcastLobby();
            }
        } else if (data.type === 'SETTINGS_UPDATE') {
            this.lastHostSettings = { mode: data.gameMode, blitzTime: data.blitzTimeLimit, stockSize: data.stockSize, botLevel: data.botLevel };
            GameModel.gameMode = data.gameMode;
            GameModel.blitzTimeLimit = data.blitzTimeLimit;
            SetupView.renderGuestSettings(data.gameMode, data.blitzTimeLimit, data.stockSize, data.botLevel);
        } else if (data.type === 'LOBBY_UPDATE') {
            S.connectedPlayersList = data.players;
            S.connectedPlayersList.forEach(p => StatsModel.ensurePlayer(p.name));
            // Behövs om värdskapet flyttas hit (se becomeHostAfterMigration).
            S.kickedNames = new Set((Array.isArray(data.kicked) ? data.kicked : []).map(n => S.nameKey(n)));

            // Under ett pågående spel är myPlayerId spelplatsen (satt vid GAME_START) och får inte
            // skrivas över av lobby-id, annars styr man plötsligt en annan spelare.
            if (!GameController.isGameActive() && !S.spectating) {
                let myObj = S.findMe();
                if (myObj) {
                    S.myPlayerId = myObj.id;
                }
            }
            this.lastMatchInProgress = !!data.matchInProgress;
            SetupView.setMatchInProgressVisible(!!data.matchInProgress && !this.isMeInState(GameModel.state));
            this.updateLobbyUI();
        } else if (data.type === 'SYNC_STATS') {
            StatsModel.setSynced(data.stats, data.chronological);
        } else if (data.type === 'SYSTEM_MESSAGE') {
            // Nyckeln översätts till det egna språket; okända nycklar (nyare värd) visar värdens text.
            const time = data.time || ChatModel.getTimestamp();
            if (I18n.has(data.key)) {
                ChatController.appendSystemMessage(data.key, data.params || {}, time);
            } else if (typeof data.text === 'string') {
                ChatController.appendChatMessage('System', data.text, true, '#38bdf8', time);
            }
        } else if (data.type === 'PLAYER_LEFT_GAME' && S.isHost) {
            // En gäst klickade "Lämna": ta bort den direkt i stället för att vänta på att anslutningen stängs.
            let leaver = S.findPlayerByConnection(conn);
            if (leaver) this.removePlayerFromGame(leaver.name);
        } else if (data.type === 'SPECTATE' && S.isHost) {
            this.handleSpectate(data, conn);
        } else if (data.type === 'SPECTATE_STATE') {
            this.handleSpectateState(data);
        } else if (data.type === 'SPECTATE_DENIED') {
            clearTimeout(this.spectateTimer);
            this.spectateTimer = null;
        } else if (data.type === 'RETURN_TO_LOBBY') {
            this.returnToLobbyLocal();
        } else if (data.type === 'GAME_START') {
            this.handleGameStart(data);
        } else if (data.type === 'GAME_STATE_UPDATE') {
            // En värd med en äldre version skickar spelläget till alla, även till den som väntar i lobbyn.
            if (!S.spectating && !this.isMeInState(data.gameState)) return;
            const prev = GameModel.state;
            const turnChanged = prev.turnIndex !== data.gameState.turnIndex || prev.currentRound !== data.gameState.currentRound;
            S.awaitingHost = false;
            GameModel.setState(data.gameState);
            if (GameModel.state.gameOver) {
                GameController.stopBlitzTimer();
                GameController.showWinnerModal();
            } else if (turnChanged || !GameController.blitzTimerInterval) {
                // Blitz-klockan startas bara om när turen byts, precis som hos värden.
                GameController.startBlitzTimerIfNeeded();
            }
            GameController.updateUI();
        } else if (data.type === 'ACTION_REJECTED') {
            this.handleActionRejected(data);
        } else if (data.type === 'ACTION_PLAY_CENTER' && S.isHost) {
            this.handleGuestAction(conn, data, () =>
                GameController.executePlayCard(data.playerId, data.source, data.index, data.centerIndex));
        } else if (data.type === 'ACTION_DISCARD' && S.isHost) {
            this.handleGuestAction(conn, data, () =>
                GameController.executeDiscard(data.playerId, data.handIndex, data.discardIndex));
        } else if (data.type === 'CHAT_MESSAGE') {
            if (S.isHost) {
                // Bara spelare i rummet får skriva, mutade spelares meddelanden skickas inte vidare,
                // och avsändaren är alltid spelaren som anslutningen hör till.
                const sender = S.findPlayerByConnection(conn);
                if (!sender || sender.muted) return;
                data.sender = sender.name;
                data.color = sender.color || data.color;
            }
            ChatController.appendChatMessage(data.sender, data.text, false, data.color, data.time || ChatModel.getTimestamp());
            if (S.isHost) {
                S.connections.forEach(c => {
                    if (c !== conn) {
                        try { c.send(data); } catch(e){}
                    }
                });
            }
        }
    },

    /*
     * Värd: kör en gästs drag. Gästen får alltid svar: antingen det nya spelläget
     * (till alla) eller ACTION_REJECTED med orsak och aktuellt läge (bara till gästen).
     */
    handleGuestAction(conn, data, execute) {
        const S = SessionModel;
        if (GameModel.state.gameOver) return;

        // Gästen får bara flytta sina egna kort, och bara på sin egen tur.
        const sender = S.findPlayerByConnection(conn);
        const seat = sender ? this.findSeat(sender.name) : -1;
        if (seat === -1 || seat !== data.playerId || GameModel.state.turnIndex !== seat) {
            this.rejectAction(conn, 'game.notYourTurn');
            return;
        }
        if (!execute()) {
            this.rejectAction(conn, 'game.invalidMove');
            return;
        }
        this.broadcastState();
        GameController.updateUI();
    },

    /* reasonKey översätts hos gästen; reason (värdens språk) är för gäster med en äldre version. */
    rejectAction(conn, reasonKey) {
        try { conn.send({ type: 'ACTION_REJECTED', reasonKey: reasonKey, reason: I18n.t(reasonKey), gameState: GameModel.state }); } catch(e){}
    },

    /* Gäst: värden avvisade draget. Visa orsaken och använd värdens spelläge. */
    handleActionRejected(data) {
        SessionModel.awaitingHost = false;
        AnimationView.skipOwnFlight = false;
        if (data.gameState) GameModel.setState(data.gameState);
        GameController.updateUI();
        const reason = I18n.has(data.reasonKey) ? I18n.t(data.reasonKey) : (data.reason || I18n.t('game.invalidMove'));
        GameController.rejectMove(reason);
        GameView.showToast(reason);
    },

    handleJoinLobby(data, conn) {
        const S = SessionModel;

        // Samma anslutning har redan gått med.
        if (S.findPlayerByConnection(conn)) return;

        let lowerName = String(data.name || '').trim().toLowerCase();
        let nameExists = S.connectedPlayersList.some(p => p.name.trim().toLowerCase() === lowerName);

        if (S.kickedNames.has(S.nameKey(data.name))) {
            this.rejectKicked(conn);
            return;
        }

        if (!lowerName || nameExists) {
            conn.send({ type: 'NAME_TAKEN', name: data.name });
            setTimeout(() => { try { conn.close(); } catch(e){} }, 200);
            return;
        }

        if (S.connectedPlayersList.length >= Config.MAX_PLAYERS) {
            conn.send({ type: 'ROOM_FULL' });
            setTimeout(() => { try { conn.close(); } catch(e){} }, 200);
            return;
        }

        if (!S.connections.includes(conn)) {
            S.connections.push(conn);
        }
        let newId = S.nextLobbyId();
        let assignedColor = S.nextFreeColor(newId);
        S.connectedPlayersList.push({
            id: newId,
            name: data.name,
            isHost: false,
            isReady: false,
            peerId: data.peerId,
            connectionId: conn.connectionId,
            color: assignedColor
        });
        if (S.mutedNames.has(S.nameKey(data.name))) S.connectedPlayersList[S.connectedPlayersList.length - 1].muted = true;

        // Nyckeln skickas bara till gästen själv och används för att ta tillbaka platsen.
        const token = S.generateToken();
        S.guestTokens[data.name] = token;

        StatsModel.ensurePlayer(data.name);

        conn.send({ type: 'JOIN_ACCEPTED', rejoinToken: token });

        const settings = SetupView.getOnlineSettings();
        conn.send({
            type: 'SETTINGS_UPDATE',
            gameMode: settings.mode,
            blitzTimeLimit: settings.blitzTime,
            stockSize: settings.stockSize,
            botLevel: settings.botLevel
        });

        this.broadcastLobby();
        this.broadcastStatsSync();
        this.broadcastSystemMessage(this.isMatchRunning() ? 'sys.joinedWaiting' : 'sys.joined', { name: data.name });
    },

    handleGameStart(data) {
        const S = SessionModel;
        S.hasLeftGame = false;
        S.awaitingHost = false;
        S.spectating = false;
        SetupView.setMatchInProgressVisible(false);
        SetupView.hideModal();
        GameView.hideWinnerModal();
        StatsView.hide();
        GameView.showGameChat();
        GameView.setLeaveButtonVisible(true);
        GameModel.gameMode = data.gameMode;
        GameModel.blitzTimeLimit = data.blitzTimeLimit;
        GameModel.setState(data.gameState);

        let currentNick = SetupView.getNickname();
        let matchingPl = GameModel.state.players.findIndex(pl => pl.name.toLowerCase() === currentNick.toLowerCase());
        if (matchingPl !== -1) {
            S.myPlayerId = matchingPl;
        }
        this.saveMySeat();

        GameController.startBlitzTimerIfNeeded();
        GameController.updateUI();
        GameView.showToast(I18n.t('toast.gameStarted'));
    }
};
