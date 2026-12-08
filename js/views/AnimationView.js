/*
 * VIEW – Animationer för drag: ett kort "flyger" från där det spelades till målhögen,
 * målhögen pulserar när kortet landar och en mitthög som når 12 får en effekt.
 *
 * Spelbordet ritas om helt vid varje uppdatering, så platserna mäts upp före
 * omritningen (captureRects) och flygningen startar från den gamla platsen.
 * Elementen hittas via attributet data-slot, t.ex. "p1-stock", "p0-hand-2", "center-3".
 *
 * Den som har valt "reducerad rörelse" i sitt system får inga flygningar,
 * bara markeringen på målhögen (och den stängs av i CSS).
 */
const AnimationView = {
    FLIGHT_MS: 420,
    STAGGER_MS: 260,
    // Fler drag än så här på en gång animeras inte (t.ex. vid återanslutning).
    MAX_FLIGHTS: 8,

    runId: 0,
    overlays: [],
    hidden: [],
    // Sätts när kortet redan har dragits till målet med musen/fingret.
    skipOwnFlight: false,

    reducedMotion() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    },

    canAnimate() {
        return !this.reducedMotion() && typeof Element.prototype.animate === 'function';
    },

    slotEl(key) {
        return document.querySelector(`[data-slot="${key}"]`);
    },

    captureRects() {
        const rects = {};
        document.querySelectorAll('[data-slot]').forEach(el => {
            rects[el.dataset.slot] = el.getBoundingClientRect();
        });
        return rects;
    },

    /* Avbryt pågående animationer (anropas innan spelbordet ritas om). */
    cancelAll() {
        this.runId++;
        this.overlays.forEach(el => el.remove());
        this.overlays = [];
        this.hidden.forEach(el => { el.style.visibility = ''; });
        this.hidden = [];
    },

    targetKey(move) {
        return move.to === 'center' ? `center-${move.toIdx}` : `p${move.player}-discard-${move.toIdx}`;
    },

    sourceKeys(move, myPlayerId) {
        const p = `p${move.player}`;
        if (move.from === 'stock') return [`${p}-stock`];
        if (move.from === 'discard') return [`${p}-discard-${move.fromIdx}`];
        if (move.player === myPlayerId) return [`${p}-hand-${move.fromIdx}`, `${p}-hand`];
        return [`${p}-hand`];
    },

    sourceRect(move, before, myPlayerId) {
        for (const key of this.sourceKeys(move, myPlayerId)) {
            if (before[key]) return before[key];
            const el = this.slotEl(key);
            if (el) return el.getBoundingClientRect();
        }
        return null;
    },

    /*
     * Spelar upp nya drag i tur och ordning.
     * moves: nya poster ur dragloggen, before: platser uppmätta före omritningen.
     */
    play(moves, before, myPlayerId) {
        if (!moves.length) return;
        // En gäst ritar om direkt när kortet släpps, men draget kommer först med värdens svar.
        // Flaggan sparas därför tills det egna draget faktiskt dyker upp.
        const skipOwn = this.skipOwnFlight && moves.some(m => m.player === myPlayerId);
        if (skipOwn) this.skipOwnFlight = false;

        const runId = this.runId;
        const animate = this.canAnimate();
        const recent = moves.slice(-this.MAX_FLIGHTS);

        // Sista draget till varje hög avgör när högen visas igen.
        const lastForTarget = {};
        recent.forEach((m, i) => { lastForTarget[this.targetKey(m)] = i; });
        const ghostsForTarget = {};
        let flightNo = 0;
        let ownSkipped = false;

        recent.forEach((move, i) => {
            const key = this.targetKey(move);
            const isLast = lastForTarget[key] === i;

            const land = () => {
                if (runId !== this.runId) return;
                if (isLast) {
                    (ghostsForTarget[key] || []).forEach(g => g.remove());
                    const el = this.slotEl(key);
                    if (el) {
                        el.style.visibility = '';
                        el.classList.add('card-highlight-target');
                    }
                }
                if (move.completed && animate) this.burst(key);
            };

            const skipThis = skipOwn && !ownSkipped && move.player === myPlayerId;
            if (skipThis) ownSkipped = true;

            const targetEl = this.slotEl(key);
            const from = this.sourceRect(move, before, myPlayerId);
            if (!animate || skipThis || !targetEl || !from || !move.card) {
                land();
                return;
            }

            // Ligger målkortet snett (stökig hög) är ramen större än kortet: använd kortets
            // egen storlek, centrerad i ramen, och låt det flygande kortet vrida sig på plats.
            const box = targetEl.getBoundingClientRect();
            const w = targetEl.offsetWidth || box.width;
            const h = targetEl.offsetHeight || box.height;
            const to = { left: box.left + (box.width - w) / 2, top: box.top + (box.height - h) / 2, width: w, height: h };
            const tilt = targetEl.style.getPropertyValue('--tilt-r').trim() || '0deg';
            if (to.width === 0 || from.width === 0) {
                land();
                return;
            }

            if (targetEl.style.visibility !== 'hidden') {
                targetEl.style.visibility = 'hidden';
                this.hidden.push(targetEl);
            }

            const ghost = document.createElement('div');
            ghost.className = `card flying-card ${CardRenderer.getCardClass(move.card)}`;
            if (targetEl.classList.contains('mini-card')) ghost.classList.add('mini-card');
            ghost.innerHTML = CardRenderer.renderCardHTML(move.card, '');
            CardRenderer.copyTextSizes(targetEl, ghost);
            ghost.style.left = to.left + 'px';
            ghost.style.top = to.top + 'px';
            ghost.style.width = to.width + 'px';
            ghost.style.height = to.height + 'px';
            document.body.appendChild(ghost);
            this.overlays.push(ghost);
            (ghostsForTarget[key] = ghostsForTarget[key] || []).push(ghost);

            const dx = (from.left + from.width / 2) - (to.left + to.width / 2);
            const dy = (from.top + from.height / 2) - (to.top + to.height / 2);
            const scale = Math.max(0.5, Math.min(1.2, Math.min(from.width / to.width, from.height / to.height)));

            const anim = ghost.animate([
                { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, rotate: '0deg', opacity: 0.85 },
                { transform: 'translate(0, 0) scale(1.08)', rotate: tilt, opacity: 1, offset: 0.85 },
                { transform: 'translate(0, 0) scale(1)', rotate: tilt, opacity: 1 }
            ], {
                duration: this.FLIGHT_MS,
                delay: flightNo * this.STAGGER_MS,
                easing: 'cubic-bezier(.2, .8, .2, 1)',
                fill: 'both'
            });
            flightNo++;
            anim.onfinish = land;
        });
    },

    /* Effekt när en mitthög når 12 och kasseras. */
    burst(key) {
        const el = this.slotEl(key);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const div = document.createElement('div');
        div.className = 'pile-burst';
        div.textContent = '12 ✓';
        div.style.left = (r.left + r.width / 2) + 'px';
        div.style.top = (r.top + r.height / 2) + 'px';
        document.body.appendChild(div);
        this.overlays.push(div);
        div.addEventListener('animationend', () => div.remove());
    }
};
