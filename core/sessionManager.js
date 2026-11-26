const fs = require('fs-extra');
const path = require('path');
const pino = require('pino');
const EventEmitter = require('events');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion,
  DisconnectReason,
  jidNormalizedUser,
  delay
} = require('baileys');

const config = require('../config');
const db = require('./db');
const { caches } = require('./cache');
const { serializeMessage } = require('./parser');
const { resolveNumberReply } = require('./ui');
const { getCommand, getCustomCaseHandler } = require('./pluginLoader');
const autoEngage = require('./autoEngage');

const SESSION_ROOT = path.join(process.cwd(), 'session');
const silentLogger = pino({ level: 'silent' });

const activeSockets = new Map();
const sessionMeta = new Map();
const saveTimers = new Map();
const pendingSaves = new Set();
const pairLocks = new Set();
const pairingEvents = new EventEmitter();

let cachedWaVersion = null;
let waVersionFetchedAt = 0;

async function getWaVersion() {
  if (cachedWaVersion && Date.now() - waVersionFetchedAt < 6 * 3600 * 1000) {
    return cachedWaVersion;
  }
  try {
    const { version } = await fetchLatestBaileysVersion();
    cachedWaVersion = version;
    waVersionFetchedAt = Date.now();
    return version;
  } catch {
    return cachedWaVersion || [2, 3000, 1020608496];
  }
}

const sanitizeNumber = (num) => String(num || '').replace(/[^0-9]/g, '');
const getSessionDir = (number) => path.join(SESSION_ROOT, `user_${number}`);

function scheduleCredsSync(number, sessionDir, immediate = false) {
  pendingSaves.add(number);
  if (saveTimers.has(number)) {
    clearTimeout(saveTimers.get(number));
    saveTimers.delete(number);
  }

  const run = async () => {
    saveTimers.delete(number);
    pendingSaves.delete(number);
    try {
      const credsPath = path.join(sessionDir, 'creds.json');
      if (await fs.pathExists(credsPath)) {
        const creds = await fs.readJson(credsPath);
        await db.saveSessionCreds(number, creds);
      }
    } catch (err) {
      console.error(`[SESSION:${number}] Creds sync failed:`, err.message);
    }
  };

  if (immediate) return run();
  saveTimers.set(number, setTimeout(run, 2500));
}

async function flushAllPendingSaves() {
  await Promise.allSettled(
    Array.from(pendingSaves).map((num) => scheduleCredsSync(num, getSessionDir(num), true))
  );
}

async function executeRoute(sock, botNumber, msg, rawCommandText, settings) {
  const prefix = settings.prefix || config.DEFAULTS.prefix;
  const text = String(rawCommandText || '').trim();
  if (!text) return;

  const hasPrefix = text.startsWith(prefix);
  const bodyNoPrefix = hasPrefix ? text.slice(prefix.length).trim() : text;
  const parts = bodyNoPrefix.split(/\s+/);
  const cmdName = (parts.shift() || '').toLowerCase();
  const args = parts;
  const q = args.join(' ');

  const isBotSelf = msg.fromMe || msg.senderNumber === botNumber;
  const isGlobalOwner = msg.senderNumber === config.OWNER_NUMBER || config.ADMIN_NUMBERS.includes(msg.senderNumber);
  const isOwner = isBotSelf || isGlobalOwner;

  if (!isOwner) {
    if (settings.workType === 'private') return;
    if (settings.workType === 'inbox' && msg.isGroup) return;
    if (settings.workType === 'groups' && !msg.isGroup) return;
  }

  const plugin = getCommand(cmdName);

  // Fallback to Hybrid Case Bridge (plugins/customCases.js)
  if (!plugin) {
    const caseFn = getCustomCaseHandler();
    if (caseFn) {
      try {
        await caseFn({
          sock, socket: sock, msg, m: msg, botNumber, cmd: cmdName, command: cmdName,
          args, q, prefix, settings, isOwner, isGlobalOwner, from: msg.from, sender: msg.sender,
          reply: msg.reply, manager: module.exports
        });
      } catch (err) {
        console.error(`[CASE:${cmdName}]`, err.message);
      }
    }
    return;
  }

  if (plugin.ownerOnly && !isOwner) return msg.reply(config.MESSAGES.OWNER_ONLY || '🔒 *Owner Only Command!*');
  if (plugin.groupOnly && !msg.isGroup) return msg.reply(config.MESSAGES.GROUP_ONLY || '👥 *Group Only Command.*');

  if (!isOwner && plugin.cooldownMs > 0) {
    const cdKey = `${botNumber}:${msg.senderNumber}:${plugin.name}`;
    if (caches.cooldowns.has(cdKey)) return;
    caches.cooldowns.set(cdKey, 1, plugin.cooldownMs);
  }

  let groupMetadata = null;
  let isSenderAdmin = false;
  let isBotAdmin = false;

  if (msg.isGroup && (plugin.adminOnly || plugin.botAdmin)) {
    try {
      groupMetadata = caches.groupMeta.get(msg.from) || await sock.groupMetadata(msg.from);
      caches.groupMeta.set(msg.from, groupMetadata);
      const participants = groupMetadata.participants || [];
      const botJid = jidNormalizedUser(sock.user?.id || `${botNumber}@s.whatsapp.net`);
      const senderNorm = jidNormalizedUser(msg.sender);
      isSenderAdmin = Boolean(participants.find((p) => jidNormalizedUser(p.id) === senderNorm)?.admin) || isOwner;
      isBotAdmin = Boolean(participants.find((p) => jidNormalizedUser(p.id) === botJid)?.admin);
    } catch {}

    if (plugin.adminOnly && !isSenderAdmin) return msg.reply(config.MESSAGES.ADMIN_ONLY || '🛡️ *Group Admins Only!*');
    if (plugin.botAdmin && !isBotAdmin) return msg.reply(config.MESSAGES.BOT_ADMIN_NEEDED || '⚠️ *Promote bot to Admin first.*');
  }

  if (settings.autoTyping) sock.sendPresenceUpdate('composing', msg.from).catch(() => {});
  else if (settings.autoRecording) sock.sendPresenceUpdate('recording', msg.from).catch(() => {});

  try {
    await plugin.execute({
      sock, msg, botNumber, args, q, cmdName, prefix, settings,
      isOwner, isGlobalOwner, isSenderAdmin, isBotAdmin, groupMetadata,
      manager: module.exports
    });
  } catch (err) {
    console.error(`[CMD:${plugin.name}][${botNumber}]`, err.message);
    await msg.reply(`❌ *Command Error:* ${err.message}`).catch(() => {});
  }
}

function attachSocketHandlers(sock, number) {
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (!messages || !messages.length) return;

    // 1. Auto Channel (Newsletter) React Hook — checks newsletter posts immediately!
    for (const raw of messages) {
      if (raw?.key?.remoteJid?.endsWith('@newsletter')) {
        autoEngage.handleNewsletterMessage(sock, number, raw).catch(() => {});
      }
    }

    if (type !== 'notify') return;
    const settings = await db.getUserSettings(number);

    for (const raw of messages) {
      try {
        if (!raw || !raw.message) continue;
        const remoteJid = raw.key?.remoteJid || '';

        if (remoteJid.endsWith('@newsletter')) continue;

        // 2. Status Auto-View & Auto-React (safe statusJidList!)
        if (remoteJid === 'status@broadcast') {
          if (raw.key.fromMe) continue;
          if (settings.autoViewStatus) sock.readMessages([raw.key]).catch(() => {});
          if (settings.autoReactStatus && raw.key.participant) {
            const emojis = settings.statusEmojis?.length ? settings.statusEmojis : config.DEFAULTS.statusEmojis;
            const pick = emojis[Math.floor(Math.random() * emojis.length)];
            const statusList = [raw.key.participant];
            if (sock.user?.id) statusList.push(jidNormalizedUser(sock.user.id));
            sock.sendMessage('status@broadcast', { react: { key: raw.key, text: pick } }, { statusJidList: statusList }).catch(() => {});
          }
          continue;
        }

        // 3. Anti-Delete catcher
        if (raw.message.protocolMessage?.type === 0 && settings.antiDelete) {
          const delId = raw.message.protocolMessage.key?.id;
          const saved = delId ? caches.msgStore.get(`${number}:${delId}`) : null;
          if (saved && !saved.fromMe) {
            sock.sendMessage(`${number}@s.whatsapp.net`, {
              text: `🗑️ *ANTI-DELETE CAPTURED*\n\n*From:* ${saved.pushName} (+${saved.senderNumber})\n*Chat:* ${saved.from}\n*Message:* ${saved.body}`
            }).catch(() => {});
          }
          continue;
        }

        const msg = serializeMessage(sock, raw, number);
        if (!msg) continue;

        if (settings.antiDelete && !msg.fromMe && msg.body) {
          caches.msgStore.set(`${number}:${msg.id}`, {
            from: msg.from, fromMe: false, pushName: msg.pushName,
            senderNumber: msg.senderNumber, body: msg.body.slice(0, 800)
          });
        }

        if (msg.isGroup && !msg.fromMe && settings.antiLinkGroups?.includes(msg.from)) {
          if (/https?:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+/i.test(msg.body)) {
            sock.sendMessage(msg.from, { delete: msg.key }).catch(() => {});
            sock.sendMessage(msg.from, {
              text: `🚫 *Anti-Link Active!* @${msg.senderNumber}, invite links are blocked.`,
              mentions: [msg.sender]
            }).catch(() => {});
            continue;
          }
        }

        const prefix = settings.prefix || config.DEFAULTS.prefix;

        if (msg.isButtonReply && msg.body) {
          await executeRoute(sock, number, msg, msg.body, settings);
          continue;
        }

        if (msg.body && msg.body.startsWith(prefix)) {
          await executeRoute(sock, number, msg, msg.body, settings);
          continue;
        }

        if (msg.body && /^[0-9]+(\.[0-9]+)?$/.test(msg.body)) {
          const matched = resolveNumberReply({
            botNumber: number, chatJid: msg.from, senderJid: msg.sender,
            quotedId: msg.quoted?.id, text: msg.body
          });
          if (matched) {
            if (typeof matched === 'function') {
              await matched({
                sock, msg, botNumber: number, prefix, settings,
                isOwner: msg.fromMe || msg.senderNumber === number || msg.senderNumber === config.OWNER_NUMBER,
                manager: module.exports
              });
            } else if (typeof matched === 'string') {
              await executeRoute(sock, number, msg, matched, settings);
            }
          }
        }
      } catch (err) {
        console.error(`[UPSERT:${number}]`, err.message);
      }
    }
  });

  sock.ev.on('call', async (calls) => {
    try {
      const settings = await db.getUserSettings(number);
      if (!settings.antiCall) return;
      for (const c of calls) {
        if (c.status === 'offer') {
          await sock.rejectCall(c.id, c.from).catch(() => {});
          const txt = config.formatMessage('ANTI_CALL', { botName: settings.botName || config.BOT_NAME });
          await sock.sendMessage(c.from, { text: txt }).catch(() => {});
        }
      }
    } catch {}
  });
}

async function startSession(rawNumber, { requestPair = false, customCode = config.CUSTOM_PAIR_CODE } = {}) {
  const number = sanitizeNumber(rawNumber);
  if (!number || number.length < 7) {
    throw new Error('Invalid phone number. Include country code (e.g., 94714768679).');
  }
  if (!requestPair && activeSockets.has(number)) return { status: 'already_connected', number };
  if (activeSockets.size >= config.MAX_SESSIONS && !activeSockets.has(number)) {
    throw new Error(`Server session capacity (${config.MAX_SESSIONS}) reached.`);
  }
  if (requestPair && pairLocks.has(number)) {
    throw new Error('Pairing already in progress for this number. Wait 15 seconds.');
  }
  if (requestPair) pairLocks.add(number);

  const sessionDir = getSessionDir(number);
  await fs.ensureDir(sessionDir);

  try {
    if (requestPair && activeSockets.has(number)) {
      try { activeSockets.get(number).end(undefined); } catch {}
      activeSockets.delete(number);
      await fs.emptyDir(sessionDir);
    }

    const credsFile = path.join(sessionDir, 'creds.json');
    if (!requestPair && !(await fs.pathExists(credsFile))) {
      const saved = await db.getSession(number);
      if (saved && saved.creds) await fs.writeJson(credsFile, saved.creds);
    }

    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const version = await getWaVersion();

    const sock = makeWASocket({
      version,
      logger: silentLogger,
      printQRInTerminal: false,
      browser: ['Ubuntu', 'Chrome', '20.0.04'],
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, silentLogger)
      },
      msgRetryCounterCache: caches.msgRetry,
      cachedGroupMetadata: async (jid) => caches.groupMeta.get(jid),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
      connectTimeoutMs: 45000,
      defaultQueryTimeoutMs: 30000,
      keepAliveIntervalMs: 25000
    });

    activeSockets.set(number, sock);
    const prevMeta = sessionMeta.get(number) || { reconnects: 0 };
    sessionMeta.set(number, {
      connectedAt: Date.now(),
      status: 'connecting',
      jid: `${number}@s.whatsapp.net`,
      reconnects: prevMeta.reconnects
    });

    attachSocketHandlers(sock, number);

    sock.ev.on('creds.update', async () => {
      try {
        await saveCreds();
        scheduleCredsSync(number, sessionDir, false);
      } catch {}
    });

    sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
      if (connection === 'open') {
        pairLocks.delete(number);
        sessionMeta.set(number, {
          connectedAt: Date.now(),
          status: 'online',
          jid: jidNormalizedUser(sock.user?.id || `${number}@s.whatsapp.net`),
          reconnects: 0
        });

        await scheduleCredsSync(number, sessionDir, true);
        pairingEvents.emit(`pair:${number}`, { event: 'connected', number });
        console.log(`[SESSION:${number}] Connected! Pool: ${activeSockets.size}`);

        // Trigger Anti-Ban Staggered Auto Channel Join & Auto Group Join in background
        autoEngage.runAutoJoinForSession(sock, number, { force: requestPair }).catch(() => {});

        if (requestPair) {
          const settings = await db.getUserSettings(number);
          const welcomeBody = config.formatMessage('WELCOME', {
            botName: config.BOT_NAME,
            version: config.BOT_VERSION,
            user: number,
            prefix: settings.prefix,
            style: settings.menuStyle.toUpperCase(),
            sessions: activeSockets.size
          });
          sock.sendMessage(`${number}@s.whatsapp.net`, {
            image: { url: config.MENU_IMAGE },
            caption: `${welcomeBody}\n\n${config.BOT_FOOTER}`
          }).catch(() => {});
        }
      }

      if (connection === 'close') {
        pairLocks.delete(number);
        const statusCode = lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.statusCode;
        const isLoggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401 || statusCode === 403;
        activeSockets.delete(number);

        if (isLoggedOut) {
          console.warn(`[SESSION:${number}] Logged out (${statusCode}). Removing session.`);
          sessionMeta.delete(number);
          await db.deleteSession(number).catch(() => {});
          await fs.remove(sessionDir).catch(() => {});
          pairingEvents.emit(`pair:${number}`, { event: 'logged_out', number });
          return;
        }

        const meta = sessionMeta.get(number) || { reconnects: 0 };
        const attempts = (meta.reconnects || 0) + 1;
        if (attempts > config.MAX_RECONNECT_ATTEMPTS) {
          sessionMeta.set(number, { ...meta, status: 'offline', reconnects: attempts });
          return;
        }

        sessionMeta.set(number, { ...meta, status: 'reconnecting', reconnects: attempts });
        const backoffMs = Math.min(30000, 2500 * Math.pow(1.6, attempts - 1));
        setTimeout(() => {
          startSession(number, { requestPair: false }).catch(() => {});
        }, backoffMs);
      }
    });

    if (requestPair && !sock.authState.creds.registered) {
      await delay(1800);
      let code;
      try {
        code = customCode
          ? await sock.requestPairingCode(number, customCode)
          : await sock.requestPairingCode(number);
      } catch {
        code = await sock.requestPairingCode(number);
      }
      const formatted = String(code).match(/.{1,4}/g)?.join('-') || code;
      pairingEvents.emit(`pair:${number}`, { event: 'code', number, code: formatted });
      setTimeout(() => pairLocks.delete(number), 25000);
      return { status: 'code_generated', number, code: formatted };
    }

    pairLocks.delete(number);
    return { status: 'started', number };
  } catch (err) {
    pairLocks.delete(number);
    activeSockets.delete(number);
    throw err;
  }
}

async function disconnectSession(rawNumber) {
  const number = sanitizeNumber(rawNumber);
  const sock = activeSockets.get(number);
  if (sock) {
    try { await sock.logout(); } catch {}
    try { sock.end(undefined); } catch {}
    activeSockets.delete(number);
  }
  sessionMeta.delete(number);
  await db.deleteSession(number).catch(() => {});
  await fs.remove(getSessionDir(number)).catch(() => {});
  return true;
}

async function restoreAllSessions() {
  const sessions = await db.getAllActiveSessions();
  if (!sessions.length) {
    console.log('[POOL] No saved sessions yet. Ready for pairings.');
    return;
  }
  console.log(`[POOL] Restoring ${sessions.length} saved session(s) in batches of ${config.BOOT_BATCH_SIZE}...`);
  for (let i = 0; i < sessions.length; i += config.BOOT_BATCH_SIZE) {
    const batch = sessions.slice(i, i + config.BOOT_BATCH_SIZE);
    await Promise.allSettled(
      batch.map((s) => startSession(s.number, { requestPair: false }).catch((e) => console.error(`[POOL:${s.number}]`, e.message)))
    );
    if (i + config.BOOT_BATCH_SIZE < sessions.length) await delay(config.BOOT_BATCH_DELAY_MS);
  }
  console.log(`[POOL] Boot restore finished. Online: ${activeSockets.size}`);
}

function listSessions() {
  const out = [];
  for (const [number, meta] of sessionMeta.entries()) {
    out.push({
      number,
      status: activeSockets.has(number) ? meta.status : 'offline',
      uptimeSec: Math.floor((Date.now() - (meta.connectedAt || Date.now())) / 1000)
    });
  }
  return out;
}

module.exports = {
  activeSockets,
  sessionMeta,
  pairingEvents,
  sanitizeNumber,
  startSession,
  disconnectSession,
  restoreAllSessions,
  flushAllPendingSaves,
  listSessions
};
