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
