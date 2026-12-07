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
    }
};
