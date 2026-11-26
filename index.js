require('dotenv').config();
require('events').EventEmitter.defaultMaxListeners = 200;

const express = require('express');
const path = require('path');
const config = require('./config');
const db = require('./core/db');
const { loadPlugins, getAllPlugins } = require('./core/pluginLoader');
const { startGuardian, getRamStats, triggerGracefulRestart } = require('./core/guardian');
const sessionManager = require('./core/sessionManager');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// In-memory IP rate limiter for pairing endpoints
const rateHits = new Map();
function rateLimit(limit = 10) {
  return (req, res, next) => {
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const rec = rateHits.get(key) || { count: 0, resetAt: now + 60000 };
    if (now > rec.resetAt) { rec.count = 0; rec.resetAt = now + 60000; }
    rec.count++;
    rateHits.set(key, rec);
    if (rateHits.size > 1000) rateHits.clear();
    if (rec.count > limit) {
      return res.status(429).json({ ok: false, error: 'Too many requests. Wait 1 minute.' });
    }
    next();
  };
}

// Primary Pairing Hub
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

async function handlePairRequest(req, res) {
  try {
    const rawNumber = req.query.number || req.body?.number || '';
    const customCode = req.query.custom || req.body?.customCode || config.CUSTOM_PAIR_CODE;
    const cleanNum = sessionManager.sanitizeNumber(rawNumber);

    if (!cleanNum || cleanNum.length < 7 || cleanNum.length > 16) {
      return res.status(400).json({
        ok: false,
        error: 'Enter a valid WhatsApp number with country code (e.g., 94714768679).'
      });
    }

    const result = await sessionManager.startSession(cleanNum, {
      requestPair: true,
      customCode: String(customCode || '').replace(/[^A-Z0-9]/gi, '').slice(0, 8).toUpperCase()
    });

    return res.json({
      ok: true,
      number: result.number,
      code: result.code,
      status: result.status
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Pairing failed.' });
  }
}

app.get('/code', rateLimit(10), handlePairRequest);
app.post('/api/pair', rateLimit(10), handlePairRequest);

// Real-Time Server-Sent Events (SSE) for instant connected confirmation
app.get('/api/pair/stream/:number', (req, res) => {
  const number = sessionManager.sanitizeNumber(req.params.number);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
  const meta = sessionManager.sessionMeta.get(number);
  sendEvent({
    event: (sessionManager.activeSockets.has(number) && meta?.status === 'online') ? 'connected' : 'waiting',
    number
  });

  const listener = (payload) => sendEvent(payload);
  sessionManager.pairingEvents.on(`pair:${number}`, listener);
  const hb = setInterval(() => res.write(': ping\n\n'), 15000);
  req.on('close', () => {
    clearInterval(hb);
    sessionManager.pairingEvents.off(`pair:${number}`, listener);
  });
});

app.post('/api/disconnect', rateLimit(10), async (req, res) => {
  try {
    const num = sessionManager.sanitizeNumber(req.body?.number || req.query.number);
    if (!num) return res.status(400).json({ ok: false, error: 'Phone number required.' });
    await sessionManager.disconnectSession(num);
    return res.json({ ok: true, message: `Session +${num} disconnected and removed.` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/stats', (req, res) => {
  return res.json({
    ok: true,
    botName: config.BOT_NAME,
    version: config.BOT_VERSION,
    themeAccent: config.THEME_ACCENT,
    activeSessions: sessionManager.activeSockets.size,
    maxSessions: config.MAX_SESSIONS,
    commands: getAllPlugins().length,
    dbMode: db.isMongoConnected() ? 'MongoDB' : 'LocalFallback',
    defaultMenuStyle: config.DEFAULTS.menuStyle,
    ram: getRamStats()
  });
});

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', activeSessions: sessionManager.activeSockets.size });
});

// Anti-Crash Shields & Clean Heroku Lifecycle
process.on('unhandledRejection', (reason) => console.error('[SHIELD] Rejection:', reason?.message || reason));
process.on('uncaughtException', (err) => console.error('[SHIELD] Exception:', err?.message || err));

async function cleanExit() {
  await sessionManager.flushAllPendingSaves();
}

process.on('SIGTERM', () => triggerGracefulRestart('Heroku SIGTERM', cleanExit));
process.on('SIGINT', () => triggerGracefulRestart('SIGINT', cleanExit));

(async () => {
  console.log(`\n⚡ Booting ${config.BOT_NAME} V${config.BOT_VERSION} Multi-User Engine...`);
  await db.initDB();
  loadPlugins();
  startGuardian(cleanExit);

  app.listen(config.PORT, '0.0.0.0', () => {
    console.log(`[SERVER] Live on port ${config.PORT} | Style: ${config.DEFAULTS.menuStyle.toUpperCase()} | AutoCh: ${config.AUTO_CHANNEL_JOIN} | AutoGp: ${config.AUTO_GROUP_JOIN}`);
  });

  sessionManager.restoreAllSessions().catch((err) => console.error('[BOOT]', err.message));
})();
