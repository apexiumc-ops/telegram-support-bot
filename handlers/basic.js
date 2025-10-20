module.exports = (bot) => {
  // Respond to /start command
  bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const text = `
🟢 *Welcome to the Group Bot!*

I’m here to assist with verifications, announcements, and group management.
Use /help to see what I can do.
`;
    bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
  });

  // Respond to /help command
  bot.onText(/\/help/, (msg) => {
    const chatId = msg.chat.id;
    const text = `
📘 *Available Commands:*
/start — Welcome message
/help — Show this help menu

More powerful admin tools are coming soon...
`;
    bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
  });
};
