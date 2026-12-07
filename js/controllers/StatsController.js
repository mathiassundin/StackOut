/*
 * CONTROLLER – Statistik: registrera resultat, öppna/stänga och sortera tabellen.
 */
const StatsController = {
    registerGameEndStats(winnerName) {
        if (!GameModel.state.players) return;
        if (SessionModel.gameType === 'online' && !SessionModel.isHost) return;

        StatsModel.registerResult(GameModel.state.players, winnerName, SessionModel.gameType === 'online');

        if (SessionModel.isHost && SessionModel.gameType === 'online') {
            NetworkController.broadcastStatsSync();
        }
    },

    openStatsModal() {
        StatsView.setContext(false);
        this.updateStatsTable();
        StatsView.show();
    },

    /* Single player: sparad statistik på den här enheten. */
    openLocalStats() {
        StatsModel.loadLocalOverview();
        StatsView.setContext(true);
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
