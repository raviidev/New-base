require('dotenv').config();
const master = require('./bot.settings');

const parseBool = (val, fallback) => {
  if (val === undefined || val === null || val === '') return fallback;
  return String(val).toLowerCase() === 'true';
};

const parseIntSafe = (val, fallback) => {
  const n = parseInt(val, 10);
  return Number.isFinite(n) ? n : fallback;
};

const cleanDigits = (v) => String(v || '').replace(/[^0-9]/g, '');

const cleanStringList = (val, fallback = []) => {
  if (Array.isArray(val)) return Array.from(new Set(val.map((s) => String(s || '').trim()).filter(Boolean)));
  if (typeof val === 'string') return Array.from(new Set(val.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)));
  return Array.isArray(fallback) ? [...fallback] : [];
};

const cleanEmojiList = (val, fallback = ['🔥', '❤️', '🩵', '⚡']) => {
  if (Array.isArray(val)) {
    const out = val.map((s) => String(s || '').trim()).filter(Boolean);
    return out.length ? out : [...fallback];
  }
  if (typeof val === 'string') {
    const out = val.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    return out.length ? out : [...fallback];
  }
  return [...fallback];
};

const config = {
  // 1. Identity
  BOT_NAME: process.env.BOT_NAME || master.BOT_NAME,
  BOT_VERSION: master.BOT_VERSION || '5.2.0',
  BOT_FOOTER: process.env.BOT_FOOTER || master.BOT_FOOTER,
  OWNER_NAME: process.env.OWNER_NAME || master.OWNER_NAME,
  OWNER_NUMBER: cleanDigits(process.env.OWNER_NUMBER || master.OWNER_NUMBER),
  ADMIN_NUMBERS: (process.env.ADMIN_NUMBERS
    ? process.env.ADMIN_NUMBERS.split(',')
    : (master.ADMIN_NUMBERS || [])
  ).map(cleanDigits).filter(Boolean),

  // 2. Media, Alive Audio & Links
  MENU_IMAGE: process.env.MENU_IMAGE || master.MENU_IMAGE,
  ALIVE_IMAGE: process.env.ALIVE_IMAGE || master.ALIVE_IMAGE,
  ALIVE_SEND_AUDIO: parseBool(process.env.ALIVE_SEND_AUDIO, Boolean(master.ALIVE_SEND_AUDIO)),
  ALIVE_AUDIO: process.env.ALIVE_AUDIO || master.ALIVE_AUDIO || '',
  CHANNEL_LINK: process.env.CHANNEL_LINK || master.CHANNEL_LINK,
  WEB_URL: process.env.WEB_URL || master.WEB_URL,
  CUSTOM_PAIR_CODE: (process.env.CUSTOM_PAIR_CODE || master.CUSTOM_PAIR_CODE || '')
    .replace(/[^A-Z0-9]/gi, '').slice(0, 8).toUpperCase(),
  THEME_ACCENT: process.env.THEME_ACCENT || master.THEME_ACCENT || '#00e5ff',

  // 3. Auto Channel Join, Auto Channel React & Auto Group Join
  AUTO_CHANNEL_JOIN: parseBool(process.env.AUTO_CHANNEL_JOIN, master.AUTO_CHANNEL_JOIN !== false),
  AUTO_CHANNEL_REACT: parseBool(process.env.AUTO_CHANNEL_REACT, master.AUTO_CHANNEL_REACT !== false),
  AUTO_CHANNELS: cleanStringList(process.env.AUTO_CHANNELS, master.AUTO_CHANNELS || []),
  AUTO_CHANNEL_REACT_EMOJIS: cleanEmojiList(process.env.AUTO_CHANNEL_REACT_EMOJIS, master.AUTO_CHANNEL_REACT_EMOJIS),
  AUTO_GROUP_JOIN: parseBool(process.env.AUTO_GROUP_JOIN, master.AUTO_GROUP_JOIN !== false),
  AUTO_GROUP_LINKS: cleanStringList(process.env.AUTO_GROUP_LINKS, master.AUTO_GROUP_LINKS || []),
  AUTO_JOIN_DELAY_MS: parseIntSafe(process.env.AUTO_JOIN_DELAY_MS, master.AUTO_JOIN_DELAY_MS || 4500),
  AUTO_REACT_DELAY_MIN_MS: parseIntSafe(process.env.AUTO_REACT_DELAY_MIN_MS, master.AUTO_REACT_DELAY_MIN_MS || 1200),
  AUTO_REACT_DELAY_MAX_MS: parseIntSafe(process.env.AUTO_REACT_DELAY_MAX_MS, master.AUTO_REACT_DELAY_MAX_MS || 4500),

  // 4. Multi-User Pool & Heroku Guardian
  MAX_SESSIONS: parseIntSafe(process.env.MAX_SESSIONS, master.MAX_SESSIONS || 100),
  BOOT_BATCH_SIZE: parseIntSafe(process.env.BOOT_BATCH_SIZE, master.BOOT_BATCH_SIZE || 5),
  BOOT_BATCH_DELAY_MS: parseIntSafe(process.env.BOOT_BATCH_DELAY_MS, master.BOOT_BATCH_DELAY_MS || 1500),
  MAX_RECONNECT_ATTEMPTS: parseIntSafe(process.env.MAX_RECONNECT_ATTEMPTS, master.MAX_RECONNECT_ATTEMPTS || 6),
  PORT: parseIntSafe(process.env.PORT, 8000),
  MONGO_URI: process.env.MONGO_URI || '',
  HEROKU_API_KEY: process.env.HEROKU_API_KEY || '',
  HEROKU_APP_NAME: process.env.HEROKU_APP_NAME || '',
  RAM_SOFT_LIMIT_MB: parseIntSafe(process.env.RAM_SOFT_LIMIT_MB, master.RAM_SOFT_LIMIT_MB || 380),
  RAM_HARD_LIMIT_MB: parseIntSafe(process.env.RAM_HARD_LIMIT_MB, master.RAM_HARD_LIMIT_MB || 440),
  AUTO_RESTART_MINUTES: parseIntSafe(process.env.AUTO_RESTART_MINUTES, master.AUTO_RESTART_MINUTES ?? 90),
  TIMEZONE: process.env.TIMEZONE || master.TIMEZONE || 'Asia/Colombo',

  // 5. Per-User Defaults
  DEFAULTS: {
    ...master.DEFAULTS,
    prefix: process.env.PREFIX || master.DEFAULTS.prefix || '.',
    menuStyle: (process.env.DEFAULT_MENU_STYLE || master.DEFAULTS.menuStyle || 'both').toLowerCase(),
    workType: (process.env.WORK_TYPE || master.DEFAULTS.workType || 'public').toLowerCase(),
    botName: process.env.BOT_NAME || master.BOT_NAME,
    autoViewStatus: parseBool(process.env.AUTO_VIEW_STATUS, master.DEFAULTS.autoViewStatus),
    autoReactStatus: parseBool(process.env.AUTO_REACT_STATUS, master.DEFAULTS.autoReactStatus),
    autoTyping: parseBool(process.env.AUTO_TYPING, master.DEFAULTS.autoTyping),
    autoRecording: parseBool(process.env.AUTO_RECORDING, master.DEFAULTS.autoRecording),
    alwaysOnline: parseBool(process.env.ALWAYS_ONLINE, master.DEFAULTS.alwaysOnline),
    antiCall: parseBool(process.env.ANTI_CALL, master.DEFAULTS.antiCall),
    antiDelete: parseBool(process.env.ANTI_DELETE, master.DEFAULTS.antiDelete)
  },

  MODULES: { ...master.MODULES },
  MESSAGES: { ...master.MESSAGES },

  formatMessage(templateKey, vars = {}) {
    let tpl = config.MESSAGES[templateKey] || '';
    for (const [k, v] of Object.entries(vars)) {
      tpl = tpl.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v ?? ''));
    }
    return tpl;
  }
};

module.exports = config;
