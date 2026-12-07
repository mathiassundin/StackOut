/*
 * MODEL – Hjälpfunktioner för chatt: tidsstämpel och validering av text.
 */
const ChatModel = {
    getTimestamp() {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        return `${hh}:${mm}`;
    },

    /*
     * Returnerar texten om den är tillåten, annars null.
     * Texten escapas inte här: vyn visar alltid chattext som ren text (textContent).
     */
    validateAndCleanText(text) {
        if (/[<>]/g.test(text)) return null;
        const emojiRegex = /[\p{Emoji_Presentation}\p{Extended_Pictographic}☀-➿\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2638}-\u{263B}]/u;
        if (emojiRegex.test(text)) return null;
        return text;
    }
};
