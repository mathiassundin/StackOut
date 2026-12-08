/*
 * CONTROLLER – En hälsning och några roliga kommandon i webbläsarens konsol (F12).
 *
 * När sidan laddas skrivs en ASCII-logga och en hälsning ut. Kommandona finns på det
 * globala objektet `stackout`, t.ex. stackout.hjälp() eller stackout.konfetti().
 * Inga kommandon påverkar spelets regler, så de går inte att fuska med.
 */
const ConsoleController = {
    // "¤" står för bakstreck och byts ut när loggan skrivs ut.
    LOGO: [
        '  ____   _                 _      ___          _',
        ' / ___| | |_   __ _   ___ | | __ / _ ¤  _   _ | |_',
        ' ¤___ ¤ | __| / _` | / __|| |/ /| | | || | | || __|',
        '  ___) || |_ | (_| || (__ |   < | |_| || |_| || |_',
        ' |____/  ¤__| ¤__,_| ¤___||_|¤_¤ ¤___/  ¤__,_| ¤__|'
    ],
    // Bara vanliga tecken: kortfärgerna (♠♥♣) saknas i många konsoltypsnitt och förskjuter raderna.
    CARDS: [
        '  ┌─────┐┌─────┐┌─────┐┌─────┐',
        '  │1    ││2    ││3    ││12   │',
        '  │     ││     ││     ││     │   …och högen är full!',
        '  │    1││    2││    3││   12│',
        '  └─────┘└─────┘└─────┘└─────┘'
    ],

    // Mörk bakgrund på allt, så att texten syns både med ljust och mörkt tema i konsolen.
    BG: 'background:#0f172a; padding:2px 8px;',
    STYLE_BANNER: 'background:#0f172a; color:#38bdf8; font-family:monospace; line-height:1.2; padding:12px 18px; border-radius:10px; display:inline-block;',
    STYLE_TEXT: 'background:#0f172a; color:#f8fafc; font-size:13px; padding:2px 8px;',
    STYLE_CMD: 'background:#0f172a; color:#f59e0b; font-weight:bold; font-family:monospace; padding:2px 8px;',
    STYLE_DIM: 'background:#0f172a; color:#cbd5e1; padding:2px 8px;',
    STYLE_TITLE: 'background:#0f172a; color:#38bdf8; font-weight:bold; font-size:14px; padding:4px 8px;',

    init() {
        try {
            this.printWelcome();
            window.stackout = this.commands();
        } catch (e) {}
    },

    printWelcome() {
        const backslash = String.fromCharCode(92);
        const newline = String.fromCharCode(10);
        // Loggan, en tom rad och korten. Alla rader görs lika långa, så att bakgrunden blir
        // en jämn ruta även om konsolen inte stöder inline-block.
        const lines = this.LOGO.map(l => l.replace(/¤/g, backslash)).concat([''], this.CARDS);
        const width = Math.max(...lines.map(l => l.length));
        console.log('%c' + lines.map(l => l.padEnd(width)).join(newline), this.STYLE_BANNER);
        console.log('%cHej där, nyfikna själ! 👀 Du har kikat bakom korten.', this.STYLE_TEXT);
        console.log('%cSkriv %cstackout.hjälp()%c för att se de hemliga kommandona.', this.STYLE_TEXT, this.STYLE_CMD, this.STYLE_TEXT);
    },

    commands() {
        const self = this;
        const cmds = {
            hjälp() {
                console.log('%c🃏 StackOut – hemliga kommandon', self.STYLE_TITLE);
                [
                    ['stackout.konfetti()', 'Firar som om du just vunnit 🎉'],
                    ['stackout.disco()', 'Slår på/av discoläge för korten 🪩'],
                    ['stackout.tips()', 'Visar ett drag du kan göra 💡'],
                    ['stackout.regler()', 'Reglerna i korthet 📖'],
                    ['stackout.fuska()', 'Gör dig oslagbar (kanske) 😈'],
                    ['stackout.version()', 'Vilken version som körs']
                ].forEach(([cmd, text]) => console.log(`%c${cmd.padEnd(22)}%c${text}`, self.STYLE_CMD, self.STYLE_DIM));
                return '🃏';
            },

            konfetti() {
                EffectsView.confetti();
                return '🎉 Grattis! (till vad vet ingen, men ändå)';
            },

            disco() {
                const on = EffectsView.toggleDisco();
                return on ? '🪩 Discoläge PÅ – skriv stackout.disco() igen för att stänga av' : '💡 Discoläge av. Tillbaka till vardagen.';
            },

            tips() {
                if (!GameController.isGameActive()) return 'Starta en match först, sen kan jag ge tips. 😉';
                GameController.showHint();
                return '💡 Kolla spelbordet!';
            },

            regler() {
                console.log('%c📖 Regler i korthet', self.STYLE_TITLE);
                [
                    'Mål: bli först med att tömma din spelhög.',
                    'Turen börjar med att handen fylls på till 5 kort.',
                    'Bygg de fyra mitthögarna i ordning från 1 till 12. En hög som når 12 tas bort.',
                    'Spela från spelhögen, handen och översta kortet på dina slänghögar.',
                    'Jokrar kan användas som vilken siffra som helst.',
                    'Avsluta turen genom att lägga ett handkort på en av dina fyra slänghögar.'
                ].forEach(line => console.log('%c• ' + line, self.STYLE_TEXT));
                return '📖';
            },

            fuska() {
                const steps = ['Kopplar upp mot kortleken', 'Blandar om i hemlighet', 'Mutar botarna', 'Gömmer jokrar i ärmen'];
                steps.forEach((step, i) => {
                    setTimeout(() => {
                        const done = Math.round(((i + 1) / steps.length) * 100);
                        console.log(`%c[${'█'.repeat(i + 1)}${'░'.repeat(steps.length - i - 1)}] ${done}%  ${step}…`, self.BG + 'color:#4ade80; font-family:monospace;');
                    }, (i + 1) * 600);
                });
                setTimeout(() => {
                    console.log('%c🚨 FUSKDETEKTORN LARMADE! 🚨', self.BG + 'color:#f87171; font-weight:bold; font-size:16px;');
                    console.log('%cBotarna har informerats och tittar nu misstänksamt på dig. 🤖👀\n(Skämt – det finns inget fusk här. Lycka till på riktigt! 😄)', self.STYLE_TEXT);
                }, (steps.length + 1) * 600);
                return '😈 Startar fuskprogrammet…';
            },

            version() {
                return `StackOut ${VersionController.runningVersion || '(okänd version – sidan körs som lokal fil)'}`;
            }
        };
        // Samma kommando utan å/ä/ö, för tangentbord som saknar dem.
        cmds.hjalp = cmds.hjälp;
        cmds.help = cmds.hjälp;
        return cmds;
    }
};
