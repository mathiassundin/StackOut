/*
 * CONTROLLER – Startmenyn: huvudmeny, single player-inställningar
 * och de första stegen för online-spel.
 */
const SetupController = {
    /* Visar startmenyns modal och döljer allt som hör till ett spel. */
    showSetupModal() {
        GameController.stopBlitzTimer();
        GameController.cancelPendingBotTurn();
        AnimationView.cancelAll();
        DragView.cancel();
        GameView.setConnectionNotice(null);
        SessionModel.hasLeftGame = false;
        GameView.hideWinnerModal();
        StatsView.hide();
        SetupView.showModal();
        GameView.setMenuButtonVisible(false);
        GameView.setLeaveButtonVisible(false);
        GameView.hideGameChat();
    },

    /* Lämna rummet/spelet och visa huvudmenyn (även om man befann sig mitt i ett spel). */
    returnToMainMenu() {
        this.showSetupModal();
        this.showMainMenu();
    },

    openSetup() {
        this.showSetupModal();

        const urlParams = new URLSearchParams(window.location.search);
        const roomParam = urlParams.get('room');

        // Sidan laddades om mitt i ett onlinespel (vanligt på mobilen): ta tillbaka platsen.
        const savedSeat = SessionModel.loadSavedSeat(NetworkController.REJOIN_GRACE_MS);
        if (savedSeat && (!roomParam || roomParam.toUpperCase() === savedSeat.room)) {
            NetworkController.resumeSavedSeat(savedSeat);
            return;
        }

        if (roomParam) {
            this.showOnlineSetup();
            SetupView.showOnlineStep1();
            SetupView.setRoomIdInput(roomParam);
            SetupView.setInviteNoticeVisible(true);

            SetupView.setCreateRoomVisible(false);
            SetupView.setReopenRoomButton(null);
            SetupView.setJoinButton('online.connect', () => this.connectWithLinkDirect(roomParam));
        } else {
            this.showMainMenu();
        }
    },

    connectWithLinkDirect(roomParam) {
        let nick = SetupView.getNickname();
        if (!nick) {
            SetupView.setStatus('status.enterNameFirst');
            return;
        }
        SetupView.setRoomIdInput(roomParam.toUpperCase());
        NetworkController.connectToRoom();
    },

    showMainMenu() {
        SessionModel.gameType = 'single';
        GameController.stopBlitzTimer();
        SessionModel.hasLeftGame = false;
        SessionModel.isMyReadyStatus = false;
        StatsModel.reset();

        if (window.history.replaceState) {
            window.history.replaceState(null, null, window.location.pathname);
        }

        SetupView.showMainMenuView();
        SetupView.setJoinButton('online.joinRoom', () => this.handleOnlineAction('join'));
        ChatView.clear();

        NetworkController.disconnect();
    },

    showSingleSetup() {
        SessionModel.gameType = 'single';
        SetupView.showSingleView();
    },

    showOnlineSetup() {
        SessionModel.gameType = 'online';
        SetupView.showOnlineView();
        this.refreshReopenButton();
    },

    /*
     * Visa "Öppna mitt förra rum" om den här enheten har varit värd tidigare. Försvann värden
     * mitt i en match heter knappen "Tillbaka till matchen". Namnet fylls i om fältet är tomt.
     */
    refreshReopenButton() {
        const saved = StatsModel.loadHostRoom();
        SetupView.setReopenRoomButton(saved ? saved.code : null, !!(saved && saved.inMatch));
        if (saved && saved.name && !SetupView.getNickname()) SetupView.setNickname(saved.name);
    },

    onChangeSingleMode() {
        SetupView.setSingleBlitzVisible(SetupView.getSingleMode() === 'blitz');
    },

    handleOnlineAction(action) {
        let nick = SetupView.getNickname();
        if (!nick) {
            SetupView.setStatus('status.enterNameFirst');
            return;
        }
        SetupView.setStatus('');
        if (action === 'create') {
            NetworkController.createOnlineRoom();
        } else if (action === 'reopen') {
            NetworkController.reopenRoom(StatsModel.loadHostRoom());
        } else if (action === 'join') {
            SetupView.showJoinStep();
        }
    },

    /*
     * Rummet gick inte att ansluta till: skapa ett eget rum med samma namn.
     * Kom man via en inbjudningslänk tas länkens rumskod bort ur adressen.
     */
    createOwnRoom() {
        if (window.history.replaceState) {
            window.history.replaceState(null, null, window.location.pathname);
        }
        SetupView.setInviteNoticeVisible(false);
        SetupView.setCreateRoomVisible(true);
        this.refreshReopenButton();
        SetupView.setJoinButton('online.joinRoom', () => this.handleOnlineAction('join'));
        SetupView.showOnlineStep1();
        this.handleOnlineAction('create');
    },

    backToOnlineStep1() {
        SetupView.showOnlineStep1();
        SetupView.setStatus('');
    }
};
