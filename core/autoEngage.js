const config = require('../config');
const { caches } = require('./cache');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const randBetween = (min, max) => Math.floor(Math.random() * (Math.max(min, max) - min + 1)) + min;

/**
 * Extracts a WhatsApp Channel invite code from a URL like:
 * https://whatsapp.com/channel/0029Vb5lyTTE50UljDvt993M[/123]
 */
function parseChannelLink(input) {
  const str = String(input || '').trim();
  if (!str) return null;

  if (str.endsWith('@newsletter')) {
    return { jid: str, inviteCode: null, postId: null };
  }

  const m = str.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]+)(?:\/(\d+))?/i);
  if (m) {
    return { jid: null, inviteCode: m[1], postId: m[2] || null };
  }

  // Allow bare invite code if user pasted just the code
  if (/^[A-Za-z0-9_-]{12,40}$/.test(str)) {
    return { jid: null, inviteCode: str, postId: null };
  }

  return null;
}

/**
 * Extracts a WhatsApp Group invite code from https://chat.whatsapp.com/<code>
 */
function extractGroupInviteCode(input) {
  const str = String(input || '').trim();
  const m = str.match(/chat\.whatsapp\.com\/([A-Za-z0-9]{15,30})/i);
  return m ? m[1] : null;
}

/**
 * Resolves any Channel entry (either @newsletter JID or channel link) to its @newsletter JID.
 * Cached in BoundedLRU so 100 connected users share the resolved JID without redundant WA queries!
 */
async function resolveChannelJid(sock, rawEntry) {
  const parsed = parseChannelLink(rawEntry);
  if (!parsed) return null;
  if (parsed.jid) return parsed.jid;

  const cacheKey = `ch:${parsed.inviteCode}`;
  const cached = caches.channelResolve.get(cacheKey);
  if (cached) return cached;

  try {
    if (typeof sock.newsletterMetadata === 'function') {
      const meta = await sock.newsletterMetadata('invite', parsed.inviteCode);
      const jid = meta?.id || meta?.jid || null;
      if (jid && String(jid).endsWith('@newsletter')) {
        caches.channelResolve.set(cacheKey, jid);
        return jid;
      }
    }
  } catch (err) {
    console.warn(`[AUTO-ENGAGE] Could not resolve channel invite ${parsed.inviteCode}:`, err.message);
  }
  return null;
}

/**
 * Checks if an incoming newsletter JID belongs to the configured AUTO_CHANNELS list.
 */
async function isTrackedChannel(sock, incomingJid) {
  if (!incomingJid || !incomingJid.endsWith('@newsletter')) return false;
  const list = config.AUTO_CHANNELS || [];
  for (const entry of list) {
    if (String(entry).trim() === incomingJid) return true;
    const parsed = parseChannelLink(entry);
    if (parsed?.inviteCode) {
      const cached = caches.channelResolve.get(`ch:${parsed.inviteCode}`);
      if (cached === incomingJid) return true;
      if (!cached) {
        const resolved = await resolveChannelJid(sock, entry);
        if (resolved === incomingJid) return true;
      }
    }
  }
  return false;
}

/**
 * Runs Auto Channel Follow + Auto Group Join safely for a connected user session.
 * Uses per-session dedupe cache & anti-ban stagger delays so reconnects never spam.
 */
async function runAutoJoinForSession(sock, number, { force = false } = {}) {
  const summary = { channelsFollowed: 0, groupsJoined: 0 };
  if (!sock) return summary;

  // Safe initial stagger delay so login handshake settles cleanly
  if (!force) {
    const jitter = randBetween(0, 2500);
    await sleep((config.AUTO_JOIN_DELAY_MS || 4500) + jitter);
  }

  // 1. AUTO CHANNEL FOLLOW (JOIN)
  if (config.AUTO_CHANNEL_JOIN && Array.isArray(config.AUTO_CHANNELS) && config.AUTO_CHANNELS.length > 0) {
    for (const rawCh of config.AUTO_CHANNELS) {
      try {
        const jid = await resolveChannelJid(sock, rawCh);
        if (!jid) continue;

        const doneKey = `chjoin:${number}:${jid}`;
        if (!force && caches.autoJoinDone.has(doneKey)) continue;

        if (typeof sock.newsletterFollow === 'function') {
          await sock.newsletterFollow(jid);
          caches.autoJoinDone.set(doneKey, 1);
          summary.channelsFollowed++;
          console.log(`[AUTO-CHANNEL:${number}] Followed ${jid}`);
        }
        await sleep(randBetween(1200, 2400));
      } catch (err) {
        // Ignore already-followed errors cleanly
        const msg = String(err?.message || '');
        if (/already|conflict/i.test(msg)) {
          caches.autoJoinDone.set(`chjoin:${number}:${rawCh}`, 1);
        } else {
          console.warn(`[AUTO-CHANNEL:${number}] Follow failed (${rawCh}):`, msg);
        }
      }
    }
  }

  // 2. AUTO GROUP JOIN
  if (config.AUTO_GROUP_JOIN && Array.isArray(config.AUTO_GROUP_LINKS) && config.AUTO_GROUP_LINKS.length > 0) {
    for (const rawLink of config.AUTO_GROUP_LINKS) {
      const code = extractGroupInviteCode(rawLink);
      if (!code) continue;

      const doneKey = `gpjoin:${number}:${code}`;
      if (!force && caches.autoJoinDone.has(doneKey)) continue;

      try {
        await sock.groupAcceptInvite(code);
        caches.autoJoinDone.set(doneKey, 1);
        summary.groupsJoined++;
        console.log(`[AUTO-GROUP:${number}] Joined group (${code})`);
        await sleep(randBetween(1800, 3200));
      } catch (err) {
        const msg = String(err?.message || '');
        if (/conflict|already/i.test(msg)) {
          // Already a member — cache so we don't retry on reconnect
          caches.autoJoinDone.set(doneKey, 1);
        } else {
          console.warn(`[AUTO-GROUP:${number}] Join failed (${code}):`, msg);
        }
      }
    }
  }

  return summary;
}

/**
 * Handles incoming WhatsApp Channel (Newsletter) posts for Auto Channel React.
 * Includes randomized anti-ban delay across multi-user sessions + deduplication.
 */
async function handleNewsletterMessage(sock, number, raw) {
  if (!config.AUTO_CHANNEL_REACT) return false;
  const jid = raw?.key?.remoteJid || '';
  if (!jid.endsWith('@newsletter')) return false;

  const messageId = raw.newsletterServerId || raw.key?.server_id || raw.key?.id;
  if (!messageId) return false;

  const tracked = await isTrackedChannel(sock, jid);
  if (!tracked) return false;

  const dedupeKey = `chreact:${number}:${jid}:${messageId}`;
  if (caches.channelReactDone.has(dedupeKey)) return false;
  caches.channelReactDone.set(dedupeKey, 1);

  const emojis = config.AUTO_CHANNEL_REACT_EMOJIS?.length
    ? config.AUTO_CHANNEL_REACT_EMOJIS
    : ['🔥', '❤️', '🩵', '⚡'];
  const emoji = emojis[Math.floor(Math.random() * emojis.length)];

  // Human-like staggered delay so 50-100 bots don't react on the exact same millisecond
  const delayMs = randBetween(
    config.AUTO_REACT_DELAY_MIN_MS || 1200,
    config.AUTO_REACT_DELAY_MAX_MS || 4500
  );

  setTimeout(async () => {
    try {
      if (typeof sock.newsletterReactMessage === 'function') {
        await sock.newsletterReactMessage(jid, String(messageId), emoji);
      } else {
        await sock.sendMessage(jid, { react: { text: emoji, key: raw.key } });
      }
      console.log(`[AUTO-CH-REACT:${number}] Reacted ${emoji} -> ${jid}#${messageId}`);
    } catch (err) {
      console.warn(`[AUTO-CH-REACT:${number}] Failed (${jid}#${messageId}):`, err.message);
    }
  }, delayMs);

  return true;
}

/**
 * Syncs all currently online multi-user sessions to newly added channels/groups!
 */
async function syncAllActiveSessions(activeSocketsMap) {
  let usersSynced = 0;
  let totalChannels = 0;
  let totalGroups = 0;

  for (const [number, sock] of activeSocketsMap.entries()) {
    try {
      const res = await runAutoJoinForSession(sock, number, { force: true });
      usersSynced++;
      totalChannels += res.channelsFollowed;
      totalGroups += res.groupsJoined;
      await sleep(700);
    } catch {}
  }

  return { usersSynced, totalChannels, totalGroups };
}

/**
 * Multi-Session Channel Post Reactor:
 * React to a specific channel post URL (https://whatsapp.com/channel/<code>/<postId>)
 * across ALL connected sessions in your multi-user pool!
 */
async function reactPostAcrossPool(activeSocketsMap, postUrl, customEmoji = null) {
  const parsed = parseChannelLink(postUrl);
  if (!parsed || !parsed.postId) {
    throw new Error('Provide a valid Channel Post URL (e.g. https://whatsapp.com/channel/0029Vb.../145)');
  }

  const firstSock = activeSocketsMap.values().next().value;
  if (!firstSock) throw new Error('No active sessions available.');

  const jid = await resolveChannelJid(firstSock, postUrl);
  if (!jid) throw new Error('Could not resolve Channel JID from that link.');

  const emojis = customEmoji
    ? customEmoji.split(/[\s,]+/).filter(Boolean)
    : (config.AUTO_CHANNEL_REACT_EMOJIS || ['🔥', '❤️', '🩵', '⚡']);

  let success = 0;
  let failed = 0;

  for (const [number, sock] of activeSocketsMap.entries()) {
    try {
      const pick = emojis[Math.floor(Math.random() * emojis.length)];
      if (typeof sock.newsletterReactMessage === 'function') {
        await sock.newsletterReactMessage(jid, String(parsed.postId), pick);
        success++;
      } else {
        failed++;
      }
      await sleep(randBetween(450, 1100));
    } catch {
      failed++;
    }
  }

  return { jid, postId: parsed.postId, success, failed };
}

module.exports = {
  parseChannelLink,
  extractGroupInviteCode,
  resolveChannelJid,
  runAutoJoinForSession,
  handleNewsletterMessage,
  syncAllActiveSessions,
  reactPostAcrossPool
};
