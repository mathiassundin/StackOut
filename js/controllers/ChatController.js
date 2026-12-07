/*
 * CONTROLLER – Chatt: skicka och visa meddelanden.
 */
const ChatController = {
    sendChatMessage() {
        if (SessionModel.hasLeftGame) return;

        let input = ChatView.getActiveInput();

        if (!input) return;
        let rawText = input.value.trim();
        if (!rawText) return;

        let safeText = ChatModel.validateAndCleanText(rawText);
        if (safeText === null) {
            SetupView.setStatus("Ogiltigt meddelande! Endast ren text är tillåten.");
            return;
        }

        let senderName = 'Spelare';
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
            senderName = players[SessionModel.myPlayerId] ? players[SessionModel.myPlayerId].name : 'Du';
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

        input.value = '';
    },

    appendChatMessage(sender, text, isSystem = false, color = '#38bdf8', time = ChatModel.getTimestamp()) {
        ChatView.appendMessage(sender, text, isSystem, color, time);
    }
};
