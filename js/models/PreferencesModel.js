/*
 * MODEL – Spelarens egna inställningar som sparas mellan besöken.
 */
const PreferencesModel = {
    SOUND_KEY: 'stackout_sound',
    PILE_STYLE_KEY: 'stackout_pile_style',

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
    }
};
