/**
 * ============================================================================
 *  ⚡ DARK ALONE X-MD V5.2 — SINGLE MASTER CONFIG FILE
 *  Edit your ENTIRE bot from THIS ONE FILE ONLY!
 *  (No web admin panel, no WhatsApp edit commands — 100% secure & clean)
 * ============================================================================
 */
module.exports = {
  // --------------------------------------------------------------------------
  // 1. BOT IDENTITY & BRANDING
  // --------------------------------------------------------------------------
  BOT_NAME: 'DARK ALONE X-MD',
  BOT_VERSION: '5.2.0',
  BOT_FOOTER: '> *© ᴘᴏᴡᴇʀᴇᴅ ʙʏ ᴅᴀʀᴋ ᴀʟᴏɴᴇ x-ᴍᴅ | ʙ.ɢ.ᴘ ᴀᴋᴀʀꜱʜᴀɴᴀ*',
  OWNER_NAME: 'B.G.P AKARSHANA',
  OWNER_NUMBER: '94714768679',
  ADMIN_NUMBERS: ['94714768679'],

  // --------------------------------------------------------------------------
  // 2. IMAGES, ALIVE MEDIA, PAIRING WEB THEME & LINKS
  // --------------------------------------------------------------------------
  MENU_IMAGE: 'https://files.catbox.moe/1lp45l.png',
  ALIVE_IMAGE: 'https://files.catbox.moe/1lp45l.png',
  ALIVE_SEND_AUDIO: false,            // Set true + paste MP3/OGG URL below to send Alive Voice Note (PTT)
  ALIVE_AUDIO: '',                    // Example: 'https://files.catbox.moe/your_alive_voice.mp3'
  CHANNEL_LINK: 'https://whatsapp.com/channel/0029Vb5lyTTE50UljDvt993M',
  WEB_URL: 'https://your-app.herokuapp.com',
  CUSTOM_PAIR_CODE: 'DARKALON',       // 8-char alphanumeric custom pairing code
  THEME_ACCENT: '#00e5ff',            // Pairing site neon accent (#00e5ff cyan / #ff2a55 red)

  // --------------------------------------------------------------------------
  // 3. AUTO CHANNEL JOIN (FOLLOW), AUTO CHANNEL REACT & AUTO GROUP JOIN
  // --------------------------------------------------------------------------
  AUTO_CHANNEL_JOIN: true,            // Auto-follow all channels below on connect
  AUTO_CHANNEL_REACT: true,           // Auto-react to new posts in all channels below
  AUTO_CHANNELS: [
    '120363420405260015@newsletter',
    'https://whatsapp.com/channel/0029Vb5lyTTE50UljDvt993M'
  ],
  AUTO_CHANNEL_REACT_EMOJIS: ['🔥', '❤️', '🩵', '⚡', '✨', '💯', '🦋', '😍'],

  AUTO_GROUP_JOIN: true,              // Auto-join all groups below on connect
  AUTO_GROUP_LINKS: [
    // Paste one or more official group invite links here:
    // 'https://chat.whatsapp.com/YOUR_GROUP_INVITE_CODE'
  ],

  // Anti-Ban Smart Timing (prevents spam flags with 50-100 connected users)
  AUTO_JOIN_DELAY_MS: 4500,
  AUTO_REACT_DELAY_MIN_MS: 1200,
  AUTO_REACT_DELAY_MAX_MS: 4500,

  // --------------------------------------------------------------------------
  // 4. MULTI-USER POOL & HEROKU 512MB STABILITY
  // --------------------------------------------------------------------------
  MAX_SESSIONS: 100,
  BOOT_BATCH_SIZE: 5,
  BOOT_BATCH_DELAY_MS: 1500,
  MAX_RECONNECT_ATTEMPTS: 6,
  RAM_SOFT_LIMIT_MB: 380,
  RAM_HARD_LIMIT_MB: 440,
  AUTO_RESTART_MINUTES: 90,
  TIMEZONE: 'Asia/Colombo',

  // --------------------------------------------------------------------------
  // 5. DEFAULT USER SETTINGS (Each connected user can toggle own via .settings)
  // --------------------------------------------------------------------------
  DEFAULTS: {
    prefix: '.',
    menuStyle: 'both',                // 'both' (Buttons+Numbers) | 'button' | 'number'
    workType: 'public',               // 'public' | 'private' | 'inbox' | 'groups'
    autoViewStatus: true,
    autoReactStatus: true,
    statusEmojis: ['🔥', '❤️', '✨', '⚡', '👀', '🩵', '💯', '🦋', '🌟'],
    autoTyping: false,
    autoRecording: false,
    alwaysOnline: false,
    antiCall: false,
    antiDelete: false,
    antiLinkGroups: []
  },

  // --------------------------------------------------------------------------
  // 6. FEATURE MODULE SWITCHES (Turn entire categories ON/OFF from ONE place)
  // --------------------------------------------------------------------------
  MODULES: {
    main: true,
    ai: true,
    search: true,
    download: true,
    tools: true,
    converter: true,
    fun: true,
    group: true,
    settings: true,
    owner: true,
    customCases: true
  },

  // --------------------------------------------------------------------------
  // 7. CUSTOMIZABLE MESSAGES
  //    ALIVE Placeholders: {botName}, {version}, {ownerName}, {userName}, {greet},
  //    {date}, {time}, {uptime}, {latency}, {ram}, {sessions}, {number}, {prefix}, {style}, {commands}
  // --------------------------------------------------------------------------
  MESSAGES: {
    ALIVE: [
      '⚡ *{botName} V{version} IS ALIVE!*',
      '╭────────────────────────┈⊷',
      '│ • 🌤️ *Greet:* {greet}',
      '│ • 👤 *User:* {userName}',
      '│ • 📅 *Date:* {date}',
      '│ • ⏰ *Time:* {time}',
      '│ • ⚡ *Speed:* `{latency} ms`',
      '│ • ⏱️ *Uptime:* `{uptime}`',
      '│ • 🧠 *RAM:* `{ram}`',
      '│ • 🌐 *Pool:* `{sessions}` Active',
      '│ • 🎛️ *Engine:* `{style}` ({commands} Cmds)',
      '╰────────────────────────┈⊷',
      '> _Hi *{userName}*! I am running fast & stable on Heroku._',
      '> _Tap a button OR reply with a number below!_'
    ].join('\n'),
    WELCOME: [
      '⚡ *{botName} V{version} CONNECTED*',
      '╭────────────────────┈⊷',
      '│ • *User:* +{user}',
      '│ • *Prefix:* `{prefix}`',
      '│ • *Menu Engine:* `{style}` (Buttons + Numbers)',
      '│ • *Active Pool:* {sessions} Sessions',
      '╰────────────────────┈⊷',
      '> Type *{prefix}menu* or *{prefix}alive* to get started!',
      '> Switch mode anytime: *{prefix}mode both* | *button* | *number*'
    ].join('\n'),
    ANTI_CALL: '📵 *Auto Call Reject Active*\n_{botName} does not accept voice/video calls._',
    OWNER_ONLY: '🔒 *Owner Only Command!*',
    GROUP_ONLY: '👥 *This command only works inside Groups.*',
    ADMIN_ONLY: '🛡️ *Group Admins Only!*',
    BOT_ADMIN_NEEDED: '⚠️ *Promote the bot to Group Admin first.*'
  }
};
