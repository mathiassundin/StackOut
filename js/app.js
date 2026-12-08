/*
 * APP – Kopplar ihop vyer, modeller och controllers och startar appen.
 */
(function () {
    // Språket först: allt som ritas nedan (t.ex. emojiknapparna) använder redan rätt språk.
    I18n.init();

    SetupView.bind({
        onShowSingleSetup: () => SetupController.showSingleSetup(),
        onShowOnlineSetup: () => SetupController.showOnlineSetup(),
        onShowMainMenu: () => SetupController.showMainMenu(),
        onChangeSingleMode: () => SetupController.onChangeSingleMode(),
        onStartSingleGame: () => GameController.startGame(),
        onOnlineAction: (action) => SetupController.handleOnlineAction(action),
        onBackToOnlineStep1: () => SetupController.backToOnlineStep1(),
        onConnectToRoom: () => NetworkController.connectToRoom(),
        onCreateOwnRoom: () => SetupController.createOwnRoom(),
        onCopyRoomCode: () => NetworkController.copyRoomCode(),
        onCopyRoomLink: () => NetworkController.copyRoomLink(),
        onChangeOnlineLobby: () => NetworkController.onChangeOnlineLobby(),
        onOpenStats: () => StatsController.openStatsModal(),
        onOpenLocalStats: () => StatsController.openLocalStats(),
        onAddBot: () => NetworkController.addBot(),
        onRemoveBot: (id) => NetworkController.removeBot(id),
        onKickPlayer: (id) => NetworkController.requestKick(NetworkController.guestNameByLobbyId(id)),
        onToggleMute: (id) => NetworkController.toggleMute(NetworkController.guestNameByLobbyId(id)),
        onToggleReady: () => NetworkController.toggleReadyStatus(),
        onWatchMatch: () => NetworkController.startSpectating(),
        onStartOnlineGame: () => NetworkController.startOnlineGameHost(),
        onSetLanguage: (lang) => I18n.setLanguage(lang)
    });
    SetupView.setLanguageButtons(I18n.lang);
    // Knapparna i spelbordets verktygsrad har text som beror på inställningarna (och språket).
    GameView.setSoundButton(PreferencesModel.isSoundOn());
    GameView.setPileStyleButton(PreferencesModel.isMessyPiles());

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
        onOwnDiscard: (index) => GameController.clickOwnDiscard(index),
        onKickSeat: (seat) => NetworkController.requestKick(NetworkController.guestNameBySeat(seat)),
        onToggleMuteSeat: (seat) => NetworkController.toggleMute(NetworkController.guestNameBySeat(seat))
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

    // Modellen skickar nycklar, inte text, så att meddelandet visas på spelarens språk.
    GameModel.on('message', (key) => GameController.setMessage(I18n.t(key)));

    /*
     * Språket byttes (flaggorna i menyn eller stackout.language() i konsolen). Allt med
     * data-i18n har redan översatts; här ritas det om som byggs av koden. Bara den här
     * spelaren påverkas: inget skickas till de andra och spelets regler ändras inte.
     */
    I18n.onChange((lang) => {
        SetupView.setLanguageButtons(lang);
        ChatView.refreshLanguage();
        GameView.setSoundButton(PreferencesModel.isSoundOn());
        GameView.setPileStyleButton(PreferencesModel.isMessyPiles());
        if (GameModel.state.players.length > 0) GameController.updateUI();
        if (SetupView.isLobbyVisible()) NetworkController.updateLobbyUI();
    });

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
