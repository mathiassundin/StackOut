/*
 * VIEW – Ljud och vibration. Ljuden skapas med Web Audio, så inga ljudfiler behövs.
 * Webbläsare tillåter bara ljud efter att användaren har klickat på sidan; därför
 * startas ljudmotorn i unlock() som anropas vid första klick/tryck.
 */
const SoundView = {
    ctx: null,

    unlock() {
        try {
            if (!this.ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                this.ctx = new AudioCtx();
            }
            if (this.ctx.state === 'suspended') this.ctx.resume();
        } catch (e) {}
    },

    tone(freq, startOffset, duration, type = 'sine', volume = 0.15) {
        const ctx = this.ctx;
        const start = ctx.currentTime + startOffset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.05);
    },

    canPlay() {
        return this.ctx && this.ctx.state === 'running';
    },

    /* Två stigande toner + kort vibration: det är din tur. */
    playTurn() {
        if (this.canPlay()) {
            try {
                this.tone(660, 0, 0.18);
                this.tone(880, 0.12, 0.25);
            } catch (e) {}
        }
        this.vibrate(120);
    },

    /* Lågt surr: ogiltigt drag. */
    playError() {
        if (!this.canPlay()) return;
        try {
            this.tone(170, 0, 0.18, 'square', 0.06);
        } catch (e) {}
    },

    vibrate(pattern) {
        // Vibration utan att användaren har rört sidan blockeras och ger varningar i konsolen.
        const active = navigator.userActivation ? navigator.userActivation.hasBeenActive : true;
        if (active && typeof navigator.vibrate === 'function') {
            try { navigator.vibrate(pattern); } catch (e) {}
        }
    }
};
