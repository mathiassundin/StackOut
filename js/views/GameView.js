/*
 * VIEW – Spelbordet: statusbanner, toast, motståndare, mitthögar,
 * egen spelplan, draglogg och vinnarmodalen.
 *
 * Attribut som används av andra vyer:
 *   data-slot         platsen för ett kort/en hög (AnimationView)
 *   data-drag-source  kort som går att dra (DragView)
 *   data-drop         högar man kan släppa kort på (DragView)
 */
const GameView = {
    handlers: {},
    // Vilka drag i loggen som redan har visats (för markeringar och animationer).
    moveTrack: { gameId: null, seq: 0 },
    // Hur många kort handen hade vid förra omritningen (för utdelningsanimationen).
    handTrack: { gameId: null, player: null, size: 0 },
    toastTimer: null,
    // Stökiga högar (spelarens egen inställning) och vilket spel vridningarna hör till.
    messyPiles: false,
    pileSeed: '',
    // Så många kort under det översta syns i en stökig hög.
    PILE_DEPTH: 3,

    el(id) {
        return document.getElementById(id);
    },

    bind(handlers) {
        this.handlers = handlers;
        this.el('leave-game-btn').onclick = () => handlers.onLeaveGame();
        this.el('in-game-menu-btn').onclick = () => handlers.onOpenMenu();
        this.el('sound-toggle-btn').onclick = () => handlers.onToggleSound();
        this.el('pile-style-btn').onclick = () => handlers.onTogglePileStyle();
        this.el('player-stock-top').onclick = () => handlers.onSelectCard('stock', 0);
        document.querySelector('[data-action="return-to-lobby-from-win"]').onclick = () => handlers.onReturnToLobbyFromWin();
    },

    /* ---------- Små UI-element ---------- */

    showToast(text) {
        let el = this.el('toast-banner');
        el.textContent = text;
        el.classList.add('show');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => el.classList.remove('show'), 1500);
    },

    setBannerText(text) {
        let banner = this.el('turn-banner-box');
        if (banner) {
            banner.textContent = text;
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

    setSoundButton(on) {
        const btn = this.el('sound-toggle-btn');
        btn.textContent = on ? '🔊' : '🔇';
        btn.title = on ? 'Ljud på – klicka för att stänga av' : 'Ljud av – klicka för att slå på';
        btn.setAttribute('aria-label', btn.title);
    },

    setPileStyleButton(messy) {
        const btn = this.el('pile-style-btn');
        btn.textContent = messy ? 'Högar: Stökiga' : 'Högar: Raka';
        btn.title = messy
            ? 'Korten i högarna ligger huller om buller – klicka för raka högar'
            : 'Korten i högarna ligger perfekt staplade – klicka för stökiga högar';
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
        return confirm("Vill du verkligen lämna spelet?");
    },

    /* ---------- Vinnarmodal ---------- */

    hideWinnerModal() {
        this.el('winner-modal').style.display = 'none';
    },

    showWinnerModal(title, text, isOnline) {
        this.el('winner-title').textContent = title;
        this.el('winner-text').textContent = text;

        let modalButtons = this.el('winner-modal-buttons');
        if (isOnline) {
            modalButtons.innerHTML = `<button class="btn" style="background: #2563eb;">Tillbaka till Lobby 🏠</button>`;
            modalButtons.firstElementChild.onclick = () => this.handlers.onReturnToLobbyFromWin();
        } else {
            modalButtons.innerHTML = `<button class="btn" style="background: #2563eb;">Tillbaka till Huvudmeny 🏠</button>`;
            modalButtons.firstElementChild.onclick = () => this.handlers.onOpenMenu();
        }

        this.el('winner-modal').style.display = 'flex';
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
     * vm = { state, myPlayerId, gameType, hasLeftGame, gameMode, blitzTimeRemaining, canAct, soundOn, messyPiles }
     */
    render(vm) {
        const { state, myPlayerId, hasLeftGame, gameMode, blitzTimeRemaining, canAct } = vm;

        // Mät upp korten innan de ritas om, så att animationerna vet varifrån korten kommer.
        AnimationView.cancelAll();
        const before = AnimationView.captureRects();
        const newMoves = this.takeNewMoves(state);

        this.el('round-display').textContent = 'Omgång: ' + state.currentRound;
        this.el('deck-count').textContent = 'Draghög: ' + state.deck.length;
        this.el('recycle-count').textContent = 'Kasserade: ' + state.recycleDeck.length;

        this.setMenuButtonVisible(state.gameOver);
        this.setLeaveButtonVisible(!state.gameOver && !hasLeftGame && state.players.length > 0);
        this.setSoundButton(vm.soundOn);
        this.messyPiles = !!vm.messyPiles;
        this.pileSeed = String(state.gameId || '');
        document.body.classList.toggle('messy-piles', this.messyPiles);
        this.setPileStyleButton(this.messyPiles);

        let user = state.players[myPlayerId] || { name: 'Du', stock: [], discards: [[],[],[],[]], hand: [] };
        this.el('local-player-name').textContent = 'Din Spelplan (' + user.name + ')';

        this.renderTurnBanner(state, myPlayerId, gameMode, blitzTimeRemaining);
        this.renderOpponents(state, myPlayerId);
        this.renderCenterPiles(state);
        this.renderOwnStock(state, user, myPlayerId, canAct);
        this.renderOwnDiscards(state, user, myPlayerId, canAct);
        this.renderHand(state, user, myPlayerId, canAct);
        this.renderMoveLog(state, myPlayerId);

        AnimationView.play(newMoves, before, myPlayerId);
        DragView.refreshTargets();
    },

    renderTurnBanner(state, myPlayerId, gameMode, blitzTimeRemaining) {
        let isMyTurn = state.turnIndex === myPlayerId;
        let activePlayer = state.players[state.turnIndex];
        let turnBannerBox = this.el('turn-banner-box');
        let localSection = this.el('local-player-section');

        if (state.gameOver) {
            turnBannerBox.textContent = '🏁 SPELET ÄR SLUT! Vinnare: ' + state.winnerName;
            turnBannerBox.classList.remove('is-my-turn');
            localSection.classList.remove('active-player-board');
        } else if (isMyTurn) {
            let blitzSuffix = (gameMode === 'blitz') ? ` [Blitz: ${blitzTimeRemaining}s]` : '';
            turnBannerBox.textContent = `⭐ DIN TUR! (Omgång ${state.currentRound})${blitzSuffix} - Spela ut kort eller lägg ett kort på din slänghög.`;
            turnBannerBox.classList.add('is-my-turn');
            localSection.classList.add('active-player-board');
        } else {
            let blitzSuffix = (gameMode === 'blitz') ? ` [Blitz: ${blitzTimeRemaining}s]` : '';
            turnBannerBox.textContent = `⏳ VÄNTAR PÅ TUR: Det är ${activePlayer ? activePlayer.name : 'en annan spelare'}s tur.${blitzSuffix}`;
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

    renderOpponents(state, myPlayerId) {
        let oppContainer = this.el('opponents-container');
        oppContainer.innerHTML = '';
        for (let i = 0; i < state.players.length; i++) {
            if (i === myPlayerId) continue;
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
                    <div class="card mini-card card-back" style="margin-right: 2px;" title="Motståndarkort">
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
                            <div class="card mini-card ${CardRenderer.getCardClass(topCard)} ${tilt.cls}" style="${tilt.style}" data-slot="${slot}">
                                ${CardRenderer.renderCardHTML(topCard)}
                            </div>
                        </div>
                        <div class="discard-stack-count">${hog.length} st</div>
                        ${this.historyChipsHTML(hog, '0.6rem', '1px 3px', '80px', '3px')}
                    </div>
                `;
            });

            let badge = '';
            if (opp.isAway) {
                badge = '<span class="away-badge">📵 FRÅNKOPPLAD</span>';
            } else if (isCurrent) {
                badge = '<span style="background: #f59e0b; color: #000; font-size:0.7rem; padding: 2px 6px; border-radius: 4px; font-weight: 800;">SPELAR NU ⭐</span>';
            }

            div.innerHTML = `
                <div style="font-weight:bold; font-size:0.9rem; margin-bottom:0.4rem; display: flex; justify-content: space-between; align-items: center;">
                    <span style="color: ${ViewUtils.escapeHTML(opp.color || '#f8fafc')};">${ViewUtils.escapeHTML(opp.name)}</span>
                    ${badge}
                </div>
                <div style="display:flex; gap:0.5rem; justify-content:space-between; align-items:flex-start; margin-bottom:0.4rem;">
                    <div style="display:flex; flex-direction:column; align-items:center;">
                        <div class="opp-heading">Starthög</div>
                        <div class="card mini-card ${CardRenderer.getCardClass(topStock)}" data-slot="p${i}-stock">
                            ${CardRenderer.renderCardHTML(topStock)}
                        </div>
                        <div class="discard-stack-count" style="color:#38bdf8; font-weight:bold;">${opp.stock.length} kvar</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:center;">
                        <div class="opp-heading">Slänghögar</div>
                        <div style="display:flex; gap:0.3rem;">
                            ${discardsHTML}
                        </div>
                    </div>
                </div>
                <div data-slot="p${i}-hand" style="background: rgba(15, 23, 42, 0.6); padding: 0.3rem; border-radius: 6px; border: 1px solid #1e293b; display: flex; align-items: center; gap: 0.3rem;">
                    <span style="font-size: 0.7rem; color: #94a3b8; font-weight: bold; min-width: 42px;">Hand (${handCount}):</span>
                    <div style="display: flex; flex-wrap: wrap; gap: 2px;">
                        ${opponentHandBacksHTML || '<span style="font-size: 0.7rem; color: #64748b; font-style: italic;">Inga kort</span>'}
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
            btn.innerHTML = topCard ? CardRenderer.renderCardHTML(topCard, 'Hög ' + (index + 1)) : '<span class="card-label">Hög ' + (index + 1) + '</span>';

            let pile = document.createElement('div');
            pile.className = 'pile';
            pile.innerHTML = this.pileUnderHTML(hog, slot, false);
            pile.appendChild(btn);
            centerContainer.appendChild(pile);
        });
    },

    renderOwnStock(state, user, myPlayerId, canAct) {
        this.el('player-stock-count').textContent = 'Kort kvar: ' + user.stock.length;
        let pStockTopEl = this.el('player-stock-top');
        let topUserStock = user.stock.length > 0 ? user.stock[user.stock.length - 1] : null;
        let isStockSelected = state.selectedCard && state.selectedCard.source === 'stock';

        pStockTopEl.className = `card ${CardRenderer.getCardClass(topUserStock)} ${isStockSelected ? 'selected' : ''}`;
        pStockTopEl.innerHTML = CardRenderer.renderCardHTML(topUserStock);
        pStockTopEl.dataset.slot = `p${myPlayerId}-stock`;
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
                        ${CardRenderer.renderCardHTML(topCard, 'Släng ' + (index + 1))}
                    </div>
                </div>
                <div class="discard-stack-count">${hog.length} kort</div>
                ${this.historyChipsHTML(hog, '0.65rem', '1px 4px', '75px', '4px')}
            `;
            const cardEl = wrap.querySelector('.pile > .card:not(.pile-under)');
            cardEl.dataset.slot = slot;
            cardEl.dataset.drop = `discard-${index}`;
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
            btn.onclick = () => this.handlers.onSelectCard('hand', index);
            handContainer.appendChild(btn);
        });
    },

    setDragSource(el, value) {
        if (value) el.dataset.dragSource = value;
        else delete el.dataset.dragSource;
    },

    /* ---------- Draglogg ---------- */

    describeMove(move) {
        const card = move.card && move.card.type === 'joker'
            ? `Joker${move.card.använtVarde && move.to === 'center' ? ' (som ' + move.card.använtVarde + ')' : ''}`
            : (move.card ? String(move.card.value) : 'ett kort');

        let from = '';
        if (move.from === 'stock') from = ' från starthögen';
        else if (move.from === 'discard') from = ` från slänghög ${move.fromIdx + 1}`;

        if (move.to === 'center') {
            let text = `lade ${card}${from} på mitthög ${move.toIdx + 1}`;
            if (move.completed) text += ' – högen nådde 12 och kasserades';
            return text;
        }
        return `slängde ${card} på slänghög ${move.toIdx + 1}${move.forced ? ' (tiden tog slut)' : ''}`;
    },

    renderMoveLog(state, myPlayerId) {
        const list = this.el('move-log-list');
        list.innerHTML = '';
        const log = (state.moveLog || []).slice().reverse();

        if (log.length === 0) {
            const li = document.createElement('li');
            li.className = 'move-log-empty';
            li.textContent = 'Inga drag ännu.';
            list.appendChild(li);
            return;
        }

        log.forEach(move => {
            const li = document.createElement('li');
            const player = state.players[move.player];
            const who = document.createElement('strong');
            who.textContent = move.player === myPlayerId ? 'Du' : move.name;
            who.style.color = (player && player.color) || (move.player === myPlayerId ? Config.PLAYER_COLORS[0] : '#f8fafc');
            li.appendChild(who);
            li.appendChild(document.createTextNode(' ' + this.describeMove(move)));
            if (move.completed) li.classList.add('move-log-completed');
            list.appendChild(li);
        });
    }
};
