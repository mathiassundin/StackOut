/*
 * VIEW – Dra-och-släpp av kort med Pointer Events (fungerar med mus, finger och penna).
 * Klick fungerar som förut; ett drag startar först när pekaren flyttats en bit.
 *
 * Kort som går att dra har attributet data-drag-source="hand-2" / "stock-0" / "discard-1".
 * Högar man kan släppa på har data-drop="center-0" / "discard-3".
 * Vyn frågar controllern vilka högar som är giltiga och meddelar den när kortet släpps.
 */
const DragView = {
    THRESHOLD_PX: 8,
    RETURN_MS: 180,
    // Det räcker att det dragna kortet överlappar högen så här många pixlar (både på bredden och höjden).
    TOUCH_PX: 4,
    // Nära skärmens över-/underkant skrollar sidan, så att man når högar utanför skärmen (mobil).
    EDGE_PX: 70,
    EDGE_SCROLL_PX: 14,

    handlers: null,
    drag: null,

    bind(handlers) {
        this.handlers = handlers;
        document.addEventListener('pointerdown', (e) => this.onDown(e));
        document.addEventListener('pointermove', (e) => this.onMove(e), { passive: false });
        document.addEventListener('pointerup', (e) => this.onUp(e));
        document.addEventListener('pointercancel', () => this.cancel());
        window.addEventListener('blur', () => this.cancel());
    },

    parse(value) {
        const [type, idx] = String(value).split('-');
        return { type, index: parseInt(idx, 10) };
    },

    onDown(e) {
        if (this.drag || e.button !== 0) return;
        const el = e.target.closest && e.target.closest('[data-drag-source]');
        if (!el) return;
        const src = this.parse(el.dataset.dragSource);
        this.drag = {
            source: src.type,
            index: src.index,
            el,
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            active: false,
            targets: [],
            hover: null
        };
    },

    onMove(e) {
        const d = this.drag;
        if (!d || e.pointerId !== d.pointerId) return;

        if (!d.active) {
            const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
            if (dist < this.THRESHOLD_PX) return;
            if (!this.start()) {
                this.drag = null;
                return;
            }
        }
        e.preventDefault();
        d.lastX = e.clientX;
        d.lastY = e.clientY;
        this.moveGhost(e.clientX, e.clientY);
        this.updateHover(e.clientX, e.clientY);
        this.updateEdgeScroll(e.clientY);
    },

    updateEdgeScroll(y) {
        const d = this.drag;
        let dir = 0;
        if (y < this.EDGE_PX) dir = -1;
        else if (y > window.innerHeight - this.EDGE_PX) dir = 1;
        d.edgeDir = dir;
        if (dir && !d.edgeLoop) {
            d.edgeLoop = true;
            const step = () => {
                if (this.drag !== d || !d.edgeDir) {
                    d.edgeLoop = false;
                    return;
                }
                window.scrollBy(0, d.edgeDir * this.EDGE_SCROLL_PX);
                this.updateHover(d.lastX, d.lastY);
                requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        }
    },

    start() {
        const d = this.drag;
        if (!this.handlers.canDrag(d.source, d.index)) return false;

        // Ett snett kort (stökig hög) har en större ram än själva kortet: utgå från kortets
        // egen storlek, centrerad där det ligger.
        const box = d.el.getBoundingClientRect();
        const w = d.el.offsetWidth || box.width;
        const h = d.el.offsetHeight || box.height;
        const rect = { left: box.left + (box.width - w) / 2, top: box.top + (box.height - h) / 2, width: w, height: h };
        const ghost = d.el.cloneNode(true);
        ghost.removeAttribute('id');
        ghost.removeAttribute('data-slot');
        ghost.removeAttribute('data-drag-source');
        ghost.removeAttribute('data-drop');
        ghost.classList.remove('selected', 'card-deal', 'card-highlight-target', 'drop-valid', 'drop-hover', 'pile-tilt');
        ghost.classList.add('drag-ghost');
        ghost.style.left = rect.left + 'px';
        ghost.style.top = rect.top + 'px';
        ghost.style.width = rect.width + 'px';
        ghost.style.height = rect.height + 'px';
        CardRenderer.copyTextSizes(d.el, ghost);
        document.body.appendChild(ghost);

        d.active = true;
        d.ghost = ghost;
        d.originRect = rect;
        // Kortet följer pekaren från den punkt där man tog tag i det.
        d.offsetX = d.startX - rect.left;
        d.offsetY = d.startY - rect.top;
        d.targets = this.handlers.getDropTargets(d.source, d.index);
        d.el.classList.add('drag-origin');
        document.body.classList.add('is-dragging');
        this.refreshTargets();
        return true;
    },

    moveGhost(x, y) {
        const d = this.drag;
        d.ghost.style.left = (x - d.offsetX) + 'px';
        d.ghost.style.top = (y - d.offsetY) + 'px';
    },

    /* Markera giltiga högar. Anropas också efter varje omritning av spelbordet. */
    refreshTargets() {
        document.querySelectorAll('.drop-valid, .drop-hover').forEach(el => el.classList.remove('drop-valid', 'drop-hover'));
        const d = this.drag;
        if (!d || !d.active) return;
        d.targets.forEach(t => {
            const el = document.querySelector(`[data-drop="${t}"]`);
            if (el) el.classList.add('drop-valid');
        });
        if (d.hover) {
            const el = document.querySelector(`[data-drop="${d.hover}"]`);
            if (el) el.classList.add('drop-hover');
        }
        // Ursprungskortet kan ha ritats om under draget.
        const origin = document.querySelector(`[data-drag-source="${d.source}-${d.index}"]`);
        if (origin) {
            d.el = origin;
            origin.classList.add('drag-origin');
        }
    },

    /*
     * Den giltiga hög som det dragna kortet nuddar, eller null.
     * Nuddar kortet flera högar vinner den med störst överlapp. Står pekaren
     * direkt över en giltig hög gäller den alltid.
     */
    targetAt(x, y) {
        const d = this.drag;
        const under = document.elementFromPoint(x, y);
        const pointed = under && under.closest('[data-drop]');
        if (pointed && d.targets.includes(pointed.dataset.drop)) return pointed.dataset.drop;

        const g = d.ghost.getBoundingClientRect();
        let best = null;
        let bestArea = 0;
        d.targets.forEach(t => {
            const el = document.querySelector(`[data-drop="${t}"]`);
            if (!el) return;
            const r = el.getBoundingClientRect();
            const overlapX = Math.min(g.right, r.right) - Math.max(g.left, r.left);
            const overlapY = Math.min(g.bottom, r.bottom) - Math.max(g.top, r.top);
            if (overlapX < this.TOUCH_PX || overlapY < this.TOUCH_PX) return;
            if (overlapX * overlapY > bestArea) {
                bestArea = overlapX * overlapY;
                best = t;
            }
        });
        return best;
    },

    updateHover(x, y) {
        const d = this.drag;
        const hover = this.targetAt(x, y);
        if (hover === d.hover) return;
        d.hover = hover;
        this.refreshTargets();
    },

    onUp(e) {
        const d = this.drag;
        if (!d || e.pointerId !== d.pointerId) return;
        if (!d.active) {
            // Inget drag: klicket hanteras som vanligt av knappen.
            this.drag = null;
            return;
        }

        this.moveGhost(e.clientX, e.clientY);
        const target = this.targetAt(e.clientX, e.clientY);
        let success = false;
        if (target) {
            const t = this.parse(target);
            AnimationView.skipOwnFlight = true;
            success = this.handlers.onDrop(d.source, d.index, t.type, t.index);
            if (!success) AnimationView.skipOwnFlight = false;
        }
        this.finish(!success);
    },

    finish(returnToOrigin) {
        const d = this.drag;
        this.drag = null;
        document.body.classList.remove('is-dragging');
        document.querySelectorAll('.drag-origin').forEach(el => el.classList.remove('drag-origin'));
        this.refreshTargets();
        if (!d || !d.ghost) return;

        const ghost = d.ghost;
        if (returnToOrigin && typeof ghost.animate === 'function' && !AnimationView.reducedMotion()) {
            const dx = d.originRect.left - parseFloat(ghost.style.left);
            const dy = d.originRect.top - parseFloat(ghost.style.top);
            const anim = ghost.animate(
                [{ transform: 'translate(0, 0)' }, { transform: `translate(${dx}px, ${dy}px)` }],
                { duration: this.RETURN_MS, easing: 'ease-out', fill: 'forwards' }
            );
            anim.onfinish = () => ghost.remove();
        } else {
            ghost.remove();
        }
    },

    cancel() {
        if (this.drag) this.finish(true);
    }
};
