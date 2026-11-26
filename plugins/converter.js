const axios = require('axios');
const config = require('../config');

module.exports = [
  {
    name: 'tts',
    aliases: ['say', 'voice'],
    category: 'converter',
    desc: 'Convert text to WhatsApp Voice Note (supports Sinhala si & English en)',
    usage: '[si|en] <text>',
    async execute(ctx) {
      let lang = 'en';
      let text = '';

      if (ctx.args.length >= 1 && /^[a-z]{2}$/i.test(ctx.args[0]) && (ctx.args.length > 1 || ctx.msg.quoted?.body)) {
        lang = ctx.args[0].toLowerCase();
        text = ctx.args.slice(1).join(' ') || ctx.msg.quoted?.body || '';
      } else {
        text = ctx.q || ctx.msg.quoted?.body || '';
        // Auto-detect Sinhala Unicode characters!
        if (/[\u0D80-\u0DFF]/.test(text)) lang = 'si';
      }

      if (!text) {
        return ctx.msg.reply(`🗣️ Usage:\n• \`${ctx.prefix}tts si ආයුබෝවන් මචං\`\n• \`${ctx.prefix}tts en Welcome to Dark Alone\``);
      }

      await ctx.msg.react('🗣️');
      const trimmed = text.slice(0, 200);
      const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(trimmed)}&tl=${encodeURIComponent(lang)}&client=tw-ob`;
      const { data } = await axios.get(ttsUrl, {
        responseType: 'arraybuffer',
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 20000
      });

      await ctx.sock.sendMessage(ctx.msg.from, {
        audio: Buffer.from(data),
        mimetype: 'audio/mpeg',
        ptt: true
      }, { quoted: ctx.msg.raw });
    }
  },

  {
    name: 'qr',
    aliases: ['qrcode'],
    category: 'converter',
    desc: 'Generate an instant HD QR code image for any link or text',
    usage: '<text or url>',
    async execute(ctx) {
      const content = ctx.q || ctx.msg.quoted?.body;
      if (!content) return ctx.msg.reply(`📱 Usage: \`${ctx.prefix}qr https://github.com/Akarshana0\``);
      await ctx.msg.react('📱');
      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=512x512&margin=12&data=${encodeURIComponent(content)}`;
      await ctx.sock.sendMessage(ctx.msg.from, {
        image: { url: qrUrl },
        caption: `📱 *QR CODE GENERATED*\n• *Data:* ${content.slice(0, 120)}\n\n${config.BOT_FOOTER}`
      }, { quoted: ctx.msg.raw });
    }
  },

  {
    name: 'ss',
    aliases: ['screenshot', 'ssweb'],
    category: 'converter',
    desc: 'Capture a live screenshot of any website URL',
    usage: '<https://url>',
    async execute(ctx) {
      let url = (ctx.args[0] || '').trim();
      if (!url) return ctx.msg.reply(`📸 Usage: \`${ctx.prefix}ss https://github.com\``);
      if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
      await ctx.msg.react('📸');
      const ssUrl = `https://image.thum.io/get/width/1280/crop/800/noanimate/${url}`;
      const { data } = await axios.get(ssUrl, { responseType: 'arraybuffer', timeout: 30000 });
      await ctx.sock.sendMessage(ctx.msg.from, {
        image: Buffer.from(data),
        caption: `📸 *WEB SCREENSHOT*\n🔗 ${url}\n\n${config.BOT_FOOTER}`
      }, { quoted: ctx.msg.raw });
    }
  },

  {
    name: 'base64',
    aliases: ['b64'],
    category: 'converter',
    desc: 'Encode or decode Base64 text',
    usage: '<enc|dec> <text>',
    async execute(ctx) {
      const mode = (ctx.args[0] || '').toLowerCase();
      const text = ctx.args.slice(1).join(' ') || ctx.msg.quoted?.body;
      if (!['enc', 'dec'].includes(mode) || !text) {
        return ctx.msg.reply(`Usage: \`${ctx.prefix}base64 enc Hello\` or \`${ctx.prefix}base64 dec SGVsbG8=\``);
      }
      const out = mode === 'enc'
        ? Buffer.from(text, 'utf8').toString('base64')
        : Buffer.from(text, 'base64').toString('utf8');
      await ctx.msg.reply(`🔐 *BASE64 (${mode.toUpperCase()})*\n\n\`\`\`${out}\`\`\``);
    }
  },

  {
    name: 'binary',
    aliases: ['bin'],
    category: 'converter',
    desc: 'Encode or decode Binary (0101)',
    usage: '<enc|dec> <text>',
    async execute(ctx) {
      const mode = (ctx.args[0] || '').toLowerCase();
      const text = ctx.args.slice(1).join(' ') || ctx.msg.quoted?.body;
      if (!['enc', 'dec'].includes(mode) || !text) {
        return ctx.msg.reply(`Usage: \`${ctx.prefix}binary enc Hi\` or \`${ctx.prefix}binary dec 01001000 01101001\``);
      }
      const out = mode === 'enc'
        ? [...text].map((ch) => ch.charCodeAt(0).toString(2).padStart(8, '0')).join(' ')
        : text.trim().split(/\s+/).map((b) => String.fromCharCode(parseInt(b, 2))).join('');
      await ctx.msg.reply(`💻 *BINARY (${mode.toUpperCase()})*\n\n\`\`\`${out}\`\`\``);
    }
  }
];
