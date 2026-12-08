/*
 * MODEL – Rumsstatistik (matcher, vinster, förluster) och sortering.
 */
const StatsModel = {
    roomStats: {},
    roomPlayersChronological: [],
    currentSortColumn: null,
    currentSortAscending: true,

    emptyStats() {
        return { matches: 0, wins: 0, losses: 0 };
    },

    reset() {
        this.roomStats = {};
        this.roomPlayersChronological = [];
    },

    loadLocalPlayerStats(name) {
        try {
            let data = localStorage.getItem('cardgame_stats_' + name);
            if (data) {
                return JSON.parse(data);
            }
        } catch(e) {}
        return this.emptyStats();
    },

    saveLocalPlayerStats(name, stats) {
        try {
            localStorage.setItem('cardgame_stats_' + name, JSON.stringify(stats));
        } catch(e) {}
    },

    /* Single player: läs in sparad statistik från localStorage. */
    initLocalPlayers(names) {
        this.roomPlayersChronological = names;
        this.roomStats = {};
        this.roomPlayersChronological.forEach(n => {
            this.roomStats[n] = this.loadLocalPlayerStats(n);
        });
    },

    /*
     * Single player: visa sparad statistik för den egna spelaren (Config.SINGLE_PLAYER_NAME) och de botar som har spelat minst en match.
     */
    loadLocalOverview() {
        const names = [Config.SINGLE_PLAYER_NAME, ...Config.BOT_NAMES.map(n => `${n}(bot)`)];
        this.roomStats = {};
        this.roomPlayersChronological = [];
        names.forEach(n => {
            const stats = this.loadLocalPlayerStats(n);
            if (n === Config.SINGLE_PLAYER_NAME || stats.matches > 0) {
                this.roomStats[n] = stats;
                this.roomPlayersChronological.push(n);
            }
        });
    },

    /* ---------- Värdens förra rum (sparat på enheten) ---------- */

    HOST_ROOM_KEY: 'stackout_host_room',

    /*
     * Värd: rumskoden och rummets statistik sparas så att rummet kan öppnas igen.
     * name: värdens spelarnamn. inMatch: en match pågår. Försvinner värden mitt i matchen
     * (t.ex. laddar om sidan) kan den då leta upp matchen hos den nya värden.
     */
    saveHostRoom(code, name, inMatch = false) {
        try {
            localStorage.setItem(this.HOST_ROOM_KEY, JSON.stringify({
                code: code,
                name: name || '',
                inMatch: !!inMatch,
                stats: this.roomStats,
                chronological: this.roomPlayersChronological,
                savedAt: Date.now()
            }));
        } catch(e) {}
    },

    /* Värdens förra rum, eller null. Statistiken kontrolleras eftersom den kommer från lagringen. */
    loadHostRoom() {
        try {
            const data = JSON.parse(localStorage.getItem(this.HOST_ROOM_KEY));
            if (!data || typeof data.code !== 'string' || !/^[A-Z0-9]{5}$/.test(data.code)) return null;
            const count = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
            const stats = {};
            Object.keys(data.stats || {}).forEach(name => {
                const st = data.stats[name] || {};
                stats[name] = { matches: count(st.matches), wins: count(st.wins), losses: count(st.losses) };
            });
            const chronological = (Array.isArray(data.chronological) ? data.chronological : [])
                .filter(name => typeof name === 'string' && stats[name]);
            const name = typeof data.name === 'string' ? data.name.trim().slice(0, 40) : '';
            return { code: data.code, name, inMatch: data.inMatch === true, stats, chronological };
        } catch(e) {}
        return null;
    },

    /* Värd: ta tillbaka statistiken från det förra rummet. */
    restoreHostRoomStats(saved, hostName) {
        this.roomStats = saved.stats;
        this.roomPlayersChronological = saved.chronological.slice();
        this.ensurePlayer(hostName);
    },

    /*
     * Be webbläsaren att inte radera sparad data (statistiken) när utrymmet blir trångt.
     * Chrome avgör själv utan att fråga; Firefox kan fråga spelaren. Görs en gång per besök.
     */
    persistenceRequested: false,
    requestPersistentStorage() {
        if (this.persistenceRequested) return;
        this.persistenceRequested = true;
        try {
            if (!navigator.storage || !navigator.storage.persist || !navigator.storage.persisted) return;
            navigator.storage.persisted()
                .then(already => already ? true : navigator.storage.persist())
                .catch(() => {});
        } catch(e) {}
    },

    /* Online: nollställ statistik för angivna spelare. */
    initOnlinePlayers(names) {
        this.roomPlayersChronological = names;
        this.roomStats = {};
        this.roomPlayersChronological.forEach(n => {
            if (!this.roomStats[n]) {
                this.roomStats[n] = this.emptyStats();
            }
        });
    },

    ensurePlayer(name) {
        if (!this.roomPlayersChronological.includes(name)) {
            this.roomPlayersChronological.push(name);
        }
        if (!this.roomStats[name]) {
            this.roomStats[name] = this.emptyStats();
        }
    },

    setSynced(stats, chronological) {
        this.roomStats = stats;
        this.roomPlayersChronological = chronological;
    },

    registerResult(players, winnerName, isOnline) {
        players.forEach(p => {
            if (!p || p.isLeft) return;
            let name = p.name;

            if (!this.roomStats[name]) {
                this.roomStats[name] = isOnline ? this.emptyStats() : this.loadLocalPlayerStats(name);
            }

            this.roomStats[name].matches++;
            if (name === winnerName) {
                this.roomStats[name].wins++;
            } else {
                this.roomStats[name].losses++;
            }

            if (!isOnline) {
                this.saveLocalPlayerStats(name, this.roomStats[name]);
            }
        });
    },

    toggleSort(column) {
        if (this.currentSortColumn === column) {
            this.currentSortAscending = !this.currentSortAscending;
        } else {
            this.currentSortColumn = column;
            this.currentSortAscending = true;
        }
    },

    getSortedRows() {
        let sortableArray = this.roomPlayersChronological.map(name => {
            let st = this.roomStats[name] || this.emptyStats();
            let winRate = st.matches > 0 ? Math.round((st.wins / st.matches) * 100) : 0;
            let lossRate = st.matches > 0 ? Math.round((st.losses / st.matches) * 100) : 0;
            return { name, ...st, winRate, lossRate };
        });

        if (this.currentSortColumn) {
            const column = this.currentSortColumn;
            const asc = this.currentSortAscending;
            sortableArray.sort((a, b) => {
                let valA = a[column];
                let valB = b[column];
                if (typeof valA === 'string') {
                    return asc ? valA.localeCompare(valB) : valB.localeCompare(valA);
                } else {
                    return asc ? valA - valB : valB - valA;
                }
            });
        }
        return sortableArray;
    }
};
