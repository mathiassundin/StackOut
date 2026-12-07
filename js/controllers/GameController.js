/*
 * CONTROLLER – Spelflödet: start av single player, val och utspel av kort,
 * turordning, botar, blitz-timer, spelslut och spelare som lämnar.
 */
const GameController = {
    blitzTimerInterval: null,

    /* ---------- Rendering ---------- */

    updateUI() {
        GameView.render({
            state: GameModel.state,
            myPlayerId: SessionModel.myPlayerId,
            gameType: SessionModel.gameType,
            hasLeftGame: SessionModel.hasLeftGame,
            gameMode: GameModel.gameMode,
            blitzTimeRemaining: GameModel.blitzTimeRemaining,
            latestMoveInfo: GameModel.latestMoveInfo
        });
        GameModel.latestMoveInfo = null;
    },

    /* Ett spel pågår: det finns spelare, ingen har vunnit och spelplanen visas (inte menyn/lobbyn). */
    isGameActive() {
        const state = GameModel.state;
        return state.players.length > 0 && !state.gameOver && !SetupView.isModalVisible();
    },

    setMessage(text) {
        if (!GameModel.state.gameOver) {
            GameView.setBannerText(text);
        }
    },

    /* ---------- Single player ---------- */

    startGame() {
        SessionModel.hasLeftGame = false;
        SetupView.hideModal();
        StatsView.hide();
        GameView.hideGameChat();

        const settings = SetupView.getSingleSettings();
        GameModel.gameMode = settings.mode;
        GameModel.blitzTimeLimit = settings.blitzTime;

        let val = settings.playerCount;
        let count = val === 'debug' || val === '8_cards' ? 2 : parseInt(val);
        let stockSize = val === 'debug' ? 2 : (val === '8_cards' ? 8 : (count === 2 ? 20 : (count === 3 ? 16 : 12)));

        GameModel.resetForNewGame(count, 1);
        SessionModel.myPlayerId = 0;
        GameModel.latestMoveInfo = null;

        let botNames = GameModel.shuffleNames(count - 1);

        StatsModel.initLocalPlayers(["Du", ...botNames]);

        GameModel.createSinglePlayers(botNames);
        GameModel.dealStock(stockSize);

        GameModel.fillHand(0);
        GameView.showToast("Nytt spel startat! Din tur.");
        this.startBlitzTimerIfNeeded();
        this.updateUI();
    },

    /* ---------- Spelregler med sidoeffekter ---------- */

    executePlayCard(pIdx, source, index, centerIndex) {
        const result = GameModel.playCard(pIdx, source, index, centerIndex);
        if (result.winnerName) {
            this.endGameWithWinner(result.winnerName);
        }
        return result.success;
    },

    executeDiscard(pIdx, handIndex, discardIndex) {
        if (!GameModel.discard(pIdx, handIndex, discardIndex)) return false;
        this.nextTurn();
        return true;
    },

    nextTurn() {
        const state = GameModel.state;
        if (state.gameOver) return;
        this.stopBlitzTimer();

        GameModel.advanceTurn();

        this.startBlitzTimerIfNeeded();

        let currentP = GameModel.state.players[GameModel.state.turnIndex];
        if (currentP && currentP.isBot) {
            GameView.showToast(`${currentP.name}s tur`);
            setTimeout(() => this.runBotTurn(), 1000);
        } else if (currentP) {
            if (GameModel.state.turnIndex === SessionModel.myPlayerId) {
                GameView.showToast("Din tur!");
            } else {
                GameView.showToast(`${currentP.name}s tur`);
            }
        }
    },

    runBotTurn() {
        if (GameModel.state.gameOver) return;
        const result = GameModel.playBotTurn(GameModel.state.turnIndex);
        if (result.skipped) return;
        if (result.winnerName) {
            this.endGameWithWinner(result.winnerName);
            return;
        }
        this.nextTurn();
        this.updateUI();
    },

    /* ---------- Spelarens klick ---------- */

    canAct() {
        return !(SessionModel.hasLeftGame || GameModel.state.turnIndex !== SessionModel.myPlayerId || GameModel.state.gameOver);
    },

    selectCard(source, index) {
        if (!this.canAct()) return;
        let card = GameModel.getSelectableCard(SessionModel.myPlayerId, source, index);

        if (card) {
            GameModel.selectCard(SessionModel.myPlayerId, source, index);
            let txt = card.type === 'joker' ? 'Joker' : card.value;
            this.setMessage(`⭐ DIN TUR! Valt kort: ${txt}. Klicka på en mitthög ELLER slänghög.`);
            this.updateUI();
        }
    },

    clickOwnDiscard(discardIndex) {
        if (!this.canAct()) return;
        const state = GameModel.state;
        const myPlayerId = SessionModel.myPlayerId;

        if (state.selectedCard && state.selectedCard.source === 'hand') {
            let handIdx = state.selectedCard.index;

            if (SessionModel.gameType === 'single') {
                this.executeDiscard(myPlayerId, handIdx, discardIndex);
                this.updateUI();
            } else if (SessionModel.gameType === 'online') {
                if (SessionModel.isHost) {
                    this.executeDiscard(myPlayerId, handIdx, discardIndex);
                    NetworkController.broadcastState();
                    this.updateUI();
                } else {
                    NetworkController.sendToHost({
                        type: 'ACTION_DISCARD',
                        playerId: myPlayerId,
                        handIndex: handIdx,
                        discardIndex: discardIndex
                    });
                    GameModel.state.selectedCard = null;
                    this.updateUI();
                }
            }
        } else {
            this.selectCard('discard', discardIndex);
        }
    },

    playToCenter(centerIndex) {
        if (!this.canAct() || !GameModel.state.selectedCard) return;

        const myPlayerId = SessionModel.myPlayerId;
        let src = GameModel.state.selectedCard.source;
        let idx = GameModel.state.selectedCard.index;

        if (SessionModel.gameType === 'single') {
            let success = this.executePlayCard(myPlayerId, src, idx, centerIndex);
            if (success) {
                if (!GameModel.state.gameOver) this.updateUI();
            } else {
                this.setMessage("Ogiltigt drag! Följ nummerordningen (eller använd Joker).");
            }
        } else if (SessionModel.gameType === 'online') {
            if (SessionModel.isHost) {
                let success = this.executePlayCard(myPlayerId, src, idx, centerIndex);
                if (success) {
                    NetworkController.broadcastState();
                    if (!GameModel.state.gameOver) this.updateUI();
                } else {
                    this.setMessage("Ogiltigt drag! Följ nummerordningen (eller använd Joker).");
                }
            } else {
                NetworkController.sendToHost({
                    type: 'ACTION_PLAY_CENTER',
                    playerId: myPlayerId,
                    source: src,
                    index: idx,
                    centerIndex: centerIndex
                });
                GameModel.state.selectedCard = null;
                this.updateUI();
            }
        }
    },

    /* ---------- Blitz ---------- */

    startBlitzTimerIfNeeded() {
        this.stopBlitzTimer();
        if (GameModel.gameMode !== 'blitz' || GameModel.state.gameOver) return;

        GameModel.blitzTimeRemaining = GameModel.blitzTimeLimit;
        this.blitzTimerInterval = setInterval(() => {
            GameModel.blitzTimeRemaining--;
            const state = GameModel.state;
            let currentP = state.players[state.turnIndex];

            if (!state.gameOver && currentP) {
                let baseTxt = currentP.isBot || state.turnIndex !== SessionModel.myPlayerId
                    ? `⏳ VÄNTAR PÅ TUR: Det är ${currentP.name}s tur.`
                    : `⭐ DIN TUR!`;
                GameView.setBannerText(`${baseTxt} [Blitz-tid kvar: ${GameModel.blitzTimeRemaining}s]`);
            }

            if (GameModel.blitzTimeRemaining <= 0) {
                this.stopBlitzTimer();
                if (SessionModel.gameType === 'single' || (SessionModel.gameType === 'online' && SessionModel.isHost)) {
                    this.forceEndBlitzTurn();
                }
            }
        }, 1000);
    },

    stopBlitzTimer() {
        if (this.blitzTimerInterval) {
            clearInterval(this.blitzTimerInterval);
            this.blitzTimerInterval = null;
        }
    },

    forceEndBlitzTurn() {
        if (GameModel.state.gameOver) return;
        let playerName = GameModel.forceDiscardForCurrentPlayer();
        if (playerName) {
            GameView.showToast(`${playerName} fick tidsbrist i Blitz!`);
        }
        this.nextTurn();
        if (SessionModel.gameType === 'online' && SessionModel.isHost) {
            NetworkController.broadcastState();
        }
        this.updateUI();
    },

    /* ---------- Spelslut ---------- */

    endGameWithWinner(winnerName, customMessage = null) {
        this.stopBlitzTimer();
        GameModel.setWinner(winnerName, customMessage);

        StatsController.registerGameEndStats(winnerName);

        if (SessionModel.gameType === 'online' && SessionModel.isHost) {
            NetworkController.broadcastState();
        }
        // Rita om spelplanen så att det vinnande draget syns bakom vinnarrutan.
        this.updateUI();
        this.showWinnerModal();
    },

    showWinnerModal() {
        const state = GameModel.state;
        let user = state.players[SessionModel.myPlayerId] || { name: '' };
        let iWon = state.winnerName === user.name;

        let title = iWon ? "🏆 GRATTIS! DU VANN!" : "💔 SPELET ÄR SLUT!";
        let text;
        if (state.customWinMsg) {
            text = state.customWinMsg;
        } else {
            text = iWon
                ? "Du tömde din hög först och vann spelet!"
                : `${state.winnerName} tömde sin hög först och vann spelet. Bättre lycka nästa gång!`;
        }

        GameView.showWinnerModal(title, text, SessionModel.gameType === 'online');
    },

    /* ---------- Lämna spelet ---------- */

    confirmLeaveGame() {
        if (GameView.confirmLeave()) {
            this.leaveGameToLobby();
        }
    },

    leaveGameToLobby() {
        SessionModel.hasLeftGame = true;
        let myUser = GameModel.state.players[SessionModel.myPlayerId];
        let myName = myUser ? myUser.name : "En spelare";

        GameView.hideGameChat();
        GameView.setLeaveButtonVisible(false);

        if (SessionModel.gameType === 'online') {
            let msgPayload = { type: 'PLAYER_LEFT_GAME', playerName: myName, playerId: SessionModel.myPlayerId };
            if (SessionModel.isHost) {
                SessionModel.connections.forEach(c => {
                    try { c.send({ type: 'HOST_LEFT' }); } catch(e){}
                });
            } else if (SessionModel.hostConnection) {
                try { SessionModel.hostConnection.send(msgPayload); } catch(e){}
            }
            SetupController.returnToMainMenu();
        } else {
            SetupController.openSetup();
        }
    },

    handlePlayerLeft(playerName, playerId) {
        let wasThatPlayersTurn = (GameModel.state.turnIndex === playerId);

        GameModel.markPlayerLeft(playerId);

        NetworkController.broadcastSystemMessage(`${playerName} har lämnat spelet. Deras kort har lagts till i kasserade högen.`);

        let livingPlayers = GameModel.getLivingPlayers();

        // Oavsett hur många som började vinner den sista spelaren som är kvar.
        if (livingPlayers.length === 1 && !GameModel.state.gameOver) {
            let winner = livingPlayers[0];
            this.endGameWithWinner(winner.name, `🏆 Du vann för du är ensam kvar i spelet!`);
            return;
        }

        if (wasThatPlayersTurn && !GameModel.state.gameOver) {
            this.nextTurn();
        }

        if (SessionModel.isHost) {
            NetworkController.broadcastState();
            this.updateUI();
        }
    }
};
