# StackOut

Kortspel för 1–8 spelare i webbläsaren: töm din spelhög först genom att bygga de fyra
mitthögarna från 1 till 12. Spela mot botar (Lätt, Medel eller Svår) eller online med
kompisar via PeerJS. Spelet är en statisk webbsida utan byggsteg.

## Släppa en ny version

Versionsnumret står på **ett** ställe: `version.json`.

1. Gör ändringarna.
2. Höj numret i `version.json`, till exempel `1.0.0` → `1.1.0`.
3. Publicera alla filer.

Spelet frågar servern efter `version.json` när det startar, när fliken eller appen blir
synlig igen och var tionde minut. Finns ett nyare nummer laddas sidan om direkt om spelaren
står i huvudmenyn, annars visas en banner med knappen "Uppdatera" (så att ingen match avbryts).

## Installera som app (PWA)

`manifest.webmanifest`, ikonerna i `icons/` och service workern `sw.js` gör att spelet kan
installeras på mobilen och datorn, och att single player fungerar utan internet.

- Service workern hämtar alltid filerna från nätet i första hand och använder cachen bara
  när nätet inte svarar. En omladdning ger därför alltid den senaste versionen.
- **Lägger du till en ny fil i spelet ska den också läggas till i `PRECACHE` i `sw.js`**,
  annars finns den inte när man spelar offline.
- PWA-delarna kräver att sidan visas via http(s). Öppnad som lokal fil fungerar spelet som
  vanligt, men utan installation och versionskontroll.
- `icons/icon.svg` och `icons/icon-maskable.svg` är källorna till PNG-ikonerna.
