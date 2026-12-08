/*
 * VIEW – Spelbordet: statusbanner, toast, motståndare, mitthögar,
 * egen spelplan, draglogg och vinnarmodalen.
 *
 * Attribut som används av andra vyer:
 *   data-slot         platsen för ett kort/en hög (AnimationView)
 *   data-drag-source  kort som går att dra (DragView)
 *   data-drop         högar man kan släppa kort på (DragView)
 *
 * Tillgänglighet: drag och turbyten läses upp via en dold aria-live-region (announce),
 * och alla egna kort/högar går att nå och välja med tangentbordet (Tab + Enter/Mellanslag).
 */
const GameView = {
    handlers: {},
    // Vilka drag i loggen som redan har visats (för markeringar och animationer).
    moveTrack: { gameId: null, seq: 0 },
    // Hur många kort handen hade vid förra omritningen (för utdelningsanimationen).
    handTrack: { gameId: null, player: null, size: 0 },
    toastTimer: null,
    // 'single' eller 'online' (från senaste render), för displayName.
    gameType: null,
    // Stökiga högar (spelarens egen inställning) och vilket spel vridningarna hör till.
    messyPiles: false,
    pileSeed: '',
    // Så många kort under det översta syns i en stökig hög.
    PILE_DEPTH: 3,
    // Tipsknappen: markerade platser och när markeringen försvinner.
    hint: null,
    hintTimer: null,
    // Det bannern visas utifrån (från senaste omritningen).
    bannerVm: null,
    HINT_MS: 4000,
    // Snabbreaktioner vid spelarnas bräden: spelplats -> { text, at }.
    reactions: {},
    reactionTimer: null,
    REACTION_MS: 3500,
    // Fler drag än så här på en gång läses inte upp (t.ex. vid återanslutning).
    MAX_ANNOUNCED_MOVES: 4,

    el(id) {
        return document.getElementById(id);
    },

    /*
     * Namnet som det ska visas. I single player heter man själv Config.SINGLE_PLAYER_NAME
     * internt (så att sparad statistik fungerar oavsett språk), men det visas som "Du"/"You".
     */
    displayName(name) {
        return this.gameType === 'single' && name === Config.SINGLE_PLAYER_NAME ? I18n.t('common.you') : name;
    },

    bind(handlers) {
        this.handlers = handlers;
        this.el('leave-game-btn').onclick = () => handlers.onLeaveGame();
        this.el('in-game-menu-btn').onclick = () => handlers.onOpenMenu();
        this.el('sound-toggle-btn').onclick = () => handlers.onToggleSound();
        this.el('pile-style-btn').onclick = () => handlers.onTogglePileStyle();
        this.el('hint-btn').onclick = () => handlers.onHint();
        this.el('player-stock-top').onclick = () => handlers.onSelectCard('stock', 0);
        // Värdens knappar (muta, ta bort) vid motspelarnas namn ritas om hela tiden, så klicket fångas här.
        this.el('opponents-container').onclick = (event) => {
            const kick = event.target.closest('[data-mod-kick]');
            if (kick) handlers.onKickSeat(parseInt(kick.dataset.modKick, 10));
            const mute = event.target.closest('[data-mod-mute]');
            if (mute) handlers.onToggleMuteSeat(parseInt(mute.dataset.modMute, 10));
        };

        // Tangentbord: Enter/Mellanslag "klickar" på kort som inte är riktiga knappar,
        // och Escape avmarkerar det valda kortet.
        document.addEventListener('keydown', (e) => {
            const t = e.target;
            if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('[role="button"]:not(button)')) {
                e.preventDefault();
                t.click();
            } else if (e.key === 'Escape' && !ViewUtils.isEditableField(t)) {
                handlers.onClearSelection();
            }
        });
    },

    /* Läser upp en text för skärmläsare (syns inte på skärmen). */
    announce(text) {
        const region = this.el('sr-announcer');
        if (!region || !text) return;
        const line = document.createElement('div');
        line.textContent = text;
        region.appendChild(line);
        while (region.children.length > 5) region.firstElementChild.remove();
    },

    /* ---------- Små UI-element ---------- */

    showToast(text) {
        let el = this.el('toast-banner');
        I18n.setRawText(el, text);
        el.classList.add('show');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => el.classList.remove('show'), 1500);
    },

    setBannerText(text) {
        let banner = this.el('turn-banner-box');
        if (banner) {
            I18n.setRawText(banner, text);
        }
    },

    /* Visar/döljer meddelandet om att anslutningen till värden har brutits. */
    setConnectionNotice(text) {
        const el = this.el('connection-notice');
        el.textContent = text || '';
        el.style.display = text ? 'block' : 'none';
    },

    setMenuButtonVisible(visible) {
        this.el('in-game-menu-btn').style.display = visible ? 'inline-block' : 'none';
    },

    setLeaveButtonVisible(visible) {
        this.el('leave-game-btn').style.display = visible ? 'inline-block' : 'none';
    },

    setHintButtonVisible(visible) {
        this.el('hint-btn').style.display = visible ? 'inline-block' : 'none';
    },

    setSoundButton(on) {
        const btn = this.el('sound-toggle-btn');
        btn.textContent = on ? '🔊' : '🔇';
        btn.title = I18n.t(on ? 'sound.onTitle' : 'sound.offTitle');
        btn.setAttribute('aria-label', btn.title);
    },

    setPileStyleButton(messy) {
        const btn = this.el('pile-style-btn');
        btn.textContent = I18n.t(messy ? 'pile.messy' : 'pile.neat');
        btn.title = I18n.t(messy ? 'pile.messyTitle' : 'pile.neatTitle');
        btn.setAttribute('aria-pressed', messy ? 'true' : 'false');
    },

    showGameChat() {
        this.el('game-chat-section').style.display = 'flex';
        this.el('game-layout').classList.add('with-chat');
    },

    hideGameChat() {
        this.el('game-chat-section').style.display = 'none';
        this.el('game-layout').classList.remove('with-chat');
    },

    confirmLeave() {
        return confirm(I18n.t('game.confirmLeave'));
    },

    /* ---------- Vinnarmodal ---------- */

    hideWinnerModal() {
        this.el('winner-modal').style.display = 'none';
    },

    /*
     * opts = {
     *   buttons: [{ label, action: 'play-again' | 'menu' | 'lobby', primary }],
     *   note: text under knapparna (valfri),
     *   summary: { duration, rounds, rows: [{ name, color, isMe, isWinner, left, played, jokers, completed, discarded, stockLeft }] }
     * }
     */
    showWinnerModal(title, text, opts = {}) {
        I18n.setRawText(this.el('winner-title'), title);
        this.el('winner-text').textContent = text;
        this.renderMatchSummary(opts.summary);

        const actions = {
            'play-again': () => this.handlers.onPlayAgain(),
            'menu': () => this.handlers.onOpenMenu(),
            'lobby': () => this.handlers.onReturnToLobbyFromWin()
        };
        let modalButtons = this.el('winner-modal-buttons');
        modalButtons.innerHTML = '';
        (opts.buttons || []).forEach(b => {
            const btn = document.createElement('button');
            btn.className = 'btn';
            btn.style.background = b.primary ? '#16a34a' : '#2563eb';
            btn.textContent = b.label;
            btn.onclick = actions[b.action];
            modalButtons.appendChild(btn);
        });
        const note = this.el('winner-note');
        note.textContent = opts.note || '';
        note.style.display = opts.note ? 'block' : 'none';

        this.el('winner-modal').style.display = 'flex';
        this.announce(`${title} ${text}`);
        if (modalButtons.firstElementChild) modalButtons.firstElementChild.focus({ preventScroll: true });
    },

    /* Sammanfattningen efter matchen: tid, omgångar och en rad per spelare. Bäst i varje kolumn får en stjärna. */
    renderMatchSummary(summary) {
        const box = this.el('winner-summary');
        if (!summary || !summary.rows || summary.rows.length === 0) {
            box.innerHTML = '';
            box.style.display = 'none';
            return;
        }
        const columns = [
            { key: 'played', best: 'max' },
            { key: 'completed', best: 'max' },
            { key: 'jokers', best: 'max' },
            { key: 'stockLeft', best: 'min' }
        ].map(col => ({ ...col, label: I18n.t(`summary.${col.key}`), title: I18n.t(`summary.${col.key}Title`) }));
        const active = summary.rows.filter(r => !r.left);
        const bestOf = {};
        columns.forEach(col => {
            const values = active.map(r => r[col.key]);
            if (values.length < 2) return;
            const best = col.best === 'max' ? Math.max(...values) : Math.min(...values);
            // Ingen stjärna om alla har samma värde eller om bästa värdet är 0 i en "max"-kolumn.
            if (values.every(v => v === best) || (col.best === 'max' && best === 0)) return;
            bestOf[col.key] = best;
        });

        const meta = [];
        if (summary.duration) meta.push(`⏱️ ${summary.duration}`);
        if (summary.rounds) meta.push(`🔁 ${I18n.t(summary.rounds === 1 ? 'summary.roundOne' : 'summary.rounds', { n: summary.rounds })}`);

        let html = `<div class="summary-meta">${meta.join(' · ')}</div>`;
        html += '<div class="summary-scroll"><table class="stats-table summary-table"><thead><tr><th scope="col">' + I18n.t('summary.player') + '</th>';
        columns.forEach(col => { html += `<th scope="col" title="${col.title}">${col.label}</th>`; });
        html += '</tr></thead><tbody>';
        summary.rows.forEach(r => {
            const isSingleSelf = this.gameType === 'single' && r.name === Config.SINGLE_PLAYER_NAME;
            const name = ViewUtils.escapeHTML(this.displayName(r.name)) + (r.isMe && !isSingleSelf ? I18n.t('summary.youSuffix') : '');
            const crown = r.isWinner ? ' 🏆' : '';
            html += `<tr class="${r.isMe ? 'summary-me' : ''}${r.left ? ' summary-left' : ''}">`;
            html += `<th scope="row" style="color:${ViewUtils.escapeHTML(r.color)}">${name}${crown}${r.left ? ` <span class="summary-left-tag">${I18n.t('summary.leftTag')}</span>` : ''}</th>`;
            columns.forEach(col => {
                const value = r.left && col.key === 'stockLeft' ? '–' : r[col.key];
                const star = !r.left && bestOf[col.key] === r[col.key] ? ' ★' : '';
                html += `<td>${value}${star}</td>`;
            });
            html += '</tr>';
        });
        html += '</tbody></table></div>';
        box.innerHTML = html;
        box.style.display = 'block';
    },

    /* ---------- Rendering av spelbordet ---------- */

    /* Dragen som redan finns i loggen ska inte animeras (t.ex. efter återanslutning). */
    resetMoveTracking(state) {
        this.moveTrack = { gameId: state.gameId, seq: state.moveSeq || 0 };
    },

    /* Drag som har tillkommit sedan förra omritningen. */
    takeNewMoves(state) {
        const log = state.moveLog || [];
        if (this.moveTrack.gameId !== state.gameId) {
            this.moveTrack = { gameId: state.gameId, seq: 0 };
        }
        const fresh = log.filter(m => m.seq > this.moveTrack.seq);
        this.moveTrack.seq = Math.max(this.moveTrack.seq, state.moveSeq || 0);
        return fresh;
    },

    /*
     * vm = { state, myPlayerId, gameType, hasLeftGame, gameMode, blitzTimeRemaining, canAct, soundOn, messyPiles, spectating }
     * spectating: åskådare (online) – alla spelare visas som motspelare och den egna spelplanen döljs.
     */
    render(vm) {
        const { state, myPlayerId, hasLeftGame, gameMode, blitzTimeRemaining, canAct } = vm;
        this.gameType = vm.gameType;
        // Bannern ritas också om mellan omritningarna (blitz-klockan, tips), så underlaget sparas.
        const spectating = !!vm.spectating;
        this.bannerVm = { state, myPlayerId, gameMode, blitzTimeRemaining, selectedCard: vm.selectedCard || null, spectating };

        // Mät upp korten innan de ritas om, så att animationerna vet varifrån korten kommer.
        AnimationView.cancelAll();
        const before = AnimationView.captureRects();
        const newMoves = this.takeNewMoves(state);
        // Fokus (tangentbord) flyttas tillbaka till samma plats efter omritningen.
        const focused = document.activeElement;
        const focusedSlot = focused && focused.dataset ? focused.dataset.slot : null;
        // Ett nytt drag gör ett gammalt tips inaktuellt.
        if (newMoves.length > 0) this.clearHint();

        I18n.setText(this.el('round-display'), 'game.round', { n: state.currentRound });
        I18n.setText(this.el('deck-count'), 'game.deck', { n: state.deck.length });
        I18n.setText(this.el('recycle-count'), 'game.recycle', { n: state.recycleDeck.length });

        this.setMenuButtonVisible(state.gameOver);
        this.setLeaveButtonVisible(!state.gameOver && !hasLeftGame && state.players.length > 0);
        this.setHintButtonVisible(!state.gameOver && !hasLeftGame && state.players.length > 0 && !spectating);
        // Åskådaren har ingen egen spelplan, och "Lämna" blir "Sluta titta".
        this.el('local-player-section').style.display = spectating ? 'none' : '';
        I18n.setText(this.el('opponents-title'), spectating ? 'game.players' : 'game.opponents');
        I18n.setText(this.el('leave-game-btn'), spectating ? 'game.stopWatching' : 'game.leave');
        this.setSoundButton(vm.soundOn);
        this.messyPiles = !!vm.messyPiles;
        this.pileSeed = String(state.gameId || '');
        document.body.classList.toggle('messy-piles', this.messyPiles);
        this.setPileStyleButton(this.messyPiles);

        let user = state.players[myPlayerId] || { name: Config.SINGLE_PLAYER_NAME, stock: [], discards: [[],[],[],[]], hand: [] };
        I18n.setText(this.el('local-player-name'), 'game.myBoard', { name: this.displayName(user.name) });

        this.renderTurnBanner();
        this.renderOpponents(state, myPlayerId, vm.moderation || null);
        this.renderCenterPiles(state);
        this.renderOwnStock(state, user, myPlayerId, canAct);
        this.renderOwnDiscards(state, user, myPlayerId, canAct);
        this.renderHand(state, user, myPlayerId, canAct);
        this.renderMoveLog(state, myPlayerId);
        this.el('local-reaction-anchor').dataset.reactionSeat = myPlayerId;
        this.refreshReactions();
        this.applyHint();
        this.announceMoves(newMoves, state, myPlayerId);

        const nowFocused = document.activeElement;
        if (focusedSlot && !(nowFocused && nowFocused.dataset && nowFocused.dataset.slot)) {
            const again = document.querySelector(`[data-slot="${focusedSlot}"]`);
            if (again && again.tabIndex >= 0) again.focus({ preventScroll: true });
        }

        AnimationView.play(newMoves, before, myPlayerId);
        DragView.refreshTargets();
    },

    announceMoves(moves, state, myPlayerId) {
        moves.slice(-this.MAX_ANNOUNCED_MOVES).forEach(move => {
            const who = move.player === myPlayerId ? I18n.t('common.you') : move.name;
            this.announce(I18n.t('move.announce', { who, move: this.describeMove(move) }));
        });
    },

    /* ---------- Tips ---------- */

    /* Markerar platserna (data-slot) i HINT_MS och visar tipset i bannern. */
    showHint(slots, text) {
        this.hint = { slots, text, until: Date.now() + this.HINT_MS };
        this.renderTurnBanner();
        this.announce(text);
        this.applyHint();
        clearTimeout(this.hintTimer);
        this.hintTimer = setTimeout(() => this.clearHint(), this.HINT_MS);
    },

    applyHint() {
        document.querySelectorAll('.hint-glow').forEach(el => el.classList.remove('hint-glow'));
        if (!this.hint || this.hint.until < Date.now()) return;
        this.hint.slots.forEach(slot => {
            const el = document.querySelector(`[data-slot="${slot}"]`);
            if (el) el.classList.add('hint-glow');
        });
    },

    clearHint() {
        const hadHint = !!this.hint;
        this.hint = null;
        clearTimeout(this.hintTimer);
        this.hintTimer = null;
        this.applyHint();
        if (hadHint) this.renderTurnBanner();
    },

    /* ---------- Snabbreaktioner ---------- */

    /* En emojireaktion visas en stund vid spelarens namn. */
    showReaction(seat, text) {
        this.reactions[seat] = { text, at: Date.now() };
        this.refreshReactions();
    },

    /*
     * Ritar bubblorna i alla [data-reaction-seat]. Motståndarna ritas om vid varje uppdatering,
     * så animationen fortsätter där den var (negativ fördröjning) i stället för att börja om.
     */
    refreshReactions() {
        const now = Date.now();
        Object.keys(this.reactions).forEach(seat => {
            if (now - this.reactions[seat].at >= this.REACTION_MS) delete this.reactions[seat];
        });
        document.querySelectorAll('[data-reaction-seat]').forEach(anchor => {
            const r = this.reactions[anchor.dataset.reactionSeat];
            const old = anchor.querySelector('.reaction-bubble');
            if (!r) {
                if (old) old.remove();
                return;
            }
            if (old && old.dataset.at === String(r.at)) return;
            if (old) old.remove();
            const bubble = document.createElement('span');
            bubble.className = 'reaction-bubble';
            bubble.dataset.at = String(r.at);
            bubble.setAttribute('aria-hidden', 'true');
            bubble.style.animationDelay = `-${now - r.at}ms`;
            ChatView.appendRichText(bubble, r.text);
            anchor.appendChild(bubble);
        });
        clearTimeout(this.reactionTimer);
        if (Object.keys(this.reactions).length > 0) {
            this.reactionTimer = setTimeout(() => this.refreshReactions(), 250);
        }
    },

    /* Blitz-klockan: visa den nya tiden utan att rita om hela spelplanen. */
    updateBlitzTime(seconds) {
        if (!this.bannerVm) return;
        this.bannerVm.blitzTimeRemaining = seconds;
        this.renderTurnBanner();
    },

    /*
     * Bannern visas utifrån läget, så att den inte skrivs över vid nästa omritning:
     * på min tur visas det valda kortet, annars ett aktuellt tips, annars "Din tur".
     */
    renderTurnBanner() {
        const b = this.bannerVm;
        if (!b) return;
        const { state, myPlayerId, gameMode, blitzTimeRemaining, selectedCard, spectating } = b;
        let isMyTurn = state.turnIndex === myPlayerId;
        let activePlayer = state.players[state.turnIndex];
        let turnBannerBox = this.el('turn-banner-box');
        let localSection = this.el('local-player-section');

        const blitzSuffix = gameMode === 'blitz' ? I18n.t('banner.blitz', { s: blitzTimeRemaining }) : '';
        if (state.gameOver) {
            I18n.setRawText(turnBannerBox, I18n.t('banner.gameOver', { name: this.displayName(state.winnerName) }));
            turnBannerBox.classList.remove('is-my-turn');
            localSection.classList.remove('active-player-board');
        } else if (spectating) {
            const name = activePlayer ? activePlayer.name : I18n.t('banner.anotherPlayer');
            I18n.setRawText(turnBannerBox, I18n.t('banner.spectating', { name, blitz: blitzSuffix }));
            turnBannerBox.classList.remove('is-my-turn');
            localSection.classList.remove('active-player-board');
        } else if (isMyTurn) {
            let text;
            if (selectedCard) {
                const card = selectedCard.type === 'joker' ? I18n.t('move.joker') : selectedCard.value;
                text = I18n.t('game.selected', { card, blitz: blitzSuffix });
            } else if (this.hint && this.hint.until >= Date.now()) {
                text = this.hint.text + blitzSuffix;
            } else {
                text = I18n.t('banner.myTurn', { round: state.currentRound, blitz: blitzSuffix });
            }
            I18n.setRawText(turnBannerBox, text);
            turnBannerBox.classList.add('is-my-turn');
            localSection.classList.add('active-player-board');
        } else {
            const name = activePlayer ? activePlayer.name : I18n.t('banner.anotherPlayer');
            I18n.setRawText(turnBannerBox, I18n.t('banner.waiting', { name, blitz: blitzSuffix }));
            turnBannerBox.classList.remove('is-my-turn');
            localSection.classList.remove('active-player-board');
        }
    },

    historyChipsHTML(hog, fontSize, padding, maxWidth, marginTop) {
        if (hog.length <= 1) return '';
        let underlyingCards = [...hog].slice(0, hog.length - 1).reverse();
        let html = `<div style="display: flex; gap: 2px; flex-wrap: wrap; justify-content: center; margin-top: ${marginTop}; max-width: ${maxWidth};">`;
        underlyingCards.forEach(function(k) {
            let cClass = CardRenderer.getCardClass(k);
            let txt = CardRenderer.formatCardText(k);
            html += `<span style="font-size: ${fontSize}; padding: ${padding}; border-radius: 3px; font-weight: bold; border: 1px solid rgba(255,255,255,0.2);" class="${cClass}">${txt}</span>`;
        });
        return html + '</div>';
    },

    /* ---------- Högar (raka eller stökiga) ---------- */

    /* Ett tal 0..1 som alltid blir detsamma för samma text, så att ett kort ligger kvar
       likadant i högen vid varje omritning och hos samma spelare. */
    seededRandom(text) {
        let h = 2166136261;
        for (let i = 0; i < text.length; i++) {
            h ^= text.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        h ^= h >>> 16;
        h = Math.imul(h, 0x85ebca6b);
        h ^= h >>> 13;
        h = Math.imul(h, 0xc2b2ae35);
        h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
    },

    /* Vridning och förskjutning för kort nummer `depth` (räknat från botten) i en hög. */
    /* Ungefär vart tredje kort hamnar rakt (bara lite förskjutet), resten på snedden. */
    STRAIGHT_CHANCE: 0.35,

    tiltStyle(slot, depth, mini) {
        const key = `${this.pileSeed}|${slot}|${depth}|`;
        const straight = this.seededRandom(key + 's') < this.STRAIGHT_CHANCE;
        const maxRot = straight ? 0 : (mini ? 8 : 10);
        const maxOff = straight ? (mini ? 1 : 2) : (mini ? 3 : 5);
        const spread = (n, max) => ((this.seededRandom(key + n) * 2 - 1) * max).toFixed(1);
        return `--tilt-r:${spread('r', maxRot)}deg;--tilt-x:${spread('x', maxOff)}px;--tilt-y:${spread('y', maxOff)}px;`;
    },

    /* Klass och stil för det översta kortet i en hög. */
    topTilt(hog, slot, mini) {
        if (!this.messyPiles || hog.length === 0) return { cls: '', style: '' };
        return { cls: 'pile-tilt', style: this.tiltStyle(slot, hog.length - 1, mini) };
    },

    /* Korten närmast under det översta, som sticker fram i en stökig hög. */
    pileUnderHTML(hog, slot, mini) {
        if (!this.messyPiles || hog.length < 2) return '';
        let html = '';
        for (let i = Math.max(0, hog.length - 1 - this.PILE_DEPTH); i < hog.length - 1; i++) {
            const card = hog[i];
            html += `<div class="card pile-under ${mini ? 'mini-card' : ''} ${CardRenderer.getCardClass(card)}" style="${this.tiltStyle(slot, i, mini)}" aria-hidden="true">${CardRenderer.renderCardHTML(card)}</div>`;
        }
        return html;
    },

    /*
     * Motståndarnas spelplatser i turordning sett från den egna platsen: först den som
     * spelar direkt efter mig, sist den som spelar direkt före mig. Har man ingen plats
     * i spelet visas alla i vanlig ordning.
     */
    opponentOrder(playerCount, myPlayerId) {
        const hasSeat = myPlayerId >= 0 && myPlayerId < playerCount;
        const start = hasSeat ? myPlayerId + 1 : 0;
        const order = [];
        for (let k = 0; k < playerCount; k++) {
            const seat = (start + k) % playerCount;
            if (seat !== myPlayerId) order.push(seat);
        }
        return order;
    },

    /* moderation: { canModerate, muted } (se NetworkController.getModerationView), eller null. */
    renderOpponents(state, myPlayerId, moderation = null) {
        let oppContainer = this.el('opponents-container');
        oppContainer.innerHTML = '';
        for (const i of this.opponentOrder(state.players.length, myPlayerId)) {
            let opp = state.players[i];
            if (!opp || opp.isLeft) continue;

            let isCurrent = state.turnIndex === i && !state.gameOver;
            let div = document.createElement('div');
            div.className = 'opponent-card ' + (isCurrent ? 'active-turn' : '') + (opp.isAway ? ' is-away' : '');

            let topStock = opp.stock.length > 0 ? opp.stock[opp.stock.length - 1] : null;

            let handCount = opp.hand ? opp.hand.length : 0;
            let opponentHandBacksHTML = '';
            for (let h = 0; h < handCount; h++) {
                opponentHandBacksHTML += `
                    <div class="card mini-card card-back" style="margin-right: 2px;" title="${I18n.t('opp.cardBack')}" aria-hidden="true">
                        <span style="font-size:0.7rem; opacity:0.7;">🎴</span>
                    </div>
                `;
            }

            let discardsHTML = '';
            opp.discards.forEach((hog, dIdx) => {
                let topCard = hog.length > 0 ? hog[hog.length - 1] : null;
                const slot = `p${i}-discard-${dIdx}`;
                const tilt = this.topTilt(hog, slot, true);
                discardsHTML += `
                    <div class="discard-wrapper">
                        <div class="pile">
                            ${this.pileUnderHTML(hog, slot, true)}
                            <div class="card mini-card ${CardRenderer.getCardClass(topCard)} ${tilt.cls}" style="${tilt.style}" data-slot="${slot}" role="img" aria-label="${I18n.t('opp.discardAria', { n: dIdx + 1, card: CardRenderer.speakCard(topCard), count: hog.length })}">
                                ${CardRenderer.renderCardHTML(topCard)}
                            </div>
                        </div>
                        <div class="discard-stack-count">${I18n.t('opp.discardCount', { n: hog.length })}</div>
                        ${this.historyChipsHTML(hog, '0.6rem', '1px 3px', '80px', '3px')}
                    </div>
                `;
            });

            let badge = '';
            if (opp.isAway) {
                badge = `<span class="away-badge">${I18n.t('opp.away')}</span>`;
            } else if (isCurrent) {
                badge = `<span style="background: #f59e0b; color: #000; font-size:0.7rem; padding: 2px 6px; border-radius: 4px; font-weight: 800;">${I18n.t('opp.playing')}</span>`;
            }

            const isMuted = !!moderation && moderation.muted.includes(String(opp.name).trim().toLowerCase());
            let modHTML = isMuted ? ` <span class="muted-mark" title="${ViewUtils.escapeHTML(I18n.t('lobby.mutedMark'))}" aria-label="${ViewUtils.escapeHTML(I18n.t('lobby.mutedMark'))}">🔇</span>` : '';
            if (moderation && moderation.canModerate && !opp.isBot) {
                const muteKey = isMuted ? 'lobby.unmute' : 'lobby.mute';
                modHTML += ` <button class="opp-mod-btn" data-mod-mute="${i}" title="${ViewUtils.escapeHTML(I18n.t(muteKey + 'Title'))}" aria-label="${ViewUtils.escapeHTML(I18n.t(muteKey + 'Aria', { name: opp.name }))}">${isMuted ? '🔈' : '🔇'}</button>`;
                modHTML += `<button class="opp-mod-btn" data-mod-kick="${i}" title="${ViewUtils.escapeHTML(I18n.t('lobby.kickTitle'))}" aria-label="${ViewUtils.escapeHTML(I18n.t('lobby.kickAria', { name: opp.name }))}">🦶</button>`;
            }

            div.innerHTML = `
                <div style="font-weight:bold; font-size:0.9rem; margin-bottom:0.4rem; display: flex; justify-content: space-between; align-items: center;">
                    <span><span class="reaction-anchor" data-reaction-seat="${i}" style="color: ${ViewUtils.escapeHTML(opp.color || '#f8fafc')};">${ViewUtils.escapeHTML(opp.name)}</span>${modHTML}</span>
                    ${badge}
                </div>
                <div style="display:flex; gap:0.5rem; justify-content:space-between; align-items:flex-start; margin-bottom:0.4rem;">
                    <div style="display:flex; flex-direction:column; align-items:center;">
                        <div class="opp-heading">${I18n.t('opp.stock')}</div>
                        <div class="card mini-card ${CardRenderer.getCardClass(topStock)}" data-slot="p${i}-stock" role="img" aria-label="${I18n.t('opp.stockAria', { card: CardRenderer.speakCard(topStock), count: opp.stock.length })}">
                            ${CardRenderer.renderCardHTML(topStock)}
                        </div>
                        <div class="discard-stack-count" style="color:#38bdf8; font-weight:bold;">${I18n.t('opp.stockLeft', { n: opp.stock.length })}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:center;">
                        <div class="opp-heading">${I18n.t('opp.discards')}</div>
                        <div style="display:flex; gap:0.3rem;">
                            ${discardsHTML}
                        </div>
                    </div>
                </div>
                <div data-slot="p${i}-hand" aria-label="${I18n.t('opp.handAria', { n: handCount })}" style="background: rgba(15, 23, 42, 0.6); padding: 0.3rem; border-radius: 6px; border: 1px solid #1e293b; display: flex; align-items: center; gap: 0.3rem;">
                    <span style="font-size: 0.7rem; color: #94a3b8; font-weight: bold; min-width: 42px;">${I18n.t('opp.hand', { n: handCount })}</span>
                    <div style="display: flex; flex-wrap: wrap; gap: 2px;">
                        ${opponentHandBacksHTML || `<span style="font-size: 0.7rem; color: #64748b; font-style: italic;">${I18n.t('opp.noCards')}</span>`}
                    </div>
                </div>
            `;
            oppContainer.appendChild(div);
        }
    },

    renderCenterPiles(state) {
        let centerContainer = this.el('center-piles-container');
        centerContainer.innerHTML = '';
        state.centerPiles.forEach((hog, index) => {
            let topCard = hog.length > 0 ? hog[hog.length - 1] : null;
            const slot = `center-${index}`;
            const tilt = this.topTilt(hog, slot, false);
            let btn = document.createElement('button');
            btn.className = `card ${topCard ? CardRenderer.getCardClass(topCard) : 'empty-slot'} ${tilt.cls}`;
            btn.style.cssText = tilt.style;
            btn.dataset.slot = slot;
            btn.dataset.drop = slot;
            btn.onclick = () => this.handlers.onPlayToCenter(index);
            const pileLabel = I18n.t('center.label', { n: index + 1 });
            btn.setAttribute('aria-label', I18n.t('center.aria', { n: index + 1, card: CardRenderer.speakCard(topCard) }));
            btn.innerHTML = topCard ? CardRenderer.renderCardHTML(topCard, pileLabel) : `<span class="card-label">${pileLabel}</span>`;

            let pile = document.createElement('div');
            pile.className = 'pile';
            pile.innerHTML = this.pileUnderHTML(hog, slot, false);
            pile.appendChild(btn);
            centerContainer.appendChild(pile);
        });
    },

    renderOwnStock(state, user, myPlayerId, canAct) {
        I18n.setText(this.el('player-stock-count'), 'game.cardsLeft', { n: user.stock.length });
        let pStockTopEl = this.el('player-stock-top');
        let topUserStock = user.stock.length > 0 ? user.stock[user.stock.length - 1] : null;
        let isStockSelected = state.selectedCard && state.selectedCard.source === 'stock';

        delete pStockTopEl.dataset.i18n;
        pStockTopEl.className = `card ${CardRenderer.getCardClass(topUserStock)} ${isStockSelected ? 'selected' : ''}`;
        pStockTopEl.innerHTML = CardRenderer.renderCardHTML(topUserStock);
        pStockTopEl.dataset.slot = `p${myPlayerId}-stock`;
        pStockTopEl.setAttribute('role', 'button');
        pStockTopEl.tabIndex = 0;
        pStockTopEl.setAttribute('aria-label', I18n.t('own.stockAria', {
            card: CardRenderer.speakCard(topUserStock), count: user.stock.length, sel: isStockSelected ? I18n.t('own.selected') : ''
        }));
        this.setDragSource(pStockTopEl, canAct && topUserStock ? 'stock-0' : null);
    },

    renderOwnDiscards(state, user, myPlayerId, canAct) {
        let discardsContainer = this.el('player-discards-container');
        discardsContainer.innerHTML = '';
        user.discards.forEach((hog, index) => {
            let topCard = hog.length > 0 ? hog[hog.length - 1] : null;
            let isSel = state.selectedCard && state.selectedCard.source === 'discard' && state.selectedCard.index === index;

            const slot = `p${myPlayerId}-discard-${index}`;
            const tilt = this.topTilt(hog, slot, false);
            let wrap = document.createElement('div');
            wrap.className = 'discard-wrapper';
            wrap.innerHTML = `
                <div class="pile">
                    ${this.pileUnderHTML(hog, slot, false)}
                    <div class="card ${CardRenderer.getCardClass(topCard)} ${isSel ? 'selected' : ''} ${tilt.cls}" style="${tilt.style}">
                        ${CardRenderer.renderCardHTML(topCard, I18n.t('own.discardLabel', { n: index + 1 }))}
                    </div>
                </div>
                <div class="discard-stack-count">${I18n.t('own.discardCount', { n: hog.length })}</div>
                ${this.historyChipsHTML(hog, '0.65rem', '1px 4px', '75px', '4px')}
            `;
            const cardEl = wrap.querySelector('.pile > .card:not(.pile-under)');
            cardEl.dataset.slot = slot;
            cardEl.dataset.drop = `discard-${index}`;
            cardEl.setAttribute('role', 'button');
            cardEl.tabIndex = 0;
            cardEl.setAttribute('aria-label', I18n.t('own.discardAria', {
                n: index + 1, card: CardRenderer.speakCard(topCard), count: hog.length, sel: isSel ? I18n.t('own.selected') : ''
            }));
            this.setDragSource(cardEl, canAct && topCard ? `discard-${index}` : null);
            cardEl.onclick = () => this.handlers.onOwnDiscard(index);
            discardsContainer.appendChild(wrap);
        });
    },

    renderHand(state, user, myPlayerId, canAct) {
        let handContainer = this.el('player-hand-container');
        handContainer.dataset.slot = `p${myPlayerId}-hand`;
        handContainer.innerHTML = '';

        // Nya kort i handen (utdelning) glider in. Samma spel och spelare jämförs med förra gången.
        const track = this.handTrack;
        const sameHand = track.gameId === state.gameId && track.player === myPlayerId;
        const firstNew = sameHand ? track.size : 0;
        this.handTrack = { gameId: state.gameId, player: myPlayerId, size: user.hand.length };

        user.hand.forEach((card, index) => {
            let isSelected = state.selectedCard && state.selectedCard.source === 'hand' && state.selectedCard.index === index;
            let btn = document.createElement('button');
            btn.id = 'btn-hand-' + index;
            btn.className = `card ${CardRenderer.getCardClass(card)} ${isSelected ? 'selected' : ''}`;
            if (index >= firstNew) {
                btn.classList.add('card-deal');
                btn.style.animationDelay = ((index - firstNew) * 70) + 'ms';
            }
            btn.dataset.slot = `p${myPlayerId}-hand-${index}`;
            this.setDragSource(btn, canAct ? `hand-${index}` : null);
            btn.innerHTML = CardRenderer.renderCardHTML(card);
            btn.setAttribute('aria-label', I18n.t('own.handAria', { card: CardRenderer.speakCard(card), sel: isSelected ? I18n.t('own.selectedCard') : '' }));
            btn.onclick = () => this.handlers.onSelectCard('hand', index);
            handContainer.appendChild(btn);
        });
    },

    setDragSource(el, value) {
        if (value) el.dataset.dragSource = value;
        else delete el.dataset.dragSource;
    },

    /* ---------- Draglogg ---------- */

    /* Draget som text på spelarens eget språk. Loggen innehåller bara data, så alla ser den på sitt språk. */
    describeMove(move) {
        let card;
        if (move.card && move.card.type === 'joker') {
            card = move.card.använtVarde && move.to === 'center'
                ? I18n.t('move.jokerAs', { n: move.card.använtVarde })
                : I18n.t('move.joker');
        } else {
            card = move.card ? String(move.card.value) : I18n.t('move.aCard');
        }

        let from = '';
        if (move.from === 'stock') from = I18n.t('move.fromStock');
        else if (move.from === 'discard') from = I18n.t('move.fromDiscard', { n: move.fromIdx + 1 });

        if (move.to === 'center') {
            let text = I18n.t('move.toCenter', { card, from, n: move.toIdx + 1 });
            if (move.completed) text += I18n.t('move.completed');
            return text;
        }
        return I18n.t('move.toDiscard', { card, n: move.toIdx + 1 }) + (move.forced ? I18n.t('move.forced') : '');
    },

    renderMoveLog(state, myPlayerId) {
        const list = this.el('move-log-list');
        list.innerHTML = '';
        const log = (state.moveLog || []).slice().reverse();

        if (log.length === 0) {
            const li = document.createElement('li');
            li.className = 'move-log-empty';
            li.textContent = I18n.t('moveLog.empty');
            list.appendChild(li);
            return;
        }

        log.forEach(move => {
            const li = document.createElement('li');
            const player = state.players[move.player];
            const who = document.createElement('strong');
            who.textContent = move.player === myPlayerId ? I18n.t('common.you') : move.name;
            who.style.color = (player && player.color) || (move.player === myPlayerId ? Config.PLAYER_COLORS[0] : '#f8fafc');
            li.appendChild(who);
            li.appendChild(document.createTextNode(' ' + this.describeMove(move)));
            if (move.completed) li.classList.add('move-log-completed');
            list.appendChild(li);
        });
    }
};
