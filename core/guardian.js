const axios = require('axios');
const config = require('../config');
const { pruneAllCaches, flushNonEssentialCaches } = require('./cache');

let shuttingDown = false;
const bootTimestamp = Date.now();

function getRamStats() {
  const m = process.memoryUsage();
  return {
    rssMB: +(m.rss / 1024 / 1024).toFixed(1),
    heapUsedMB: +(m.heapUsed / 1024 / 1024).toFixed(1),
    heapTotalMB: +(m.heapTotal / 1024 / 1024).toFixed(1),
    softLimitMB: config.RAM_SOFT_LIMIT_MB,
    hardLimitMB: config.RAM_HARD_LIMIT_MB,
    uptimeSec: Math.floor((Date.now() - bootTimestamp) / 1000),
    herokuApiArmed: Boolean(config.HEROKU_API_KEY && config.HEROKU_APP_NAME)
  };
}

/**
 * Triggers an instant Heroku Platform API dyno restart when HEROKU_API_KEY + HEROKU_APP_NAME
 * are configured — completely bypassing Heroku's 5-minute crash backoff penalty!
 */
async function restartViaHerokuApi() {
  if (!config.HEROKU_API_KEY || !config.HEROKU_APP_NAME) return false;
  try {
    await axios.delete(`https://api.heroku.com/apps/${config.HEROKU_APP_NAME}/dynos`, {
      headers: {
        Authorization: `Bearer ${config.HEROKU_API_KEY}`,
        Accept: 'application/vnd.heroku+json; version=3'
      },
      timeout: 8000
    });
    console.log(`[GUARDIAN] Heroku Platform API dyno restart triggered for ${config.HEROKU_APP_NAME}.`);
    return true;
  } catch (err) {
    console.error('[GUARDIAN] Heroku API restart failed, falling back to clean exit:', err.message);
    return false;
  }
}

async function triggerGracefulRestart(reason, onBeforeExit) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.warn(`[GUARDIAN] Clean Restart -> ${reason}`);

  try {
    if (typeof onBeforeExit === 'function') {
      await Promise.race([onBeforeExit(), new Promise((r) => setTimeout(r, 4000))]);
    }
  } catch (err) {
    console.error('[GUARDIAN] Pre-exit hook error:', err.message);
  }

  const apiOk = await restartViaHerokuApi();
  if (!apiOk) {
    process.exit(0);
  }
}

function startGuardian(onBeforeExit) {
  const t = setInterval(() => {
    pruneAllCaches();
    const { rssMB } = getRamStats();
    if (rssMB >= config.RAM_HARD_LIMIT_MB) {
      flushNonEssentialCaches();
      if (global.gc) { try { global.gc(); } catch {} }
      const after = getRamStats().rssMB;
      if (after >= config.RAM_HARD_LIMIT_MB) {
        triggerGracefulRestart(`RAM ${after}MB >= ${config.RAM_HARD_LIMIT_MB}MB`, onBeforeExit);
      } else {
        console.log(`[GUARDIAN] Cache flush rescued RAM: ${rssMB}MB -> ${after}MB`);
      }
    } else if (rssMB >= config.RAM_SOFT_LIMIT_MB) {
      flushNonEssentialCaches();
      console.log(`[GUARDIAN] Soft RAM guard (${rssMB}MB): flushed temporary caches.`);
    }
  }, 30000);
  if (t.unref) t.unref();

  if (config.AUTO_RESTART_MINUTES > 0) {
    const r = setTimeout(() => {
      triggerGracefulRestart(`Scheduled ${config.AUTO_RESTART_MINUTES}m soft refresh`, onBeforeExit);
    }, config.AUTO_RESTART_MINUTES * 60 * 1000);
    if (r.unref) r.unref();
  }
}

module.exports = { getRamStats, startGuardian, triggerGracefulRestart, bootTimestamp };
