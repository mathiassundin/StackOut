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
        winnerName: null,
        // Dragloggen ligger i spelläget så att gästerna får den med varje uppdatering.
        gameId: 0,
        moveSeq: 0,
        moveLog: [],
        // Matchens start och slut (värdens klocka), för sammanfattningen efter matchen.
        startedAt: null,
        endedAt: null
    },

    gameMode: 'standard',
    blitzTimeLimit: 20,
    blitzTimeRemaining: 20,

    // Botarnas nivå: 'easy' | 'medium' | 'hard'. Botar körs bara lokalt/hos värden.
    botLevel: 'medium',
    // Lätt bot: chansen att den låter bli ett drag den kunde ha gjort (och avslutar turen),
    // och chansen att den slänger ett slumpat kort på en slumpad hög. Avvägt i simuleringar
    // så att en lätt bot vinner ungefär var tionde match mot en medelbot.
    EASY_MISS_CHANCE: 0.1,
    EASY_RANDOM_DISCARD_CHANCE: 0.15,
    // Svår bot: hur många kort den högst planerar framåt för att kunna spela sin spelhög.
    HARD_CHAIN_MAX: 6,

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
        s.gameId = (s.gameId || 0) + 1;
        s.moveSeq = 0;
        s.moveLog = [];
        s.startedAt = Date.now();
        s.endedAt = null;
        delete s.customWinMsg;
        delete s.winReason;
    },

    /* Räknare per spelare för sammanfattningen efter matchen. */
    emptyMatchStats() {
        return { played: 0, jokers: 0, completed: 0, discarded: 0 };
    },

    createSinglePlayers(botNames) {
        this.state.players = [{ name: Config.SINGLE_PLAYER_NAME, isBot: false, stock: [], hand: [], discards: [[], [], [], []], stats: this.emptyMatchStats() }];
        for (let i = 0; i < botNames.length; i++) {
            this.state.players.push({ name: botNames[i], isBot: true, stock: [], hand: [], discards: [[], [], [], []], stats: this.emptyMatchStats() });
        }
    },

    createOnlinePlayers(lobbyPlayers) {
        this.state.players = lobbyPlayers.map(p => ({
            name: p.name,
            isBot: !!p.isBot,
            isLeft: false,
            isAway: false,
            stock: [],
            hand: [],
            discards: [[], [], [], []],
            color: p.color,
            stats: this.emptyMatchStats()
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
                    this.emit('message', 'game.deckReshuffled');
                } else break;
            }
            p.hand.push(this.state.deck.pop());
        }
    },

    /* ---------- Draglogg ---------- */

    /*
     * Sparar ett drag i loggen. Vyn använder loggen för text, markeringar och animationer.
     * from/to: 'hand' | 'stock' | 'discard' | 'center'.
     */
    recordMove(pIdx, card, from, fromIdx, to, toIdx, extra = {}) {
        const s = this.state;
        const p = s.players[pIdx];
        s.moveSeq = (s.moveSeq || 0) + 1;
        const entry = Object.assign({
            seq: s.moveSeq,
            player: pIdx,
            name: p ? p.name : '',
            card: card ? JSON.parse(JSON.stringify(card)) : null,
            from,
            fromIdx,
            to,
            toIdx
        }, extra);
        s.moveLog = (s.moveLog || []).concat(entry).slice(-Config.MOVE_LOG_SIZE);
    },

    /* ---------- Regler ---------- */

    getTopValue(pile) {
        if (pile.length === 0) return 0;
        let top = pile[pile.length - 1];
        return top.type === 'joker' ? top.använtVarde : top.value;
    },

    getSelectableCard(pIdx, source, index) {
        let p = this.state.players[pIdx];
        if (!p) return null;
        let card = null;

        if (source === 'hand') card = p.hand[index];
        else if (source === 'stock' && p.stock.length > 0) card = p.stock[p.stock.length - 1];
        else if (source === 'discard' && p.discards[index] && p.discards[index].length > 0) card = p.discards[index][p.discards[index].length - 1];

        return card || null;
    },

    /* Går kortet att lägga på mitthögen? Ändrar ingenting. */
    canPlayCard(pIdx, source, index, centerIndex) {
        const card = this.getSelectableCard(pIdx, source, index);
        const pile = this.state.centerPiles[centerIndex];
        if (!card || !pile) return false;
        return card.type === 'joker' || card.value === this.getTopValue(pile) + 1;
    },

    selectCard(pIdx, source, index) {
        this.state.selectedCard = { source, index };
    },

    /*
     * Spelar ett kort till en mitthög.
     * Returnerar { success, winnerName }. winnerName sätts när spelarens starthög tömdes.
     */
    playCard(pIdx, source, index, centerIndex) {
        if (!this.canPlayCard(pIdx, source, index, centerIndex)) return { success: false };

        let p = this.state.players[pIdx];
        let cardToPlay = this.getSelectableCard(pIdx, source, index);
        let centerPile = this.state.centerPiles[centerIndex];
        let targetVal = this.getTopValue(centerPile) + 1;

        if (cardToPlay.type === 'joker') cardToPlay.använtVarde = targetVal;

        if (source === 'hand') p.hand.splice(index, 1);
        else if (source === 'stock') p.stock.pop();
        else if (source === 'discard') p.discards[index].pop();

        centerPile.push(cardToPlay);
        this.state.selectedCard = null;

        const completed = targetVal === 12;
        this.recordMove(pIdx, cardToPlay, source, index, 'center', centerIndex, { completed });
        if (p.stats) {
            p.stats.played++;
            if (cardToPlay.type === 'joker') p.stats.jokers++;
            if (completed) p.stats.completed++;
        }

        if (completed) {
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
    },

    discard(pIdx, handIndex, discardIndex) {
        let p = this.state.players[pIdx];
        if (!p || handIndex < 0 || handIndex >= p.hand.length || !p.discards[discardIndex]) return false;

        let discarded = p.hand.splice(handIndex, 1)[0];
        p.discards[discardIndex].push(discarded);
        this.recordMove(pIdx, discarded, 'hand', handIndex, 'discard', discardIndex);
        if (p.stats) p.stats.discarded++;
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
            // Spelare som lämnat, eller som tillfälligt tappat anslutningen, hoppas över.
            if (targetP && (targetP.isLeft || targetP.isAway)) continue;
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
        const pIdx = this.state.turnIndex;
        let p = this.state.players[pIdx];
        if (p && p.hand && p.hand.length > 0) {
            let discarded = p.hand.splice(0, 1)[0];
            p.discards[0].push(discarded);
            this.recordMove(pIdx, discarded, 'hand', 0, 'discard', 0, { forced: true });
            if (p.stats) p.stats.discarded++;
            return p.name;
        }
        return null;
    },

    /* ---------- Botar ---------- */

    /*
     * Kör en bots drag.
     * Returnerar { skipped } om boten inte kan spela, { winnerName } om boten vann, annars {}.
     */
    playBotTurn(pIdx) {
        let bot = this.state.players[pIdx];
        if (!bot || bot.isLeft) return { skipped: true };
        this.fillHand(pIdx);

        const level = this.botLevel;
        // Varje drag tar ett kort från boten, så loopen tar alltid slut. Gränsen är bara ett skydd.
        for (let guard = 0; guard < 500; guard++) {
            const play = this.findBotPlay(pIdx, level);
            if (!play) break;
            // En lätt bot missar ibland resten av sina drag (men aldrig spelhögens kort).
            if (level === 'easy' && play.source !== 'stock' && Math.random() < this.EASY_MISS_CHANCE) break;
            const result = this.playCard(pIdx, play.source, play.index, play.center);
            if (!result.success) break;
            if (result.winnerName) return { winnerName: result.winnerName };
        }

        this.botDiscard(pIdx, level);
        return {};
    },

    /* Första mitthögen som tar emot kortet, eller -1. */
    findCenterFor(card) {
        if (!card) return -1;
        for (let c = 0; c < 4; c++) {
            if (card.type === 'joker' || card.value === this.getTopValue(this.state.centerPiles[c]) + 1) return c;
        }
        return -1;
    },

    /*
     * Botens nästa utspel i prioritetsordning:
     * 1. Starthögens kort.
     * 2. Medel: ett kort som gör att starthögens kort kan spelas direkt efteråt (även en joker).
     *    Svår (och tips): en hel kedja av kort fram till starthögens kort (findStockChain).
     *    Lätt: ingen planering alls.
     * 3. Sifferkort från slänghögarna (frigör korten under).
     * 4. Sifferkort från handen.
     * 5. Jokrar från handen, men bara om handen inte innehåller något annat.
     *
     * level: 'easy' | 'medium' | 'hard' | 'hint' (tipsknappen, samma som svår).
     */
    findBotPlay(pIdx, level = 'medium') {
        const bot = this.state.players[pIdx];
        const stockTop = bot.stock.length > 0 ? bot.stock[bot.stock.length - 1] : null;

        const stockCenter = this.findCenterFor(stockTop);
        if (stockCenter !== -1) return { source: 'stock', index: 0, center: stockCenter };

        const candidates = [];
        bot.discards.forEach((pile, d) => {
            if (pile.length > 0) candidates.push({ source: 'discard', index: d, card: pile[pile.length - 1] });
        });
        bot.hand.forEach((card, h) => candidates.push({ source: 'hand', index: h, card }));
        const numbers = candidates.filter(x => x.card.type !== 'joker');
        const jokers = candidates.filter(x => x.card.type === 'joker');

        if (level === 'hard' || level === 'hint') {
            const chain = this.findStockChain(pIdx);
            if (chain) return chain;
        } else if (level === 'medium' && stockTop && stockTop.type !== 'joker') {
            for (let c = 0; c < 4; c++) {
                const needed = this.getTopValue(this.state.centerPiles[c]) + 1;
                if (stockTop.value !== needed + 1) continue;
                const bridge = numbers.find(x => x.card.value === needed) || jokers[0];
                if (bridge) return { source: bridge.source, index: bridge.index, center: c };
            }
        }

        for (const x of numbers) {
            const c = this.findCenterFor(x.card);
            if (c !== -1) return { source: x.source, index: x.index, center: c };
        }

        if (bot.hand.length > 0 && bot.hand.every(card => card.type === 'joker')) {
            return { source: 'hand', index: 0, center: 0 };
        }
        return null;
    },

    /*
     * Svår bot: hittar en följd av kort (slänghögarnas toppar, handkort och jokrar) som bygger
     * en mitthög fram till spelhögens kort. Returnerar första draget i den billigaste följden
     * (färst jokrar, sedan färst kort), eller null. Draget räknas om efter varje utspel.
     */
    findStockChain(pIdx) {
        const bot = this.state.players[pIdx];
        const stockTop = bot.stock.length > 0 ? bot.stock[bot.stock.length - 1] : null;
        if (!stockTop || stockTop.type === 'joker') return null;

        let best = null;
        for (let c = 0; c < 4; c++) {
            const top = this.getTopValue(this.state.centerPiles[c]);
            const neededCount = stockTop.value - top - 1;
            if (neededCount < 1 || neededCount > this.HARD_CHAIN_MAX) continue;

            const discards = bot.discards.map(pile => pile.slice());
            const usedHand = new Set();
            const takeDiscard = (test) => {
                for (let d = 0; d < 4; d++) {
                    const t = discards[d][discards[d].length - 1];
                    if (t && test(t)) {
                        discards[d].pop();
                        return { source: 'discard', index: d };
                    }
                }
                return null;
            };
            const takeHand = (test) => {
                const i = bot.hand.findIndex((card, h) => !usedHand.has(h) && test(card));
                if (i === -1) return null;
                usedHand.add(i);
                return { source: 'hand', index: i };
            };

            let first = null;
            let jokersUsed = 0;
            let ok = true;
            for (let v = top + 1; v < stockTop.value; v++) {
                const isValue = card => card.type !== 'joker' && card.value === v;
                const isJoker = card => card.type === 'joker';
                let step = takeDiscard(isValue) || takeHand(isValue);
                if (!step) {
                    step = takeDiscard(isJoker) || takeHand(isJoker);
                    if (step) jokersUsed++;
                }
                if (!step) { ok = false; break; }
                if (!first) first = step;
            }
            if (!ok) continue;

            const cost = jokersUsed * 10 + neededCount;
            if (!best || cost < best.cost) best = { source: first.source, index: first.index, center: c, cost };
        }
        return best ? { source: best.source, index: best.index, center: best.center } : null;
    },

    /* Boten avslutar turen. En lätt bot slänger ibland ett slumpat kort på en slumpad hög. */
    botDiscard(pIdx, level = 'medium') {
        const bot = this.state.players[pIdx];
        if (!bot || bot.hand.length === 0) return;
        if (level === 'easy' && Math.random() < this.EASY_RANDOM_DISCARD_CHANCE) {
            this.discard(pIdx, Math.floor(Math.random() * bot.hand.length), Math.floor(Math.random() * 4));
            return;
        }
        const choice = this.chooseDiscard(pIdx);
        this.discard(pIdx, choice.handIdx, choice.dIdx);
    },

    /*
     * Bästa sättet att avsluta turen: det högsta sifferkortet (jokrar sparas) på den bästa
     * slänghögen. Används av botarna och av tipsknappen. Returnerar { handIdx, dIdx }.
     */
    chooseDiscard(pIdx) {
        const bot = this.state.players[pIdx];

        let handIdx = 0;
        bot.hand.forEach((card, i) => {
            const best = bot.hand[handIdx];
            const value = card.type === 'joker' ? -1 : card.value;
            const bestValue = best.type === 'joker' ? -1 : best.value;
            if (value > bestValue) handIdx = i;
        });
        const card = bot.hand[handIdx];
        const value = card.type === 'joker' ? 13 : card.value;
        const tops = bot.discards.map(pile => {
            if (pile.length === 0) return null;
            const top = pile[pile.length - 1];
            return top.type === 'joker' ? 13 : top.value;
        });

        // Bäst: ett kort precis under toppen (kan spelas ut i följd), sedan samma värde,
        // sedan en tom hög, sedan högen vars topp ligger närmast över kortet, sist den kortaste högen.
        let dIdx = tops.findIndex(t => t === value + 1);
        if (dIdx === -1) dIdx = tops.findIndex(t => t === value);
        if (dIdx === -1) dIdx = tops.findIndex(t => t === null);
        if (dIdx === -1) {
            let bestTop = -1;
            tops.forEach((t, i) => {
                if (t > value && (bestTop === -1 || t < tops[bestTop])) bestTop = i;
            });
            dIdx = bestTop;
        }
        if (dIdx === -1) {
            dIdx = 0;
            bot.discards.forEach((pile, i) => {
                if (pile.length < bot.discards[dIdx].length) dIdx = i;
            });
        }

        return { handIdx, dIdx };
    },

    /* Finns det något kort (spelhög, slänghögar eller hand) som går att lägga på en mitthög? */
    hasAnyPlay(pIdx) {
        const p = this.state.players[pIdx];
        if (!p) return false;
        const sources = [{ source: 'stock', index: 0 }];
        p.discards.forEach((_, d) => sources.push({ source: 'discard', index: d }));
        p.hand.forEach((_, h) => sources.push({ source: 'hand', index: h }));
        return sources.some(s => [0, 1, 2, 3].some(c => this.canPlayCard(pIdx, s.source, s.index, c)));
    },

    /*
     * Tipsknappen: ett bra drag för spelaren.
     * Returnerar { type: 'play', source, index, center }, { type: 'discard', handIndex, discardIndex } eller null.
     */
    findHint(pIdx) {
        const p = this.state.players[pIdx];
        if (!p) return null;
        const play = this.findBotPlay(pIdx, 'hint');
        if (play) return Object.assign({ type: 'play' }, play);
        if (p.hand.length === 0) return null;
        const choice = this.chooseDiscard(pIdx);
        return { type: 'discard', handIndex: choice.handIdx, discardIndex: choice.dIdx };
    },

    /* ---------- Spelslut / spelare som lämnar ---------- */

    /* reason: valfri orsak till vinsten, t.ex. 'lastStanding' (alla andra lämnade). Skickas som
       data, inte text, så att varje spelare får vinnartexten på sitt eget språk. */
    setWinner(winnerName, reason = null) {
        this.state.gameOver = true;
        this.state.winnerName = winnerName;
        this.state.endedAt = Date.now();
        if (reason) this.state.winReason = reason;
    },

    /* Spelaren har tappat anslutningen men platsen hålls (online). */
    setPlayerAway(playerId, away) {
        let p = this.state.players[playerId];
        if (p) p.isAway = away;
    },

    markPlayerLeft(playerId) {
        let p = this.state.players[playerId];
        if (p) {
            p.isLeft = true;
            p.isAway = false;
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
