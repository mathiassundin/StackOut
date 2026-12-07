/*
 * MODEL – Sessionens tillstånd: speltyp, nätverksanslutningar och lobby.
 */
const SessionModel = {
    gameType: 'single',
    peer: null,
    isHost: false,
    myPlayerId: 0,
    connections: [],
    hostConnection: null,
    connectedPlayersList: [],
    currentRoomId: '',
    hasLeftGame: false,
    isMyReadyStatus: false,

    isOnline() {
        return this.gameType === 'online';
    },

    generateRoomCode() {
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        let code = "";
        for (let i = 0; i < 5; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return code;
    },

    areAllGuestsReady() {
        let allReady = true;
        this.connectedPlayersList.forEach(p => {
            if (!p.isHost && !p.isReady) {
                allReady = false;
            }
        });
        return allReady;
    },

    resetGuestsReady() {
        this.connectedPlayersList.forEach(p => {
            if (!p.isHost) p.isReady = false;
        });
    }
};
