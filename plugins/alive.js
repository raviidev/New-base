const moment = require('moment-timezone');
const config = require('../config');
const { getAllPlugins } = require('../core/pluginLoader');
const { getRamStats } = require('../core/guardian');
const { sendDualMenu } = require('../core/ui');

function formatUptime(sec) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return d > 0 ? `${d}d ${h}h ${m}m ${s}s` : `${h}h ${m}m ${s}s`;
}

function getSinhalaGreeting() {
  const m = moment().tz(config.TIMEZONE);
  const hour = m.hour();
  const greet =
    hour < 12 ? 'සුභ උදෑසනක් 🌄' :
    hour < 17 ? 'සුභ දහවලක් ☀️' :
    hour < 20 ? 'සුභ හැන්දෑවක් 🌇' : 'සුභ රාත්‍රියක් 🌌';
  return {
    date: m.format('YYYY/MM/DD'),
    time: m.format('hh:mm:ss A'),
    greet
  };
}

module.exports = [
  {
    name: 'alive',
    aliases: ['bot', 'online', 'a'],
    category: 'main',
    desc: 'Advanced Alive Card with Live Speed, Sinhala Greeting, Dual Buttons + Numbers & Optional Voice',
    async execute(ctx) {
      const t0 = Date.now();
      await ctx.msg.react('🔥');

      const { sock, msg, prefix, settings, manager, botNumber } = ctx;
      const ram = getRamStats();
      const { date, time, greet } = getSinhalaGreeting();
      const botTitle = settings.botName || config.BOT_NAME;
      const latency = Math.max(1, Date.now() - t0);
      const totalCmds = getAllPlugins().length;

      const headerText = config.formatMessage('ALIVE', {
        botName: botTitle,
        version: config.BOT_VERSION,
        ownerName: config.OWNER_NAME,
        userName: msg.pushName || 'Friend',
        greet,
        date,
        time,
        uptime: formatUptime(ram.uptimeSec),
        latency,
        ram: `${ram.rssMB}MB / ${ram.hardLimitMB}MB`,
        sessions: manager.activeSockets.size,
        number: botNumber,
        prefix,
        style: settings.menuStyle.toUpperCase(),
        commands: totalCmds
      });

      await sendDualMenu(ctx, {
        headerText,
        image: config.ALIVE_IMAGE || config.MENU_IMAGE,
        listTitle: `${botTitle} LIVE STATUS`,
        buttonTitle: '⚡ Quick Actions',
        offerTitle: `${botTitle} V${config.BOT_VERSION} ONLINE`,
        items: [
          { num: '1', icon: '⚡', title: 'Main Menu', desc: `Browse all ${totalCmds} commands`, id: `${prefix}menu` },
          { num: '2', icon: '🚀', title: 'Speed Ping', desc: 'Measure live latency & RAM', id: `${prefix}ping` },
          { num: '3', icon: '⚙️', title: 'Bot Settings', desc: 'Toggles & Button/Number mode', id: `${prefix}settings` },
          { num: '4', icon: '🖥️', title: 'System Info', desc: 'Heroku server & pool health', id: `${prefix}system` },
          { num: '5', icon: '👑', title: 'Bot Owner', desc: `Contact ${config.OWNER_NAME}`, id: `${prefix}owner` }
        ],
        quickButtons: [
          { text: '⚡ MAIN MENU', id: `${prefix}menu` },
          { text: '🚀 PING SPEED', id: `${prefix}ping` },
          { text: '⚙️ SETTINGS', id: `${prefix}settings` }
        ],
        urlButtons: config.CHANNEL_LINK
          ? [{ text: '📢 Official Channel', url: config.CHANNEL_LINK }]
          : []
      });

      // Optional Alive Voice Note (Configure ALIVE_SEND_AUDIO + ALIVE_AUDIO in bot.settings.js)
      if (config.ALIVE_SEND_AUDIO && config.ALIVE_AUDIO && /^https?:\/\//i.test(config.ALIVE_AUDIO)) {
        await sock.sendMessage(msg.from, {
          audio: { url: config.ALIVE_AUDIO },
          mimetype: 'audio/mpeg',
          ptt: true
        }, { quoted: msg.raw }).catch(() => {});
      }
    }
  }
];
