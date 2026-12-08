/*
 * Svenska texter (standardspråket). Nycklarna måste finnas med samma namn i en.locale.js.
 * {namn} byts ut mot värden från koden. Värdena är vanlig text, utom "guide.body" som är HTML.
 */
I18n.register('sv', {
    /* ---------- Språkval ---------- */
    "lang.label": "Språk",

    /* ---------- Gemensamt ---------- */
    "common.you": "Du",
    "common.aPlayer": "En spelare",
    "common.player": "Spelare",
    "common.player1": "Spelare 1",
    "common.back": "Tillbaka",
    "common.cancel": "Avbryt",
    "common.close": "Stäng",
    "time.seconds": "{n} sekunder",
    "time.minSec": "{min} min {sec} s",
    "time.sec": "{sec} s",

    /* ---------- Spelguiden ---------- */
    "guide.title": "Regler & Hur man spelar 📖",
    "guide.body": `
        <p class="guide-lead"><strong>Mål:</strong> Bli först med att tömma din <strong>spelhög</strong>.</p>

        <h4>Korten</h4>
        <ul>
            <li>Kortleken har siffrorna <strong>1–12</strong> och <strong>jokrar (J)</strong>. En joker kan användas som vilken siffra som helst.</li>
            <li>Alla får en egen <strong>spelhög</strong> på 8–20 kort. Bara det översta kortet syns, och det är bara det som kan spelas.</li>
            <li>Du har också en <strong>hand</strong> med upp till 5 kort och fyra egna <strong>slänghögar</strong>.</li>
            <li>Mitt på bordet finns fyra <strong>mitthögar</strong> som alla spelar på.</li>
        </ul>

        <h4>Så går en tur till</h4>
        <ol>
            <li>Du får nya kort tills du har 5 på handen.</li>
            <li>Lägg kort på mitthögarna i nummerordning. En tom hög börjar med 1, sedan kommer 2, 3 och så vidare upp till 12. Du får spela från spelhögen, från handen och från översta kortet på dina slänghögar, så många kort du vill.</li>
            <li>Avsluta turen genom att lägga <strong>ett kort från handen</strong> på en av dina slänghögar. Sedan är det nästa spelares tur.</li>
        </ol>

        <h4>Bra att veta</h4>
        <ul>
            <li>En mitthög som når 12 är klar och tas bort från bordet. Korten blandas in i draghögen igen när den tar slut.</li>
            <li>Spelar du ut hela handen under din tur får du 5 nya kort direkt och kan fortsätta.</li>
            <li>På slänghögarna lägger du bara kort från handen. Därifrån kan bara det översta kortet spelas vidare.</li>
            <li><strong>Blitz:</strong> Varje tur har en tidsgräns. Tar tiden slut läggs ditt första handkort automatiskt på slänghög 1.</li>
        </ul>

        <h4>Så styr du</h4>
        <ul>
            <li><strong>Klicka</strong> på ett kort och sedan på högen det ska till, eller <strong>dra</strong> kortet dit. Högar där kortet får läggas lyser grönt.</li>
            <li>Fastnat? Tryck på <strong>💡 Tips</strong>, så visas ett drag du kan göra.</li>
            <li>Med tangentbordet flyttar <kbd>Tab</kbd> mellan korten, <kbd>Enter</kbd> väljer och <kbd>Esc</kbd> avmarkerar.</li>
        </ul>

        <h4>Tips för att vinna</h4>
        <ul>
            <li>Spela kortet från spelhögen så fort du kan. Det är bara den högen som avgör vem som vinner.</li>
            <li>Lägg korten i fallande ordning på slänghögarna, till exempel en 9 på en 10. Då kan du senare spela ut flera kort i rad därifrån.</li>
            <li>Spara jokrarna. De är mest värda när de hjälper dig att få ut ett kort från spelhögen.</li>
        </ul>

        <h4>Spela online</h4>
        <ul>
            <li>Skapa ett rum och dela koden eller länken. Ni kan vara 2–8 spelare och fylla ut med botar.</li>
            <li>Värden kan öppna sitt förra rum igen med samma kod. Då fungerar den gamla länken, och rummets statistik finns kvar.</li>
            <li>Den som ansluter mitt i en match kan titta på matchen och är med från nästa match.</li>
            <li>Försvinner värden mitt i en match tar en annan spelare över som värd, och matchen fortsätter med en ny rumskod. Värden kommer tillbaka med knappen ”Tillbaka till matchen”. Inom 60 sekunder finns platsen kvar, annars är värden med från nästa match.</li>
            <li>Tappar du anslutningen mitt i en match hålls din plats i 60 sekunder.</li>
            <li>Värden kan muta en spelare i chatten eller ta bort den från rummet, i lobbyn eller vid spelarens namn under matchen.</li>
            <li>Alla väljer sitt eget språk. Ni kan spela ihop även om ni har olika språk.</li>
        </ul>`,

    /* ---------- Huvudmeny och single player ---------- */
    "menu.choose": "Välj hur du vill spela:",
    "menu.single": "🤖 Single Player (mot botar)",
    "menu.online": "🌐 Online Multiplayer (2-8 spelare)",
    "single.title": "Single Player",
    "setup.mode": "Spelläge:",
    "mode.standard": "Standard",
    "mode.blitz": "Blitz (Tidsbegränsad tur)",
    "setup.blitzTime": "Blitz-tid per tur:",
    "single.playerCount": "Antal spelare & starthögens storlek:",
    "single.playersOption": "{players} Spelare ({cards} kort i starthögen)",
    "setup.debug": "🛠️ Debug-läge (2 kort i starthögen)",
    "setup.botLevel": "Botarnas nivå:",
    "bot.easyLong": "Lätt – missar ibland drag",
    "bot.medium": "Medel",
    "bot.hardLong": "Svår – planerar flera drag framåt",
    "bot.easy": "Lätt",
    "bot.hard": "Svår",
    "single.stats": "📊 Din statistik",
    "setup.start": "Starta Spel 🚀",

    /* ---------- Online ---------- */
    "online.title": "Online Multiplayer (2-8 spelare)",
    "online.inviteNotice": "📩 Du har anslutit via inbjudningslänk! Ange ditt eget namn nedan:",
    "online.nickname": "Ditt spelarnamn:",
    "online.nicknamePlaceholder": "Ange ditt namn",
    "online.createRoom": "Skapa rum",
    "online.reopenRoom": "🔁 Öppna mitt förra rum ({code})",
    "online.returnToMatch": "↩️ Tillbaka till matchen ({code})",
    "online.joinRoom": "Gå med i rum",
    "online.backToMenu": "Tillbaka till huvudmeny 🏠",
    "online.roomCode": "Rumskod (5 tecken):",
    "online.roomCodePlaceholder": "t.ex. GV7F3",
    "online.connect": "Anslut till rum 🚪",

    /* ---------- Lobby ---------- */
    "lobby.share": "Dela rummet med kod eller länk:",
    "lobby.copiedCode": "Du har kopierat koden",
    "lobby.code": "Kod 📋",
    "lobby.copiedLink": "Du har kopierat länken",
    "lobby.link": "Länk 🔗",
    "lobby.modeAdmin": "Spelläge (Admin):",
    "lobby.stockSize": "Storlek på starthög:",
    "lobby.stockOption": "{cards} kort i starthögen",
    "lobby.addBot": "🤖 Lägg till bot",
    "lobby.guestMode": "Spelläge:",
    "lobby.guestBlitz": "Blitz-tid:",
    "lobby.guestStock": "Starthög:",
    "lobby.guestBots": "Botarnas nivå:",
    "lobby.guestModeBlitz": "Blitz (Tidsbegränsad)",
    "lobby.guestStockDebug": "🛠️ Debug (2 kort i starthögen)",
    "lobby.playerCount": "Anslutna spelare ({count}/8):",
    "lobby.roomStats": "📊 Spelarstatistik",
    "lobby.ready": "Jag är REDO 👍",
    "lobby.readyWaiting": "Du är REDO! ⏳ (Väntar på start)",
    "lobby.chat": "Lobbychat",
    "lobby.matchInProgress": "⏳ En match pågår just nu. Du är med från nästa match.",
    "lobby.host": "👑 Värd",
    "lobby.bot": "🤖 Bot",
    "lobby.removeBotTitle": "Ta bort boten",
    "lobby.removeBotAria": "Ta bort {name}",
    "lobby.kickTitle": "Ta bort från rummet",
    "lobby.kickAria": "Ta bort {name} från rummet",
    "lobby.muteTitle": "Muta i chatten",
    "lobby.muteAria": "Muta {name} i chatten",
    "lobby.unmuteTitle": "Slå på chatten igen",
    "lobby.unmuteAria": "Slå på chatten igen för {name}",
    "lobby.mutedMark": "Mutad i chatten",
    "mod.confirmKick": "Ta bort {name} från rummet? {name} kan inte gå med igen så länge rummet finns.",
    "lobby.disconnected": "📵 Frånkopplad",
    "lobby.spectating": "👀 Tittar på",
    "lobby.watch": "👀 Titta på matchen",
    "lobby.isReady": "✅ REDO",
    "lobby.notReady": "⏳ Inte redo",
    "lobby.waitingPlayers": "Väntar på fler spelare ({count}/8)...",
    "lobby.waitingReady": "Väntar på att alla ska trycka REDO... ⏳",
    "lobby.startCount": "Starta Spel ({count} spelare) 🚀",

    /* ---------- Statusrad i menyn ---------- */
    "status.spectateUnavailable": "Värden har en äldre version av spelet och kan inte visa matchen.",
    "status.reopening": "Öppnar rummet {code} igen...",
    "status.lookingForMatch": "Letar efter matchen från rum {code}...",
    "status.migrationFailed": "Värden försvann, och matchen kunde inte flyttas till en ny värd.",
    "status.reopenCodeTaken": "Koden {code} används just nu, så rummet fick en ny kod. Statistiken finns kvar.",
    "status.creatingRoom": "Skapar online-rum...",
    "status.createError": "Fel vid skapande av rum: {type}",
    "status.createErrorGeneric": "Fel vid skapande av rum.",
    "status.serverLost": "Tappade kontakten med servern – återansluter...",
    "status.connectFailed": "Kunde inte ansluta till rummet.",
    "status.connectFailedType": "Kunde inte ansluta till rummet: {type}",
    "status.invalidRoomCode": "Ange en giltig rumskod på 5 tecken!",
    "status.enterNameFirst": "Ange ditt spelarnamn först!",
    "status.connecting": "Ansluter...",
    "status.noAnswer": "Fick inget svar från värden. Kontrollera rumskoden och försök igen.",
    "status.roomNotFound": "Rummet {room} är inte öppet. Antingen är koden fel, eller så har värden stängt rummet.",
    "joinFailed.createOwn": "Skapa ett eget rum",
    "status.noServer": "Ingen kontakt med anslutningsservern. Kontrollera nätverket och försök igen.",
    "status.hostLeftRoom": "Värden (host) har lämnat rummet.",
    "status.hostClosedRoom": "Värden (host) har stängt rummet.",
    "status.rejoinFailed": "Kunde inte återansluta till värden.",
    "status.rejoining": "Återansluter till rum {room}...",
    "status.nameTaken": "Namnet ”{name}” är upptaget. Ändra namn och försök igen.",
    "status.seatGone": "Din plats i spelet finns inte längre. Gå med i rummet igen.",
    "status.roomFull": "Rummet är fullt (max 8 spelare)!",
    "status.kicked": "Värden har tagit bort dig från rummet.",

    /* ---------- Systemmeddelanden i chatten (skickas som nycklar mellan spelarna) ---------- */
    "sys.roomReopened": "{name} öppnade rummet igen. Statistiken från förra gången finns kvar.",
    "sys.roomCreated": "{name} har skapat rummet.",
    "sys.joined": "{name} har gått med i lobbyn.",
    "sys.spectating": "{name} tittar på matchen.",
    "sys.joinedWaiting": "{name} har gått med och är med från nästa match.",
    "sys.leftLobby": "{name} har lämnat lobbyn.",
    "sys.away": "{name} tappade anslutningen. Platsen hålls i {seconds} sekunder.",
    "sys.back": "{name} är tillbaka i spelet.",
    "sys.botAdded": "{name} har lagts till i lobbyn.",
    "sys.botRemoved": "{name} har tagits bort från lobbyn.",
    "sys.playerLeftGame": "{name} har lämnat spelet. Deras kort har lagts till i kasserade högen.",
    "sys.rematch": "Värden startade en ny match med samma spelare.",
    "sys.kicked": "Värden tog bort {name} från rummet.",
    "sys.muted": "Värden har mutat {name} i chatten.",
    "sys.unmuted": "{name} kan skriva i chatten igen.",
    "sys.hostMigrated": "{name} är ny värd, och matchen fortsätter. Rummets nya kod är {code}.",

    /* ---------- Chatt ---------- */
    "chat.placeholder": "Skriv meddelande...",
    "chat.gamePlaceholder": "Skriv ett meddelande i spelet...",
    "chat.send": "Skicka",
    "chat.gameTitle": "Spelchat",
    "chat.invalid": "Ogiltigt meddelande! Endast ren text och chattens egna emojis är tillåtna.",
    "chat.muted": "Värden har mutat dig, så du kan inte skriva i chatten.",
    "chat.emojiTitle": "Skicka: {label}{tip}",
    "chat.emojiTip": " (eller skriv {shortcut})",
    "chat.emojiAria": "Skicka {label}",
    "emoji.happy": "Glad",
    "emoji.sad": "Ledsen",
    "emoji.heart": "Hjärta",
    "emoji.thumbsUp": "Tummen upp",
    "emoji.laugh": "Hahaha",

    /* ---------- Statistik ---------- */
    "stats.roomTitle": "📊 Rumsstatistik",
    "stats.localTitle": "📊 Din statistik",
    "stats.roomDesc": "Statistik för alla spelare som varit med i detta rum:",
    "stats.localDesc": "Statistik från single player som har sparats på den här enheten:",
    "stats.colPlayer": "Spelare ↕",
    "stats.colMatches": "Matcher ↕",
    "stats.colWins": "Vinster ↕",
    "stats.colLosses": "Förluster ↕",
    "stats.colWinRate": "% V ↕",
    "stats.colLossRate": "% F ↕",
    "stats.backLobby": "Tillbaka till lobbyn 🏠",
    "stats.back": "Tillbaka 🏠",
    "stats.safariNote": "💾 Safari raderar sparad statistik om du inte har öppnat spelet på 7 dagar. Lägg till spelet på hemskärmen (Dela → Lägg till på hemskärmen) eller i Dock på en Mac (Arkiv → Lägg till i Dock), så sparas den.",
    "stats.empty": "Ingen statistik registrerad ännu.",

    /* ---------- Spelbordet ---------- */
    "game.welcome": "Välkommen! Välj spelläge i menyn.",
    "game.opponents": "Motståndare",
    "game.table": "Gemensamt Spelbord",
    "game.round": "Omgång: {n}",
    "game.deck": "Draghög: {n}",
    "game.recycle": "Kasserade: {n}",
    "game.leave": "Lämna",
    "game.stopWatching": "Sluta titta",
    "game.players": "Spelare",
    "game.menu": "Meny",
    "game.confirmLeave": "Vill du verkligen lämna spelet?",
    "game.myBoard": "Din Spelplan ({name})",
    "game.myBoardEmpty": "Din Spelplan",
    "game.cardsLeft": "Kort kvar: {n}",
    "game.myStock": "Min spelhög",
    "game.stockNone": "Inget",
    "game.stockHelp": "Klicka eller dra för att spela kortet från starthögen.",
    "game.myDiscards": "Dina 4 Slänghögar (Avsluta turen här)",
    "game.myHand": "Din Hand",
    "game.invalidMove": "Ogiltigt drag! Följ nummerordningen (eller använd Joker).",
    "game.notYourTurn": "Det är inte din tur.",
    "game.deckReshuffled": "Draghögen var tom! De kasserade korten blandades om.",
    "game.selected": "⭐ DIN TUR!{blitz} Valt kort: {card}. Klicka på (eller dra till) en mitthög ELLER slänghög.",

    "hint.button": "💡 Tips",
    "hint.buttonTitle": "Visa ett drag du kan göra",
    "pile.neat": "Högar: Raka",
    "pile.messy": "Högar: Stökiga",
    "pile.neatTitle": "Korten i högarna ligger perfekt staplade – klicka för stökiga högar",
    "pile.messyTitle": "Korten i högarna ligger huller om buller – klicka för raka högar",
    "sound.onTitle": "Ljud på – klicka för att stänga av",
    "sound.offTitle": "Ljud av – klicka för att slå på",

    "banner.gameOver": "🏁 SPELET ÄR SLUT! Vinnare: {name}",
    "banner.myTurn": "⭐ DIN TUR! (Omgång {round}){blitz} - Spela ut kort eller lägg ett kort på din slänghög.",
    "banner.waiting": "⏳ VÄNTAR PÅ TUR: Det är {name}s tur.{blitz}",
    "banner.spectating": "👀 DU TITTAR PÅ: Det är {name}s tur.{blitz}",
    "banner.anotherPlayer": "en annan spelare",
    "banner.blitz": " [Blitz: {s}s]",

    "toast.yourTurn": "Din tur!",
    "toast.otherTurn": "{name}s tur",
    "toast.newGame": "Nytt spel startat! Din tur.",
    "toast.blitzTimeout": "{name} fick tidsbrist i Blitz!",
    "toast.gameStarting": "Spelet startar!",
    "toast.gameStarted": "Spelet har startat!",
    "toast.rejoined": "Återansluten! ✅",
    "toast.hostConnLost": "Anslutningen till värden bröts.",
    "toast.hostLeft": "Värden har lämnat spelet.",
    "toast.rematchNeedPlayers": "Det behövs minst 2 spelare för en ny match.",
    "toast.youAreHost": "Du är ny värd. Matchen fortsätter! 👑",
    "toast.newHost": "{name} är ny värd. Matchen fortsätter! ✅",
    "notice.reconnecting": "📡 Anslutningen till värden bröts. Försöker återansluta...",
    "notice.migrating": "📡 Värden är borta. Matchen flyttar till en ny värd...",

    /* ---------- Kort och högar (även uppläsning för skärmläsare) ---------- */
    "card.empty": "Tom",
    "card.joker": "JOKER",
    "speak.empty": "tom",
    "speak.joker": "joker",
    "speak.jokerAs": "joker som {n}",
    "opp.cardBack": "Motståndarkort",
    "opp.stock": "Spelhög",
    "opp.stockAria": "Spelhög: {card}, {count} kort kvar",
    "opp.stockLeft": "{n} kvar",
    "opp.discards": "Slänghögar",
    "opp.discardAria": "Slänghög {n}: {card}, {count} kort",
    "opp.discardCount": "{n} st",
    "opp.away": "📵 FRÅNKOPPLAD",
    "opp.playing": "SPELAR NU ⭐",
    "opp.handAria": "Hand: {n} kort",
    "opp.hand": "Hand ({n}):",
    "opp.noCards": "Inga kort",
    "center.label": "Hög {n}",
    "center.aria": "Mitthög {n}: {card}",
    "own.stockAria": "Din spelhög: {card}, {count} kort kvar{sel}",
    "own.discardLabel": "Släng {n}",
    "own.discardCount": "{n} kort",
    "own.discardAria": "Din slänghög {n}: {card}, {count} kort{sel}",
    "own.handAria": "Handkort {card}{sel}",
    "own.selected": ", vald",
    "own.selectedCard": ", valt",

    /* ---------- Draglogg (byggs av data hos varje spelare) ---------- */
    "moveLog.title": "Senaste drag",
    "moveLog.empty": "Inga drag ännu.",
    "move.joker": "Joker",
    "move.jokerAs": "Joker (som {n})",
    "move.aCard": "ett kort",
    "move.fromStock": " från starthögen",
    "move.fromDiscard": " från slänghög {n}",
    "move.toCenter": "lade {card}{from} på mitthög {n}",
    "move.completed": " – högen nådde 12 och kasserades",
    "move.toDiscard": "slängde {card} på slänghög {n}",
    "move.forced": " (tiden tog slut)",
    "move.announce": "{who} {move}.",

    /* ---------- Tips ---------- */
    "hint.gameOver": "Spelet är slut.",
    "hint.wait": "Vänta på din tur.",
    "hint.theJoker": "jokern",
    "hint.theCard": "kortet",
    "hint.fromStock": "din spelhög",
    "hint.fromDiscard": "slänghög {n}",
    "hint.fromHand": "handen",
    "hint.play": "💡 Tips: Lägg {card} från {from} på mitthög {n}.",
    "hint.saveJokers": "Spara jokrarna till senare.",
    "hint.noPlays": "Inga fler kort går att spela.",
    "hint.discard": "💡 Tips: {intro} Lägg {card} från handen på slänghög {n} för att avsluta turen.",

    /* ---------- Vinnarrutan ---------- */
    "winner.defaultTitle": "🏆 Vinnare!",
    "winner.youWon": "🏆 GRATTIS! DU VANN!",
    "winner.gameOver": "💔 SPELET ÄR SLUT!",
    "winner.spectatorTitle": "🏁 MATCHEN ÄR SLUT!",
    "winner.spectatorText": "{name} tömde sin hög först och vann matchen.",
    "winner.youText": "Du tömde din hög först och vann spelet!",
    "winner.otherText": "{name} tömde sin hög först och vann spelet. Bättre lycka nästa gång!",
    "winner.lastStandingYou": "🏆 Du vann för du är ensam kvar i spelet!",
    "winner.lastStandingOther": "{name} vann eftersom alla andra har lämnat spelet.",
    "winner.playAgain": "Spela igen 🔄",
    "winner.mainMenu": "Tillbaka till Huvudmeny 🏠",
    "winner.playAgainSame": "Spela igen med samma spelare 🔄",
    "winner.lobby": "Tillbaka till Lobby 🏠",
    "winner.guestNote": "Värden kan starta en ny match direkt – då kommer du med automatiskt.",
    "summary.player": "Spelare",
    "summary.played": "Utspelade",
    "summary.playedTitle": "Kort lagda på mitthögarna",
    "summary.completed": "Fulla högar",
    "summary.completedTitle": "Mitthögar som spelaren fyllde till 12",
    "summary.jokers": "Jokrar",
    "summary.jokersTitle": "Jokrar som spelaren lade ut",
    "summary.stockLeft": "Kvar",
    "summary.stockLeftTitle": "Kort kvar i spelhögen",
    "summary.rounds": "{n} omgångar",
    "summary.roundOne": "1 omgång",
    "summary.youSuffix": " (du)",
    "summary.leftTag": "lämnade",
    "rematch.title": "⚙️ Inställningar för nästa match",
    "rematch.mode": "Spelläge",
    "rematch.blitz": "Blitz-tid per tur",
    "rematch.players": "Spelare & starthög",
    "rematch.stock": "Starthög",
    "rematch.bots": "Botarnas nivå",
    "rematch.summary": "⚙️ Nästa match: {parts}",
    "rematch.blitzPart": "Blitz {s} s",
    "rematch.botsPart": "Botar: {level}",

    /* ---------- Ny version ---------- */
    "update.version": "Version {v}",
    "update.text": "En ny version av StackOut finns.",
    "update.available": "En ny version av StackOut finns ({v}).",
    "update.inGame": "Version {v} av StackOut finns. Uppdatera när matchen är slut.",
    "update.button": "Uppdatera",
    "update.confirmHost": "Du är värd för rummet. Uppdaterar du mitt i en match tar en annan spelare över som värd, och du kan gå tillbaka till matchen efteråt. Uppdaterar du i lobbyn stängs rummet för alla. Uppdatera ändå?",
    "update.confirmGuest": "Sidan laddas om. Pågår en match försöker spelet ta tillbaka din plats, men det är säkrast att uppdatera efter matchen. Uppdatera ändå?",

    /* ---------- Fliken ---------- */
    "attention.title": "⭐ Din tur! – StackOut",

    /* ---------- Konsolen (F12) ---------- */
    "console.cardsCaption": "…och högen är full!",
    "console.hello": "Hej där, nyfikna själ! 👀 Du har kikat bakom korten.",
    "console.helpHint": "Skriv %cstackout.hjälp()%c för att se de hemliga kommandona.",
    "console.helpTitle": "🃏 StackOut – hemliga kommandon",
    "console.cmd.confetti": "konfetti",
    "console.cmd.disco": "disco",
    "console.cmd.hint": "tips",
    "console.cmd.rules": "regler",
    "console.cmd.cheat": "fuska",
    "console.cmd.version": "version",
    "console.cmd.language": "språk",
    "console.desc.confetti": "Firar som om du just vunnit 🎉",
    "console.desc.disco": "Slår på/av discoläge för korten 🪩",
    "console.desc.hint": "Visar ett drag du kan göra 💡",
    "console.desc.rules": "Reglerna i korthet 📖",
    "console.desc.cheat": "Gör dig oslagbar (kanske) 😈",
    "console.desc.version": "Vilken version som körs",
    "console.desc.language": "Byter språk: 'sv' (svenska) eller 'en' (engelska) 🌍",
    "console.confetti": "🎉 Grattis! (till vad vet ingen, men ändå)",
    "console.discoOn": "🪩 Discoläge PÅ – skriv stackout.disco() igen för att stänga av",
    "console.discoOff": "💡 Discoläge av. Tillbaka till vardagen.",
    "console.hintNoGame": "Starta en match först, sen kan jag ge tips. 😉",
    "console.hintShown": "💡 Kolla spelbordet!",
    "console.rulesTitle": "📖 Regler i korthet",
    "console.rule1": "Mål: bli först med att tömma din spelhög.",
    "console.rule2": "Turen börjar med att handen fylls på till 5 kort.",
    "console.rule3": "Bygg de fyra mitthögarna i ordning från 1 till 12. En hög som når 12 tas bort.",
    "console.rule4": "Spela från spelhögen, handen och översta kortet på dina slänghögar.",
    "console.rule5": "Jokrar kan användas som vilken siffra som helst.",
    "console.rule6": "Avsluta turen genom att lägga ett handkort på en av dina fyra slänghögar.",
    "console.cheat1": "Kopplar upp mot kortleken",
    "console.cheat2": "Blandar om i hemlighet",
    "console.cheat3": "Mutar botarna",
    "console.cheat4": "Gömmer jokrar i ärmen",
    "console.cheatAlarm": "🚨 FUSKDETEKTORN LARMADE! 🚨",
    "console.cheatBots": "Botarna har informerats och tittar nu misstänksamt på dig. 🤖👀",
    "console.cheatJoke": "(Skämt – det finns inget fusk här. Lycka till på riktigt! 😄)",
    "console.cheatStart": "😈 Startar fuskprogrammet…",
    "console.versionUnknown": "(okänd version – sidan körs som lokal fil)",
    "console.languageSet": "🌍 Språket är nu svenska.",
    "console.languageUsage": "Använd stackout.språk('sv') eller stackout.språk('en')."
});
