/*
 * VIEW – Statistikmodalen.
 */
const StatsView = {
    el(id) {
        return document.getElementById(id);
    },

    bind(handlers) {
        document.querySelectorAll('[data-action="close-stats"]').forEach(btn => {
            btn.onclick = () => handlers.onClose();
        });
        document.querySelectorAll('#stats-modal th[data-sort]').forEach(th => {
            th.onclick = () => handlers.onSort(th.dataset.sort);
        });
    },

    // Single player-statistik (sparad på enheten) eller rumsstatistik (online).
    isLocal: false,

    /*
     * Rumsstatistik (online) eller sparad statistik på den här enheten (single player).
     * showStorageNote: tipset om att lägga till spelet på hemskärmen så att Safari inte raderar statistiken.
     */
    setContext(isLocal, showStorageNote = false) {
        this.isLocal = isLocal;
        I18n.setText(this.el('stats-title'), isLocal ? 'stats.localTitle' : 'stats.roomTitle');
        I18n.setText(this.el('stats-description'), isLocal ? 'stats.localDesc' : 'stats.roomDesc');
        I18n.setText(this.el('stats-back-btn'), isLocal ? 'stats.back' : 'stats.backLobby');
        this.el('stats-storage-note').style.display = showStorageNote ? 'block' : 'none';
    },

    show() {
        this.el('stats-modal').style.display = 'flex';
    },

    hide() {
        this.el('stats-modal').style.display = 'none';
    },

    render(rows) {
        let tbody = this.el('stats-table-body');
        tbody.innerHTML = '';

        if (rows.length === 0) {
            let tr = document.createElement('tr');
            tr.innerHTML = `<td colspan="6" style="text-align:center; color:#94a3b8;">${I18n.t('stats.empty')}</td>`;
            tbody.appendChild(tr);
            return;
        }

        rows.forEach(item => {
            let tr = document.createElement('tr');
            // Den egna spelaren i single player sparas under ett fast namn men visas som "Du"/"You".
            const name = this.isLocal && item.name === Config.SINGLE_PLAYER_NAME ? I18n.t('common.you') : item.name;
            tr.innerHTML = `
                <td style="font-weight:bold; color:#f8fafc;">${ViewUtils.escapeHTML(name)}</td>
                <td>${item.matches}</td>
                <td style="color:#4ade80;">${item.wins}</td>
                <td style="color:#f87171;">${item.losses}</td>
                <td style="color:#38bdf8;">${item.winRate}%</td>
                <td style="color:#f43f5e;">${item.lossRate}%</td>
            `;
            tbody.appendChild(tr);
        });
    }
};
