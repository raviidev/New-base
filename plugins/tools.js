const axios = require('axios');
const FormData = require('form-data');
const config = require('../config');
const autoEngage = require('../core/autoEngage');

async function handleViewOnce(ctx, sendToInbox = false) {
  const { sock, msg, botNumber } = ctx;
  if (!msg.quoted) {
    return msg.reply(`👁️ *Reply to a View-Once photo, video, or voice note* with \`${ctx.prefix}${ctx.cmdName}\``);
  }
  await msg.react('👁️');
  try {
    const media = await msg.quoted.download();
    const targetJid = sendToInbox ? `${botNumber}@s.whatsapp.net` : msg.from;
    const captionText = media.mediaObj?.caption
      ? `🔓 *View-Once Unlocked*\n\n${media.mediaObj.caption}`
      : `🔓 *View-Once Unlocked by ${ctx.settings.botName || config.BOT_NAME}*`;

    if (media.mediaKind === 'image') {
      await sock.sendMessage(targetJid, { image: media.buffer, caption: captionText }, sendToInbox ? {} : { quoted: msg.raw });
    } else if (media.mediaKind === 'video') {
      await sock.sendMessage(targetJid, { video: media.buffer, caption: captionText }, sendToInbox ? {} : { quoted: msg.raw });
    } else if (media.mediaKind === 'audio') {
      await sock.sendMessage(targetJid, {
        audio: media.buffer,
        mimetype: media.mimetype || 'audio/ogg; codecs=opus',
        ptt: Boolean(media.mediaObj?.ptt)
      }, sendToInbox ? {} : { quoted: msg.raw });
    } else {
      await sock.sendMessage(targetJid, {
        document: media.buffer,
        mimetype: media.mimetype || 'application/octet-stream',
        fileName: 'unlocked_media'
      }, sendToInbox ? {} : { quoted: msg.raw });
    }
    if (sendToInbox && msg.from !== targetJid) await msg.react('✅');
  } catch (err) {
    await msg.reply(`❌ *View-Once Failed:* ${err.message}`);
  }
}

module.exports = [
  { name: 'vv', aliases: ['vo', 'viewonce', 'rvo'], category: 'tools', desc: 'Unlock View-Once media in current chat', execute: (ctx) => handleViewOnce(ctx, false) },
  { name: 'vvme', aliases: ['vvinbox', 'savevv'], category: 'tools', desc: 'Silently unlock View-Once media directly to your Inbox', ownerOnly: true, execute: (ctx) => handleViewOnce(ctx, true) },

  {
    name: 'save',
    aliases: ['statussave', 'send'],
    category: 'tools',
    desc: 'Reply to any WhatsApp Status (photo/video/text) to save it instantly',
    async execute(ctx) {
      const { sock, msg } = ctx;
      if (!msg.quoted) return msg.reply(`💾 Reply to a WhatsApp Status with \`${ctx.prefix}save\``);
      await msg.react('💾');
      if (['imageMessage', 'videoMessage', 'audioMessage'].includes(msg.quoted.type)) {
        const media = await msg.quoted.download();
        const cap = media.mediaObj?.caption || `💾 *Status Saved by ${config.BOT_NAME}*`;
        if (media.mediaKind === 'image') return sock.sendMessage(msg.from, { image: media.buffer, caption: cap }, { quoted: msg.raw });
        if (media.mediaKind === 'video') return sock.sendMessage(msg.from, { video: media.buffer, caption: cap }, { quoted: msg.raw });
        if (media.mediaKind === 'audio') return sock.sendMessage(msg.from, { audio: media.buffer, mimetype: media.mimetype || 'audio/mpeg' }, { quoted: msg.raw });
      }
      if (msg.quoted.body) return msg.reply(`💾 *Saved Status Text:*\n\n${msg.quoted.body}`);
      return msg.reply('❌ Unsupported status format.');
    }
  },

  {
    name: 'getpp',
    aliases: ['dp', 'pp'],
    category: 'tools',
    desc: 'Download HD profile picture of tagged/replied user or yourself',
    usage: '[@user or reply]',
    async execute(ctx) {
      const target = ctx.msg.quoted?.sender || ctx.msg.mentionedJid?.[0] || ctx.msg.sender;
      await ctx.msg.react('🖼️');
      try {
        const ppUrl = await ctx.sock.profilePictureUrl(target, 'image');
        await ctx.sock.sendMessage(ctx.msg.from, {
          image: { url: ppUrl },
          caption: `🖼️ *Profile Picture of @${target.split('@')[0]}*`,
          mentions: [target]
        }, { quoted: ctx.msg.raw });
      } catch {
        await ctx.msg.reply('❌ Profile picture is hidden or not set.');
      }
    }
  },

  {
    name: 'cinfo',
    aliases: ['channelinfo', 'cid'],
    category: 'tools',
    desc: 'Get @newsletter JID & subscriber stats from any WhatsApp Channel link',
    usage: '<https://whatsapp.com/channel/...>',
    async execute(ctx) {
      const parsed = autoEngage.parseChannelLink(ctx.q);
      if (!parsed || !parsed.inviteCode) {
        return ctx.msg.reply(`📢 Usage: \`${ctx.prefix}cinfo https://whatsapp.com/channel/0029Vb...\``);
      }
      await ctx.msg.react('📢');
      if (typeof ctx.sock.newsletterMetadata !== 'function') {
        return ctx.msg.reply('❌ Channel metadata inspection not supported by current socket.');
      }
      const meta = await ctx.sock.newsletterMetadata('invite', parsed.inviteCode);
      await ctx.msg.reply([
        `*📢 WHATSAPP CHANNEL INFO*`,
        `╭────────────────────┈⊷`,
        `│ • *Name:* ${meta.name || 'N/A'}`,
        `│ • *JID:* \`${meta.id || 'N/A'}\``,
        `│ • *Subscribers:* ${meta.subscribers ?? 'N/A'}`,
        `│ • *Verification:* ${meta.verification || 'None'}`,
        `╰────────────────────┈⊷`,
        `> _Copy the JID above into \`bot.settings.js\` -> \`AUTO_CHANNELS\`!_`
      ].join('\n'));
    }
  },

  {
    name: 'jid',
    aliases: ['id', 'getjid'],
    category: 'tools',
    desc: 'Inspect Chat JID, Sender JID, or Quoted JID',
    async execute(ctx) {
      const lines = [`*🆔 JID INSPECTOR*`, `• *Chat:* \`${ctx.msg.from}\``, `• *You:* \`${ctx.msg.sender}\``];
      if (ctx.msg.quoted?.sender) lines.push(`• *Quoted:* \`${ctx.msg.quoted.sender}\``);
      await ctx.msg.reply(lines.join('\n'));
    }
  },

  {
    name: 'tourl',
    aliases: ['url', 'catbox'],
    category: 'tools',
    desc: 'Upload replied image/video/audio to permanent Catbox.moe URL',
    async execute(ctx) {
      await ctx.msg.react('☁️');
      const media = await (ctx.msg.quoted || ctx.msg).download();
      const ext = (media.mimetype.split('/')[1] || 'bin').split(';')[0];
      const form = new FormData();
      form.append('reqtype', 'fileupload');
      form.append('fileToUpload', media.buffer, { filename: `upload.${ext}` });
      const { data } = await axios.post('https://catbox.moe/user/api.php', form, { headers: form.getHeaders(), timeout: 30000 });
      await ctx.msg.reply(`✅ *Uploaded to Catbox!*\n\n🔗 *URL:* ${String(data).trim()}\n📦 *Size:* ${(media.buffer.length / 1024).toFixed(1)} KB`);
    }
  },

  {
    name: 'calc',
    aliases: ['math'],
    category: 'tools',
    desc: 'Fast safe math calculator',
    usage: '<expression>',
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`Usage: \`${ctx.prefix}calc (25 * 4) + 18\``);
      const expr = ctx.q.replace(/[^0-9+\-*/().%^ ]/g, '').replace(/\^/g, '**');
      if (!expr) return ctx.msg.reply('⚠️ Invalid expression.');
      const result = Function(`"use strict"; return (${expr})`)();
      if (typeof result !== 'number' || !Number.isFinite(result)) return ctx.msg.reply('⚠️ Invalid result.');
      await ctx.msg.reply(`🧮 \`${ctx.q}\` = *${result}*`);
    }
  },

  {
    name: 'short',
    aliases: ['tinyurl'],
    category: 'tools',
    desc: 'Shorten any long URL via TinyURL',
    usage: '<url>',
    async execute(ctx) {
      if (!ctx.q || !/^https?:\/\//i.test(ctx.q)) return ctx.msg.reply(`Usage: \`${ctx.prefix}short https://example.com\``);
      const { data } = await axios.get(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(ctx.q)}`, { timeout: 10000 });
      await ctx.msg.reply(`🔗 *Shortened URL:*\n${data}`);
    }
  }
];
