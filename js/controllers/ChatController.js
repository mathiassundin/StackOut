/*
 * CONTROLLER – Chatt: skicka och visa meddelanden.
 */
const ChatController = {
    // Minsta tid mellan två snabbreaktioner, så att chatten inte kan fyllas med emojis.
    REACTION_COOLDOWN_MS: 600,
    lastReactionAt: 0,

    sendChatMessage() {
        if (SessionModel.hasLeftGame) return;

        let input = ChatView.getActiveInput();

        if (!input) return;
        let rawText = input.value.trim();
        if (!rawText) return;

        if (this.sendText(ChatModel.replaceShortcuts(rawText))) input.value = '';
    },

    /* Snabbreaktion: en emojiknapp skickar emojin direkt som ett eget meddelande. */
    sendReaction(char) {
        if (SessionModel.hasLeftGame) return;
        const now = Date.now();
        if (now - this.lastReactionAt < this.REACTION_COOLDOWN_MS) return;
        this.lastReactionAt = now;
        this.sendText(char);
    },

    /* Visar och skickar ett meddelande. Returnerar false om texten inte är tillåten. */
    sendText(rawText) {
        let safeText = ChatModel.validateAndCleanText(rawText);
        if (safeText === null) {
            SetupView.setStatus('chat.invalid');
            return false;
        }

        // Värden har mutat mig: meddelandet skulle ändå inte skickas vidare.
        if (SessionModel.gameType === 'online' && !SessionModel.isHost) {
            const me = SessionModel.findMe();
            if (me && me.muted) {
                SetupView.setStatus('chat.muted');
                GameView.showToast(I18n.t('chat.muted'));
                return false;
            }
        }

        let senderName = I18n.t('common.player');
        let senderColor = '#38bdf8';

        if (SessionModel.gameType === 'online') {
            // Slå upp sig själv via peer-id: lobby-id och spelplats behöver inte vara samma.
            let myObj = SessionModel.findMe();
            if (myObj) {
                senderName = myObj.name;
                senderColor = myObj.color;
            }
        } else {
            const players = GameModel.state.players;
            senderName = players[SessionModel.myPlayerId] ? players[SessionModel.myPlayerId].name : Config.SINGLE_PLAYER_NAME;
            senderColor = Config.PLAYER_COLORS[0];
        }

        const time = ChatModel.getTimestamp();
        this.appendChatMessage(senderName, safeText, false, senderColor, time);

        let msgPayload = { type: 'CHAT_MESSAGE', sender: senderName, text: safeText, color: senderColor, time: time };

        if (SessionModel.gameType === 'online') {
            if (SessionModel.isHost) {
                SessionModel.connections.forEach(c => {
                    try { c.send(msgPayload); } catch(e){}
                });
            } else if (SessionModel.hostConnection) {
                NetworkController.sendToHost(msgPayload);
            }
        }
        return true;
    },

    appendChatMessage(sender, text, isSystem = false, color = '#38bdf8', time = ChatModel.getTimestamp()) {
        ChatView.addMessage({ sender, text, isSystem, color, time });
        // En snabbreaktion visas också som en bubbla vid avsändarens bräde.
        if (!isSystem && ChatModel.isReaction(text)) GameController.showReaction(sender, text);
    },

    /* Systemmeddelande som nyckel + värden. Det översätts när det visas, även efter ett språkbyte. */
    appendSystemMessage(key, params = {}, time = ChatModel.getTimestamp()) {
        ChatView.addMessage({ key, params, isSystem: true, time });
    }
};
