/*
 * I18N – Språkstöd (svenska och engelska).
 *
 * Alla texter finns i språkfilerna locales/sv.locale.js och locales/en.locale.js, som
 * registrerar sig med I18n.register(). Språkfilerna är JS i stället för JSON så att de
 * laddas direkt med <script> (fetch av JSON fungerar inte när sidan öppnas som lokal fil,
 * och texterna måste finnas innan något ritas).
 *
 * Språket väljs i den här ordningen:
 *   1. spelarens eget val (flaggorna i menyn), sparat i PreferencesModel,
 *   2. webbläsarens språk: börjar det med "sv" blir det svenska, annars engelska.
 *
 * Språket är helt lokalt. Det som skickas mellan spelarna är nycklar och data (t.ex.
 * systemmeddelanden som { key, params }), så spelare med olika språk kan spela ihop och
 * var och en ser allt på sitt eget språk.
 *
 * I HTML:
 *   data-i18n="nyckel"                text (textContent)
 *   data-i18n-params='{"n": 10}'      värden till {n} i texten
 *   data-i18n-html="nyckel"           betrodd HTML från språkfilen (t.ex. spelguiden)
 *   data-i18n-attr="placeholder:nyckel;title:nyckel"   attribut
 */
const I18n = {
    SUPPORTED: ['sv', 'en'],
    DEFAULT: 'sv',

    dictionaries: {},
    lang: 'sv',
    listeners: [],

    register(lang, dict) {
        this.dictionaries[lang] = dict;
    },

    /* Webbläsarens språk: 'sv' (även 'sv-SE', 'sv-FI' osv.) ger svenska, allt annat engelska. */
    detect() {
        const userLang = navigator.language || navigator.userLanguage;
        if (!userLang) return this.DEFAULT;
        return String(userLang).toLowerCase().startsWith('sv') ? 'sv' : 'en';
    },

    init() {
        const saved = PreferencesModel.getLanguage();
        this.lang = this.SUPPORTED.includes(saved) ? saved : this.detect();
        document.documentElement.lang = this.lang;
        this.apply(document);
    },

    setLanguage(lang) {
        if (!this.SUPPORTED.includes(lang)) return;
        PreferencesModel.setLanguage(lang);
        if (lang === this.lang) return;
        this.lang = lang;
        document.documentElement.lang = lang;
        this.apply(document);
        this.listeners.forEach(fn => {
            try { fn(lang); } catch (e) { console.error(e); }
        });
    },

    onChange(fn) {
        this.listeners.push(fn);
    },

    has(key) {
        return typeof key === 'string' &&
            (key in (this.dictionaries[this.lang] || {}) || key in (this.dictionaries[this.DEFAULT] || {}));
    },

    /* Texten för en nyckel, med {namn} utbytta mot params. Saknas den används svenska, sist nyckeln. */
    t(key, params) {
        const dict = this.dictionaries[this.lang] || {};
        let text = key in dict ? dict[key] : (this.dictionaries[this.DEFAULT] || {})[key];
        if (text === undefined) return key;
        if (params) {
            text = text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
        }
        return text;
    },

    /* Sätter en text och kommer ihåg nyckeln, så att den översätts om när språket byts. */
    setText(el, key, params) {
        if (!el) return;
        el.dataset.i18n = key;
        if (params) el.dataset.i18nParams = JSON.stringify(params);
        else delete el.dataset.i18nParams;
        el.textContent = this.t(key, params);
    },

    /* Sätter text som inte ska översättas om automatiskt (t.ex. text som ritas om ändå). */
    setRawText(el, text) {
        if (!el) return;
        delete el.dataset.i18n;
        delete el.dataset.i18nParams;
        el.textContent = text;
    },

    readParams(el) {
        if (!el.dataset.i18nParams) return undefined;
        try { return JSON.parse(el.dataset.i18nParams); } catch (e) { return undefined; }
    },

    /* Översätter alla märkta element under root. */
    apply(root) {
        root.querySelectorAll('[data-i18n]').forEach(el => {
            el.textContent = this.t(el.dataset.i18n, this.readParams(el));
        });
        root.querySelectorAll('[data-i18n-html]').forEach(el => {
            // Bara text från språkfilerna, aldrig text från spelare.
            el.innerHTML = this.t(el.dataset.i18nHtml);
        });
        root.querySelectorAll('[data-i18n-attr]').forEach(el => {
            el.dataset.i18nAttr.split(';').forEach(pair => {
                const [attr, key] = pair.split(':').map(s => s && s.trim());
                if (attr && key) el.setAttribute(attr, this.t(key));
            });
        });
    }
};
