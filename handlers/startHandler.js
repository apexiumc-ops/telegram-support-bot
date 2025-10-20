module.exports = (bot) => {
  bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const user = msg.from.first_name || 'there';
    const message = `
👋 *Hello ${user}!*
Welcome to the Customer Support Bot.

Use the menu or send a message — I'll help guide you or connect you to human support when needed.
    `;
    bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
  });
};
