/*
 * MODEL – Hjälpfunktioner för chatt: tidsstämpel och validering av text.
 */
const ChatModel = {
    // De enda emojis som får skickas i chatten. Tecknet är det som skickas; vyn ritar
    // spelets egna emojis i stället för systemets (ChatView.EMOJI_ART).
    // labelKey: namnet i språkfilen. shortcuts: text som byts mot emojin när meddelandet
    // skickas (den första visas som tips).
    EMOJIS: [
        { char: '😊', labelKey: 'emoji.happy', shortcuts: [':)', ':-)'] },
        { char: '😢', labelKey: 'emoji.sad', shortcuts: [':(', ':-('] },
        { char: '❤️', labelKey: 'emoji.heart', shortcuts: ['<3'] },
        { char: '👍', labelKey: 'emoji.thumbsUp', shortcuts: ['(y)', '(Y)'] },
        { char: '😂', labelKey: 'emoji.laugh', shortcuts: [':D', ':-D', 'xD', 'XD'] }
    ],
    // Samma emojis som mönster. Hjärtat godtas både med och utan variantväljaren (U+FE0F).
    ALLOWED_EMOJI_REGEX: /😊|😢|❤️?|👍|😂/gu,

    /*
     * Byter kortkommandon som :) och <3 mot emojis. Bara fristående kortkommandon räknas
     * (omgivna av mellanslag, skiljetecken eller början/slut), så att t.ex. "http://" och
     * "boxD" lämnas orörda. Görs före valideringen, så att <3 inte stoppas av förbudet mot <.
     */
    replaceShortcuts(text) {
        if (!this.shortcutMap) {
            this.shortcutMap = {};
            this.EMOJIS.forEach(e => e.shortcuts.forEach(s => { this.shortcutMap[s] = e.char; }));
            const escaped = Object.keys(this.shortcutMap)
                .sort((a, b) => b.length - a.length)
                .map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
            this.shortcutRegex = new RegExp(`(^|\\s)(${escaped.join('|')})(?=$|\\s|[.,!?])`, 'g');
        }
        return text.replace(this.shortcutRegex, (match, before, shortcut) => before + this.shortcutMap[shortcut]);
    },

    /* En snabbreaktion: meddelandet består bara av chattens emojis (och mellanslag). */
    isReaction(text) {
        const str = String(text || '');
        return str.trim() !== '' && str.replace(this.ALLOWED_EMOJI_REGEX, '').trim() === '';
    },

    getTimestamp() {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        return `${hh}:${mm}`;
    },

    /*
     * Returnerar texten om den är tillåten, annars null.
     * Texten escapas inte här: vyn visar alltid chattext som ren text (textContent).
     * Emojis i EMOJIS är tillåtna, alla andra emojis stoppas.
     */
    validateAndCleanText(text) {
        if (/[<>]/g.test(text)) return null;
        const withoutAllowed = text.replace(this.ALLOWED_EMOJI_REGEX, '');
        const emojiRegex = /[\p{Emoji_Presentation}\p{Extended_Pictographic}☀-➿\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2638}-\u{263B}]/u;
        if (emojiRegex.test(withoutAllowed)) return null;
        return text;
    }
};
