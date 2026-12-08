/*
 * VIEW – Startmenyn: val av läge, single player-inställningar,
 * online-steg, lobbyn och dess inställningar.
 */
const SetupView = {
    el(id) {
        return document.getElementById(id);
    },

    show(id, display = 'block') {
        this.el(id).style.display = display;
    },

    hide(id) {
        this.el(id).style.display = 'none';
    },

    bind(handlers) {
        const action = (name) => document.querySelector(`[data-action="${name}"]`);

        action('show-single-setup').onclick = () => handlers.onShowSingleSetup();
        action('show-online-setup').onclick = () => handlers.onShowOnlineSetup();
        document.querySelectorAll('[data-action="main-menu"]').forEach(btn => {
            btn.onclick = () => handlers.onShowMainMenu();
        });

        this.el('single-game-mode').onchange = () => handlers.onChangeSingleMode();
        action('start-single-game').onclick = () => handlers.onStartSingleGame();

        this.el('btn-create-room').onclick = () => handlers.onOnlineAction('create');
        this.el('btn-reopen-room').onclick = () => handlers.onOnlineAction('reopen');
        this.el('btn-join-room').onclick = () => handlers.onOnlineAction('join');
        action('back-to-online-step1').onclick = () => handlers.onBackToOnlineStep1();
        this.el('btn-submit-join').onclick = () => handlers.onConnectToRoom();
        action('create-own-room').onclick = () => handlers.onCreateOwnRoom();

        action('copy-room-code').onclick = () => handlers.onCopyRoomCode();
        action('copy-room-link').onclick = () => handlers.onCopyRoomLink();

        this.el('online-game-mode').onchange = () => handlers.onChangeOnlineLobby();
        this.el('online-blitz-time').onchange = () => handlers.onChangeOnlineLobby();
        this.el('online-stock-size').onchange = () => handlers.onChangeOnlineLobby();
        this.el('online-bot-level').onchange = () => handlers.onChangeOnlineLobby();

        action('open-stats').onclick = () => handlers.onOpenStats();
        action('open-local-stats').onclick = () => handlers.onOpenLocalStats();
        this.el('add-bot-btn').onclick = () => handlers.onAddBot();
        // Ta bort-knapparna för botar skapas om varje gång listan ritas, så klicket fångas på listan.
        this.el('connected-players-list').onclick = (event) => {
            const btn = event.target.closest('[data-remove-bot]');
            if (btn) handlers.onRemoveBot(parseInt(btn.dataset.removeBot, 10));
            const kick = event.target.closest('[data-kick-player]');
            if (kick) handlers.onKickPlayer(parseInt(kick.dataset.kickPlayer, 10));
            const mute = event.target.closest('[data-mute-player]');
            if (mute) handlers.onToggleMute(parseInt(mute.dataset.mutePlayer, 10));
        };
        this.el('toggle-ready-btn').onclick = () => handlers.onToggleReady();
        this.el('watch-match-btn').onclick = () => handlers.onWatchMatch();
        this.el('start-online-game-btn').onclick = () => handlers.onStartOnlineGame();

        document.querySelectorAll('.lang-btn[data-lang]').forEach(btn => {
            btn.onclick = () => handlers.onSetLanguage(btn.dataset.lang);
        });
    },

    /* Markerar flaggan för det valda språket. */
    setLanguageButtons(lang) {
        document.querySelectorAll('.lang-btn[data-lang]').forEach(btn => {
            btn.setAttribute('aria-pressed', btn.dataset.lang === lang ? 'true' : 'false');
        });
    },

    /* ---------- Modal ---------- */

    showModal() {
        this.show('setup-modal', 'flex');
    },

    isModalVisible() {
        return this.el('setup-modal').style.display !== 'none';
    },

    hideModal() {
        this.hide('setup-modal');
    },

    /* ---------- Inmatning ---------- */

    getNickname() {
        return this.el('online-nickname').value.trim();
    },

    getRoomIdInput() {
        return this.el('online-room-id').value.trim().toUpperCase();
    },

    setNickname(value) {
        this.el('online-nickname').value = value;
    },

    setRoomIdInput(value) {
        this.el('online-room-id').value = value;
    },

    /*
     * Statusraden i menyn. key: nyckel i språkfilen ('' tömmer raden). Följer med vid språkbyte.
     * En ny status döljer knapparna efter ett misslyckat anslutningsförsök.
     */
    setStatus(key, params) {
        let status = this.el('online-status');
        if (!status) return;
        if (key) I18n.setText(status, key, params);
        else I18n.setRawText(status, '');
        this.setJoinFailedActionsVisible(false);
    },

    /* Knappen "Skapa ett eget rum" under statusraden. */
    setJoinFailedActionsVisible(visible) {
        this.el('join-failed-actions').style.display = visible ? 'flex' : 'none';
    },

    getSingleMode() {
        return this.el('single-game-mode').value;
    },

    getSingleSettings() {
        return {
            mode: this.el('single-game-mode').value,
            blitzTime: parseInt(this.el('single-blitz-time').value),
            playerCount: this.el('single-player-count').value,
            botLevel: this.el('single-bot-level').value
        };
    },

    getOnlineMode() {
        return this.el('online-game-mode').value;
    },

    getOnlineSettings() {
        return {
            mode: this.el('online-game-mode').value,
            blitzTime: parseInt(this.el('online-blitz-time').value),
            stockSize: this.el('online-stock-size').value,
            botLevel: this.el('online-bot-level').value
        };
    },

    /* Ny värd efter en flytt: samma inställningar som den förra värden hade. */
    applyOnlineSettings(settings) {
        if (!settings) return;
        const set = (id, value) => {
            const select = this.el(id);
            if (value === undefined || value === null) return;
            if (Array.from(select.options).some(o => o.value === String(value))) select.value = String(value);
        };
        set('online-game-mode', settings.mode);
        set('online-blitz-time', settings.blitzTime);
        set('online-stock-size', settings.stockSize);
        set('online-bot-level', settings.botLevel);
        this.setOnlineBlitzVisible(this.getOnlineMode() === 'blitz');
    },

    setSingleBlitzVisible(visible) {
        this.el('single-blitz-container').style.display = visible ? 'block' : 'none';
    },

    setOnlineBlitzVisible(visible) {
        this.el('online-blitz-container').style.display = visible ? 'block' : 'none';
    },

    /* ---------- Vyer i modalen ---------- */

    showMainMenuView() {
        this.show('setup-view-mode');
        this.hide('setup-view-single');
        this.hide('setup-view-online');
        this.show('online-step-1');
        this.hide('online-step-join');
        this.hide('online-lobby-view');
        this.hide('direct-invite-notice');
        this.setStatus('');
        this.setCreateRoomVisible(true);
        this.setMatchInProgressVisible(false);
    },

    showSingleView() {
        this.hide('setup-view-mode');
        this.show('setup-view-single');
    },

    showOnlineView() {
        this.hide('setup-view-mode');
        this.show('setup-view-online');
        this.show('online-step-1');
        this.hide('online-step-join');
        this.hide('online-lobby-view');
    },

    showOnlineStep1() {
        this.show('online-step-1');
        this.hide('online-step-join');
    },

    showJoinStep() {
        this.hide('online-step-1');
        this.show('online-step-join');
    },

    showLobbyOnly() {
        this.hide('online-step-1');
        this.hide('online-step-join');
        this.show('online-lobby-view');
    },

    /* Huvudmenyn (val av spelläge) visas, dvs. spelaren är inte mitt i något. */
    isMainMenuVisible() {
        return this.isModalVisible() && this.el('setup-view-mode').style.display !== 'none';
    },

    isLobbyVisible() {
        return this.el('online-lobby-view').style.display === 'block';
    },

    setInviteNoticeVisible(visible) {
        this.el('direct-invite-notice').style.display = visible ? 'block' : 'none';
    },

    setCreateRoomVisible(visible) {
        this.el('btn-create-room').style.display = visible ? 'block' : 'none';
    },

    /* "Öppna mitt förra rum (KOD)". code: värdens förra rumskod, eller null för att dölja knappen. */
    /* inMatch: värden försvann mitt i en match, som kan ha fortsatt hos en ny värd. */
    setReopenRoomButton(code, inMatch = false) {
        const btn = this.el('btn-reopen-room');
        if (code) I18n.setText(btn, inMatch ? 'online.returnToMatch' : 'online.reopenRoom', { code });
        btn.style.display = code ? 'block' : 'none';
    },

    setJoinButton(key, handler) {
        let btnGamed = this.el('btn-join-room');
        if (btnGamed) {
            I18n.setText(btnGamed, key);
            btnGamed.onclick = handler;
        }
    },

    showHostLobby(roomId) {
        this.showLobbyOnly();
        this.el('display-room-code').value = roomId;
        this.show('host-controls');
        this.hide('guest-controls-view');
        this.hide('ready-button-container');
        // Kan vara dold om man tidigare varit gäst i ett annat rum.
        this.el('start-online-game-btn').style.display = '';
    },

    showGuestLobby(roomId) {
        this.showLobbyOnly();
        this.el('display-room-code').value = roomId;
        this.hide('host-controls');
        this.show('guest-controls-view');
        this.hide('start-online-game-btn');
        this.show('ready-button-container');
        this.resetReadyButton();
    },

    /* ---------- Lobby ---------- */

    /* Gäst som anslöt mitt i en match: "Du är med från nästa match". */
    setMatchInProgressVisible(visible) {
        this.el('match-in-progress-notice').style.display = visible ? 'block' : 'none';
    },

    resetReadyButton() {
        let toggleBtn = this.el('toggle-ready-btn');
        if (toggleBtn) {
            toggleBtn.disabled = false;
            I18n.setText(toggleBtn, 'lobby.ready');
            toggleBtn.style.background = '#16a34a';
        }
    },

    setReadyButtonWaiting() {
        let btn = this.el('toggle-ready-btn');
        btn.disabled = true;
        I18n.setText(btn, 'lobby.readyWaiting');
        btn.style.background = '#334155';
    },

    /* Värdens inställningar som gästen ser. Texterna sätts med nycklar och följer med vid språkbyte. */
    renderGuestSettings(gMode, bTime, sSize, botLevel) {
        const levels = { easy: 'bot.easy', medium: 'bot.medium', hard: 'bot.hard' };
        I18n.setText(this.el('guest-view-bot-level'), levels[botLevel] || levels.medium);

        I18n.setText(this.el('guest-view-mode'), gMode === 'blitz' ? 'lobby.guestModeBlitz' : 'mode.standard');

        let blitzRow = this.el('guest-view-blitz-row');
        if (gMode === 'blitz') {
            blitzRow.style.display = 'block';
            I18n.setText(this.el('guest-view-blitz-time'), 'time.seconds', { n: parseInt(bTime, 10) || 0 });
        } else {
            blitzRow.style.display = 'none';
        }

        const stockEl = this.el('guest-view-stock');
        if (sSize === 'debug') I18n.setText(stockEl, 'lobby.guestStockDebug');
        else I18n.setText(stockEl, 'lobby.stockOption', { cards: parseInt(sSize, 10) || 0 });
    },

    renderPlayerList(players, isHost) {
        let list = this.el('connected-players-list');
        list.innerHTML = '';

        players.forEach((p) => {
            let li = document.createElement('li');
            let statusText;
            if (p.isHost) {
                statusText = `<span style="color:#f59e0b; font-weight:bold;">${I18n.t('lobby.host')}</span>`;
            } else if (p.isBot) {
                statusText = `<span style="color:#94a3b8; font-weight:bold;">${I18n.t('lobby.bot')}</span>`;
                if (isHost) {
                    statusText += ` <button class="lobby-remove-btn" data-remove-bot="${p.id}" title="${I18n.t('lobby.removeBotTitle')}" aria-label="${ViewUtils.escapeHTML(I18n.t('lobby.removeBotAria', { name: p.name }))}">✕</button>`;
                }
            } else if (p.disconnected) {
                statusText = `<span style="color:#94a3b8; font-weight:bold;">${I18n.t('lobby.disconnected')}</span>`;
            } else if (p.spectating) {
                statusText = `<span style="color:#38bdf8; font-weight:bold;">${I18n.t('lobby.spectating')}</span>`;
            } else if (p.isReady) {
                statusText = `<span style="color:#4ade80; font-weight:bold;">${I18n.t('lobby.isReady')}</span>`;
            } else {
                statusText = `<span style="color:#f87171; font-weight:bold;">${I18n.t('lobby.notReady')}</span>`;
            }

            // Värden kan muta och ta bort gäster (inte botar och inte sig själv).
            if (isHost && !p.isHost && !p.isBot) {
                const muteKey = p.muted ? 'lobby.unmute' : 'lobby.mute';
                statusText += ` <button class="lobby-mod-btn" data-mute-player="${p.id}" title="${ViewUtils.escapeHTML(I18n.t(muteKey + 'Title'))}" aria-label="${ViewUtils.escapeHTML(I18n.t(muteKey + 'Aria', { name: p.name }))}">${p.muted ? '🔈' : '🔇'}</button>`;
                statusText += `<button class="lobby-mod-btn" data-kick-player="${p.id}" title="${ViewUtils.escapeHTML(I18n.t('lobby.kickTitle'))}" aria-label="${ViewUtils.escapeHTML(I18n.t('lobby.kickAria', { name: p.name }))}">🦶</button>`;
            }
            const mutedMark = p.muted ? ` <span class="muted-mark" title="${ViewUtils.escapeHTML(I18n.t('lobby.mutedMark'))}" aria-label="${ViewUtils.escapeHTML(I18n.t('lobby.mutedMark'))}">🔇</span>` : '';

            li.innerHTML = `<span style="color: ${ViewUtils.escapeHTML(p.color)}; font-weight: bold;">${ViewUtils.escapeHTML(p.name)}${mutedMark}</span><span>${statusText}</span>`;
            list.appendChild(li);
        });
    },

    confirmKick(name) {
        return confirm(I18n.t('mod.confirmKick', { name }));
    },

    setAddBotEnabled(enabled) {
        this.el('add-bot-btn').disabled = !enabled;
    },

    setPlayerCountTitle(count) {
        let countTitle = this.el('lobby-player-count-title');
        if (countTitle) {
            I18n.setText(countTitle, 'lobby.playerCount', { count });
        }
    },

    setStartButton(disabled, key, params) {
        let startBtn = this.el('start-online-game-btn');
        startBtn.disabled = disabled;
        I18n.setText(startBtn, key, params);
    },

    /* ---------- Inställningar för nästa match (vinnarrutan) ---------- */

    // Menyns val som går att ändra direkt i vinnarrutan: [id, rubrikens nyckel].
    REMATCH_FIELDS: {
        single: [
            ['single-game-mode', 'rematch.mode'],
            ['single-blitz-time', 'rematch.blitz'],
            ['single-player-count', 'rematch.players'],
            ['single-bot-level', 'rematch.bots']
        ],
        online: [
            ['online-game-mode', 'rematch.mode'],
            ['online-blitz-time', 'rematch.blitz'],
            ['online-stock-size', 'rematch.stock'],
            ['online-bot-level', 'rematch.bots']
        ]
    },

    /*
     * kind: 'single' | 'online' | null (null döljer rutan, t.ex. för gäster).
     * Varje val är en kopia av menyns val. En ändring skrivs tillbaka till menyn och
     * skickar menyns change-händelse, så att allt fungerar precis som om man ändrat i
     * menyn (värden skickar t.ex. de nya inställningarna till gästerna).
     */
    renderRematchSettings(kind) {
        const box = this.el('rematch-settings');
        const fields = this.REMATCH_FIELDS[kind];
        if (!fields) {
            box.style.display = 'none';
            return;
        }
        const container = this.el('rematch-settings-fields');
        container.innerHTML = '';

        fields.forEach(([sourceId, labelKey]) => {
            const source = this.el(sourceId);
            const copy = source.cloneNode(true);
            copy.id = 'rematch-' + sourceId;
            copy.value = source.value;

            const row = document.createElement('div');
            row.className = 'rematch-row';
            row.dataset.field = sourceId;
            const label = document.createElement('label');
            label.htmlFor = copy.id;
            label.textContent = I18n.t(labelKey);
            row.appendChild(label);
            row.appendChild(copy);
            container.appendChild(row);

            copy.onchange = () => {
                source.value = copy.value;
                source.dispatchEvent(new Event('change'));
                this.updateRematchSummary(fields);
            };
        });
        this.updateRematchSummary(fields);
        box.open = false;
        box.style.display = 'block';
    },

    /* Rubriken visar de valda inställningarna, och Blitz-tiden syns bara i Blitz-läget. */
    updateRematchSummary(fields) {
        const [[modeId], [blitzId], [sizeId], [botId]] = fields;
        const text = (id) => {
            const select = this.el(id);
            const option = select.options[select.selectedIndex];
            return option ? option.text.split(' – ')[0].split(' (')[0] : '';
        };
        const isBlitz = this.el(modeId).value === 'blitz';
        const blitzRow = this.el('rematch-settings-fields').querySelector(`[data-field="${blitzId}"]`);
        if (blitzRow) blitzRow.style.display = isBlitz ? '' : 'none';

        const select = this.el(sizeId);
        const sizeText = select.options[select.selectedIndex] ? select.options[select.selectedIndex].text : '';
        const parts = [
            isBlitz ? I18n.t('rematch.blitzPart', { s: this.el(blitzId).value }) : text(modeId),
            sizeText,
            I18n.t('rematch.botsPart', { level: text(botId) })
        ];
        I18n.setRawText(this.el('rematch-settings-summary'), I18n.t('rematch.summary', { parts: parts.join(' · ') }));
    },

    /* ---------- Rumskod ---------- */

    selectRoomCode() {
        let codeInput = this.el('display-room-code');
        codeInput.select();
        return codeInput.value;
    },

    getRoomCode() {
        return this.el('display-room-code').value;
    },

    flashNotice(elementId) {
        let el = this.el(elementId);
        if (el) {
            el.classList.add('show');
            setTimeout(() => el.classList.remove('show'), 1500);
        }
    }
};
