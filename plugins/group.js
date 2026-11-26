const db = require('../core/db');
const { caches } = require('../core/cache');

function getTargetJid(ctx) {
  if (ctx.msg.quoted?.sender) return ctx.msg.quoted.sender;
  if (ctx.msg.mentionedJid?.length) return ctx.msg.mentionedJid[0];
  if (ctx.args[0]) {
    const clean = ctx.args[0].replace(/[^0-9]/g, '');
    if (clean.length >= 7) return `${clean}@s.whatsapp.net`;
  }
  return null;
}

module.exports = [
  {
    name: 'ginfo',
    aliases: ['groupinfo', 'gcinfo'],
    category: 'group',
    desc: 'Show detailed group stats (members, admins, anti-link status)',
    groupOnly: true,
    async execute(ctx) {
      const meta = await ctx.sock.groupMetadata(ctx.msg.from);
      caches.groupMeta.set(ctx.msg.from, meta);
      const members = meta.participants || [];
      const admins = members.filter((p) => p.admin);
      const antiLink = ctx.settings.antiLinkGroups?.includes(ctx.msg.from) ? 'ON ✅' : 'OFF ❌';
      await ctx.msg.reply([
        `*👥 GROUP INFORMATION*`,
        `╭────────────────────┈⊷`,
        `│ • *Name:* ${meta.subject}`,
        `│ • *Group JID:* \`${meta.id}\``,
        `│ • *Members:* ${members.length}`,
        `│ • *Admins:* ${admins.length}`,
        `│ • *Anti-Link:* ${antiLink}`,
        `╰────────────────────┈⊷`,
        meta.desc ? `\n📝 *Description:*\n${meta.desc}` : ''
      ].join('\n'));
    }
  },
  {
    name: 'setgname',
    aliases: ['setsubject'],
    category: 'group',
    desc: 'Change group subject/name',
    usage: '<new name>',
    groupOnly: true,
    adminOnly: true,
    botAdmin: true,
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`Usage: \`${ctx.prefix}setgname DARK ALONE SQUAD\``);
      await ctx.sock.groupUpdateSubject(ctx.msg.from, ctx.q);
      caches.groupMeta.del(ctx.msg.from);
      await ctx.msg.reply(`✅ Group name changed to *${ctx.q}*`);
    }
  },
  {
    name: 'setgdesc',
    aliases: ['setdesc'],
    category: 'group',
    desc: 'Change group description',
    usage: '<new description>',
    groupOnly: true,
    adminOnly: true,
    botAdmin: true,
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`Usage: \`${ctx.prefix}setgdesc Welcome everyone!\``);
      await ctx.sock.groupUpdateDescription(ctx.msg.from, ctx.q);
      caches.groupMeta.del(ctx.msg.from);
      await ctx.msg.reply('✅ Group description updated!');
    }
  },
  {
    name: 'tagall',
    aliases: ['everyone'],
    category: 'group',
    desc: 'Tag every member in the group',
    usage: '[message]',
    groupOnly: true,
    adminOnly: true,
    async execute(ctx) {
      const meta = ctx.groupMetadata || (await ctx.sock.groupMetadata(ctx.msg.from));
      const participants = meta.participants || [];
      const mentions = participants.map((p) => p.id);
      const list = participants.map((p, i) => `${i + 1}. @${p.id.split('@')[0]}`).join('\n');
      await ctx.sock.sendMessage(ctx.msg.from, { text: `📢 *${ctx.q || 'Attention Everyone!'}*\n\n${list}`, mentions }, { quoted: ctx.msg.raw });
    }
  },
  {
    name: 'hidetag',
    aliases: ['htag'],
    category: 'group',
    desc: 'Send a hidden-mention announcement to all members',
    usage: '<message>',
    groupOnly: true,
    adminOnly: true,
    async execute(ctx) {
      const meta = ctx.groupMetadata || (await ctx.sock.groupMetadata(ctx.msg.from));
      const mentions = (meta.participants || []).map((p) => p.id);
      await ctx.sock.sendMessage(ctx.msg.from, { text: ctx.q || ctx.msg.quoted?.body || '📢 Announcement', mentions });
    }
  },
  {
    name: 'kick',
    aliases: ['remove'],
    category: 'group',
    desc: 'Remove a tagged/replied member',
    groupOnly: true,
    adminOnly: true,
    botAdmin: true,
    async execute(ctx) {
      const target = getTargetJid(ctx);
      if (!target) return ctx.msg.reply('⚠️ Tag or reply to a user.');
      await ctx.sock.groupParticipantsUpdate(ctx.msg.from, [target], 'remove');
      caches.groupMeta.del(ctx.msg.from);
      await ctx.msg.reply(`✅ Removed @${target.split('@')[0]}`, { mentions: [target] });
    }
  },
  {
    name: 'promote',
    aliases: ['admin'],
    category: 'group',
    desc: 'Promote member to Group Admin',
    groupOnly: true,
    adminOnly: true,
    botAdmin: true,
    async execute(ctx) {
      const target = getTargetJid(ctx);
      if (!target) return ctx.msg.reply('⚠️ Tag or reply to a user.');
      await ctx.sock.groupParticipantsUpdate(ctx.msg.from, [target], 'promote');
      caches.groupMeta.del(ctx.msg.from);
      await ctx.msg.reply(`👑 Promoted @${target.split('@')[0]}`, { mentions: [target] });
    }
  },
  {
    name: 'demote',
    aliases: ['unadmin'],
    category: 'group',
    desc: 'Demote Group Admin to Member',
    groupOnly: true,
    adminOnly: true,
    botAdmin: true,
    async execute(ctx) {
      const target = getTargetJid(ctx);
      if (!target) return ctx.msg.reply('⚠️ Tag or reply to a user.');
      await ctx.sock.groupParticipantsUpdate(ctx.msg.from, [target], 'demote');
      caches.groupMeta.del(ctx.msg.from);
      await ctx.msg.reply(`⬇️ Demoted @${target.split('@')[0]}`, { mentions: [target] });
    }
  },
  {
    name: 'mute',
    aliases: ['lock', 'close'],
    category: 'group',
    desc: 'Allow only Admins to chat',
    groupOnly: true,
    adminOnly: true,
    botAdmin: true,
    async execute(ctx) {
      await ctx.sock.groupSettingUpdate(ctx.msg.from, 'announcement');
      await ctx.msg.reply('🔒 *Group Muted.*');
    }
  },
  {
    name: 'unmute',
    aliases: ['unlock', 'open'],
    category: 'group',
    desc: 'Allow all members to chat',
    groupOnly: true,
    adminOnly: true,
    botAdmin: true,
    async execute(ctx) {
      await ctx.sock.groupSettingUpdate(ctx.msg.from, 'not_announcement');
      await ctx.msg.reply('🔓 *Group Unmuted.*');
    }
  },
  {
    name: 'antilink',
    aliases: ['al'],
    category: 'group',
    desc: 'Toggle WhatsApp invite link blocker for this group',
    usage: '<on|off>',
    groupOnly: true,
    adminOnly: true,
    botAdmin: true,
    async execute(ctx) {
      const current = Array.isArray(ctx.settings.antiLinkGroups) ? [...ctx.settings.antiLinkGroups] : [];
      const exists = current.includes(ctx.msg.from);
      const wantOn = ctx.args[0] ? ctx.args[0].toLowerCase() === 'on' : !exists;
      const updated = wantOn
        ? Array.from(new Set([...current, ctx.msg.from]))
        : current.filter((g) => g !== ctx.msg.from);
      await db.updateUserSettings(ctx.botNumber, { antiLinkGroups: updated });
      await ctx.msg.reply(`🛡️ *Anti-Link:* *${wantOn ? 'ENABLED ✅' : 'DISABLED ❌'}*`);
    }
  },
  {
    name: 'invite',
    aliases: ['glink'],
    category: 'group',
    desc: 'Get group invite link',
    groupOnly: true,
    adminOnly: true,
    botAdmin: true,
    async execute(ctx) {
      const code = await ctx.sock.groupInviteCode(ctx.msg.from);
      await ctx.msg.reply(`🔗 https://chat.whatsapp.com/${code}`);
    }
  }
];
