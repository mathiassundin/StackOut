/*
 * CONTROLLER – Startmenyn: huvudmeny, single player-inställningar
 * och de första stegen för online-spel.
 */
const SetupController = {
    openSetup() {
        GameController.stopBlitzTimer();
        SessionModel.hasLeftGame = false;
        GameView.hideWinnerModal();
        StatsView.hide();
        SetupView.showModal();
        GameView.setMenuButtonVisible(false);
        GameView.setLeaveButtonVisible(false);
        GameView.hideGameChat();

        const urlParams = new URLSearchParams(window.location.search);
        const roomParam = urlParams.get('room');
        if (roomParam) {
            this.showOnlineSetup();
            SetupView.showOnlineStep1();
            SetupView.setRoomIdInput(roomParam);
            SetupView.setInviteNoticeVisible(true);

            SetupView.setCreateRoomVisible(false);
            SetupView.setJoinButton("Anslut till rum 🚪", () => this.connectWithLinkDirect(roomParam));
        } else {
            this.showMainMenu();
        }
    },

    connectWithLinkDirect(roomParam) {
        let nick = SetupView.getNickname();
        if (!nick) {
            SetupView.setStatus("Vänligen ange ditt spelarnamn först!");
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
        SetupView.setJoinButton("Gå med i rum", () => this.handleOnlineAction('join'));

        NetworkController.disconnect();
    },

    showSingleSetup() {
        SessionModel.gameType = 'single';
        SetupView.showSingleView();
    },

    showOnlineSetup() {
        SessionModel.gameType = 'online';
        SetupView.showOnlineView();
    },

    onChangeSingleMode() {
        SetupView.setSingleBlitzVisible(SetupView.getSingleMode() === 'blitz');
    },

    handleOnlineAction(action) {
        let nick = SetupView.getNickname();
        if (!nick) {
            SetupView.setStatus("Vänligen ange ett spelarnamn först!");
            return;
        }
        SetupView.setStatus("");
        if (action === 'create') {
            NetworkController.createOnlineRoom();
        } else if (action === 'join') {
            SetupView.showJoinStep();
        }
    },

    backToOnlineStep1() {
        SetupView.showOnlineStep1();
        SetupView.setStatus("");
    }
};
