/*
 * CONTROLLER – Spelflödet: start av single player, val och utspel av kort
 * (klick eller dra-och-släpp), turordning, botar, blitz-timer, spelslut och
 * spelare som lämnar.
 */
const GameController = {
    blitzTimerInterval: null,
    botTimer: null,
    // Var det min tur vid förra omritningen? (för ljud/vibration när turen blir min)
    wasMyTurn: false,

    BOT_DELAY_MS: 1000,

    /* ---------- Rendering ---------- */

    updateUI() {
        GameView.render({
            state: GameModel.state,
            myPlayerId: SessionModel.myPlayerId,
            gameType: SessionModel.gameType,
            hasLeftGame: SessionModel.hasLeftGame,
            gameMode: GameModel.gameMode,
            blitzTimeRemaining: GameModel.blitzTimeRemaining,
            canAct: this.canAct(),
            soundOn: PreferencesModel.isSoundOn(),
            messyPiles: PreferencesModel.isMessyPiles()
        });
        this.notifyIfTurnStarted();
    },

    /* Ljud, vibration och (för gäster) en toast när det blir min tur. */
    notifyIfTurnStarted() {
        const state = GameModel.state;
        const myTurn = state.players.length > 0 && !state.gameOver && !SessionModel.hasLeftGame &&
            state.turnIndex === SessionModel.myPlayerId && !SetupView.isModalVisible();
        if (myTurn && !this.wasMyTurn) {
            if (PreferencesModel.isSoundOn()) SoundView.playTurn();
            // Värden och single player visar redan "Din tur!" när turen byts.
            if (SessionModel.gameType === 'online' && !SessionModel.isHost) GameView.showToast("Din tur!");
            GameView.announce("Din tur!");
            // Ligger fliken i bakgrunden blinkar titeln och ikonen får en röd prick.
            AttentionView.alertTurn();
        } else if (!myTurn) {
            AttentionView.clear();
        }
        this.wasMyTurn = myTurn;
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

    rejectMove(text = Config.INVALID_MOVE_TEXT) {
        this.setMessage(text);
        GameView.announce(text);
        if (PreferencesModel.isSoundOn()) SoundView.playError();
    },

    toggleSound() {
        const on = !PreferencesModel.isSoundOn();
        PreferencesModel.setSoundOn(on);
        if (on) SoundView.unlock();
        GameView.setSoundButton(on);
    },

    /* Escape: avmarkera det valda kortet. */
    clearSelection() {
        if (!GameModel.state.selectedCard) return;
        GameModel.state.selectedCard = null;
        this.updateUI();
    },

    /* ---------- Tips ---------- */

    showHint() {
        const state = GameModel.state;
        if (!this.canAct()) {
            GameView.showToast(state.gameOver ? 'Spelet är slut.' : 'Vänta på din tur.');
            return;
        }
        const me = SessionModel.myPlayerId;
        const hint = GameModel.findHint(me);
        if (!hint) return;

        const p = `p${me}`;
        const cardName = (card) => card && card.type === 'joker' ? 'jokern' : (card ? String(card.value) : 'kortet');
        if (hint.type === 'play') {
            const card = GameModel.getSelectableCard(me, hint.source, hint.index);
            const from = hint.source === 'stock' ? 'din spelhög'
                : hint.source === 'discard' ? `slänghög ${hint.index + 1}` : 'handen';
            const fromSlot = hint.source === 'stock' ? `${p}-stock`
                : hint.source === 'discard' ? `${p}-discard-${hint.index}` : `${p}-hand-${hint.index}`;
            GameView.showHint([fromSlot, `center-${hint.center}`],
                `💡 Tips: Lägg ${cardName(card)} från ${from} på mitthög ${hint.center + 1}.`);
        } else {
            const card = state.players[me].hand[hint.handIndex];
            // Går något att spela är det bara jokrar, och dem är det oftast bäst att spara.
            const intro = GameModel.hasAnyPlay(me) ? 'Spara jokrarna till senare.' : 'Inga fler kort går att spela.';
            GameView.showHint([`${p}-hand-${hint.handIndex}`, `${p}-discard-${hint.discardIndex}`],
                `💡 Tips: ${intro} Lägg ${cardName(card)} från handen på slänghög ${hint.discardIndex + 1} för att avsluta turen.`);
        }
    },

    /* ---------- Snabbreaktioner ---------- */

    /* En emojireaktion i chatten visas också vid avsändarens bräde. */
    showReaction(senderName, text) {
        const players = GameModel.state.players;
        if (!players.length || SetupView.isModalVisible()) return;
        const seat = players.findIndex(p => p && !p.isLeft && p.name === senderName);
        if (seat !== -1) GameView.showReaction(seat, text);
    },

    togglePileStyle() {
        PreferencesModel.setMessyPiles(!PreferencesModel.isMessyPiles());
        this.updateUI();
    },

    /* ---------- Single player ---------- */

    startGame() {
        this.cancelPendingBotTurn();
        SessionModel.hasLeftGame = false;
        SetupView.hideModal();
        StatsView.hide();
        GameView.hideWinnerModal();
        GameView.hideGameChat();

        const settings = SetupView.getSingleSettings();
        GameModel.gameMode = settings.mode;
        GameModel.blitzTimeLimit = settings.blitzTime;
        GameModel.botLevel = settings.botLevel;

        let val = settings.playerCount;
        let count = val === 'debug' || val === '8_cards' ? 2 : parseInt(val);
        let stockSize = val === 'debug' ? 2 : (val === '8_cards' ? 8 : (count === 2 ? 20 : (count === 3 ? 16 : 12)));

        GameModel.resetForNewGame(count, 1);
        SessionModel.myPlayerId = 0;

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
            this.cancelPendingBotTurn();
            this.botTimer = setTimeout(() => {
                this.botTimer = null;
                this.runBotTurn();
            }, this.BOT_DELAY_MS);
        } else if (currentP) {
            if (GameModel.state.turnIndex === SessionModel.myPlayerId) {
                GameView.showToast("Din tur!");
            } else {
                GameView.showToast(`${currentP.name}s tur`);
            }
        }
    },

    cancelPendingBotTurn() {
        if (this.botTimer) {
            clearTimeout(this.botTimer);
            this.botTimer = null;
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
        // Botar i onlinespel körs hos värden, som skickar ut det nya läget.
        if (SessionModel.gameType === 'online' && SessionModel.isHost) {
            NetworkController.broadcastState();
        }
        this.updateUI();
    },

    /* ---------- Spelarens klick och drag ---------- */

    canAct() {
        const S = SessionModel;
        if (S.hasLeftGame || GameModel.state.turnIndex !== S.myPlayerId || GameModel.state.gameOver) return false;
        // Gäst: vänta på svar från värden, och gör inget medan anslutningen är bruten.
        if (S.gameType === 'online' && !S.isHost && (S.awaitingHost || S.rejoining || !S.hostConnection)) return false;
        return true;
    },

    selectCard(source, index) {
        if (!this.canAct()) return;
        let card = GameModel.getSelectableCard(SessionModel.myPlayerId, source, index);

        if (card) {
            GameModel.selectCard(SessionModel.myPlayerId, source, index);
            let txt = card.type === 'joker' ? 'Joker' : card.value;
            this.setMessage(`⭐ DIN TUR! Valt kort: ${txt}. Klicka på (eller dra till) en mitthög ELLER slänghög.`);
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
                    NetworkController.sendAction({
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

        if (SessionModel.gameType === 'single' || SessionModel.isHost) {
            let success = this.executePlayCard(myPlayerId, src, idx, centerIndex);
            if (success) {
                if (SessionModel.gameType === 'online') NetworkController.broadcastState();
                if (!GameModel.state.gameOver) this.updateUI();
            } else {
                this.rejectMove();
            }
        } else {
            // Gästen har hela spelläget och kan avvisa ogiltiga drag direkt, utan att fråga värden.
            if (!GameModel.canPlayCard(myPlayerId, src, idx, centerIndex)) {
                this.rejectMove();
                return;
            }
            NetworkController.sendAction({
                type: 'ACTION_PLAY_CENTER',
                playerId: myPlayerId,
                source: src,
                index: idx,
                centerIndex: centerIndex
            });
            GameModel.state.selectedCard = null;
            this.updateUI();
        }
    },

    /* Dra-och-släpp: kan kortet dras just nu? */
    canDrag(source, index) {
        return this.canAct() && !!GameModel.getSelectableCard(SessionModel.myPlayerId, source, index);
    },

    /* Dra-och-släpp: högar som kortet får släppas på, t.ex. ["center-0", "discard-2"]. */
    getDropTargets(source, index) {
        if (!this.canDrag(source, index)) return [];
        const me = SessionModel.myPlayerId;
        const targets = [];
        for (let c = 0; c < 4; c++) {
            if (GameModel.canPlayCard(me, source, index, c)) targets.push(`center-${c}`);
        }
        // Bara handkort kan läggas på en slänghög (det avslutar turen).
        if (source === 'hand') {
            for (let d = 0; d < 4; d++) targets.push(`discard-${d}`);
        }
        return targets;
    },

    /* Dra-och-släpp: kortet släpptes på en hög. Samma regler och flöde som vid klick. */
    dropCard(source, index, targetType, targetIndex) {
        if (!this.canDrag(source, index)) return false;
        const me = SessionModel.myPlayerId;

        if (targetType === 'center') {
            if (!GameModel.canPlayCard(me, source, index, targetIndex)) {
                this.rejectMove();
                return false;
            }
            GameModel.selectCard(me, source, index);
            this.playToCenter(targetIndex);
            return true;
        }
        if (targetType === 'discard' && source === 'hand') {
            GameModel.selectCard(me, source, index);
            this.clickOwnDiscard(targetIndex);
            return true;
        }
        return false;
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
        this.cancelPendingBotTurn();
        GameModel.setWinner(winnerName, customMessage);

        StatsController.registerGameEndStats(winnerName);

        if (SessionModel.gameType === 'online' && SessionModel.isHost) {
            NetworkController.broadcastState();
        }
        // Rita om spelplanen så att det vinnande draget syns bakom vinnarrutan.
        this.updateUI();
        this.showWinnerModal();
    },

    /* "Spela igen": samma inställningar (single player) eller samma spelare (online, bara värden). */
    playAgain() {
        if (SessionModel.gameType === 'online') {
            if (SessionModel.isHost) NetworkController.startRematch();
            return;
        }
        this.startGame();
    },

    /* Siffror till sammanfattningen efter matchen. */
    buildMatchSummary() {
        const state = GameModel.state;
        const me = SessionModel.myPlayerId;
        const rows = state.players.map((p, i) => {
            if (!p) return null;
            const stats = p.stats || GameModel.emptyMatchStats();
            return {
                name: p.name,
                color: p.color || Config.PLAYER_COLORS[i % Config.PLAYER_COLORS.length],
                isMe: i === me,
                isWinner: p.name === state.winnerName,
                left: !!p.isLeft,
                played: stats.played,
                jokers: stats.jokers,
                completed: stats.completed,
                discarded: stats.discarded,
                stockLeft: p.stock ? p.stock.length : 0
            };
        }).filter(Boolean);

        let duration = null;
        if (state.startedAt && state.endedAt && state.endedAt >= state.startedAt) {
            const total = Math.round((state.endedAt - state.startedAt) / 1000);
            const min = Math.floor(total / 60);
            const sec = total % 60;
            duration = min > 0 ? `${min} min ${sec} s` : `${sec} s`;
        }
        return { duration, rounds: state.currentRound, rows };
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

        const isOnline = SessionModel.gameType === 'online';
        let buttons;
        let note = '';
        if (!isOnline) {
            buttons = [
                { label: 'Spela igen 🔄', action: 'play-again', primary: true },
                { label: 'Tillbaka till Huvudmeny 🏠', action: 'menu' }
            ];
        } else if (SessionModel.isHost) {
            buttons = [
                { label: 'Spela igen med samma spelare 🔄', action: 'play-again', primary: true },
                { label: 'Tillbaka till Lobby 🏠', action: 'lobby' }
            ];
        } else {
            buttons = [{ label: 'Tillbaka till Lobby 🏠', action: 'lobby' }];
            note = 'Värden kan starta en ny match direkt – då kommer du med automatiskt.';
        }

        // Den som startar nästa match kan ändra inställningarna direkt i vinnarrutan.
        SetupView.renderRematchSettings(!isOnline ? 'single' : (SessionModel.isHost ? 'online' : null));
        GameView.showWinnerModal(title, text, { buttons, note, summary: this.buildMatchSummary() });
    },

    /* ---------- Lämna spelet ---------- */

    confirmLeaveGame() {
        if (GameView.confirmLeave()) {
            this.leaveGameToLobby();
        }
    },

    leaveGameToLobby() {
        SessionModel.hasLeftGame = true;
        this.cancelPendingBotTurn();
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
