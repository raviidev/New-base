const db = require('../core/db');
const { sendDualMenu } = require('../core/ui');

const TOGGLE_MAP = {
  autoview: { key: 'autoViewStatus', label: 'Auto View Status' },
  autoreact: { key: 'autoReactStatus', label: 'Auto React Status' },
  autotyping: { key: 'autoTyping', label: 'Auto Typing' },
  autorecord: { key: 'autoRecording', label: 'Auto Recording' },
  anticall: { key: 'antiCall', label: 'Anti Call Reject' },
  antidelete: { key: 'antiDelete', label: 'Anti Delete Capture' }
};

const badge = (v) => (v ? 'ON ✅' : 'OFF ❌');

module.exports = [
  {
    name: 'settings',
    aliases: ['set', 'config', 'setting'],
    category: 'settings',
    desc: 'Open Per-User Interactive & Numbered Settings Control Panel',
    ownerOnly: true,
    async execute(ctx) {
      const { prefix, settings, botNumber } = ctx;
      await ctx.msg.react('⚙️');

      const headerText = [
        `*⚙️ USER CONTROL PANEL (+${botNumber})*`,
        `╭───────────────────────┈⊷`,
        `│ • *Bot Name:* ${settings.botName}`,
        `│ • *Prefix:* \`${settings.prefix}\``,
        `│ • *Menu Style:* \`${settings.menuStyle.toUpperCase()}\``,
        `│ • *Work Type:* \`${settings.workType.toUpperCase()}\``,
        `│ • *Auto View Status:* ${badge(settings.autoViewStatus)}`,
        `│ • *Auto React Status:* ${badge(settings.autoReactStatus)}`,
        `│ • *Auto Typing:* ${badge(settings.autoTyping)}`,
        `│ • *Anti Call:* ${badge(settings.antiCall)}`,
        `│ • *Anti Delete:* ${badge(settings.antiDelete)}`,
        `╰───────────────────────┈⊷`,
        `> _Tap any button OR reply with a number to toggle live!_`
      ].join('\n');

      await sendDualMenu(ctx, {
        headerText,
        listTitle: '⚙️ Control Panel',
        buttonTitle: '⚙️ Configure Bot',
        items: [
          { num: '1', icon: '👁️', title: 'Auto View Status', badge: badge(settings.autoViewStatus), id: `${prefix}toggle autoview` },
          { num: '2', icon: '❤️', title: 'Auto React Status', badge: badge(settings.autoReactStatus), id: `${prefix}toggle autoreact` },
          { num: '3', icon: '⌨️', title: 'Auto Typing', badge: badge(settings.autoTyping), id: `${prefix}toggle autotyping` },
          { num: '4', icon: '📵', title: 'Anti Call', badge: badge(settings.antiCall), id: `${prefix}toggle anticall` },
          { num: '5', icon: '🗑️', title: 'Anti Delete', badge: badge(settings.antiDelete), id: `${prefix}toggle antidelete` },
          { num: '6', icon: '🎛️', title: 'Switch Menu Style', badge: settings.menuStyle.toUpperCase(), id: `${prefix}mode` },
          { num: '7', icon: '🌐', title: 'Work Type', badge: settings.workType.toUpperCase(), id: `${prefix}worktype` }
        ],
        quickButtons: [
          { text: `👁️ Status View: ${settings.autoViewStatus ? 'ON' : 'OFF'}`, id: `${prefix}toggle autoview` },
          { text: `❤️ Status React: ${settings.autoReactStatus ? 'ON' : 'OFF'}`, id: `${prefix}toggle autoreact` },
          { text: `🎛️ Style: ${settings.menuStyle.toUpperCase()}`, id: `${prefix}mode` }
        ]
      });
    }
  },

  {
    name: 'toggle',
    aliases: ['sw'],
    category: 'settings',
    desc: 'Toggle any personal setting on/off',
    usage: '<autoview|autoreact|autotyping|autorecord|anticall|antidelete>',
    ownerOnly: true,
    async execute(ctx) {
      const target = (ctx.args[0] || '').toLowerCase();
      const entry = TOGGLE_MAP[target];
      if (!entry) {
        return ctx.msg.reply(`⚠️ Valid keys: ${Object.keys(TOGGLE_MAP).map((k) => `\`${k}\``).join(', ')}`);
      }
      const nextVal = !ctx.settings[entry.key];
      await db.updateUserSettings(ctx.botNumber, { [entry.key]: nextVal });
      await ctx.msg.react(nextVal ? '✅' : '❌');
      return ctx.msg.reply(`⚙️ *${entry.label}* is now *${nextVal ? 'ENABLED ✅' : 'DISABLED ❌'}*`);
    }
  },

  {
    name: 'worktype',
    aliases: ['workmode', 'access'],
    category: 'settings',
    desc: 'Set who can use your bot: public | private | inbox | groups',
    usage: '<public|private|inbox|groups>',
    ownerOnly: true,
    async execute(ctx) {
      const val = (ctx.args[0] || '').toLowerCase();
      if (['public', 'private', 'inbox', 'groups'].includes(val)) {
        await db.updateUserSettings(ctx.botNumber, { workType: val });
        return ctx.msg.reply(`✅ *Work Type set to:* \`${val.toUpperCase()}\``);
      }
      const { prefix } = ctx;
      await sendDualMenu(ctx, {
        headerText: `*🌐 WORK TYPE ACCESS CONTROL*\nCurrent: \`${ctx.settings.workType.toUpperCase()}\``,
        listTitle: 'Work Type',
        buttonTitle: '🌐 Select Access',
        items: [
          { num: '1', icon: '🌍', title: 'PUBLIC', desc: 'Everyone in inbox & groups', id: `${prefix}worktype public` },
          { num: '2', icon: '🔒', title: 'PRIVATE', desc: 'Only you (self/owner)', id: `${prefix}worktype private` },
          { num: '3', icon: '💬', title: 'INBOX ONLY', desc: 'Only private DMs', id: `${prefix}worktype inbox` },
          { num: '4', icon: '👥', title: 'GROUPS ONLY', desc: 'Only group chats', id: `${prefix}worktype groups` }
        ]
      });
    }
  },

  {
    name: 'setprefix',
    aliases: ['prefix'],
    category: 'settings',
    desc: 'Change your personal command prefix',
    usage: '<symbol>',
    ownerOnly: true,
    async execute(ctx) {
      const next = (ctx.args[0] || '').trim();
      if (!next || next.length > 3) return ctx.msg.reply(`Usage: \`${ctx.prefix}setprefix !\` (1-3 chars)`);
      await db.updateUserSettings(ctx.botNumber, { prefix: next });
      return ctx.msg.reply(`✅ *Prefix updated to:* \`${next}\``);
    }
  },

  {
    name: 'setname',
    aliases: ['setbotname'],
    category: 'settings',
    desc: 'Customize your personal bot display name',
    usage: '<new name>',
    ownerOnly: true,
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`Usage: \`${ctx.prefix}setname MY BOT MD\``);
      const name = ctx.q.slice(0, 40);
      await db.updateUserSettings(ctx.botNumber, { botName: name });
      return ctx.msg.reply(`✅ *Bot Name updated to:* *${name}*`);
    }
  }
];
