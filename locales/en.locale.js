/*
 * English texts. The keys must match sv.locale.js (Swedish is the fallback for missing keys).
 * {name} placeholders are filled in by the code. Values are plain text, except "guide.body" which is HTML.
 */
I18n.register('en', {
    /* ---------- Language switch ---------- */
    "lang.label": "Language",

    /* ---------- Common ---------- */
    "common.you": "You",
    "common.aPlayer": "A player",
    "common.player": "Player",
    "common.player1": "Player 1",
    "common.back": "Back",
    "common.cancel": "Cancel",
    "common.close": "Close",
    "time.seconds": "{n} seconds",
    "time.minSec": "{min} min {sec} s",
    "time.sec": "{sec} s",

    /* ---------- Game guide ---------- */
    "guide.title": "Rules & How to play 📖",
    "guide.body": `
        <p class="guide-lead"><strong>Goal:</strong> Be the first to empty your <strong>stock pile</strong>.</p>

        <h4>The cards</h4>
        <ul>
            <li>The deck has the numbers <strong>1–12</strong> and <strong>jokers (J)</strong>. A joker can be used as any number.</li>
            <li>Everyone gets their own <strong>stock pile</strong> of 8–20 cards. Only the top card is visible, and only that card can be played.</li>
            <li>You also have a <strong>hand</strong> of up to 5 cards and four <strong>discard piles</strong> of your own.</li>
            <li>In the middle of the table are four <strong>center piles</strong> that everyone plays on.</li>
        </ul>

        <h4>How a turn works</h4>
        <ol>
            <li>You draw new cards until you have 5 in your hand.</li>
            <li>Play cards on the center piles in numerical order. An empty pile starts with 1, then 2, 3 and so on up to 12. You may play from your stock pile, your hand and the top card of your discard piles, as many cards as you like.</li>
            <li>End your turn by placing <strong>one card from your hand</strong> on one of your discard piles. Then it is the next player's turn.</li>
        </ol>

        <h4>Good to know</h4>
        <ul>
            <li>A center pile that reaches 12 is complete and removed from the table. Its cards are shuffled back into the draw pile when it runs out.</li>
            <li>If you play your whole hand during your turn, you get 5 new cards right away and can keep going.</li>
            <li>Only cards from your hand go on your discard piles. From there, only the top card can be played on.</li>
            <li><strong>Blitz:</strong> Every turn has a time limit. If time runs out, your first hand card is automatically placed on discard pile 1.</li>
        </ul>

        <h4>Controls</h4>
        <ul>
            <li><strong>Click</strong> a card and then the pile it should go to, or <strong>drag</strong> the card there. Piles where the card can go light up green.</li>
            <li>Stuck? Press <strong>💡 Hint</strong> to see a move you can make.</li>
            <li>With the keyboard, <kbd>Tab</kbd> moves between cards, <kbd>Enter</kbd> selects and <kbd>Esc</kbd> deselects.</li>
        </ul>

        <h4>Tips for winning</h4>
        <ul>
            <li>Play the card from your stock pile as soon as you can. That pile is the only thing that decides who wins.</li>
            <li>Put cards on your discard piles in descending order, for example a 9 on a 10. Then you can later play several cards in a row from there.</li>
            <li>Save your jokers. They are worth the most when they help you get a card out of your stock pile.</li>
        </ul>

        <h4>Playing online</h4>
        <ul>
            <li>Create a room and share the code or the link. You can be 2–8 players and fill up with bots.</li>
            <li>The host can reopen their last room with the same code. The old link then works again, and the room's statistics are kept.</li>
            <li>Anyone who joins in the middle of a match can watch it and plays from the next match.</li>
            <li>If the host disappears in the middle of a match, another player takes over as host, and the match continues with a new room code. The host comes back with the “Back to the match” button. Within 60 seconds the seat is still there; after that the host plays from the next match.</li>
            <li>If you lose your connection in the middle of a match, your seat is held for 60 seconds.</li>
            <li>The host can mute a player in the chat or remove them from the room, in the lobby or by the player's name during the match.</li>
            <li>Everyone picks their own language. You can play together even if you use different languages.</li>
        </ul>`,

    /* ---------- Main menu and single player ---------- */
    "menu.choose": "Choose how you want to play:",
    "menu.single": "🤖 Single Player (vs. bots)",
    "menu.online": "🌐 Online Multiplayer (2-8 players)",
    "single.title": "Single Player",
    "setup.mode": "Game mode:",
    "mode.standard": "Standard",
    "mode.blitz": "Blitz (Time-limited turns)",
    "setup.blitzTime": "Blitz time per turn:",
    "single.playerCount": "Number of players & stock pile size:",
    "single.playersOption": "{players} players ({cards} cards in the stock pile)",
    "setup.debug": "🛠️ Debug mode (2 cards in the stock pile)",
    "setup.botLevel": "Bot difficulty:",
    "bot.easyLong": "Easy – sometimes misses moves",
    "bot.medium": "Medium",
    "bot.hardLong": "Hard – plans several moves ahead",
    "bot.easy": "Easy",
    "bot.hard": "Hard",
    "single.stats": "📊 Your statistics",
    "setup.start": "Start Game 🚀",

    /* ---------- Online ---------- */
    "online.title": "Online Multiplayer (2-8 players)",
    "online.inviteNotice": "📩 You joined through an invite link! Enter your own name below:",
    "online.nickname": "Your player name:",
    "online.nicknamePlaceholder": "Enter your name",
    "online.createRoom": "Create room",
    "online.reopenRoom": "🔁 Reopen my last room ({code})",
    "online.returnToMatch": "↩️ Back to the match ({code})",
    "online.joinRoom": "Join room",
    "online.backToMenu": "Back to main menu 🏠",
    "online.roomCode": "Room code (5 characters):",
    "online.roomCodePlaceholder": "e.g. GV7F3",
    "online.connect": "Join the room 🚪",

    /* ---------- Lobby ---------- */
    "lobby.share": "Share the room with the code or link:",
    "lobby.copiedCode": "Code copied",
    "lobby.code": "Code 📋",
    "lobby.copiedLink": "Link copied",
    "lobby.link": "Link 🔗",
    "lobby.modeAdmin": "Game mode (Admin):",
    "lobby.stockSize": "Stock pile size:",
    "lobby.stockOption": "{cards} cards in the stock pile",
    "lobby.addBot": "🤖 Add bot",
    "lobby.guestMode": "Game mode:",
    "lobby.guestBlitz": "Blitz time:",
    "lobby.guestStock": "Stock pile:",
    "lobby.guestBots": "Bot difficulty:",
    "lobby.guestModeBlitz": "Blitz (Time-limited)",
    "lobby.guestStockDebug": "🛠️ Debug (2 cards in the stock pile)",
    "lobby.playerCount": "Connected players ({count}/8):",
    "lobby.roomStats": "📊 Player statistics",
    "lobby.ready": "I'm READY 👍",
    "lobby.readyWaiting": "You're READY! ⏳ (Waiting for start)",
    "lobby.chat": "Lobby chat",
    "lobby.matchInProgress": "⏳ A match is in progress. You'll play from the next match.",
    "lobby.host": "👑 Host",
    "lobby.bot": "🤖 Bot",
    "lobby.removeBotTitle": "Remove the bot",
    "lobby.removeBotAria": "Remove {name}",
    "lobby.kickTitle": "Remove from the room",
    "lobby.kickAria": "Remove {name} from the room",
    "lobby.muteTitle": "Mute in the chat",
    "lobby.muteAria": "Mute {name} in the chat",
    "lobby.unmuteTitle": "Unmute in the chat",
    "lobby.unmuteAria": "Unmute {name} in the chat",
    "lobby.mutedMark": "Muted in the chat",
    "mod.confirmKick": "Remove {name} from the room? {name} can't join again while the room is open.",
    "lobby.disconnected": "📵 Disconnected",
    "lobby.spectating": "👀 Watching",
    "lobby.watch": "👀 Watch the match",
    "lobby.isReady": "✅ READY",
    "lobby.notReady": "⏳ Not ready",
    "lobby.waitingPlayers": "Waiting for more players ({count}/8)...",
    "lobby.waitingReady": "Waiting for everyone to press READY... ⏳",
    "lobby.startCount": "Start Game ({count} players) 🚀",

    /* ---------- Menu status line ---------- */
    "status.spectateUnavailable": "The host has an older version of the game and can't show the match.",
    "status.reopening": "Reopening room {code}...",
    "status.lookingForMatch": "Looking for the match from room {code}...",
    "status.migrationFailed": "The host disappeared, and the match could not be moved to a new host.",
    "status.reopenCodeTaken": "The code {code} is in use right now, so the room got a new code. The statistics are kept.",
    "status.creatingRoom": "Creating online room...",
    "status.createError": "Could not create the room: {type}",
    "status.createErrorGeneric": "Could not create the room.",
    "status.serverLost": "Lost contact with the server – reconnecting...",
    "status.connectFailed": "Could not connect to the room.",
    "status.connectFailedType": "Could not connect to the room: {type}",
    "status.invalidRoomCode": "Enter a valid 5-character room code!",
    "status.enterNameFirst": "Enter your player name first!",
    "status.connecting": "Connecting...",
    "status.noAnswer": "No answer from the host. Check the room code and try again.",
    "status.roomNotFound": "Room {room} is not open. Either the code is wrong, or the host has closed the room.",
    "joinFailed.createOwn": "Create your own room",
    "status.noServer": "No contact with the connection server. Check your network and try again.",
    "status.hostLeftRoom": "The host has left the room.",
    "status.hostClosedRoom": "The host has closed the room.",
    "status.rejoinFailed": "Could not reconnect to the host.",
    "status.rejoining": "Reconnecting to room {room}...",
    "status.nameTaken": "The name “{name}” is taken. Change your name and try again.",
    "status.seatGone": "Your seat in the game no longer exists. Join the room again.",
    "status.roomFull": "The room is full (max 8 players)!",
    "status.kicked": "The host removed you from the room.",

    /* ---------- System messages in the chat (sent as keys between players) ---------- */
    "sys.roomReopened": "{name} reopened the room. The statistics from last time are kept.",
    "sys.roomCreated": "{name} created the room.",
    "sys.joined": "{name} joined the lobby.",
    "sys.spectating": "{name} is watching the match.",
    "sys.joinedWaiting": "{name} joined and will play from the next match.",
    "sys.leftLobby": "{name} left the lobby.",
    "sys.away": "{name} lost the connection. Their seat is held for {seconds} seconds.",
    "sys.back": "{name} is back in the game.",
    "sys.botAdded": "{name} was added to the lobby.",
    "sys.botRemoved": "{name} was removed from the lobby.",
    "sys.playerLeftGame": "{name} left the game. Their cards were added to the discarded pile.",
    "sys.rematch": "The host started a new match with the same players.",
    "sys.kicked": "The host removed {name} from the room.",
    "sys.muted": "The host muted {name} in the chat.",
    "sys.unmuted": "{name} can write in the chat again.",
    "sys.hostMigrated": "{name} is the new host, and the match continues. The room's new code is {code}.",

    /* ---------- Chat ---------- */
    "chat.placeholder": "Write a message...",
    "chat.gamePlaceholder": "Write a message in the game...",
    "chat.send": "Send",
    "chat.gameTitle": "Game chat",
    "chat.invalid": "Invalid message! Only plain text and the chat's own emojis are allowed.",
    "chat.muted": "The host has muted you, so you can't write in the chat.",
    "chat.emojiTitle": "Send: {label}{tip}",
    "chat.emojiTip": " (or type {shortcut})",
    "chat.emojiAria": "Send {label}",
    "emoji.happy": "Happy",
    "emoji.sad": "Sad",
    "emoji.heart": "Heart",
    "emoji.thumbsUp": "Thumbs up",
    "emoji.laugh": "Hahaha",

    /* ---------- Statistics ---------- */
    "stats.roomTitle": "📊 Room statistics",
    "stats.localTitle": "📊 Your statistics",
    "stats.roomDesc": "Statistics for every player who has been in this room:",
    "stats.localDesc": "Single player statistics saved on this device:",
    "stats.colPlayer": "Player ↕",
    "stats.colMatches": "Matches ↕",
    "stats.colWins": "Wins ↕",
    "stats.colLosses": "Losses ↕",
    "stats.colWinRate": "% W ↕",
    "stats.colLossRate": "% L ↕",
    "stats.backLobby": "Back to the lobby 🏠",
    "stats.back": "Back 🏠",
    "stats.safariNote": "💾 Safari deletes saved statistics if you haven't opened the game for 7 days. Add the game to your Home Screen (Share → Add to Home Screen), or to the Dock on a Mac (File → Add to Dock), to keep them.",
    "stats.empty": "No statistics recorded yet.",

    /* ---------- Game board ---------- */
    "game.welcome": "Welcome! Choose a game mode in the menu.",
    "game.opponents": "Opponents",
    "game.table": "Shared Table",
    "game.round": "Round: {n}",
    "game.deck": "Draw pile: {n}",
    "game.recycle": "Discarded: {n}",
    "game.leave": "Leave",
    "game.stopWatching": "Stop watching",
    "game.players": "Players",
    "game.menu": "Menu",
    "game.confirmLeave": "Do you really want to leave the game?",
    "game.myBoard": "Your Board ({name})",
    "game.myBoardEmpty": "Your Board",
    "game.cardsLeft": "Cards left: {n}",
    "game.myStock": "My stock pile",
    "game.stockNone": "None",
    "game.stockHelp": "Click or drag to play the card from your stock pile.",
    "game.myDiscards": "Your 4 Discard Piles (End your turn here)",
    "game.myHand": "Your Hand",
    "game.invalidMove": "Invalid move! Follow the number order (or use a Joker).",
    "game.notYourTurn": "It's not your turn.",
    "game.deckReshuffled": "The draw pile was empty! The discarded cards were shuffled back in.",
    "game.selected": "⭐ YOUR TURN!{blitz} Selected card: {card}. Click (or drag to) a center pile OR a discard pile.",

    "hint.button": "💡 Hint",
    "hint.buttonTitle": "Show a move you can make",
    "pile.neat": "Piles: Neat",
    "pile.messy": "Piles: Messy",
    "pile.neatTitle": "The cards in the piles are perfectly stacked – click for messy piles",
    "pile.messyTitle": "The cards in the piles are tossed every which way – click for neat piles",
    "sound.onTitle": "Sound on – click to turn off",
    "sound.offTitle": "Sound off – click to turn on",

    "banner.gameOver": "🏁 GAME OVER! Winner: {name}",
    "banner.myTurn": "⭐ YOUR TURN! (Round {round}){blitz} - Play cards or put a card on one of your discard piles.",
    "banner.waiting": "⏳ WAITING: It's {name}'s turn.{blitz}",
    "banner.spectating": "👀 WATCHING: It's {name}'s turn.{blitz}",
    "banner.anotherPlayer": "another player",
    "banner.blitz": " [Blitz: {s}s]",

    "toast.yourTurn": "Your turn!",
    "toast.otherTurn": "{name}'s turn",
    "toast.newGame": "New game started! Your turn.",
    "toast.blitzTimeout": "{name} ran out of time in Blitz!",
    "toast.gameStarting": "The game is starting!",
    "toast.gameStarted": "The game has started!",
    "toast.rejoined": "Reconnected! ✅",
    "toast.hostConnLost": "The connection to the host was lost.",
    "toast.hostLeft": "The host has left the game.",
    "toast.rematchNeedPlayers": "At least 2 players are needed for a new match.",
    "toast.youAreHost": "You are the new host. The match continues! 👑",
    "toast.newHost": "{name} is the new host. The match continues! ✅",
    "notice.reconnecting": "📡 The connection to the host was lost. Trying to reconnect...",
    "notice.migrating": "📡 The host is gone. Moving the match to a new host...",

    /* ---------- Cards and piles (also read by screen readers) ---------- */
    "card.empty": "Empty",
    "card.joker": "JOKER",
    "speak.empty": "empty",
    "speak.joker": "joker",
    "speak.jokerAs": "joker as {n}",
    "opp.cardBack": "Opponent's card",
    "opp.stock": "Stock pile",
    "opp.stockAria": "Stock pile: {card}, {count} cards left",
    "opp.stockLeft": "{n} left",
    "opp.discards": "Discard piles",
    "opp.discardAria": "Discard pile {n}: {card}, {count} cards",
    "opp.discardCount": "{n}",
    "opp.away": "📵 DISCONNECTED",
    "opp.playing": "PLAYING NOW ⭐",
    "opp.handAria": "Hand: {n} cards",
    "opp.hand": "Hand ({n}):",
    "opp.noCards": "No cards",
    "center.label": "Pile {n}",
    "center.aria": "Center pile {n}: {card}",
    "own.stockAria": "Your stock pile: {card}, {count} cards left{sel}",
    "own.discardLabel": "Discard {n}",
    "own.discardCount": "{n} cards",
    "own.discardAria": "Your discard pile {n}: {card}, {count} cards{sel}",
    "own.handAria": "Hand card {card}{sel}",
    "own.selected": ", selected",
    "own.selectedCard": ", selected",

    /* ---------- Move log (built from data by each player) ---------- */
    "moveLog.title": "Latest moves",
    "moveLog.empty": "No moves yet.",
    "move.joker": "Joker",
    "move.jokerAs": "Joker (as {n})",
    "move.aCard": "a card",
    "move.fromStock": " from the stock pile",
    "move.fromDiscard": " from discard pile {n}",
    "move.toCenter": "played {card}{from} on center pile {n}",
    "move.completed": " – the pile reached 12 and was cleared",
    "move.toDiscard": "discarded {card} on discard pile {n}",
    "move.forced": " (time ran out)",
    "move.announce": "{who} {move}.",

    /* ---------- Hints ---------- */
    "hint.gameOver": "The game is over.",
    "hint.wait": "Wait for your turn.",
    "hint.theJoker": "the joker",
    "hint.theCard": "the card",
    "hint.fromStock": "your stock pile",
    "hint.fromDiscard": "discard pile {n}",
    "hint.fromHand": "your hand",
    "hint.play": "💡 Hint: Play {card} from {from} on center pile {n}.",
    "hint.saveJokers": "Save your jokers for later.",
    "hint.noPlays": "No more cards can be played.",
    "hint.discard": "💡 Hint: {intro} Put {card} from your hand on discard pile {n} to end your turn.",

    /* ---------- Winner dialog ---------- */
    "winner.defaultTitle": "🏆 Winner!",
    "winner.youWon": "🏆 CONGRATULATIONS! YOU WON!",
    "winner.gameOver": "💔 GAME OVER!",
    "winner.spectatorTitle": "🏁 THE MATCH IS OVER!",
    "winner.spectatorText": "{name} emptied their pile first and won the match.",
    "winner.youText": "You emptied your pile first and won the game!",
    "winner.otherText": "{name} emptied their pile first and won the game. Better luck next time!",
    "winner.lastStandingYou": "🏆 You won because you are the last player left in the game!",
    "winner.lastStandingOther": "{name} won because everyone else left the game.",
    "winner.playAgain": "Play again 🔄",
    "winner.mainMenu": "Back to Main Menu 🏠",
    "winner.playAgainSame": "Play again with the same players 🔄",
    "winner.lobby": "Back to Lobby 🏠",
    "winner.guestNote": "The host can start a new match right away – you will join automatically.",
    "summary.player": "Player",
    "summary.played": "Played",
    "summary.playedTitle": "Cards placed on the center piles",
    "summary.completed": "Full piles",
    "summary.completedTitle": "Center piles the player completed up to 12",
    "summary.jokers": "Jokers",
    "summary.jokersTitle": "Jokers the player played",
    "summary.stockLeft": "Left",
    "summary.stockLeftTitle": "Cards left in the stock pile",
    "summary.rounds": "{n} rounds",
    "summary.roundOne": "1 round",
    "summary.youSuffix": " (you)",
    "summary.leftTag": "left",
    "rematch.title": "⚙️ Settings for the next match",
    "rematch.mode": "Game mode",
    "rematch.blitz": "Blitz time per turn",
    "rematch.players": "Players & stock pile",
    "rematch.stock": "Stock pile",
    "rematch.bots": "Bot difficulty",
    "rematch.summary": "⚙️ Next match: {parts}",
    "rematch.blitzPart": "Blitz {s} s",
    "rematch.botsPart": "Bots: {level}",

    /* ---------- New version ---------- */
    "update.version": "Version {v}",
    "update.text": "A new version of StackOut is available.",
    "update.available": "A new version of StackOut is available ({v}).",
    "update.inGame": "Version {v} of StackOut is available. Update when the match is over.",
    "update.button": "Update",
    "update.confirmHost": "You are hosting the room. If you update in the middle of a match, another player takes over as host, and you can go back to the match afterwards. If you update in the lobby, the room closes for everyone. Update anyway?",
    "update.confirmGuest": "The page will reload. If a match is in progress the game will try to get your seat back, but it is safest to update after the match. Update anyway?",

    /* ---------- Browser tab ---------- */
    "attention.title": "⭐ Your turn! – StackOut",

    /* ---------- Console (F12) ---------- */
    "console.cardsCaption": "…and the pile is full!",
    "console.hello": "Hey there, curious soul! 👀 You've peeked behind the cards.",
    "console.helpHint": "Type %cstackout.help()%c to see the secret commands.",
    "console.helpTitle": "🃏 StackOut – secret commands",
    "console.cmd.confetti": "confetti",
    "console.cmd.disco": "disco",
    "console.cmd.hint": "hint",
    "console.cmd.rules": "rules",
    "console.cmd.cheat": "cheat",
    "console.cmd.version": "version",
    "console.cmd.language": "language",
    "console.desc.confetti": "Celebrates as if you just won 🎉",
    "console.desc.disco": "Turns disco mode for the cards on/off 🪩",
    "console.desc.hint": "Shows a move you can make 💡",
    "console.desc.rules": "The rules in short 📖",
    "console.desc.cheat": "Makes you unbeatable (maybe) 😈",
    "console.desc.version": "Which version is running",
    "console.desc.language": "Switches language: 'sv' (Swedish) or 'en' (English) 🌍",
    "console.confetti": "🎉 Congratulations! (on what, nobody knows, but still)",
    "console.discoOn": "🪩 Disco mode ON – type stackout.disco() again to turn it off",
    "console.discoOff": "💡 Disco mode off. Back to everyday life.",
    "console.hintNoGame": "Start a match first, then I can give you hints. 😉",
    "console.hintShown": "💡 Check the table!",
    "console.rulesTitle": "📖 The rules in short",
    "console.rule1": "Goal: be the first to empty your stock pile.",
    "console.rule2": "Your turn starts with your hand being filled up to 5 cards.",
    "console.rule3": "Build the four center piles in order from 1 to 12. A pile that reaches 12 is removed.",
    "console.rule4": "Play from your stock pile, your hand and the top card of your discard piles.",
    "console.rule5": "Jokers can be used as any number.",
    "console.rule6": "End your turn by putting a hand card on one of your four discard piles.",
    "console.cheat1": "Connecting to the deck",
    "console.cheat2": "Secretly reshuffling",
    "console.cheat3": "Bribing the bots",
    "console.cheat4": "Hiding jokers up your sleeve",
    "console.cheatAlarm": "🚨 THE CHEAT DETECTOR WENT OFF! 🚨",
    "console.cheatBots": "The bots have been informed and are now eyeing you suspiciously. 🤖👀",
    "console.cheatJoke": "(Just kidding – there is no cheating here. Good luck for real! 😄)",
    "console.cheatStart": "😈 Starting the cheat program…",
    "console.versionUnknown": "(unknown version – the page is running as a local file)",
    "console.languageSet": "🌍 The language is now English.",
    "console.languageUsage": "Use stackout.language('sv') or stackout.language('en')."
});
