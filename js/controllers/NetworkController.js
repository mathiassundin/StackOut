/*
 * CONTROLLER – Online multiplayer via PeerJS: skapa/ansluta rum, lobby,
 * meddelanden mellan värd och gäster samt start av onlinespel.
 *
 * Värden (host) fungerar som server: all spellogik körs hos värden och
 * gästerna får det aktuella spelläget skickat till sig.
 */
const NetworkController = {
    // Hur länge en gäst väntar på svar från värden innan försöket avbryts.
    JOIN_TIMEOUT_MS: 20000,
    // Väntetid innan värden försöker återansluta till PeerJS-servern.
    RECONNECT_DELAY_MS: 3000,

    // PeerJS-fel som betyder att kontakten med signalservern (PeerJS-servern) har tappats.
    SERVER_ERROR_TYPES: ['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'],

    joinTimeout: null,
    reconnectTimer: null,

    /* ---------- Rum (värd) ---------- */

    /* VÄRDEN: Skapar rum med standard PeerJS (direkt P2P) */
    createOnlineRoom() {
        const S = SessionModel;
        let nick = SetupView.getNickname() || 'Spelare 1';
        SetupView.setStatus("Skapar online-rum...");

        let shortRoomId = S.generateRoomCode();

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
                    SetupView.setStatus("");
                    return;
                }
                roomOpened = true;

                S.isHost = true;
                S.myPlayerId = 0;
                S.myPeerId = id;
                S.currentRoomId = id;
                S.connectedPlayersList = [{ id: 0, name: nick, isHost: true, isReady: true, peerId: id, color: Config.PLAYER_COLORS[0] }];

                StatsModel.initOnlinePlayers([nick]);

                SetupView.showHostLobby(id);

                this.updateLobbyUI();
                ChatController.appendChatMessage("System", `${nick} har skapat rummet.`, true, '#38bdf8', ChatModel.getTimestamp());
                SetupView.setStatus("");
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
                    if (err.type === 'unavailable-id') {
                        this.createOnlineRoom();
                    } else {
                        SetupView.setStatus("Fel vid skapande av rum: " + err.type);
                    }
                    return;
                }

                // Rummet finns redan. 'unavailable-id' här betyder att servern ännu inte har släppt
                // vår gamla anslutning; då försöker vi igen i stället för att skapa ett nytt rum.
                if (err.type === 'unavailable-id' || this.SERVER_ERROR_TYPES.includes(err.type)) {
                    SetupView.setStatus("Tappade kontakten med servern – återansluter...");
                    this.scheduleReconnect(peer);
                }
            });
        } catch (e) {
            SetupView.setStatus("Fel vid skapande av rum.");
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

    handleGuestDisconnected(conn) {
        const S = SessionModel;
        // Spelaren identifieras via anslutningen (inte peer-id): samma gäst kan ha haft flera
        // anslutningar, t.ex. efter "namnet är upptaget", och då ska bara rätt spelare tas bort.
        let leftPlayer = S.findPlayerByConnection(conn);
        S.connections = S.connections.filter(c => c !== conn);
        S.connectedPlayersList = S.connectedPlayersList.filter(p => p !== leftPlayer);

        if (leftPlayer) {
            this.broadcastLobby();
            if (!this.removePlayerFromGame(leftPlayer.name)) {
                this.broadcastSystemMessage(`${leftPlayer.name} har lämnat lobbyn.`);
            }
        }
    },

    /* ---------- Rum (gäst) ---------- */

    /* GÄSTEN: Ansluter rent med peer.connect(roomId) */
    connectToRoom() {
        const S = SessionModel;
        let roomId = SetupView.getRoomIdInput();
        let nick = SetupView.getNickname();

        if (!roomId || roomId.length !== 5) {
            SetupView.setStatus("Ange en giltig rumskod på 5 tecken!");
            return;
        }
        if (!nick) {
            SetupView.setStatus("Ange ditt spelarnamn först!");
            return;
        }

        // Ett försök pågår redan (t.ex. dubbelklick). Ett andra försök skulle stänga det första
        // och kunde göra att värden kastade ut gästen.
        if (S.pendingJoin) return;

        SetupView.setStatus("Ansluter...");

        if (S.hostConnection) {
            const oldConn = S.hostConnection;
            S.hostConnection = null;
            try { oldConn.close(); } catch(e){}
        }

        try {
            // En peer som har tappat kontakten med servern kan inte skapa nya anslutningar.
            if (!S.peer || S.peer.destroyed || S.peer.disconnected) {
                if (S.peer && !S.peer.destroyed) {
                    try { S.peer.destroy(); } catch(e){}
                }
                S.peer = new Peer();
                this.attachGuestPeerHandlers(S.peer);
            }
            const peer = S.peer;

            S.pendingJoin = true;
            clearTimeout(this.joinTimeout);
            this.joinTimeout = setTimeout(() => {
                if (S.pendingJoin) {
                    this.failJoin("Fick inget svar från värden. Kontrollera rumskoden och försök igen.");
                }
            }, this.JOIN_TIMEOUT_MS);

            let executeConnect = () => {
                if (S.peer !== peer || !S.pendingJoin) return;

                // reliable: true ger en ordnad datakanal. Standard i PeerJS är oordnad, och då kan
                // ett äldre spelläge komma fram efter ett nyare så att spelet verkar hänga sig.
                let conn = peer.connect(roomId, { reliable: true });
                if (!conn) {
                    this.failJoin("Kunde inte ansluta till rummet.");
                    return;
                }
                S.isHost = false;
                S.isMyReadyStatus = false;
                S.hostConnection = conn;
                S.currentRoomId = roomId;
                S.myPeerId = peer.id;

                // Registrera datalyssnaren omedelbart. Data från en gammal anslutning ignoreras.
                conn.on('data', (data) => {
                    if (conn === S.hostConnection) this.handleIncomingData(data, conn);
                });

                conn.on('open', () => {
                    if (conn !== S.hostConnection) return;
                    S.connections = [conn];
                    conn.send({ type: 'JOIN_LOBBY', name: nick, peerId: S.myPeerId });
                });

                conn.on('error', (err) => {
                    if (conn !== S.hostConnection) return;
                    if (S.pendingJoin) {
                        this.failJoin("Kunde inte ansluta till rummet.");
                    } else {
                        SetupView.setStatus("Kunde inte ansluta till rummet.");
                    }
                });

                conn.on('close', () => {
                    if (conn !== S.hostConnection) return;
                    this.handleHostConnectionLost();
                });
            };

            if (peer.open) {
                executeConnect();
            } else {
                peer.once('open', () => executeConnect());
            }
        } catch (e) {
            this.failJoin("Kunde inte ansluta till rummet.");
        }
    },

    attachGuestPeerHandlers(peer) {
        // Fel som "rummet finns inte" skickas av PeerJS på Peer-objektet, inte på anslutningen.
        peer.on('error', (err) => {
            if (SessionModel.peer !== peer || !SessionModel.pendingJoin) return;
            let msg;
            if (err.type === 'peer-unavailable') {
                msg = "Rummet hittades inte. Kontrollera rumskoden och att värden fortfarande har rummet öppet.";
            } else if (this.SERVER_ERROR_TYPES.includes(err.type)) {
                msg = "Ingen kontakt med anslutningsservern. Kontrollera nätverket och försök igen.";
            } else {
                msg = "Kunde inte ansluta till rummet: " + err.type;
            }
            this.failJoin(msg);
        });
    },

    /* Gäst: avbryt ett anslutningsförsök så att man kan försöka igen. */
    failJoin(message) {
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
        SetupView.setStatus(message);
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
            this.failJoin("Kunde inte ansluta till rummet.");
            return;
        }
        S.hostConnection = null;
        if (S.hasLeftGame) return;

        GameController.stopBlitzTimer();
        SetupView.setStatus("Värden (host) har lämnat rummet.");
        if (!SetupView.isModalVisible()) {
            GameView.showToast("Anslutningen till värden bröts.");
        }
        setTimeout(() => SetupController.returnToMainMenu(), 1500);
    },

    disconnect() {
        const S = SessionModel;
        S.pendingJoin = false;
        clearTimeout(this.joinTimeout);
        this.joinTimeout = null;
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;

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
                        stockSize: settings.stockSize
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

        SetupView.renderPlayerList(S.connectedPlayersList);
        SetupView.setPlayerCountTitle(S.connectedPlayersList.length);

        if (S.isHost) {
            let count = S.connectedPlayersList.length;
            let canStart = count >= 2 && allReady;
            let text;
            if (count < 2) {
                text = `Väntar på fler spelare (${count}/8)...`;
            } else if (!allReady) {
                text = `Väntar på att alla ska trycka REDO... ⏳`;
            } else {
                text = `Starta Spel (${count} spelare) 🚀`;
            }
            SetupView.setStartButton(!canStart, text);
        }
    },

    returnToLobbyLocal() {
        GameController.stopBlitzTimer();
        SessionModel.hasLeftGame = false;
        StatsView.hide();

        if (!SessionModel.isHost) {
            SessionModel.isMyReadyStatus = false;
            SetupView.resetReadyButton();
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
            SessionModel.resetGuestsReady();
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

    broadcastSystemMessage(text) {
        const time = ChatModel.getTimestamp();
        ChatController.appendChatMessage("System", text, true, '#38bdf8', time);
        SessionModel.connections.forEach(c => {
            try { c.send({ type: 'SYSTEM_MESSAGE', text: text, time: time }); } catch(e){}
        });
    },

    broadcastLobby() {
        SessionModel.connections.forEach(c => {
            try { c.send({ type: 'LOBBY_UPDATE', players: SessionModel.connectedPlayersList }); } catch(e){}
        });
        this.updateLobbyUI();
    },

    broadcastState() {
        SessionModel.connections.forEach(c => {
            try { c.send({ type: 'GAME_STATE_UPDATE', gameState: GameModel.state }); } catch(e){}
        });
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

        let val = settings.stockSize;
        let stockSize = val === 'debug' ? 2 : parseInt(val);
        let numPlayers = S.connectedPlayersList.length;
        let deckMultiplier = numPlayers >= 5 ? 2 : 1;

        GameModel.resetForNewGame(numPlayers, deckMultiplier);
        GameModel.latestMoveInfo = null;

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
        GameView.showToast("Spelet startar!");
    },

    /* ---------- Ta emot ---------- */

    handleIncomingData(data, conn) {
        const S = SessionModel;

        if (data.type === 'NAME_TAKEN') {
            this.failJoin(`Namnet "${data.name}" är upptaget. Ändra namn och försök igen.`);
            SetupView.showOnlineStep1();
        } else if (data.type === 'JOIN_ACCEPTED') {
            this.joinSucceeded();
            SetupView.setStatus("");
            SetupView.showGuestLobby(S.currentRoomId);
        } else if (data.type === 'HOST_LEFT') {
            // Värden stänger rummet själv, så den kommande 'close'-händelsen ska inte hanteras igen.
            S.hostConnection = null;
            GameController.stopBlitzTimer();
            SetupView.setStatus("Värden (host) har stängt rummet.");
            if (!SetupView.isModalVisible()) {
                GameView.showToast("Värden har lämnat spelet.");
            }
            setTimeout(() => SetupController.returnToMainMenu(), 1500);
        } else if (data.type === 'ROOM_FULL') {
            this.failJoin("Rummet är fullt (max 8 spelare)!");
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
            SetupView.renderGuestSettings(data.gameMode, data.blitzTimeLimit, data.stockSize);
        } else if (data.type === 'LOBBY_UPDATE') {
            S.connectedPlayersList = data.players;
            S.connectedPlayersList.forEach(p => StatsModel.ensurePlayer(p.name));

            // Under ett pågående spel är myPlayerId spelplatsen (satt vid GAME_START) och får inte
            // skrivas över av lobby-id, annars styr man plötsligt en annan spelare.
            if (!GameController.isGameActive()) {
                let myObj = S.findMe();
                if (myObj) {
                    S.myPlayerId = myObj.id;
                }
            }
            this.updateLobbyUI();
        } else if (data.type === 'SYNC_STATS') {
            StatsModel.setSynced(data.stats, data.chronological);
        } else if (data.type === 'SYSTEM_MESSAGE') {
            ChatController.appendChatMessage("System", data.text, true, '#38bdf8', data.time || ChatModel.getTimestamp());
        } else if (data.type === 'PLAYER_LEFT_GAME' && S.isHost) {
            // En gäst klickade "Lämna": ta bort den direkt i stället för att vänta på att anslutningen stängs.
            let leaver = S.findPlayerByConnection(conn);
            if (leaver) this.removePlayerFromGame(leaver.name);
        } else if (data.type === 'RETURN_TO_LOBBY') {
            this.returnToLobbyLocal();
        } else if (data.type === 'GAME_START') {
            this.handleGameStart(data);
        } else if (data.type === 'GAME_STATE_UPDATE') {
            const prev = GameModel.state;
            const turnChanged = prev.turnIndex !== data.gameState.turnIndex || prev.currentRound !== data.gameState.currentRound;
            GameModel.setState(data.gameState);
            if (GameModel.state.gameOver) {
                GameController.showWinnerModal();
            } else if (turnChanged || !GameController.blitzTimerInterval) {
                // Blitz-klockan startas bara om när turen byts, precis som hos värden.
                GameController.startBlitzTimerIfNeeded();
            }
            GameController.updateUI();
        } else if (data.type === 'ACTION_PLAY_CENTER' && S.isHost) {
            if (GameModel.state.turnIndex === data.playerId && !GameModel.state.gameOver) {
                GameController.executePlayCard(data.playerId, data.source, data.index, data.centerIndex);
                this.broadcastState();
                GameController.updateUI();
            }
        } else if (data.type === 'ACTION_DISCARD' && S.isHost) {
            if (GameModel.state.turnIndex === data.playerId && !GameModel.state.gameOver) {
                GameController.executeDiscard(data.playerId, data.handIndex, data.discardIndex);
                this.broadcastState();
                GameController.updateUI();
            }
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

    handleJoinLobby(data, conn) {
        const S = SessionModel;

        // Samma anslutning har redan gått med.
        if (S.findPlayerByConnection(conn)) return;

        let lowerName = data.name.trim().toLowerCase();
        let nameExists = S.connectedPlayersList.some(p => p.name.trim().toLowerCase() === lowerName);

        if (nameExists) {
            conn.send({ type: 'NAME_TAKEN', name: data.name });
            setTimeout(() => { try { conn.close(); } catch(e){} }, 200);
            return;
        }

        if (S.connectedPlayersList.length >= 8) {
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

        StatsModel.ensurePlayer(data.name);

        conn.send({ type: 'JOIN_ACCEPTED' });

        const settings = SetupView.getOnlineSettings();
        conn.send({
            type: 'SETTINGS_UPDATE',
            gameMode: settings.mode,
            blitzTimeLimit: settings.blitzTime,
            stockSize: settings.stockSize
        });

        this.broadcastLobby();
        this.broadcastStatsSync();
        this.broadcastSystemMessage(`${data.name} har gått med i lobbyn.`);
    },

    handleGameStart(data) {
        SessionModel.hasLeftGame = false;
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
            SessionModel.myPlayerId = matchingPl;
        }

        GameController.startBlitzTimerIfNeeded();
        GameController.updateUI();
        GameView.showToast("Spelet har startat!");
    }
};
