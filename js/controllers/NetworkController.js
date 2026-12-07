/*
 * CONTROLLER – Online multiplayer via PeerJS: skapa/ansluta rum, lobby,
 * meddelanden mellan värd och gäster samt start av onlinespel.
 */
const NetworkController = {

    /* ---------- Rum ---------- */

    /* VÄRDEN: Skapar rum med standard PeerJS (direkt P2P) */
    createOnlineRoom() {
        const S = SessionModel;
        let nick = SetupView.getNickname() || 'Spelare 1';
        SetupView.setStatus("Skapar online-rum...");

        let shortRoomId = S.generateRoomCode();

        try {
            if (S.peer && !S.peer.destroyed) S.peer.destroy();

            S.peer = new Peer(shortRoomId);

            S.peer.on('open', (id) => {
                S.isHost = true;
                S.myPlayerId = 0;
                S.currentRoomId = id;
                S.connectedPlayersList = [{ id: 0, name: nick, isHost: true, isReady: true, peerId: id, color: Config.PLAYER_COLORS[0] }];

                StatsModel.initOnlinePlayers([nick]);

                SetupView.showHostLobby(id);

                this.updateLobbyUI();
                ChatController.appendChatMessage("System", `${nick} har skapat rummet.`, true, '#38bdf8', ChatModel.getTimestamp());
                SetupView.setStatus("");
            });

            S.peer.on('connection', (conn) => {
                // Registrera lyssnaren DIREKT på anslutningsobjektet för att inte missa paket
                conn.on('data', (data) => this.handleIncomingData(data, conn));

                conn.on('close', () => this.handleGuestDisconnected(conn));
            });

            S.peer.on('error', (err) => {
                if (err.type === 'unavailable-id') {
                    this.createOnlineRoom();
                } else {
                    SetupView.setStatus("Fel vid skapande av rum: " + err.type);
                }
            });
        } catch (e) {
            SetupView.setStatus("Fel vid skapande av rum.");
        }
    },

    handleGuestDisconnected(conn) {
        const S = SessionModel;
        let leftPlayer = S.connectedPlayersList.find(p => p.peerId === conn.peer);
        S.connections = S.connections.filter(c => c !== conn);
        S.connectedPlayersList = S.connectedPlayersList.filter(p => p.peerId !== conn.peer);

        if (leftPlayer) {
            this.broadcastLobby();
            const gameState = GameModel.state;
            if (gameState.players && gameState.players.length > 0 && !gameState.gameOver) {
                let targetPl = gameState.players.find(pl => pl.name === leftPlayer.name);
                if (targetPl && !targetPl.isLeft) {
                    let targetIdx = gameState.players.indexOf(targetPl);
                    GameController.handlePlayerLeft(leftPlayer.name, targetIdx);
                    S.connections.forEach(c => c.send({
                        type: 'PLAYER_LEFT_GAME',
                        playerName: leftPlayer.name,
                        playerId: targetIdx
                    }));
                }
            } else {
                this.broadcastSystemMessage(`${leftPlayer.name} har lämnat lobbyn.`);
            }
        }
    },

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

        SetupView.setStatus("Ansluter...");

        if (S.hostConnection) {
            try { S.hostConnection.close(); } catch(e){}
            S.hostConnection = null;
        }

        try {
            if (!S.peer || S.peer.destroyed) {
                S.peer = new Peer();
            }

            let executeConnect = () => {
                // Ren anslutning precis som tidigare versioner
                let conn = S.peer.connect(roomId);
                S.isHost = false;
                S.isMyReadyStatus = false;
                S.hostConnection = conn;
                S.currentRoomId = roomId;

                // Registrera datalyssnaren omedelbart
                conn.on('data', (data) => this.handleIncomingData(data, conn));

                conn.on('open', () => {
                    S.connections = [conn];
                    conn.send({ type: 'JOIN_LOBBY', name: nick, peerId: S.peer.id });
                });

                conn.on('error', (err) => {
                    SetupView.setStatus("Kunde inte ansluta till rummet.");
                });

                conn.on('close', () => {
                    if (!S.hasLeftGame && SetupView.isLobbyVisible()) {
                        SetupView.setStatus("Värden (host) har lämnat rummet.");
                        setTimeout(() => SetupController.showMainMenu(), 1500);
                    }
                });
            };

            if (S.peer.id) {
                executeConnect();
            } else {
                S.peer.on('open', () => executeConnect());
            }
        } catch (e) {
            SetupView.setStatus("Kunde inte ansluta till rummet.");
        }
    },

    disconnect() {
        const S = SessionModel;
        if (S.hostConnection) {
            try { S.hostConnection.close(); } catch(e){}
            S.hostConnection = null;
        }

        if (S.peer) {
            try { S.peer.destroy(); } catch(e){}
            S.peer = null;
        }
        S.connections = [];
        S.connectedPlayersList = [];
        S.currentRoomId = '';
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

        this.sendToHost({ type: 'PLAYER_READY_STATUS', peerId: SessionModel.peer.id, isReady: true });
    },

    copyRoomCode() {
        let code = SetupView.selectRoomCode();
        navigator.clipboard.writeText(code);
        SetupView.flashNotice('copy-code-notice');
    },

    copyRoomLink() {
        let roomCode = SetupView.getRoomCode();
        let fullUrl = window.location.origin + window.location.pathname + '?room=' + roomCode;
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
            SessionModel.connections.forEach(c => c.send({ type: 'RETURN_TO_LOBBY' }));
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

        StatsModel.initOnlinePlayers(S.connectedPlayersList.map(p => p.name));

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
            SetupView.setStatus(`Namnet "${data.name}" är upptaget. Ändra namn och försök igen.`);
            SetupView.showOnlineStep1();
        } else if (data.type === 'JOIN_ACCEPTED') {
            SetupView.setStatus("");
            SetupView.showGuestLobby(S.currentRoomId);
        } else if (data.type === 'HOST_LEFT') {
            SetupView.setStatus("Värden (host) har stängt rummet.");
            setTimeout(() => SetupController.showMainMenu(), 1500);
        } else if (data.type === 'ROOM_FULL') {
            SetupView.setStatus("Rummet är fullt (max 8 spelare)!");
            setTimeout(() => SetupController.showMainMenu(), 1500);
        } else if (data.type === 'JOIN_LOBBY' && S.isHost) {
            this.handleJoinLobby(data, conn);
        } else if (data.type === 'PLAYER_READY_STATUS' && S.isHost) {
            let target = S.connectedPlayersList.find(p => p.peerId === data.peerId);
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

            let currentNick = SetupView.getNickname() || 'Spelare';
            let myObj = S.connectedPlayersList.find(p => p.name.toLowerCase() === currentNick.toLowerCase() && p.peerId === S.peer.id);
            if (!myObj) {
                myObj = S.connectedPlayersList.find(p => p.peerId === S.peer.id);
            }
            if (myObj) {
                S.myPlayerId = myObj.id;
            }
            this.updateLobbyUI();
        } else if (data.type === 'SYNC_STATS') {
            StatsModel.setSynced(data.stats, data.chronological);
        } else if (data.type === 'SYSTEM_MESSAGE') {
            ChatController.appendChatMessage("System", data.text, true, '#38bdf8', data.time || ChatModel.getTimestamp());
        } else if (data.type === 'PLAYER_LEFT_GAME') {
            if (!S.isHost) {
                GameController.handlePlayerLeft(data.playerName, data.playerId);
            }
        } else if (data.type === 'RETURN_TO_LOBBY') {
            this.returnToLobbyLocal();
        } else if (data.type === 'GAME_START') {
            this.handleGameStart(data);
        } else if (data.type === 'GAME_STATE_UPDATE') {
            GameModel.setState(data.gameState);
            if (GameModel.state.gameOver) {
                GameController.showWinnerModal();
            } else {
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
        let newId = S.connectedPlayersList.length;
        let assignedColor = Config.PLAYER_COLORS[newId % Config.PLAYER_COLORS.length];
        S.connectedPlayersList.push({ id: newId, name: data.name, isHost: false, isReady: false, peerId: data.peerId, color: assignedColor });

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
