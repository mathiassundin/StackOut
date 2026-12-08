/*
 * VIEW – Signal i webbläsarfliken: när det blir din tur medan fliken ligger i bakgrunden
 * blinkar titeln ("⭐ Din tur!") och ikonen får en röd prick. Allt återställs så fort
 * fliken visas igen eller turen går vidare.
 */
const AttentionView = {
    BLINK_MS: 1000,
    ALERT_TITLE: '⭐ Din tur! – StackOut',
    ALERT_ICON: 'icons/icon-alert.svg',

    baseTitle: 'StackOut',
    baseIcon: null,
    timer: null,

    init() {
        this.baseTitle = document.title;
        const link = this.iconLink();
        this.baseIcon = link ? link.getAttribute('href') : null;
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') this.clear();
        });
        window.addEventListener('focus', () => this.clear());
    },

    iconLink() {
        return document.querySelector('link[rel="icon"]');
    },

    setIcon(href) {
        const link = this.iconLink();
        if (link && href) link.setAttribute('href', href);
    },

    /* Bara när fliken inte syns: den som tittar på spelet ser redan att det är dess tur. */
    alertTurn() {
        if (document.visibilityState === 'visible' || this.timer) return;
        this.setIcon(this.ALERT_ICON);
        document.title = this.ALERT_TITLE;
        let on = true;
        this.timer = setInterval(() => {
            on = !on;
            document.title = on ? this.ALERT_TITLE : this.baseTitle;
        }, this.BLINK_MS);
    },

    clear() {
        if (!this.timer) return;
        clearInterval(this.timer);
        this.timer = null;
        document.title = this.baseTitle;
        this.setIcon(this.baseIcon);
    }
};
