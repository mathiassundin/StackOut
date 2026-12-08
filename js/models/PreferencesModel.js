/*
 * MODEL – Spelarens egna inställningar som sparas mellan besöken.
 */
const PreferencesModel = {
    SOUND_KEY: 'stackout_sound',
    PILE_STYLE_KEY: 'stackout_pile_style',
    LANGUAGE_KEY: 'stackout_language',

    isSoundOn() {
        try {
            return localStorage.getItem(this.SOUND_KEY) !== 'off';
        } catch (e) {
            return true;
        }
    },

    setSoundOn(on) {
        try {
            localStorage.setItem(this.SOUND_KEY, on ? 'on' : 'off');
        } catch (e) {}
    },

    /* Stökiga högar: korten i högarna ligger lite huller om buller i stället för perfekt staplade. */
    isMessyPiles() {
        try {
            return localStorage.getItem(this.PILE_STYLE_KEY) === 'messy';
        } catch (e) {
            return false;
        }
    },

    setMessyPiles(on) {
        try {
            localStorage.setItem(this.PILE_STYLE_KEY, on ? 'messy' : 'neat');
        } catch (e) {}
    },

    /* Språket som spelaren själv har valt med flaggorna, eller null (då styr webbläsarens språk). */
    getLanguage() {
        try {
            return localStorage.getItem(this.LANGUAGE_KEY);
        } catch (e) {
            return null;
        }
    },

    setLanguage(lang) {
        try {
            localStorage.setItem(this.LANGUAGE_KEY, lang);
        } catch (e) {}
    }
};
