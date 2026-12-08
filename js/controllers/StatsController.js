/*
 * CONTROLLER – Statistik: registrera resultat, öppna/stänga och sortera tabellen.
 */
const StatsController = {
    registerGameEndStats(winnerName) {
        if (!GameModel.state.players) return;
        if (SessionModel.gameType === 'online' && !SessionModel.isHost) return;

        StatsModel.registerResult(GameModel.state.players, winnerName, SessionModel.gameType === 'online');

        if (SessionModel.isHost && SessionModel.gameType === 'online') {
            // Rummets statistik sparas hos värden så att rummet kan öppnas igen senare.
            StatsModel.saveHostRoom(SessionModel.currentRoomId, SetupView.getNickname(), false);
            NetworkController.broadcastStatsSync();
        }
        // Statistiken sparas på enheten (single player och värd): be om att den inte raderas.
        StatsModel.requestPersistentStorage();
    },

    /*
     * Safari (och alla webbläsare på iPhone/iPad) raderar sparad data för en webbplats som inte
     * har besökts på 7 dagar, om spelet inte är tillagt på hemskärmen eller i Dock.
     */
    isStorageAtRisk() {
        const ua = navigator.userAgent || '';
        const standalone = navigator.standalone === true ||
            (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
        if (standalone) return false;
        const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|OPR|Android/.test(ua);
        return iOS || safari;
    },

    openStatsModal() {
        // Värdens rumsstatistik sparas på enheten, gästernas gör det inte.
        StatsView.setContext(false, SessionModel.isHost && this.isStorageAtRisk());
        this.updateStatsTable();
        StatsView.show();
    },

    /* Single player: sparad statistik på den här enheten. */
    openLocalStats() {
        StatsModel.loadLocalOverview();
        StatsView.setContext(true, this.isStorageAtRisk());
        this.updateStatsTable();
        StatsView.show();
    },

    closeStatsModal() {
        StatsView.hide();
    },

    sortStats(column) {
        StatsModel.toggleSort(column);
        this.updateStatsTable();
    },

    updateStatsTable() {
        StatsView.render(StatsModel.getSortedRows());
    }
};
