/*
 * VIEW – Roliga effekter som startas från konsolen (se ConsoleController):
 * konfetti över hela skärmen och discoläge där korten byter färg.
 */
const EffectsView = {
    CONFETTI_COUNT: 160,
    CONFETTI_MS: 3800,
    // Kortens färger, så att konfettin ser ut att komma från spelet.
    CONFETTI_COLORS: ['#38bdf8', '#4ade80', '#f87171', '#f59e0b', '#facc15', '#f8fafc'],

    reducedMotion() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    },

    confetti() {
        const layer = document.createElement('div');
        layer.className = 'confetti-layer';
        layer.setAttribute('aria-hidden', 'true');
        // Den som har valt reducerad rörelse får en mycket mindre skur.
        const count = this.reducedMotion() ? 20 : this.CONFETTI_COUNT;
        for (let i = 0; i < count; i++) {
            const piece = document.createElement('span');
            piece.className = 'confetti-piece';
            piece.style.left = (Math.random() * 100) + 'vw';
            piece.style.background = this.CONFETTI_COLORS[i % this.CONFETTI_COLORS.length];
            piece.style.setProperty('--drift', ((Math.random() * 2 - 1) * 25) + 'vw');
            piece.style.setProperty('--spin', ((Math.random() * 2 - 1) * 900) + 'deg');
            piece.style.animationDelay = (Math.random() * 900) + 'ms';
            piece.style.animationDuration = (2200 + Math.random() * 1600) + 'ms';
            if (i % 3 === 0) piece.style.borderRadius = '50%';
            layer.appendChild(piece);
        }
        document.body.appendChild(layer);
        setTimeout(() => layer.remove(), this.CONFETTI_MS + 1000);
    },

    /* Slår på/av discoläget. Returnerar true om det är på. */
    toggleDisco() {
        return document.body.classList.toggle('disco');
    }
};
