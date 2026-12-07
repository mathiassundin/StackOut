/*
 * VIEW – Gemensamma hjälpfunktioner för vyerna.
 */
const ViewUtils = {
    /* Gör text säker att stoppa in i HTML (t.ex. spelarnamn som kommer från nätverket). */
    escapeHTML(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    /* Ett fält man kan skriva i (namn, rumskod, chatt). Där får man markera och kopiera som vanligt. */
    isEditableField(el) {
        return !!el && el.tagName === 'INPUT' && !el.readOnly && !el.disabled;
    },

    /*
     * Text på sidan går inte att markera (CSS) eller kopiera. Kopiering och "markera allt"
     * stoppas här, utom i fält man skriver i. Knapparna för rumskod och länk kopierar
     * fortfarande, eftersom de skriver direkt till urklipp.
     */
    blockTextCopying() {
        const block = (event) => {
            if (!this.isEditableField(event.target)) event.preventDefault();
        };
        document.addEventListener('copy', block);
        document.addEventListener('cut', block);
        document.addEventListener('selectstart', block);
        document.addEventListener('dragstart', block);
    }
};
