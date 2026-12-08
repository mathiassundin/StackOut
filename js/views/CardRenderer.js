/*
 * VIEW – Hjälpfunktioner för att rendera kort som HTML.
 */
const CardRenderer = {
    getCardClass(card) {
        if (!card) return 'empty-slot';
        if (card.type === 'joker') return 'joker';
        if (card.value >= 1 && card.value <= 5) return 'blue';
        if (card.value >= 6 && card.value <= 8) return 'green';
        if (card.value >= 9 && card.value <= 12) return 'red';
        return '';
    },

    renderCardHTML(card, labelText = '') {
        // Utan etikett (t.ex. handkort, där rubriken ovanför räcker) visas bara värdet.
        const label = labelText ? `<span class="card-label">${labelText}</span>` : '';
        if (!card) return `${label}<span style="font-size:0.7rem;">${I18n.t('card.empty')}</span>`;
        if (card.type === 'joker') {
            let repValue = card.använtVarde ? ` (${card.använtVarde})` : '';
            return `
                ${label}
                <span class="card-value">J${repValue}</span>
                <span class="joker-badge">${I18n.t('card.joker')}</span>
            `;
        }
        return `${label}<span class="card-value">${card.value}</span>`;
    },

    /* Kortens textstorlek beror på spelplanens bredd. Ett kort som flyttas ut till <body>
       (dragkort, flygande kort) får därför samma textstorlek som förlagan. */
    copyTextSizes(fromEl, toEl) {
        ['.card-value', '.card-label', '.joker-badge'].forEach(sel => {
            const src = fromEl && fromEl.querySelector(sel);
            const dst = toEl.querySelector(sel);
            if (src && dst) dst.style.fontSize = getComputedStyle(src).fontSize;
        });
    },

    /* Kortet som text för skärmläsare, t.ex. "7", "joker som 5" eller "tom". */
    speakCard(card) {
        if (!card) return I18n.t('speak.empty');
        if (card.type === 'joker') return card.använtVarde ? I18n.t('speak.jokerAs', { n: card.använtVarde }) : I18n.t('speak.joker');
        return String(card.value);
    },

    formatCardText(k) {
        if (!k) return '';
        return k.type === 'joker' ? 'J' : String(k.value);
    }
};
