/*
 * VIEW – Lobbychatt och spelchatt.
 *
 * Emojierna i chatten ritas med spelets egna SVG-bilder (EMOJI_ART) i stället för
 * systemets emojis, så att de ser likadana ut på alla enheter. Meddelandet som skickas
 * innehåller fortfarande vanliga emojitecken; det är bara visningen som byts ut.
 */
const ChatView = {
    // Spelets egna emojis, nycklade på emojins första kodpunkt
    // (hjärtat kan komma med eller utan variantväljare, så själva tecknet duger inte som nyckel).
    EMOJI_ART: {
        // 😊 Glad
        0x1F60A: `<svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10.5" fill="#fbbf24" stroke="#b45309" stroke-width="1.5"/>
            <ellipse cx="8.5" cy="9.8" rx="1.2" ry="1.6" fill="#0f172a"/>
            <ellipse cx="15.5" cy="9.8" rx="1.2" ry="1.6" fill="#0f172a"/>
            <circle cx="6.6" cy="13.4" r="1.3" fill="#f87171" opacity="0.6"/>
            <circle cx="17.4" cy="13.4" r="1.3" fill="#f87171" opacity="0.6"/>
            <path d="M7.6 14 Q12 18.6 16.4 14" fill="none" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round"/>
        </svg>`,
        // 😢 Ledsen
        0x1F622: `<svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10.5" fill="#38bdf8" stroke="#0369a1" stroke-width="1.5"/>
            <path d="M6.4 8.2 L9.8 6.9 M14.2 6.9 L17.6 8.2" fill="none" stroke="#0f172a" stroke-width="1.4" stroke-linecap="round"/>
            <ellipse cx="8.6" cy="10.6" rx="1.2" ry="1.5" fill="#0f172a"/>
            <ellipse cx="15.4" cy="10.6" rx="1.2" ry="1.5" fill="#0f172a"/>
            <path d="M8.2 17.4 Q12 13.8 15.8 17.4" fill="none" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M7.4 12.8 C7.4 12.8 5.9 15 5.9 16 A1.5 1.5 0 0 0 8.9 16 C8.9 15 7.4 12.8 7.4 12.8 Z" fill="#f0f9ff" stroke="#0369a1" stroke-width="0.7"/>
        </svg>`,
        // ❤️ Hjärta
        0x2764: `<svg viewBox="0 0 24 24">
            <path d="M12 20.6 C12 20.6 3 15.2 3 8.9 C3 6 5.2 4 7.7 4 C9.5 4 11 5 12 6.6 C13 5 14.5 4 16.3 4 C18.8 4 21 6 21 8.9 C21 15.2 12 20.6 12 20.6 Z" fill="#ef4444" stroke="#b91c1c" stroke-width="1.5" stroke-linejoin="round"/>
            <ellipse cx="7.6" cy="8.4" rx="1.8" ry="1.1" fill="#fef2f2" opacity="0.55" transform="rotate(-35 7.6 8.4)"/>
        </svg>`,
        // 👍 Tummen upp
        0x1F44D: `<svg viewBox="0 0 24 24">
            <rect x="2.8" y="10.4" width="4.4" height="10.4" rx="1.2" fill="#15803d" stroke="#14532d" stroke-width="1.2"/>
            <path d="M7.2 11 L10.6 4.6 C11.1 3.7 12.1 3.3 13 3.7 C13.9 4.1 14.2 5.1 13.9 6 L12.9 9.6 L18.6 9.6 C19.9 9.6 20.8 10.8 20.5 12.1 L19.1 18.7 C18.9 19.8 17.9 20.6 16.8 20.6 L7.2 20.6 Z" fill="#4ade80" stroke="#15803d" stroke-width="1.5" stroke-linejoin="round"/>
            <path d="M13.4 13 H19.9 M13.2 16.2 H19.3" fill="none" stroke="#15803d" stroke-width="1.1" stroke-linecap="round"/>
        </svg>`,
        // 😂 Hahaha
        0x1F602: `<svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10.5" fill="#fbbf24" stroke="#b45309" stroke-width="1.5"/>
            <path d="M6.8 8 L9.8 9.6 L6.8 11.2 M17.2 8 L14.2 9.6 L17.2 11.2" fill="none" stroke="#0f172a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M6.8 13 H17.2 Q17.2 18.8 12 18.8 Q6.8 18.8 6.8 13 Z" fill="#0f172a"/>
            <path d="M9.4 17.2 Q12 15.2 14.6 17.2 Q13.6 18.8 12 18.8 Q10.4 18.8 9.4 17.2 Z" fill="#f87171"/>
            <path d="M3.6 10.6 C3.6 10.6 2.1 12.8 2.1 13.8 A1.5 1.5 0 0 0 5.1 13.8 C5.1 12.8 3.6 10.6 3.6 10.6 Z" fill="#38bdf8" stroke="#0369a1" stroke-width="0.7"/>
            <path d="M20.4 10.6 C20.4 10.6 18.9 12.8 18.9 13.8 A1.5 1.5 0 0 0 21.9 13.8 C21.9 12.8 20.4 10.6 20.4 10.6 Z" fill="#38bdf8" stroke="#0369a1" stroke-width="0.7"/>
        </svg>`
    },

    emojiPattern: null,
    // Emojins första kodpunkt -> nyckeln för dess namn i språkfilen.
    emojiLabelKeys: {},
    emojis: [],
    onSendEmoji: null,
    // Alla meddelanden som visas, så att chatten kan ritas om när språket byts.
    history: [],
    MAX_HISTORY: 200,

    el(id) {
        return document.getElementById(id);
    },

    bind(handlers) {
        const onEnter = (event) => {
            if (event.key === 'Enter') handlers.onSend();
        };
        this.el('chat-input').onkeydown = onEnter;
        this.el('game-chat-input').onkeydown = onEnter;
        document.querySelectorAll('[data-action="send-chat"]').forEach(btn => {
            btn.onclick = () => handlers.onSend();
        });

        this.emojis = handlers.emojis || [];
        this.onSendEmoji = handlers.onSendEmoji;
        this.emojis.forEach(e => { this.emojiLabelKeys[e.char.codePointAt(0)] = e.labelKey; });
        // Samma mönster som valideringen, med en grupp så att split() behåller emojierna.
        if (handlers.emojiPattern) this.emojiPattern = new RegExp(`(${handlers.emojiPattern.source})`, 'u');
        this.renderEmojiBars();
    },

    renderEmojiBars() {
        document.querySelectorAll('.emoji-bar').forEach(bar => this.renderEmojiBar(bar, this.emojis, this.onSendEmoji));
    },

    /* Språket byttes: emojiknappar och alla meddelanden ritas om (systemmeddelanden på nya språket). */
    refreshLanguage() {
        this.renderEmojiBars();
        this.renderAll();
    },

    /* En spelets-egen emoji som element. */
    emojiEl(char, className) {
        const code = char.codePointAt(0);
        const span = document.createElement('span');
        span.className = className;
        span.setAttribute('role', 'img');
        const labelKey = this.emojiLabelKeys[code];
        span.setAttribute('aria-label', labelKey ? I18n.t(labelKey) : char);
        // Bilderna är fasta strängar i koden, aldrig text från andra spelare.
        span.innerHTML = this.EMOJI_ART[code] || '';
        if (!span.innerHTML) span.textContent = char;
        return span;
    },

    /* Snabbreaktioner: ett klick skickar emojin direkt som ett eget meddelande. */
    renderEmojiBar(bar, emojis, onSendEmoji) {
        bar.innerHTML = '';
        emojis.forEach(emoji => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'emoji-btn';
            const label = I18n.t(emoji.labelKey);
            const tip = emoji.shortcuts && emoji.shortcuts.length ? I18n.t('chat.emojiTip', { shortcut: emoji.shortcuts[0] }) : '';
            btn.title = I18n.t('chat.emojiTitle', { label, tip });
            btn.setAttribute('aria-label', I18n.t('chat.emojiAria', { label }));
            const art = this.emojiEl(emoji.char, 'emoji-art');
            art.removeAttribute('role');
            art.setAttribute('aria-hidden', 'true');
            btn.appendChild(art);
            btn.onclick = () => onSendEmoji && onSendEmoji(emoji.char);
            bar.appendChild(btn);
        });
    },

    /*
     * Lägger in meddelandets text som textnoder, och chattens emojis som spelets egna bilder.
     * Returnerar true om meddelandet bara bestod av emojis (visas då större).
     */
    appendRichText(parent, text) {
        if (!this.emojiPattern) {
            parent.textContent = text;
            return false;
        }
        let onlyEmojis = true;
        text.split(this.emojiPattern).forEach((part, i) => {
            if (!part) return;
            if (i % 2 === 1) {
                parent.appendChild(this.emojiEl(part, 'chat-emoji'));
            } else {
                if (part.trim()) onlyEmojis = false;
                parent.appendChild(document.createTextNode(part));
            }
        });
        return onlyEmojis;
    },

    /* Spelchatten används när den syns, annars lobbychatten. */
    getActiveInput() {
        let gameChatSection = this.el('game-chat-section');
        let isGameChatVisible = gameChatSection && gameChatSection.style.display !== 'none';
        return isGameChatVisible ? this.el('game-chat-input') : this.el('chat-input');
    },

    /*
     * msg = { sender, text, isSystem, color, time } eller, för systemmeddelanden som ska
     * översättas, { key, params, isSystem: true, time }.
     */
    addMessage(msg) {
        this.history.push(msg);
        if (this.history.length > this.MAX_HISTORY) this.history.shift();
        this.appendMessage(msg);
    },

    renderAll() {
        [this.el('chat-messages'), this.el('game-chat-messages')].forEach(chatBox => {
            if (chatBox) chatBox.innerHTML = '';
        });
        this.history.forEach(msg => this.appendMessage(msg));
    },

    /* Namn och meddelanden sätts som ren text så att de aldrig tolkas som HTML. */
    appendMessage(msg) {
        const { sender, isSystem, color, time } = msg;
        const text = msg.key ? I18n.t(msg.key, msg.params) : msg.text;
        let chatBoxes = [this.el('chat-messages'), this.el('game-chat-messages')];
        chatBoxes.forEach(chatBox => {
            if (!chatBox) return;
            let div = document.createElement('div');
            div.className = 'chat-message';

            let timestamp = document.createElement('span');
            timestamp.className = 'chat-timestamp';
            timestamp.textContent = `[${time}]`;
            div.appendChild(timestamp);
            div.appendChild(document.createTextNode(' '));

            if (isSystem) {
                let systemText = document.createElement('span');
                systemText.className = 'chat-system-message';
                systemText.textContent = text;
                div.appendChild(systemText);
            } else {
                let senderEl = document.createElement('span');
                senderEl.style.fontWeight = 'bold';
                senderEl.style.color = color;
                senderEl.textContent = `${sender}:`;
                div.appendChild(senderEl);
                div.appendChild(document.createTextNode(' '));

                let textEl = document.createElement('span');
                textEl.style.color = '#ffffff';
                if (this.appendRichText(textEl, String(text))) textEl.classList.add('chat-reaction');
                div.appendChild(textEl);
            }
            chatBox.appendChild(div);
            chatBox.scrollTop = chatBox.scrollHeight;
        });
    },

    clear() {
        this.history = [];
        [this.el('chat-messages'), this.el('game-chat-messages')].forEach(chatBox => {
            if (chatBox) chatBox.innerHTML = '';
        });
    }
};
