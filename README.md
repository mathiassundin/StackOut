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

## Språk

Spelet finns på svenska (standard) och engelska. Första gången väljs språket från
webbläsaren: börjar `navigator.language` med `sv` blir det svenska, annars engelska.
Flaggorna i menyn (eller `stackout.language('en')` i konsolen) byter språk, och valet
sparas på enheten.

- Alla texter finns i `locales/sv.locale.js` och `locales/en.locale.js`, med samma nycklar
  i båda. `{namn}` byts ut mot värden från koden.
- I `index.html` märks texter med `data-i18n`, `data-i18n-html` och `data-i18n-attr`.
  I koden används `I18n.t('nyckel', { namn: värde })`.
- Språket är lokalt för varje spelare. Mellan spelarna skickas nycklar och data, inte
  färdig text, så spelare med olika språk kan spela i samma rum.
- Språkfilerna är JS i stället för JSON eftersom JSON inte kan läsas in när sidan öppnas
  som lokal fil, och texterna måste finnas innan något ritas.
