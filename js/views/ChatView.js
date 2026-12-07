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

    appendMessage(sender, text, isSystem, color, time) {
        let chatBoxes = [this.el('chat-messages'), this.el('game-chat-messages')];
        chatBoxes.forEach(chatBox => {
            if (!chatBox) return;
            let div = document.createElement('div');
            div.className = 'chat-message';
            if (isSystem) {
                div.innerHTML = `<span class="chat-timestamp">[${time}]</span> <span class="chat-system-message">${text}</span>`;
            } else {
                div.innerHTML = `<span class="chat-timestamp">[${time}]</span> <span style="font-weight: bold; color: ${color};">${sender}:</span> <span style="color: #ffffff;">${text}</span>`;
            }
            chatBox.appendChild(div);
            chatBox.scrollTop = chatBox.scrollHeight;
        });
    }
};
