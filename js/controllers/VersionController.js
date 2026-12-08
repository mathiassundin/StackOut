/*
 * CONTROLLER – PWA och versionskontroll.
 *
 * - Registrerar service workern (sw.js) så att spelet kan installeras som app och
 *   single player fungerar utan internet.
 * - version.json är den enda platsen där versionsnumret står. Höj det vid varje ny version.
 * - När sidan laddas läses versionen som körs. Sedan frågar spelet servern efter
 *   version.json (förbi alla cachar) när appen startas, när den blir synlig igen och
 *   var tionde minut. Finns ett nyare nummer:
 *     - i huvudmenyn laddas sidan om direkt (spelaren gör inget just då),
 *     - annars visas en banner med en knapp, så att ingen match avbryts.
 *
 * Service workern hämtar alltid från nätet i första hand, så en omladdning ger alltid
 * den senaste versionen när man är uppkopplad.
 */
const VersionController = {
    CHECK_INTERVAL_MS: 10 * 60 * 1000,
    // Skydd mot att sidan laddas om i en loop om servern och cachen inte är överens.
    RELOAD_GUARD_KEY: 'stackout_reloaded_for',

    runningVersion: null,
    latestVersion: null,
    registration: null,

    init() {
        UpdateView.bind({ onUpdate: () => this.applyUpdate() });

        // Service workers och fetch av version.json kräver http(s); som lokal fil hoppas allt över.
        if (!/^https?:$/.test(window.location.protocol)) return;

        this.registerServiceWorker();

        this.fetchVersion(false).then(version => {
            this.runningVersion = version;
            UpdateView.setVersionLabel(version);
            this.check();
        });

        setInterval(() => this.check(), this.CHECK_INTERVAL_MS);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') this.check();
        });
    },

    registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        navigator.serviceWorker.register('sw.js').then(reg => {
            this.registration = reg;
        }).catch(() => {});
    },

    /*
     * fresh = true: direkt från servern, förbi webbläsarens och service workerns cache.
     * fresh = false: versionen som hör till sidan som körs (från cachen om man är offline).
     */
    fetchVersion(fresh) {
        const url = fresh ? `version.json?check=${Date.now()}` : 'version.json';
        return fetch(url, { cache: fresh ? 'no-store' : 'no-cache' })
            .then(res => res.ok ? res.json() : null)
            .then(data => (data && typeof data.version === 'string') ? data.version : null)
            .catch(() => null);
    },

    check() {
        if (!this.runningVersion) return;
        this.fetchVersion(true).then(latest => {
            if (!latest || latest === this.runningVersion) return;
            this.latestVersion = latest;

            let reloadedFor = null;
            try { reloadedFor = sessionStorage.getItem(this.RELOAD_GUARD_KEY); } catch (e) {}

            if (this.isIdle() && reloadedFor !== latest) {
                try { sessionStorage.setItem(this.RELOAD_GUARD_KEY, latest); } catch (e) {}
                this.reload();
            } else {
                UpdateView.showBanner(latest, !this.isIdle());
            }
        });
    },

    /* Spelaren är i huvudmenyn och inte ansluten till något rum. */
    isIdle() {
        return SetupView.isMainMenuVisible() && !SessionModel.peer;
    },

    applyUpdate() {
        const S = SessionModel;
        const busy = GameController.isGameActive() || (S.gameType === 'online' && !!S.peer);
        if (busy && !UpdateView.confirmUpdateDuringGame(S.isHost)) return;
        UpdateView.hideBanner();
        this.reload();
    },

    /* Hämtar en eventuell ny service worker och laddar om sidan. */
    reload() {
        const done = () => window.location.reload();
        if (this.registration) {
            this.registration.update().then(done, done);
        } else {
            done();
        }
    }
};
