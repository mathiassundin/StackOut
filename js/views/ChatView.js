/*
 * VIEW – Lobbychatt och spelchatt.
 */
const ChatView = {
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
    },

    /* Spelchatten används när den syns, annars lobbychatten. */
    getActiveInput() {
        let gameChatSection = this.el('game-chat-section');
        let isGameChatVisible = gameChatSection && gameChatSection.style.display !== 'none';
        return isGameChatVisible ? this.el('game-chat-input') : this.el('chat-input');
    },

    /* Allt innehåll sätts som ren text så att namn och meddelanden aldrig tolkas som HTML. */
    appendMessage(sender, text, isSystem, color, time) {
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
                textEl.textContent = text;
                div.appendChild(textEl);
            }
            chatBox.appendChild(div);
            chatBox.scrollTop = chatBox.scrollHeight;
        });
    },

    clear() {
        [this.el('chat-messages'), this.el('game-chat-messages')].forEach(chatBox => {
            if (chatBox) chatBox.innerHTML = '';
        });
    }
};
