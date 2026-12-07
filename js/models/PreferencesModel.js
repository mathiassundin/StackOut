/*
 * MODEL – Spelarens egna inställningar som sparas mellan besöken.
 */
const PreferencesModel = {
    SOUND_KEY: 'stackout_sound',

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
    }
};
