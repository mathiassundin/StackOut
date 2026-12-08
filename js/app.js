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
        onOpenLocalStats: () => StatsController.openLocalStats(),
        onAddBot: () => NetworkController.addBot(),
        onRemoveBot: (id) => NetworkController.removeBot(id),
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
        onToggleSound: () => GameController.toggleSound(),
        onTogglePileStyle: () => GameController.togglePileStyle(),
        onHint: () => GameController.showHint(),
        onPlayAgain: () => GameController.playAgain(),
        onClearSelection: () => GameController.clearSelection(),
        onSelectCard: (source, index) => GameController.selectCard(source, index),
        onPlayToCenter: (index) => GameController.playToCenter(index),
        onOwnDiscard: (index) => GameController.clickOwnDiscard(index)
    });

    DragView.bind({
        canDrag: (source, index) => GameController.canDrag(source, index),
        getDropTargets: (source, index) => GameController.getDropTargets(source, index),
        onDrop: (source, index, targetType, targetIndex) => GameController.dropCard(source, index, targetType, targetIndex)
    });

    ChatView.bind({
        onSend: () => ChatController.sendChatMessage(),
        onSendEmoji: (char) => ChatController.sendReaction(char),
        emojis: ChatModel.EMOJIS,
        emojiPattern: ChatModel.ALLOWED_EMOJI_REGEX
    });

    GameModel.on('message', (text) => GameController.setMessage(text));

    ViewUtils.blockTextCopying();

    // Webbläsare tillåter ljud först efter att användaren har rört sidan.
    const unlockSound = () => {
        if (PreferencesModel.isSoundOn()) SoundView.unlock();
    };
    document.addEventListener('pointerdown', unlockSound);
    document.addEventListener('keydown', unlockSound);

    // Mobilen låstes upp eller fliken blev aktiv igen: kontrollera anslutningen till värden.
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') NetworkController.onPageVisible();
    });

    AttentionView.init();
    // Hälsning och roliga kommandon i konsolen (F12).
    ConsoleController.init();

    window.onload = () => {
        SetupController.openSetup();
        VersionController.init();
    };
})();
