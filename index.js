const TelegramBot = require('node-telegram-bot-api');

// === Bot token ===
const token = '8234193101:AAHybpvcpkXva1c7EfBgwaNOl8Kqi2_J_Jo';
if (!token) {
  console.error('❌ Telegram Bot Token not provided!');
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });
console.log('🤖 Bot is running...');

// === Hardcoded Admin configuration ===
const adminIds = [7874191830]; // Your Telegram numeric ID(s)

// === Violation rules ===
const flaggedWords = ['spam', 'privacy violation', 'scam']; // Add more if needed
const linkRegex = /https?:\/\/[^\s]+/i;
const suspensionDuration = 7 * 3600; // 7 hours in seconds

// === Work hours auto-lock ===
const workHours = { start: 10, end: 18 }; // 10:00 to 18:00

// === Group link for rejoin ===
const groupLink = 'https://t.me/apxcashify';

// === Helper: Check if user is hardcoded admin ===
function isAdmin(userId) {
  return adminIds.includes(userId);
}

// === Helper: Check if user is any admin dynamically ===
async function isUserAdmin(chatId, userId) {
  try {
    const admins = await bot.getChatAdministrators(chatId);
    return admins.some((a) => a.user.id === userId);
  } catch (err) {
    console.error('Failed to get chat admins:', err);
    return false;
  }
}

// === Auto-lock group outside work hours ===
function checkWorkHours(chatId) {
  const now = new Date();
  const hour = now.getHours();

  if (hour < workHours.start || hour >= workHours.end) {
    bot.setChatPermissions(chatId, {
      can_send_messages: false,
      can_send_media_messages: false,
      can_send_polls: false,
      can_send_other_messages: false,
      can_add_web_page_previews: false,
      can_change_info: false,
      can_invite_users: false,
      can_pin_messages: false,
    }).then(() => {
      bot.sendMessage(chatId, '⚠️ Group is now read-only outside work hours. Only admins can send messages.');
    });
  } else {
    bot.setChatPermissions(chatId, {
      can_send_messages: true,
      can_send_media_messages: true,
      can_send_polls: true,
      can_send_other_messages: true,
      can_add_web_page_previews: true,
      can_change_info: false,
      can_invite_users: true,
      can_pin_messages: false,
    });
  }
}

// === Welcome new members ===
bot.on('new_chat_members', (msg) => {
  msg.new_chat_members.forEach((member) => {
    if (!isAdmin(member.id)) {
      bot.sendMessage(
        msg.chat.id,
        `👋 Welcome @${member.username || member.first_name}!\nWe're glad you joined. Enjoy and stay safe!\n~Absirdeeq`
      );
    }
  });
});

// === Farewell messages ===
bot.on('left_chat_member', (msg) => {
  const member = msg.left_chat_member;
  if (!isAdmin(member.id)) {
    bot.sendMessage(
      msg.chat.id,
      `😔 @${member.username || member.first_name} has left the group. You can rejoin anytime: ${groupLink}\n~Absirdeeq`
    );
    bot.sendMessage(
      member.id,
      `We're sad to see you leave @${member.username || member.first_name}. You can always come back: ${groupLink}\n~Absirdeeq`
    );
  }
});

// === Listen for all messages in groups ===
bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const username = msg.from.username || msg.from.first_name;

  // Only check groups
  if (msg.chat.type === 'private') return;

  // Skip hardcoded admins
  if (isAdmin(userId)) {
    checkWorkHours(chatId);
    return;
  }

  // === Violation checks ===
  let violation = false;
  let reason = '';

  for (const word of flaggedWords) {
    if (msg.text && msg.text.toLowerCase().includes(word)) {
      violation = true;
      reason = `Flagged word: ${word}`;
      break;
    }
  }

  if (!violation && msg.text && linkRegex.test(msg.text)) {
    violation = true;
    reason = 'Unauthorized link';
  }

  // Check dynamic admins before applying any deletion/suspension
  if (violation && !(await isUserAdmin(chatId, userId))) {
    // Delete message
    bot.deleteMessage(chatId, msg.message_id).catch(() => {});

    // Suspend user
    const untilDate = Math.floor(Date.now() / 1000) + suspensionDuration;
    bot.restrictChatMember(chatId, userId, {
      permissions: { can_send_messages: false },
      until_date: untilDate,
    });

    // Announce in group
    bot.sendMessage(
      chatId,
      `⚠️ User @${username} suspended!\nReason: ${reason}\n⏱ Duration: 7 hours`
    );

    // DM admin with violation alert
    adminIds.forEach((adminId) => {
      bot.sendMessage(
        adminId,
        `🛎️ Violation Alert:\nUser @${username} in group "${msg.chat.title}" violated rules.\nReason: ${reason}\nMessage: "${msg.text}"`
      );
    });

    console.log(`Suspended ${username} (${userId}) - ${reason}`);

    // Schedule unsuspend message
    setTimeout(() => {
      bot.restrictChatMember(chatId, userId, {
        permissions: {
          can_send_messages: true,
          can_send_media_messages: true,
          can_send_polls: true,
          can_send_other_messages: true,
          can_add_web_page_previews: true,
          can_change_info: false,
          can_invite_users: true,
          can_pin_messages: false,
        },
      });
      bot.sendMessage(
        chatId,
        `✅ @${username} is now unsuspended. Congratulations!`
      );
    }, suspensionDuration * 1000);
  }

  // Auto-lock group outside work hours
  checkWorkHours(chatId);
});


// === DM Support Logic ===

// Track active sessions: { userId: { adminId, messages: [] } }
const activeSessions = {};

// Listen for private messages
bot.on('message', (msg) => {
  const userId = msg.from.id;
  const username = msg.from.username || msg.from.first_name;
  const chatType = msg.chat.type;

  // Only DM logic
  if (chatType !== 'private') return;

  // If user is admin, skip DM support
  if (adminIds.includes(userId)) return;

  // Check if user has active session
  const session = activeSessions[userId];

  if (!session) {
    // New user request
    bot.sendMessage(
      userId,
      `👋 Hello @${username}!\nPlease summarize your issue. Our support team will join shortly.\n~Absirdeeq`
    );

    // Mark as waiting for agent
    activeSessions[userId] = { adminId: null, messages: [] };
    return;
  }

  // Save user message to session
  session.messages.push({ from: 'user', text: msg.text });

  if (!session.adminId) {
    // User waiting for agent
    bot.sendMessage(userId, `⏳ Please wait, an agent will join you soon.`);
    // Notify all admins
    adminIds.forEach((adminId) => {
      bot.sendMessage(
        adminId,
        `📨 New support request from @${username}:\n"${msg.text}"\nUse /accept_${userId} to join.`
      );
    });
    return;
  }

  // Session active: forward message to assigned admin only
  bot.sendMessage(session.adminId, `@${username}: ${msg.text}`);
});

// === Admin Commands ===

// Accept user request
bot.onText(/\/accept_(\d+)/, (msg, match) => {
  const adminId = msg.from.id;
  const userId = parseInt(match[1]);

  if (!adminIds.includes(adminId)) return; // Only admins

  const session = activeSessions[userId];
  if (!session) {
    bot.sendMessage(adminId, `❌ No active request from this user.`);
    return;
  }

  if (session.adminId) {
    bot.sendMessage(adminId, `❌ This request is already handled by another agent.`);
    return;
  }

  // Assign admin
  session.adminId = adminId;
  bot.sendMessage(adminId, `✅ You are now assigned to chat with @${session.username || userId}.`);
  bot.sendMessage(userId, `💬 You are now connected to a support agent. ${session.messages.length ? 'Your previous messages were received.' : ''}`);
});

// Admin sends message to user
bot.on('message', (msg) => {
  const adminId = msg.from.id;
  if (!adminIds.includes(adminId)) return;
  const text = msg.text;

  // Check if admin is in an active session
  const sessionEntry = Object.entries(activeSessions).find(([uid, sess]) => sess.adminId === adminId);
  if (!sessionEntry) return; // Not in chat

  const [userId, session] = sessionEntry;

  // End command
  if (text.toLowerCase() === '/endchat') {
    bot.sendMessage(userId, `✅ Your support session has ended. You can request new help anytime.\n~Absirdeeq`);
    bot.sendMessage(adminId, `✅ You ended the chat with @${session.username || userId}.`);
    delete activeSessions[userId];
    return;
  }

  // Forward admin message to user with signature
  bot.sendMessage(userId, `${text}\n~${msg.from.first_name}`);
  session.messages.push({ from: 'admin', text });
});
