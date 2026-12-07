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
        this.el('btn-join-room').onclick = () => handlers.onOnlineAction('join');
        action('back-to-online-step1').onclick = () => handlers.onBackToOnlineStep1();
        this.el('btn-submit-join').onclick = () => handlers.onConnectToRoom();

        action('copy-room-code').onclick = () => handlers.onCopyRoomCode();
        action('copy-room-link').onclick = () => handlers.onCopyRoomLink();

        this.el('online-game-mode').onchange = () => handlers.onChangeOnlineLobby();
        this.el('online-blitz-time').onchange = () => handlers.onChangeOnlineLobby();
        this.el('online-stock-size').onchange = () => handlers.onChangeOnlineLobby();

        action('open-stats').onclick = () => handlers.onOpenStats();
        this.el('toggle-ready-btn').onclick = () => handlers.onToggleReady();
        this.el('start-online-game-btn').onclick = () => handlers.onStartOnlineGame();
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

    setRoomIdInput(value) {
        this.el('online-room-id').value = value;
    },

    setStatus(text) {
        let status = this.el('online-status');
        if (status) status.textContent = text;
    },

    getSingleMode() {
        return this.el('single-game-mode').value;
    },

    getSingleSettings() {
        return {
            mode: this.el('single-game-mode').value,
            blitzTime: parseInt(this.el('single-blitz-time').value),
            playerCount: this.el('single-player-count').value
        };
    },

    getOnlineMode() {
        return this.el('online-game-mode').value;
    },

    getOnlineSettings() {
        return {
            mode: this.el('online-game-mode').value,
            blitzTime: parseInt(this.el('online-blitz-time').value),
            stockSize: this.el('online-stock-size').value
        };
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

    isLobbyVisible() {
        return this.el('online-lobby-view').style.display === 'block';
    },

    setInviteNoticeVisible(visible) {
        this.el('direct-invite-notice').style.display = visible ? 'block' : 'none';
    },

    setCreateRoomVisible(visible) {
        this.el('btn-create-room').style.display = visible ? 'block' : 'none';
    },

    setJoinButton(text, handler) {
        let btnGamed = this.el('btn-join-room');
        if (btnGamed) {
            btnGamed.textContent = text;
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

    resetReadyButton() {
        let toggleBtn = this.el('toggle-ready-btn');
        if (toggleBtn) {
            toggleBtn.disabled = false;
            toggleBtn.textContent = 'Jag är REDO 👍';
            toggleBtn.style.background = '#16a34a';
        }
    },

    setReadyButtonWaiting() {
        let btn = this.el('toggle-ready-btn');
        btn.disabled = true;
        btn.textContent = 'Du är REDO! ⏳ (Väntar på start)';
        btn.style.background = '#334155';
    },

    renderGuestSettings(gMode, bTime, sSize) {
        let modeText = gMode === 'blitz' ? 'Blitz (Tidsbegränsad)' : 'Standard';
        this.el('guest-view-mode').textContent = modeText;

        let blitzRow = this.el('guest-view-blitz-row');
        if (gMode === 'blitz') {
            blitzRow.style.display = 'block';
            this.el('guest-view-blitz-time').textContent = bTime + ' sekunder';
        } else {
            blitzRow.style.display = 'none';
        }

        let stockText = sSize === 'debug' ? '🛠️ Debug (2 kort i starthögen)' : sSize + ' kort i starthögen';
        this.el('guest-view-stock').textContent = stockText;
    },

    renderPlayerList(players) {
        let list = this.el('connected-players-list');
        list.innerHTML = '';

        players.forEach((p) => {
            let li = document.createElement('li');
            let statusText = p.isHost
                ? '<span style="color:#f59e0b; font-weight:bold;">👑 Värd</span>'
                : (p.isReady
                    ? '<span style="color:#4ade80; font-weight:bold;">✅ REDO</span>'
                    : '<span style="color:#f87171; font-weight:bold;">⏳ Inte redo</span>');

            li.innerHTML = `<span style="color: ${ViewUtils.escapeHTML(p.color)}; font-weight: bold;">${ViewUtils.escapeHTML(p.name)}</span>${statusText}`;
            list.appendChild(li);
        });
    },

    setPlayerCountTitle(count) {
        let countTitle = this.el('lobby-player-count-title');
        if (countTitle) {
            countTitle.textContent = `Anslutna spelare (${count}/8):`;
        }
    },

    setStartButton(disabled, text) {
        let startBtn = this.el('start-online-game-btn');
        startBtn.disabled = disabled;
        startBtn.textContent = text;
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
