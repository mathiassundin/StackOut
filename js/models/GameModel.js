/*
 * MODEL – Spelets tillstånd och regler.
 * Innehåller ingen DOM-hantering. Händelser som vyn behöver känna till
 * skickas ut via on()/emit().
 */
const GameModel = {
    state: {
        numPlayers: 2,
        currentRound: 1,
        deck: [],
        recycleDeck: [],
        centerPiles: [[], [], [], []],
        players: [],
        turnIndex: 0,
        selectedCard: null,
        gameOver: false,
        winnerName: null
    },

    gameMode: 'standard',
    blitzTimeLimit: 20,
    blitzTimeRemaining: 20,
    latestMoveInfo: null,

    listeners: {},

    on(eventName, fn) {
        (this.listeners[eventName] = this.listeners[eventName] || []).push(fn);
    },

    emit(eventName, ...args) {
        (this.listeners[eventName] || []).forEach(fn => fn(...args));
    },

    setState(newState) {
        this.state = newState;
    },

    /* ---------- Kortlek ---------- */

    shuffleNames(count) {
        let copy = [...Config.BOT_NAMES];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy.slice(0, count).map(n => `${n}(bot)`);
    },

    createDeck(multiplier = 1) {
        let deck = [];
        for (let m = 0; m < multiplier; m++) {
            for (let v = 1; v <= 12; v++) {
                for (let i = 0; i < 12; i++) deck.push({ type: 'number', value: v });
            }
            for (let i = 0; i < 18; i++) deck.push({ type: 'joker', value: 'JOKER' });
        }
        return this.shuffleDeck(deck);
    },

    shuffleDeck(deck) {
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    },

    /* ---------- Spelstart ---------- */

    resetForNewGame(numPlayers, deckMultiplier) {
        const s = this.state;
        s.numPlayers = numPlayers;
        s.gameOver = false;
        s.winnerName = null;
        s.deck = this.createDeck(deckMultiplier);
        s.recycleDeck = [];
        s.centerPiles = [[], [], [], []];
        s.currentRound = 1;
        s.turnIndex = 0;
        s.selectedCard = null;
        delete s.customWinMsg;
    },

    createSinglePlayers(botNames) {
        this.state.players = [{ name: "Du", isBot: false, stock: [], hand: [], discards: [[], [], [], []] }];
        for (let i = 0; i < botNames.length; i++) {
            this.state.players.push({ name: botNames[i], isBot: true, stock: [], hand: [], discards: [[], [], [], []] });
        }
    },

    createOnlinePlayers(lobbyPlayers) {
        this.state.players = lobbyPlayers.map(p => ({
            name: p.name,
            isBot: false,
            isLeft: false,
            stock: [],
            hand: [],
            discards: [[], [], [], []],
            color: p.color
        }));
    },

    dealStock(stockSize) {
        this.state.players.forEach(p => {
            for (let i = 0; i < stockSize; i++) p.stock.push(this.state.deck.pop());
        });
    },

    fillHand(pIdx) {
        let p = this.state.players[pIdx];
        if (!p) return;
        while (p.hand.length < 5) {
            if (this.state.deck.length === 0) {
                if (this.state.recycleDeck.length > 0) {
                    // Jokrar som legat i en mitthög ska inte längre visa sitt gamla värde.
                    this.state.recycleDeck.forEach(card => {
                        if (card && card.type === 'joker') delete card.använtVarde;
                    });
                    this.state.deck = this.shuffleDeck([...this.state.recycleDeck]);
                    this.state.recycleDeck = [];
                    this.emit('message', "Draghögen var tom! De kasserade korten blandades om.");
                } else break;
            }
            p.hand.push(this.state.deck.pop());
        }
    },

    /* ---------- Regler ---------- */

    getTopValue(pile) {
        if (pile.length === 0) return 0;
        let top = pile[pile.length - 1];
        return top.type === 'joker' ? top.använtVarde : top.value;
    },

    getSelectableCard(pIdx, source, index) {
        let p = this.state.players[pIdx];
        let card = null;

        if (source === 'hand') card = p.hand[index];
        else if (source === 'stock' && p.stock.length > 0) card = p.stock[p.stock.length - 1];
        else if (source === 'discard' && p.discards[index].length > 0) card = p.discards[index][p.discards[index].length - 1];

        return card;
    },

    selectCard(pIdx, source, index) {
        this.state.selectedCard = { source, index };
        this.latestMoveInfo = { source, sourceIndex: index, player: pIdx };
    },

    /*
     * Spelar ett kort till en mitthög.
     * Returnerar { success, winnerName }. winnerName sätts när spelarens starthög tömdes.
     */
    playCard(pIdx, source, index, centerIndex) {
        let p = this.state.players[pIdx];
        let cardToPlay = null;

        if (source === 'hand') cardToPlay = p.hand[index];
        else if (source === 'stock') cardToPlay = p.stock[p.stock.length - 1];
        else if (source === 'discard') cardToPlay = p.discards[index][p.discards[index].length - 1];

        if (!cardToPlay) return { success: false };

        let centerPile = this.state.centerPiles[centerIndex];
        let targetVal = this.getTopValue(centerPile) + 1;

        if (cardToPlay.type === 'joker' || cardToPlay.value === targetVal) {
            if (cardToPlay.type === 'joker') cardToPlay.använtVarde = targetVal;

            if (source === 'hand') p.hand.splice(index, 1);
            else if (source === 'stock') p.stock.pop();
            else if (source === 'discard') p.discards[index].pop();

            centerPile.push(cardToPlay);
            this.latestMoveInfo = {
                sourceType: source,
                sourceIdx: index,
                player: pIdx,
                targetType: 'center',
                targetIdx: centerIndex
            };
            this.state.selectedCard = null;

            if (targetVal === 12) {
                this.state.recycleDeck.push(...centerPile);
                this.state.centerPiles[centerIndex] = [];
            }

            if (source === 'stock' && p.stock.length === 0) {
                return { success: true, winnerName: p.name };
            }

            if (p.hand.length === 0 && source === 'hand') {
                this.fillHand(pIdx);
            }
            return { success: true };
        }
        return { success: false };
    },

    discard(pIdx, handIndex, discardIndex) {
        let p = this.state.players[pIdx];
        if (!p || handIndex < 0 || handIndex >= p.hand.length) return false;

        let discarded = p.hand.splice(handIndex, 1)[0];
        p.discards[discardIndex].push(discarded);
        this.latestMoveInfo = {
            sourceType: 'hand',
            sourceIdx: handIndex,
            player: pIdx,
            targetType: 'discard',
            targetIdx: discardIndex
        };
        this.state.selectedCard = null;
        return true;
    },

    advanceTurn() {
        const s = this.state;
        let loops = 0;
        do {
            s.turnIndex = (s.turnIndex + 1) % s.numPlayers;
            loops++;
            let targetP = s.players[s.turnIndex];
            if (targetP && targetP.isLeft) continue;
            break;
        } while (loops < s.numPlayers);

        s.selectedCard = null;

        if (s.turnIndex === 0) {
            s.currentRound++;
        }
        this.fillHand(s.turnIndex);
    },

    /* Blitz: tvinga aktuell spelare att slänga första handkortet. Returnerar spelarens namn om ett kort slängdes. */
    forceDiscardForCurrentPlayer() {
        let p = this.state.players[this.state.turnIndex];
        if (p && p.hand && p.hand.length > 0) {
            let discarded = p.hand.splice(0, 1)[0];
            p.discards[0].push(discarded);
            return p.name;
        }
        return null;
    },

    /*
     * Kör en bots drag.
     * Returnerar { skipped } om boten inte kan spela, { winnerName } om boten vann, annars {}.
     */
    playBotTurn(pIdx) {
        let bot = this.state.players[pIdx];
        if (!bot || bot.isLeft) return { skipped: true };
        this.fillHand(pIdx);

        let hasPlayed = true;
        while (hasPlayed) {
            hasPlayed = false;

            if (bot.stock.length > 0) {
                let topSt = bot.stock[bot.stock.length - 1];
                for (let c = 0; c < 4; c++) {
                    let mHog = this.state.centerPiles[c];
                    let tVal = this.getTopValue(mHog) + 1;
                    if (topSt.type === 'joker' || topSt.value === tVal) {
                        if (topSt.type === 'joker') topSt.använtVarde = tVal;
                        mHog.push(bot.stock.pop());
                        this.latestMoveInfo = {
                            sourceType: 'stock',
                            player: pIdx,
                            targetType: 'center',
                            targetIdx: c
                        };
                        if (tVal === 12) {
                            this.state.recycleDeck.push(...mHog);
                            this.state.centerPiles[c] = [];
                        }
                        hasPlayed = true;
                        break;
                    }
                }
            }

            if (bot.stock.length === 0) {
                return { winnerName: bot.name };
            }

            for (let i = 0; i < bot.hand.length; i++) {
                let hCard = bot.hand[i];
                for (let c = 0; c < 4; c++) {
                    let mHog = this.state.centerPiles[c];
                    let tVal = this.getTopValue(mHog) + 1;
                    if (hCard.type === 'joker' || hCard.value === tVal) {
                        if (hCard.type === 'joker') hCard.använtVarde = tVal;
                        bot.hand.splice(i, 1);
                        mHog.push(hCard);
                        this.latestMoveInfo = {
                            sourceType: 'hand',
                            sourceIdx: i,
                            player: pIdx,
                            targetType: 'center',
                            targetIdx: c
                        };
                        if (tVal === 12) {
                            this.state.recycleDeck.push(...mHog);
                            this.state.centerPiles[c] = [];
                        }
                        // Samma regel som för människor: tom hand fylls på direkt.
                        if (bot.hand.length === 0) {
                            this.fillHand(pIdx);
                        }
                        hasPlayed = true;
                        break;
                    }
                }
                if (hasPlayed) break;
            }
        }

        if (bot.hand.length > 0) {
            let discarded = bot.hand.pop();
            let dIdx = Math.floor(Math.random() * 4);
            bot.discards[dIdx].push(discarded);
            this.latestMoveInfo = {
                sourceType: 'hand',
                player: pIdx,
                targetType: 'discard',
                targetIdx: dIdx
            };
        }
        return {};
    },

    /* ---------- Spelslut / spelare som lämnar ---------- */

    setWinner(winnerName, customMessage = null) {
        this.state.gameOver = true;
        this.state.winnerName = winnerName;
        if (customMessage) this.state.customWinMsg = customMessage;
    },

    markPlayerLeft(playerId) {
        let p = this.state.players[playerId];
        if (p) {
            p.isLeft = true;
            if (p.stock) this.state.recycleDeck.push(...p.stock);
            if (p.hand) this.state.recycleDeck.push(...p.hand);
            p.discards.forEach(hog => {
                if (hog) this.state.recycleDeck.push(...hog);
            });
            // Töm spelarens högar så att korten inte finns på två ställen.
            p.stock = [];
            p.hand = [];
            p.discards = [[], [], [], []];
        }
    },

    getLivingPlayers() {
        return this.state.players.filter(pl => pl && !pl.isLeft);
    }
};
