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

    // Eget peer-id i rummet (sparas separat eftersom PeerJS nollställer peer.id
    // om kontakten med signalservern tappas).
    myPeerId: null,
    // Pågående anslutningsförsök som gäst (skydd mot dubbelklick och för timeout).
    pendingJoin: false,

    isOnline() {
        return this.gameType === 'online';
    },

    /* Värd: lobbyspelaren som hör till en viss anslutning. */
    findPlayerByConnection(conn) {
        return this.connectedPlayersList.find(p => p.connectionId === conn.connectionId);
    },

    /* Värd: unikt lobby-id även om någon har lämnat lobbyn. */
    nextLobbyId() {
        return this.connectedPlayersList.reduce((max, p) => Math.max(max, p.id), -1) + 1;
    },

    /* Värd: första färgen som ingen i lobbyn använder. */
    nextFreeColor(newId) {
        const used = this.connectedPlayersList.map(p => p.color);
        const free = Config.PLAYER_COLORS.find(c => !used.includes(c));
        return free || Config.PLAYER_COLORS[newId % Config.PLAYER_COLORS.length];
    },

    /* Den egna spelaren i lobbylistan. */
    findMe() {
        if (this.isHost) return this.connectedPlayersList.find(p => p.isHost);
        return this.connectedPlayersList.find(p => p.peerId === this.myPeerId);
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
