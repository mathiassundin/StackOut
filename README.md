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

## Sparad data

Allt sparas i webbläsarens `localStorage` och är bara några hundra byte, så gränsen på
ca 5 MB är inget problem.

| Nyckel | Innehåll |
|---|---|
| `stackout_sound`, `stackout_pile_style`, `stackout_language` | Inställningar |
| `cardgame_stats_<namn>` | Statistik i single player (matcher, vinster, förluster) |
| `stackout_host_room` | Värdens förra rum: rumskoden, värdens namn, om en match pågick och rummets statistik |

- **Öppna mitt förra rum:** värden kan öppna sitt senaste rum igen med samma kod, så att
  gamla länkar fungerar, och rummets statistik finns kvar. Är koden upptagen får rummet en
  ny kod, men statistiken behålls. Gästerna sparar ingenting; de får statistiken från värden.
- Efter en match ber spelet webbläsaren att inte radera sparad data
  (`navigator.storage.persist()`).
- Safari, och alla webbläsare på iPhone/iPad, raderar sparad data om spelet inte har öppnats
  på 7 dagar, utom när det är tillagt på hemskärmen eller i Dock. Statistikrutan visar då ett
  tips om det.

## Flytt av värdskapet

Försvinner värden mitt i en match (stänger fliken, laddar om sidan, tappar nätet eller klickar
"Lämna") tar en av gästerna över som värd, och matchen fortsätter där den var. Logiken finns i
`NetworkController.js` och stängs av helt med `HOST_MIGRATION_ENABLED: false`.

- **Den nya koden** räknas fram ur den gamla (`SessionModel.successorRoomCode`), så alla hittar
  dit utan att någon behöver berätta den.
- **När den räknas som borta:** PeerJS-servern ska ha svarat två gånger i rad att värdens kod
  inte finns. Klickar värden "Lämna" flyttar matchen direkt.
- **Vem som tar över:** den första spelaren i turordningen som inte är bot och fortfarande är
  med. Servern ger den nya koden till en enda, så det kan aldrig bli två nya värdar.
- **De andra spelarna** känns igen på sina namn och fortsätter på sina platser. Åskådare och de
  som väntar på nästa match hamnar i lobbyn. Den som inte har hittat till det nya rummet efter
  20 sekunder hoppas över, och platsen hålls i 60 sekunder, som vid ett vanligt avbrott.
- **Den gamla värden** hittar tillbaka med knappen "Tillbaka till matchen" (den ersätter
  "Öppna mitt förra rum" när värden försvann mitt i en match). Var värden bara borta från nätet
  en stund letar dess spel själv upp det nya rummet när alla andra spelare verkar borta.
- **Begränsningar:** Gäster med en äldre version av spelet följer inte med och kan inte bli
  ny värd. En värd med en äldre version gör inget annorlunda; gästerna märker själva att den är
  borta. Det enda som inte fungerar då är den direkta flytten när värden klickar "Lämna".
- **Väntetider:** Det tar ungefär 5–20 sekunder innan matchen är igång igen, beroende på hur
  snabbt PeerJS-servern svarar.
