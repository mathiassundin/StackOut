/*
 * MODEL – Konstanter för spelet.
 */
const Config = Object.freeze({
    // Botarna får slumpade namn ur listan (alltid med "(bot)" efter).
    BOT_NAMES: [
        "Gregor", "Astrid", "Karin", "Lars", "Sven", "Elin", "Maja", "Olof",
        "Ebba", "Nils", "Sigrid", "Ture", "Greta", "Bosse", "Svea", "Ragnar",
        "Märta", "Harald", "Inga", "Folke", "Tyra", "Gunnar", "Saga", "Viggo",
        "Doris", "Kjell", "Lisen", "Stig", "Agda", "Rune", "Frida", "Melker"
    ],
    PLAYER_COLORS: ["#38bdf8", "#4ade80", "#f59e0b", "#f43f5e", "#a855f7", "#06b6d4", "#ec4899", "#84cc16"],
    MAX_PLAYERS: 8,
    // Antal drag som sparas i dragloggen (skickas med i spelläget till gästerna).
    MOVE_LOG_SIZE: 20,
    INVALID_MOVE_TEXT: "Ogiltigt drag! Följ nummerordningen (eller använd Joker)."
});
