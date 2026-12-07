/*
 * VIEW – Spelbordet: statusbanner, toast, motståndare, mitthögar,
 * egen spelplan och vinnarmodalen.
 */
const GameView = {
    handlers: {},

    el(id) {
        return document.getElementById(id);
    },

    bind(handlers) {
        this.handlers = handlers;
        this.el('leave-game-btn').onclick = () => handlers.onLeaveGame();
        this.el('in-game-menu-btn').onclick = () => handlers.onOpenMenu();
        this.el('player-stock-top').onclick = () => handlers.onSelectCard('stock', 0);
        document.querySelector('[data-action="return-to-lobby-from-win"]').onclick = () => handlers.onReturnToLobbyFromWin();
    },

    /* ---------- Små UI-element ---------- */

    showToast(text) {
        let el = this.el('toast-banner');
        el.textContent = text;
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 1500);
    },

    setBannerText(text) {
        let banner = this.el('turn-banner-box');
        if (banner) {
            banner.textContent = text;
        }
    },

    setMenuButtonVisible(visible) {
        this.el('in-game-menu-btn').style.display = visible ? 'inline-block' : 'none';
    },

    setLeaveButtonVisible(visible) {
        this.el('leave-game-btn').style.display = visible ? 'inline-block' : 'none';
    },

    showGameChat() {
        this.el('game-chat-section').style.display = 'flex';
    },

    hideGameChat() {
        this.el('game-chat-section').style.display = 'none';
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

    /*
     * vm = { state, myPlayerId, gameType, hasLeftGame, gameMode, blitzTimeRemaining, latestMoveInfo }
     */
    render(vm) {
        const { state, myPlayerId, gameType, hasLeftGame, gameMode, blitzTimeRemaining, latestMoveInfo } = vm;

        this.el('round-display').textContent = 'Omgång: ' + state.currentRound;
        this.el('deck-count').textContent = 'Draghög: ' + state.deck.length;
        this.el('recycle-count').textContent = 'Kasserade: ' + state.recycleDeck.length;

        this.setMenuButtonVisible(state.gameOver);
        this.setLeaveButtonVisible(gameType === 'online' && !state.gameOver && !hasLeftGame);

        let user = state.players[myPlayerId] || { name: 'Du', stock: [], discards: [[],[],[],[]], hand: [] };
        this.el('local-player-name').textContent = 'Din Spelplan (' + user.name + ')';

        this.renderTurnBanner(state, myPlayerId, gameMode, blitzTimeRemaining);
        this.renderOpponents(state, myPlayerId, latestMoveInfo);
        this.renderCenterPiles(state, latestMoveInfo);
        this.renderOwnStock(state, user);
        this.renderOwnDiscards(state, user, myPlayerId, latestMoveInfo);
        this.renderHand(state, user, myPlayerId, latestMoveInfo);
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

    renderOpponents(state, myPlayerId, latestMoveInfo) {
        let oppContainer = this.el('opponents-container');
        oppContainer.innerHTML = '';
        for (let i = 0; i < state.players.length; i++) {
            if (i === myPlayerId) continue;
            let opp = state.players[i];
            if (!opp || opp.isLeft) continue;

            let isCurrent = state.turnIndex === i && !state.gameOver;
            let div = document.createElement('div');
            div.className = 'opponent-card ' + (isCurrent ? 'active-turn' : '');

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
            opp.discards.forEach(function(hog, dIdx) {
                let topCard = hog.length > 0 ? hog[hog.length - 1] : null;
                let isTargeted = latestMoveInfo && latestMoveInfo.targetType === 'discard' && latestMoveInfo.player === i && latestMoveInfo.targetIdx === dIdx;

                let historyChipsHTML = '';
                if (hog.length > 1) {
                    let underlyingCards = [...hog].slice(0, hog.length - 1).reverse();
                    historyChipsHTML = '<div style="display: flex; gap: 2px; flex-wrap: wrap; justify-content: center; margin-top: 3px; max-width: 80px;">';
                    underlyingCards.forEach(function(k) {
                        let cClass = CardRenderer.getCardClass(k);
                        let txt = CardRenderer.formatCardText(k);
                        historyChipsHTML += `<span style="font-size: 0.6rem; padding: 1px 3px; border-radius: 3px; font-weight: bold; border: 1px solid rgba(255,255,255,0.2);" class="${cClass}">${txt}</span>`;
                    });
                    historyChipsHTML += '</div>';
                }

                discardsHTML += `
                    <div class="discard-wrapper">
                        <div class="card mini-card ${CardRenderer.getCardClass(topCard)} ${isTargeted ? 'card-highlight-target' : ''}">
                            ${CardRenderer.renderCardHTML(topCard, 'Släng ' + (dIdx + 1))}
                        </div>
                        <div class="discard-stack-count">${hog.length} st</div>
                        ${historyChipsHTML}
                    </div>
                `;
            });

            div.innerHTML = `
                <div style="font-weight:bold; font-size:0.9rem; margin-bottom:0.4rem; display: flex; justify-content: space-between; align-items: center;">
                    <span style="color: ${ViewUtils.escapeHTML(opp.color || '#f8fafc')};">${ViewUtils.escapeHTML(opp.name)}</span>
                    ${isCurrent ? '<span style="background: #f59e0b; color: #000; font-size:0.7rem; padding: 2px 6px; border-radius: 4px; font-weight: 800;">SPELAR NU ⭐</span>' : ''}
                </div>
                <div style="display:flex; gap:0.5rem; justify-content:space-between; align-items:flex-start; margin-bottom:0.4rem;">
                    <div style="display:flex; flex-direction:column; align-items:center;">
                        <div style="font-size:0.75rem; margin-bottom:2px; font-weight:bold; color:#38bdf8;">Kort kvar: ${opp.stock.length}</div>
                        <div class="card mini-card ${CardRenderer.getCardClass(topStock)}">
                            ${CardRenderer.renderCardHTML(topStock, 'Starthög')}
                        </div>
                    </div>
                    <div style="display:flex; gap:0.3rem;">
                        ${discardsHTML}
                    </div>
                </div>
                <div style="background: rgba(15, 23, 42, 0.6); padding: 0.3rem; border-radius: 6px; border: 1px solid #1e293b; display: flex; align-items: center; gap: 0.3rem;">
                    <span style="font-size: 0.7rem; color: #94a3b8; font-weight: bold; min-width: 42px;">Hand (${handCount}):</span>
                    <div style="display: flex; flex-wrap: wrap; gap: 2px;">
                        ${opponentHandBacksHTML || '<span style="font-size: 0.7rem; color: #64748b; font-style: italic;">Inga kort</span>'}
                    </div>
                </div>
            `;
            oppContainer.appendChild(div);
        }
    },

    renderCenterPiles(state, latestMoveInfo) {
        let centerContainer = this.el('center-piles-container');
        centerContainer.innerHTML = '';
        state.centerPiles.forEach((hog, index) => {
            let topCard = hog.length > 0 ? hog[hog.length - 1] : null;
            let isTargeted = latestMoveInfo && latestMoveInfo.targetType === 'center' && latestMoveInfo.targetIdx === index;
            let btn = document.createElement('button');
            btn.className = `card ${topCard ? CardRenderer.getCardClass(topCard) : 'empty-slot'} ${isTargeted ? 'card-highlight-target' : ''}`;
            btn.onclick = () => this.handlers.onPlayToCenter(index);
            btn.innerHTML = topCard ? CardRenderer.renderCardHTML(topCard, 'Hög ' + (index + 1)) : '<span class="card-label">Hög ' + (index + 1) + '</span>';
            centerContainer.appendChild(btn);
        });
    },

    renderOwnStock(state, user) {
        this.el('player-stock-count').textContent = 'Kort kvar: ' + user.stock.length;
        let pStockTopEl = this.el('player-stock-top');
        let topUserStock = user.stock.length > 0 ? user.stock[user.stock.length - 1] : null;
        let isStockSelected = state.selectedCard && state.selectedCard.source === 'stock';

        pStockTopEl.className = `card ${CardRenderer.getCardClass(topUserStock)} ${isStockSelected ? 'selected' : ''}`;
        pStockTopEl.innerHTML = CardRenderer.renderCardHTML(topUserStock, 'Starthög');
    },

    renderOwnDiscards(state, user, myPlayerId, latestMoveInfo) {
        let discardsContainer = this.el('player-discards-container');
        discardsContainer.innerHTML = '';
        user.discards.forEach((hog, index) => {
            let topCard = hog.length > 0 ? hog[hog.length - 1] : null;
            let isSel = state.selectedCard && state.selectedCard.source === 'discard' && state.selectedCard.index === index;
            let isTargeted = latestMoveInfo && latestMoveInfo.targetType === 'discard' && latestMoveInfo.player === myPlayerId && latestMoveInfo.targetIdx === index;

            let historyChipsHTML = '';
            if (hog.length > 1) {
                let underlyingCards = [...hog].slice(0, hog.length - 1).reverse();
                historyChipsHTML = '<div style="display: flex; gap: 2px; flex-wrap: wrap; justify-content: center; margin-top: 4px; max-width: 75px;">';
                underlyingCards.forEach(function(k) {
                    let cClass = CardRenderer.getCardClass(k);
                    let txt = CardRenderer.formatCardText(k);
                    historyChipsHTML += `<span style="font-size: 0.65rem; padding: 1px 4px; border-radius: 3px; font-weight: bold; border: 1px solid rgba(255,255,255,0.2);" class="${cClass}">${txt}</span>`;
                });
                historyChipsHTML += '</div>';
            }

            let wrap = document.createElement('div');
            wrap.className = 'discard-wrapper';
            wrap.innerHTML = `
                <div class="card ${CardRenderer.getCardClass(topCard)} ${isSel ? 'selected' : ''} ${isTargeted ? 'card-highlight-target' : ''}">
                    ${CardRenderer.renderCardHTML(topCard, 'Släng ' + (index + 1))}
                </div>
                <div class="discard-stack-count">${hog.length} kort</div>
                ${historyChipsHTML}
            `;
            wrap.firstElementChild.onclick = () => this.handlers.onOwnDiscard(index);
            discardsContainer.appendChild(wrap);
        });
    },

    renderHand(state, user, myPlayerId, latestMoveInfo) {
        let handContainer = this.el('player-hand-container');
        handContainer.innerHTML = '';
        user.hand.forEach((card, index) => {
            let isSelected = state.selectedCard && state.selectedCard.source === 'hand' && state.selectedCard.index === index;
            let isSourceTargeted = latestMoveInfo && latestMoveInfo.sourceType === 'hand' && latestMoveInfo.sourceIdx === index && latestMoveInfo.player === myPlayerId;
            let btn = this.el('btn-hand-' + index) || document.createElement('button');
            btn.id = 'btn-hand-' + index;
            btn.className = `card ${CardRenderer.getCardClass(card)} ${isSelected ? 'selected' : ''} ${isSourceTargeted ? 'card-highlight-source' : ''}`;
            btn.innerHTML = CardRenderer.renderCardHTML(card, 'Hand');
            btn.onclick = () => this.handlers.onSelectCard('hand', index);
            handContainer.appendChild(btn);
        });
    }
};
