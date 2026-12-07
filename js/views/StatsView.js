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
            tr.innerHTML = `<td colspan="6" style="text-align:center; color:#94a3b8;">Ingen statistik registrerad ännu.</td>`;
            tbody.appendChild(tr);
            return;
        }

        rows.forEach(item => {
            let tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="font-weight:bold; color:#f8fafc;">${ViewUtils.escapeHTML(item.name)}</td>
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
