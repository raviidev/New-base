const config = require('../config');
const { loadPlugins } = require('../core/pluginLoader');
const { getRamStats, triggerGracefulRestart } = require('../core/guardian');
const { flushNonEssentialCaches } = require('../core/cache');

module.exports = [
  {
    name: 'sessions',
    aliases: ['users', 'pool'],
    category: 'owner',
    desc: 'List all connected multi-user sessions in the pool',
    ownerOnly: true,
    async execute(ctx) {
      if (!ctx.isGlobalOwner) return ctx.msg.reply('👑 *Global Host Owner Only.*');
      const list = ctx.manager.listSessions();
      if (!list.length) return ctx.msg.reply('No sessions active.');
      const lines = list.map((s, i) => {
        const mins = Math.floor(s.uptimeSec / 60);
        const icon = s.status === 'online' ? '🟢' : s.status === 'reconnecting' ? '🟡' : '🔴';
        return `${i + 1}. ${icon} +${s.number} — \`${s.status}\` (${mins}m)`;
      });
      await ctx.msg.reply(`*🌐 MULTI-USER SESSION POOL (${list.length}/${config.MAX_SESSIONS})*\n\n${lines.join('\n')}`);
    }
  },

  {
    name: 'deluser',
    aliases: ['kickuser', 'unlink'],
    category: 'owner',
    desc: 'Disconnect and remove a user session from the server',
    usage: '<number>',
    ownerOnly: true,
    async execute(ctx) {
      if (!ctx.isGlobalOwner) return ctx.msg.reply('👑 *Global Host Owner Only.*');
      const num = ctx.manager.sanitizeNumber(ctx.args[0]);
      if (!num) return ctx.msg.reply(`Usage: \`${ctx.prefix}deluser 947xxxxxxxx\``);
      await ctx.manager.disconnectSession(num);
      await ctx.msg.reply(`🗑️ *Session +${num} disconnected & wiped from DB.*`);
    }
  },

  {
    name: 'broadcast',
    aliases: ['bcusers'],
    category: 'owner',
    desc: 'Send an announcement to all connected multi-user bot owners',
    usage: '<message>',
    ownerOnly: true,
    async execute(ctx) {
      if (!ctx.isGlobalOwner) return ctx.msg.reply('👑 *Global Host Owner Only.*');
      if (!ctx.q) return ctx.msg.reply(`Usage: \`${ctx.prefix}broadcast Server update completed!\``);
      let sent = 0;
      for (const [num, sock] of ctx.manager.activeSockets.entries()) {
        try {
          await sock.sendMessage(`${num}@s.whatsapp.net`, {
            text: `📢 *ANNOUNCEMENT FROM ${config.BOT_NAME}*\n\n${ctx.q}\n\n${config.BOT_FOOTER}`
          });
          sent++;
        } catch {}
      }
      await ctx.msg.reply(`✅ Broadcast delivered to *${sent}* connected user(s).`);
    }
  },

  {
    name: 'reload',
    aliases: ['hotreload'],
    category: 'owner',
    desc: 'Hot-reload all plugins & customCases LIVE without dropping any users',
    ownerOnly: true,
    async execute(ctx) {
      if (!ctx.isGlobalOwner) return ctx.msg.reply('👑 *Global Host Owner Only.*');
      const res = loadPlugins();
      await ctx.msg.react('🔄');
      await ctx.msg.reply(`⚡ *Hot-Reload Complete!*\n• *Files:* ${res.files}\n• *Commands:* ${res.count} (${res.routes} routes)\n• *Active Sessions Untouched:* ${ctx.manager.activeSockets.size}`);
    }
  },

  {
    name: 'ram',
    aliases: ['flush', 'gc'],
    category: 'owner',
    desc: 'Inspect Heroku RAM & flush temporary caches live',
    ownerOnly: true,
    async execute(ctx) {
      const before = getRamStats();
      flushNonEssentialCaches();
      if (global.gc) { try { global.gc(); } catch {} }
      const after = getRamStats();
      await ctx.msg.reply(
        `*🧠 HEROKU RAM GUARD*\n\n` +
        `• *Before:* ${before.rssMB} MB ➔ *After:* ${after.rssMB} MB\n` +
        `• *Limits:* Soft ${after.softLimitMB}MB / Hard ${after.hardLimitMB}MB\n` +
        `• *Active Pool:* ${ctx.manager.activeSockets.size} Sessions`
      );
    }
  },

  {
    name: 'restart',
    aliases: ['reboot'],
    category: 'owner',
    desc: 'Flush MongoDB & trigger clean Heroku dyno restart',
    ownerOnly: true,
    async execute(ctx) {
      if (!ctx.isGlobalOwner) return ctx.msg.reply('👑 *Global Host Owner Only.*');
      await ctx.msg.reply('♻️ *Flushing sessions & restarting Heroku dyno cleanly...*');
      setTimeout(() => {
        triggerGracefulRestart('Manual owner .restart', () => ctx.manager.flushAllPendingSaves());
      }, 1000);
    }
  }
];
