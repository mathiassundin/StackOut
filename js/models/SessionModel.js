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
    // Gäst som anslöt mitt i en match och tittar på den (har ingen plats i matchen).
    spectating: false,
    isMyReadyStatus: false,

    // Eget peer-id i rummet (sparas separat eftersom PeerJS nollställer peer.id
    // om kontakten med signalservern tappas).
    myPeerId: null,
    // Pågående anslutningsförsök som gäst (skydd mot dubbelklick och för timeout).
    pendingJoin: false,

    // Gäst: hemlig nyckel från värden som gör att man kan ta tillbaka sin plats efter ett avbrott.
    rejoinToken: null,
    // Gäst: försöker just nu återansluta till ett pågående spel.
    rejoining: false,
    // Gäst: ett drag har skickats och värden har ännu inte svarat.
    awaitingHost: false,
    // Värd: spelarnamn -> återanslutningsnyckel. Skickas aldrig till andra gäster.
    guestTokens: {},
    // Värden har tagit bort (kickat) eller mutat dessa spelare. Namnen sparas med nameKey,
    // så att det gäller även om spelaren går med igen. Följer med om värdskapet flyttas.
    kickedNames: new Set(),
    mutedNames: new Set(),

    SEAT_STORAGE_KEY: 'stackout_seat',

    /* Namn jämförs utan skillnad på stora och små bokstäver (som när namnet kontrolleras). */
    nameKey(name) {
        return String(name == null ? '' : name).trim().toLowerCase();
    },

    isOnline() {
        return this.gameType === 'online';
    },

    /* Värd: lobbyspelaren som hör till en viss anslutning. */
    findPlayerByConnection(conn) {
        if (!conn || !conn.connectionId) return undefined;
        return this.connectedPlayersList.find(p => p.connectionId === conn.connectionId);
    },

    /* Värd: lobbyspelaren som äger en återanslutningsnyckel. */
    findPlayerByToken(token) {
        if (!token) return undefined;
        const name = Object.keys(this.guestTokens).find(n => this.guestTokens[n] === token);
        return name ? this.connectedPlayersList.find(p => p.name === name) : undefined;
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

    /* Värd: ett slumpat botnamn som ingen i lobbyn har. */
    nextFreeBotName() {
        const used = this.connectedPlayersList.map(p => p.name.toLowerCase());
        const free = Config.BOT_NAMES.map(n => `${n}(bot)`).filter(n => !used.includes(n.toLowerCase()));
        return free.length > 0 ? free[Math.floor(Math.random() * free.length)] : null;
    },

    /* Den egna spelaren i lobbylistan. */
    findMe() {
        if (this.isHost) return this.connectedPlayersList.find(p => p.isHost);
        return this.connectedPlayersList.find(p => p.peerId === this.myPeerId);
    },

    ROOM_CODE_CHARS: "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",

    generateRoomCode() {
        const chars = this.ROOM_CODE_CHARS;
        let code = "";
        for (let i = 0; i < 5; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return code;
    },

    /*
     * Rumskoden som matchen flyttar till om värden försvinner. Den räknas fram ur den gamla
     * koden, så att alla i rummet (och värden, om den kommer tillbaka) hittar dit utan att
     * någon behöver berätta det.
     */
    successorRoomCode(code) {
        const text = 'stackout-next:' + code;
        let h = 0x811c9dc5;
        for (let i = 0; i < text.length; i++) {
            h ^= text.charCodeAt(i);
            h = Math.imul(h, 0x01000193) >>> 0;
        }
        let next = "";
        for (let i = 0; i < 5; i++) {
            next += this.ROOM_CODE_CHARS.charAt(h & 31);
            h >>>= 5;
        }
        return next;
    },

    generateToken() {
        const bytes = new Uint8Array(16);
        if (window.crypto && window.crypto.getRandomValues) {
            window.crypto.getRandomValues(bytes);
        } else {
            for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
        }
        return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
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
            if (!p.isHost && !p.isBot) p.isReady = false;
        });
    },

    /* ---------- Sparad spelplats (gäst) ----------
     * Sparas i sessionStorage så att en gäst vars flik laddas om (vanligt på mobilen)
     * kan ta tillbaka sin plats i spelet. sessionStorage gäller bara den egna fliken.
     */

    saveSeat(seat) {
        try {
            sessionStorage.setItem(this.SEAT_STORAGE_KEY, JSON.stringify(Object.assign({}, seat, { savedAt: Date.now() })));
        } catch (e) {}
    },

    /* Uppdaterar tidsstämpeln så att platsen räknas som aktiv. */
    touchSavedSeat() {
        const seat = this.loadSavedSeat(Infinity);
        if (seat) this.saveSeat(seat);
    },

    loadSavedSeat(maxAgeMs) {
        try {
            const seat = JSON.parse(sessionStorage.getItem(this.SEAT_STORAGE_KEY));
            if (seat && seat.room && seat.token && Date.now() - seat.savedAt <= maxAgeMs) return seat;
        } catch (e) {}
        return null;
    },

    clearSavedSeat() {
        try {
            sessionStorage.removeItem(this.SEAT_STORAGE_KEY);
        } catch (e) {}
    }
};
