/*
 * APP – Kopplar ihop vyer, modeller och controllers och startar appen.
 */
(function () {
    SetupView.bind({
        onShowSingleSetup: () => SetupController.showSingleSetup(),
        onShowOnlineSetup: () => SetupController.showOnlineSetup(),
        onShowMainMenu: () => SetupController.showMainMenu(),
        onChangeSingleMode: () => SetupController.onChangeSingleMode(),
        onStartSingleGame: () => GameController.startGame(),
        onOnlineAction: (action) => SetupController.handleOnlineAction(action),
        onBackToOnlineStep1: () => SetupController.backToOnlineStep1(),
        onConnectToRoom: () => NetworkController.connectToRoom(),
        onCopyRoomCode: () => NetworkController.copyRoomCode(),
        onCopyRoomLink: () => NetworkController.copyRoomLink(),
        onChangeOnlineLobby: () => NetworkController.onChangeOnlineLobby(),
        onOpenStats: () => StatsController.openStatsModal(),
        onToggleReady: () => NetworkController.toggleReadyStatus(),
        onStartOnlineGame: () => NetworkController.startOnlineGameHost()
    });

    StatsView.bind({
        onClose: () => StatsController.closeStatsModal(),
        onSort: (column) => StatsController.sortStats(column)
    });

    GameView.bind({
        onLeaveGame: () => GameController.confirmLeaveGame(),
        onOpenMenu: () => SetupController.openSetup(),
        onReturnToLobbyFromWin: () => NetworkController.returnToLobbyFromWin(),
        onSelectCard: (source, index) => GameController.selectCard(source, index),
        onPlayToCenter: (index) => GameController.playToCenter(index),
        onOwnDiscard: (index) => GameController.clickOwnDiscard(index)
    });

    ChatView.bind({
        onSend: () => ChatController.sendChatMessage()
    });

    GameModel.on('message', (text) => GameController.setMessage(text));

    window.onload = () => SetupController.openSetup();
})();
