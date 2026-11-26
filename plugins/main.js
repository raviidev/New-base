const moment = require('moment-timezone');
const config = require('../config');
const db = require('../core/db');
const { getCategories, getAllPlugins } = require('../core/pluginLoader');
const { getRamStats } = require('../core/guardian');
const { sendDualMenu } = require('../core/ui');

function formatUptime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}h ${m}m ${s}s`;
}

function getLocalTime() {
  const m = moment().tz(config.TIMEZONE);
  const hour = m.hour();
  const greet =
    hour < 12 ? 'සුභ උදෑසනක් 🌄' :
    hour < 17 ? 'සුභ දහවලක් ☀️' :
    hour < 20 ? 'සුභ හැන්දෑවක් 🌇' : 'සුභ රාත්‍රියක් 🌌';
  return { date: m.format('YYYY/MM/DD'), time: m.format('hh:mm:ss A'), greet };
}

const CATEGORY_META = {
  main: { icon: '⚡', title: 'Main Commands', desc: 'Alive, Menu, Ping, Style Switcher' },
  ai: { icon: '🤖', title: 'AI Studio', desc: 'AI Chat, Imagine Art, Smart Translate' },
  download: { icon: '📥', title: 'Download Hub', desc: 'YouTube, TikTok, FB, IG, APK' },
  search: { icon: '🔍', title: 'Search & Info', desc: 'YTS, Wiki, Weather, Lyrics, SL News, GitHub' },
  tools: { icon: '🛠️', title: 'Smart Tools', desc: 'ViewOnce (vv), Status Save, ToURL, DP, CInfo' },
  converter: { icon: '🔄', title: 'Converters', desc: 'Voice TTS, QR Maker, Screenshot, Base64' },
  fun: { icon: '🎮', title: 'Fun & Fonts', desc: 'Fancy Fonts, Truth/Dare, Quotes, Jokes, Ship' },
  group: { icon: '👥', title: 'Group Manager', desc: 'TagAll, HideTag, AntiLink, Kick, Mute, GInfo' },
  settings: { icon: '⚙️', title: 'Bot Settings', desc: 'Per-User Toggles, Prefix & Bot Name' },
  owner: { icon: '👑', title: 'Owner Control', desc: 'Sessions Pool, Broadcast, RAM, Reload' }
};

module.exports = [
  {
    name: 'menu',
    aliases: ['help', 'panel', 'list'],
    category: 'main',
    desc: 'Open Dual Interactive Button + Number Reply Command Panel',
    async execute(ctx) {
      await ctx.msg.react('⚡');
      const { q, prefix, settings, manager } = ctx;
      const categories = getCategories();
      const totalCmds = getAllPlugins().length;
      const ram = getRamStats();
      const { date, time, greet } = getLocalTime();
      const botTitle = settings.botName || config.BOT_NAME;

      const sub = (q || '').trim().toLowerCase();
      if (sub && sub !== 'all' && categories.has(sub)) {
        const meta = CATEGORY_META[sub] || { icon: '📌', title: sub.toUpperCase() };
        const cmds = categories.get(sub) || [];
        const lines = cmds.map((c, idx) =>
          `┃ *${String(idx + 1).padStart(2, '0')}.* \`${prefix}${c.name}\`${c.usage ? ` _${c.usage}_` : ''}\n┃     ╰ _${c.desc}_`
        );

        const headerText = [
          `*${meta.icon} ${botTitle} — ${meta.title.toUpperCase()}*`,
          `╭────────────────────┈⊷`,
          `│ • *Category:* ${meta.title} (${cmds.length} cmds)`,
          `│ • *Prefix:* \`${prefix}\` | *Style:* \`${settings.menuStyle.toUpperCase()}\``,
          `╰────────────────────┈⊷`,
          '',
          '┏━━━〔 *⚡ ᴄᴏᴍᴍᴀɴᴅ ʟɪꜱᴛ* 〕━━━┓',
          ...lines,
          '┗━━━━━━━━━━━━━━━━━━━━━━━━┛'
        ].join('\n');

        return sendDualMenu(ctx, {
          headerText,
          listTitle: meta.title,
          buttonTitle: '🔙 Navigation',
          items: [
            { num: '1', icon: '🏠', title: 'Back to Main Menu', desc: 'Open all categories', id: `${prefix}menu` },
            { num: '2', icon: '🔥', title: 'Alive Status', desc: 'Live bot status card', id: `${prefix}alive` },
            { num: '3', icon: '⚙️', title: 'Bot Settings', desc: 'Customize style & toggles', id: `${prefix}settings` }
          ],
          quickButtons: [
            { text: '🏠 Main Menu', id: `${prefix}menu` },
            { text: '🔥 Alive', id: `${prefix}alive` },
            { text: '⚙️ Settings', id: `${prefix}settings` }
          ]
        });
      }

      if (sub === 'all') {
        const blocks = [];
        for (const [cat, cmds] of categories.entries()) {
          const meta = CATEGORY_META[cat] || { icon: '▸', title: cat.toUpperCase() };
          blocks.push(`*${meta.icon} ${meta.title.toUpperCase()} (${cmds.length})*\n` + cmds.map((c) => `  ◦ \`${prefix}${c.name}\` — ${c.desc}`).join('\n'));
        }
        return ctx.msg.reply(`*⚡ ${botTitle} — FULL COMMAND LIST (${totalCmds})*\n\n${blocks.join('\n\n')}\n\n${config.BOT_FOOTER}`);
      }

      const headerText = [
        `*⚡ ${botTitle} V${config.BOT_VERSION}*`,
        `╭──────────────────────┈⊷`,
        `│ • *Greet:* ${greet}`,
        `│ • *User:* ${ctx.msg.pushName}`,
        `│ • *Time:* ${time} (${date})`,
        `│ • *Prefix:* \`${prefix}\` | *Style:* \`${settings.menuStyle.toUpperCase()}\``,
        `│ • *Commands:* ${totalCmds} | *Pool:* ${manager.activeSockets.size}`,
        `│ • *RAM:* ${ram.rssMB}MB / ${ram.hardLimitMB}MB | *Up:* ${formatUptime(ram.uptimeSec)}`,
        `╰──────────────────────┈⊷`,
        `> _Tap an interactive button OR reply with a number below!_`
      ].join('\n');

      const orderedKeys = [
        'main', 'ai', 'download', 'search', 'tools',
        'converter', 'fun', 'group', 'settings', 'owner'
      ].filter((k) => categories.has(k));

      const items = orderedKeys.map((k, idx) => {
        const meta = CATEGORY_META[k] || { icon: '▸', title: k.toUpperCase(), desc: '' };
        return {
          num: String(idx + 1),
          icon: meta.icon,
          title: meta.title,
          badge: `${categories.get(k)?.length || 0}`,
          desc: meta.desc,
          id: `${prefix}menu ${k}`
        };
      });

      items.push({
        num: String(items.length + 1),
        icon: '📜',
        title: 'All Commands',
        badge: `${totalCmds}`,
        desc: 'View every command in one message',
        id: `${prefix}menu all`
      });

      await sendDualMenu(ctx, {
        headerText,
        image: config.MENU_IMAGE,
        listTitle: `${botTitle} PANEL`,
        buttonTitle: '⚡ Open Categories',
        offerTitle: `${botTitle} V${config.BOT_VERSION}`,
        items,
        quickButtons: [
          { text: '🤖 AI Studio', id: `${prefix}menu ai` },
          { text: '📥 Downloads', id: `${prefix}menu download` },
          { text: '🛠️ Tools', id: `${prefix}menu tools` }
        ],
        urlButtons: config.CHANNEL_LINK ? [{ text: '📢 Official Channel', url: config.CHANNEL_LINK }] : []
      });
    }
  },

  {
    name: 'ping',
    aliases: ['speed', 'p'],
    category: 'main',
    desc: 'Measure real-time latency & Heroku RAM usage',
    async execute(ctx) {
      const t0 = Date.now();
      const sent = await ctx.msg.reply('⚡ *Measuring engine latency...*');
      const latency = Date.now() - t0;
      const ram = getRamStats();

      const text = [
        `*🚀 ENGINE SPEED TEST*`,
        `╭────────────────────┈⊷`,
        `│ • *Latency:* \`${latency} ms\``,
        `│ • *RAM Usage:* \`${ram.rssMB} MB / ${ram.hardLimitMB} MB\``,
        `│ • *Heap Used:* \`${ram.heapUsedMB} MB\``,
        `│ • *Active Pool:* \`${ctx.manager.activeSockets.size}\``,
        `│ • *Uptime:* \`${formatUptime(ram.uptimeSec)}\``,
        `╰────────────────────┈⊷`
      ].join('\n');

      await ctx.sock.sendMessage(ctx.msg.from, { text, edit: sent.key }).catch(() => ctx.msg.reply(text));
    }
  },

  {
    name: 'mode',
    aliases: ['style', 'menustyle'],
    category: 'main',
    desc: 'Switch Menu Style: both | button | number',
    usage: '<both|button|number>',
    ownerOnly: true,
    async execute(ctx) {
      const choice = (ctx.args[0] || '').toLowerCase();
      const { prefix, botNumber, settings } = ctx;

      if (['both', 'button', 'number'].includes(choice)) {
        await db.updateUserSettings(botNumber, { menuStyle: choice });
        await ctx.msg.react('✅');
        return ctx.msg.reply(
          `✅ *Menu Style Updated to:* \`${choice.toUpperCase()}\`\n\n` +
          (choice === 'both'
            ? '_Dual Hybrid Mode: Latest Interactive Buttons + Number Reply active together!_'
            : choice === 'button'
              ? '_Pure Latest Interactive Buttons + Bottom-Sheet Mode active!_'
              : '_Pure Ultra-Fast Number Reply Mode (1, 2, 3...) active!_')
        );
      }

      await sendDualMenu(ctx, {
        headerText: `*🎛️ MENU STYLE ENGINE*\n\n• *Current Style:* \`${settings.menuStyle.toUpperCase()}\`\n\nChoose your preferred interaction style:`,
        listTitle: 'Select Menu Style',
        buttonTitle: '🎛️ Switch Style',
        items: [
          { num: '1', icon: '🔥', title: 'HYBRID (Both)', desc: 'Buttons + Number Replies together', id: `${prefix}mode both` },
          { num: '2', icon: '🔘', title: 'BUTTON ONLY', desc: 'Latest nativeFlow Bottom-Sheet Buttons', id: `${prefix}mode button` },
          { num: '3', icon: '🔢', title: 'NUMBER ONLY', desc: 'Clean lightweight reply 1, 2, 3 style', id: `${prefix}mode number` }
        ]
      });
    }
  },

  {
    name: 'system',
    aliases: ['sys', 'status'],
    category: 'main',
    desc: 'View Heroku server & pool diagnostics',
    async execute(ctx) {
      const ram = getRamStats();
      const os = require('os');
      await ctx.msg.reply([
        `*🖥️ SYSTEM DIAGNOSTICS*`,
        `╭──────────────────────┈⊷`,
        `│ • *Engine:* ${config.BOT_NAME} V${config.BOT_VERSION}`,
        `│ • *Node.js:* ${process.version} (${os.platform()})`,
        `│ • *Database:* ${db.isMongoConnected() ? 'MongoDB Atlas ✅' : 'Local Fallback ⚠️'}`,
        `│ • *RAM RSS:* ${ram.rssMB} MB (Guard: ${ram.softLimitMB}/${ram.hardLimitMB} MB)`,
        `│ • *Pool:* ${ctx.manager.activeSockets.size} / ${config.MAX_SESSIONS} Sessions`,
        `│ • *Plugins:* ${getAllPlugins().length} Commands Loaded`,
        `│ • *Uptime:* ${formatUptime(ram.uptimeSec)}`,
        `╰──────────────────────┈⊷`,
        config.BOT_FOOTER
      ].join('\n'));
    }
  },

  {
    name: 'owner',
    aliases: ['dev', 'creator'],
    category: 'main',
    desc: 'Show bot developer & owner contact card',
    async execute(ctx) {
      const vcard = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${config.OWNER_NAME}`,
        `TEL;type=CELL;type=VOICE;waid=${config.OWNER_NUMBER}:+${config.OWNER_NUMBER}`,
        'END:VCARD'
      ].join('\n');

      await ctx.sock.sendMessage(ctx.msg.from, {
        contacts: { displayName: config.OWNER_NAME, contacts: [{ vcard }] }
      }, { quoted: ctx.msg.raw });
    }
  }
];
