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
 */
const NetworkController = {
    // Hur länge en gäst väntar på svar från värden innan försöket avbryts.
    JOIN_TIMEOUT_MS: 20000,
    // Väntetid innan värden försöker återansluta till PeerJS-servern.
    RECONNECT_DELAY_MS: 3000,
    // Hur länge värden håller platsen åt en gäst som tappat anslutningen mitt i ett spel.
    REJOIN_GRACE_MS: 60000,
    // Gästen försöker återansluta så här ofta och så många gånger (totalt kortare än värdens väntetid).
    REJOIN_RETRY_MS: 4000,
    REJOIN_ATTEMPTS: 13,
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
                S.connectedPlayersList = [{ id: 0, name: nick, isHost: true, isReady: true, peerId: id, color: Config.PLAYER_COLORS[0] }];

                if (reopen) StatsModel.restoreHostRoomStats(reopen, nick);
                else StatsModel.initOnlinePlayers([nick]);
                // Det här är nu värdens förra rum (som kan öppnas igen senare).
                StatsModel.saveHostRoom(id);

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
            if (SessionModel.peer !== peer || !SessionModel.pendingJoin) return;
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

        GameController.stopBlitzTimer();
        SetupView.setStatus('status.hostLeftRoom');
        if (!SetupView.isModalVisible()) {
            GameView.showToast(I18n.t('toast.hostConnLost'));
        }
        setTimeout(() => SetupController.returnToMainMenu(), 1500);
    },

    /* ---------- Återanslutning (gäst) ---------- */

    startRejoin() {
        const S = SessionModel;
        if (S.rejoining) return;
        S.rejoining = true;
        S.awaitingHost = false;
        this.rejoinAttemptsLeft = this.REJOIN_ATTEMPTS;
        GameController.stopBlitzTimer();
        GameView.setConnectionNotice(I18n.t('notice.reconnecting'));
        GameController.updateUI();
        this.attemptRejoin();
    },

    attemptRejoin() {
        const S = SessionModel;
        clearTimeout(this.rejoinTimer);
        this.rejoinTimer = null;
        if (!S.rejoining) return;

        if (this.rejoinAttemptsLeft <= 0) {
            this.giveUpRejoin('status.rejoinFailed');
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
        try {
            // En peer som inte ens hann öppnas vid förra försöket ersätts med en ny.
            const stuck = !firstAttempt && S.peer && !S.peer.open;
            const peer = this.ensureGuestPeer(stuck);
            const go = () => {
                if (!S.rejoining || S.peer !== peer || attemptId !== this.rejoinAttemptId) return;
                this.openHostConnection(peer, S.currentRoomId, () => ({ type: 'REJOIN', token: S.rejoinToken, peerId: peer.id }));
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
        this.finishRejoin();
        this.joinSucceeded();
        S.isHost = false;
        S.myPlayerId = data.seat;
        S.awaitingHost = false;
        S.hasLeftGame = false;
        S.isMyReadyStatus = false;
        this.startHeartbeat();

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
        GameView.showToast(I18n.t('toast.rejoined'));
    },

    saveMySeat() {
        const S = SessionModel;
        if (!S.rejoinToken) return;
        S.saveSeat({ room: S.currentRoomId, name: SetupView.getNickname(), token: S.rejoinToken });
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
            Object.keys(this.awayTimers).forEach(name => this.expireAwayPlayer(name));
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
            try { c.send({ type: 'LOBBY_UPDATE', players: SessionModel.connectedPlayersList, matchInProgress }); } catch(e){}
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
        Object.keys(this.awayTimers).forEach(name => this.expireAwayPlayer(name));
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
            if (S.rejoining) this.giveUpRejoin('status.seatGone');
        } else if (data.type === 'HOST_LEFT') {
            // Värden stänger rummet själv, så den kommande 'close'-händelsen ska inte hanteras igen.
            S.hostConnection = null;
            GameController.stopBlitzTimer();
            SetupView.setStatus('status.hostClosedRoom');
            if (!SetupView.isModalVisible()) {
                GameView.showToast(I18n.t('toast.hostLeft'));
            }
            setTimeout(() => SetupController.returnToMainMenu(), 1500);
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
            GameModel.gameMode = data.gameMode;
            GameModel.blitzTimeLimit = data.blitzTimeLimit;
            SetupView.renderGuestSettings(data.gameMode, data.blitzTimeLimit, data.stockSize, data.botLevel);
        } else if (data.type === 'LOBBY_UPDATE') {
            S.connectedPlayersList = data.players;
            S.connectedPlayersList.forEach(p => StatsModel.ensurePlayer(p.name));

            // Under ett pågående spel är myPlayerId spelplatsen (satt vid GAME_START) och får inte
            // skrivas över av lobby-id, annars styr man plötsligt en annan spelare.
            if (!GameController.isGameActive() && !S.spectating) {
                let myObj = S.findMe();
                if (myObj) {
                    S.myPlayerId = myObj.id;
                }
            }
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
