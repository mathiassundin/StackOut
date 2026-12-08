/*
 * VIEW – Versionsnumret i menyn och bannern som säger att en ny version av spelet finns.
 */
const UpdateView = {
    el(id) {
        return document.getElementById(id);
    },

    bind(handlers) {
        this.el('update-banner-btn').onclick = () => handlers.onUpdate();
        this.el('update-banner-close').onclick = () => this.hideBanner();
    },

    setVersionLabel(version) {
        const label = this.el('app-version');
        if (version) I18n.setText(label, 'update.version', { v: version });
        else I18n.setRawText(label, '');
    },

    /* inGame: mitt i en match uppdaterar man helst efteråt, så texten säger det. */
    showBanner(version, inGame) {
        I18n.setText(this.el('update-banner-text'), inGame ? 'update.inGame' : 'update.available', { v: version });
        this.el('update-banner').style.display = 'flex';
    },

    hideBanner() {
        this.el('update-banner').style.display = 'none';
    },

    confirmUpdateDuringGame(isHost) {
        return confirm(I18n.t(isHost ? 'update.confirmHost' : 'update.confirmGuest'));
    }
};
