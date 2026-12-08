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
        this.el('app-version').textContent = version ? `Version ${version}` : '';
    },

    /* inGame: mitt i en match uppdaterar man helst efteråt, så texten säger det. */
    showBanner(version, inGame) {
        this.el('update-banner-text').textContent = inGame
            ? `Version ${version} av StackOut finns. Uppdatera när matchen är slut.`
            : `En ny version av StackOut finns (${version}).`;
        this.el('update-banner').style.display = 'flex';
    },

    hideBanner() {
        this.el('update-banner').style.display = 'none';
    },

    confirmUpdateDuringGame(isHost) {
        return confirm(isHost
            ? 'Du är värd för rummet. Om du uppdaterar nu stängs rummet för alla. Uppdatera ändå?'
            : 'Sidan laddas om. Pågår en match försöker spelet ta tillbaka din plats, men det är säkrast att uppdatera efter matchen. Uppdatera ändå?');
    }
};
