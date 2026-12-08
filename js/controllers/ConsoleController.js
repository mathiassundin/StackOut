/*
 * CONTROLLER – En hälsning och några roliga kommandon i webbläsarens konsol (F12).
 *
 * När sidan laddas skrivs en ASCII-logga och en hälsning ut på spelarens språk. Kommandona
 * finns på det globala objektet `stackout`, med både svenska och engelska namn, t.ex.
 * stackout.hjälp() / stackout.help() eller stackout.konfetti() / stackout.confetti().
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
    // "{caption}" byts mot en text på spelarens språk.
    CARDS: [
        '  ┌─────┐┌─────┐┌─────┐┌─────┐',
        '  │1    ││2    ││3    ││12   │',
        '  │     ││     ││     ││     │   {caption}',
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

    // Kommandona i hjälplistan, i den här ordningen. Namnen och texterna finns i språkfilerna
    // (console.cmd.* och console.desc.*).
    HELP_ORDER: ['confetti', 'disco', 'hint', 'rules', 'cheat', 'language', 'version'],

    init() {
        try {
            this.printWelcome();
            window.stackout = this.commands();
        } catch (e) {}
    },

    printWelcome() {
        const t = (key, params) => I18n.t(key, params);
        const backslash = String.fromCharCode(92);
        const newline = String.fromCharCode(10);
        // Loggan, en tom rad och korten. Alla rader görs lika långa, så att bakgrunden blir
        // en jämn ruta även om konsolen inte stöder inline-block.
        const cards = this.CARDS.map(l => l.replace('{caption}', t('console.cardsCaption')));
        const lines = this.LOGO.map(l => l.replace(/¤/g, backslash)).concat([''], cards);
        const width = Math.max(...lines.map(l => l.length));
        console.log('%c' + lines.map(l => l.padEnd(width)).join(newline), this.STYLE_BANNER);
        console.log('%c' + t('console.hello'), this.STYLE_TEXT);
        console.log('%c' + t('console.helpHint'), this.STYLE_TEXT, this.STYLE_CMD, this.STYLE_TEXT);
    },

    commands() {
        const self = this;
        const t = (key, params) => I18n.t(key, params);

        // Kommandona med engelska namn. Svenska namn läggs till nedan.
        const cmds = {
            help() {
                console.log('%c' + t('console.helpTitle'), self.STYLE_TITLE);
                self.HELP_ORDER.forEach(id => {
                    const args = id === 'language' ? "('en')" : '()';
                    const cmd = `stackout.${t('console.cmd.' + id)}${args}`;
                    console.log(`%c${cmd.padEnd(24)}%c${t('console.desc.' + id)}`, self.STYLE_CMD, self.STYLE_DIM);
                });
                return '🃏';
            },

            confetti() {
                EffectsView.confetti();
                return t('console.confetti');
            },

            disco() {
                const on = EffectsView.toggleDisco();
                return t(on ? 'console.discoOn' : 'console.discoOff');
            },

            hint() {
                if (!GameController.isGameActive()) return t('console.hintNoGame');
                GameController.showHint();
                return t('console.hintShown');
            },

            rules() {
                console.log('%c' + t('console.rulesTitle'), self.STYLE_TITLE);
                for (let i = 1; i <= 6; i++) {
                    console.log('%c• ' + t('console.rule' + i), self.STYLE_TEXT);
                }
                return '📖';
            },

            cheat() {
                const steps = [1, 2, 3, 4].map(i => t('console.cheat' + i));
                steps.forEach((step, i) => {
                    setTimeout(() => {
                        const done = Math.round(((i + 1) / steps.length) * 100);
                        console.log(`%c[${'█'.repeat(i + 1)}${'░'.repeat(steps.length - i - 1)}] ${done}%  ${step}…`, self.BG + 'color:#4ade80; font-family:monospace;');
                    }, (i + 1) * 600);
                });
                setTimeout(() => {
                    console.log('%c' + t('console.cheatAlarm'), self.BG + 'color:#f87171; font-weight:bold; font-size:16px;');
                    console.log('%c' + t('console.cheatBots'), self.STYLE_TEXT);
                    console.log('%c' + t('console.cheatJoke'), self.STYLE_TEXT);
                }, (steps.length + 1) * 600);
                return t('console.cheatStart');
            },

            /* Byter språk, precis som flaggorna i menyn. */
            language(lang) {
                const code = String(lang || '').toLowerCase().slice(0, 2);
                if (!I18n.SUPPORTED.includes(code)) return t('console.languageUsage');
                I18n.setLanguage(code);
                return t('console.languageSet');
            },

            version() {
                return `StackOut ${VersionController.runningVersion || t('console.versionUnknown')}`;
            }
        };

        // Svenska namn, också utan å/ä/ö för tangentbord som saknar dem.
        cmds.hjälp = cmds.hjalp = cmds.help;
        cmds.konfetti = cmds.confetti;
        cmds.tips = cmds.hint;
        cmds.regler = cmds.rules;
        cmds.fuska = cmds.cheat;
        cmds.språk = cmds.sprak = cmds.language;
        return cmds;
    }
};
