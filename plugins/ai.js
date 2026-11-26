const axios = require('axios');
const config = require('../config');

async function askFreeAI(prompt) {
  const endpoints = [
    async () => {
      const { data } = await axios.get(`https://text.pollinations.ai/${encodeURIComponent(prompt)}`, { timeout: 25000 });
      return typeof data === 'string' && data.trim() ? data.trim() : null;
    },
    async () => {
      const { data } = await axios.get(`https://api.siputzx.my.id/api/ai/gpt3?prompt=You%20are%20a%20helpful%20assistant&content=${encodeURIComponent(prompt)}`, { timeout: 25000 });
      return data?.data || data?.result || null;
    },
    async () => {
      const { data } = await axios.get(`https://api.davidcyriltech.my.id/ai/gpt4?text=${encodeURIComponent(prompt)}`, { timeout: 25000 });
      return data?.message || data?.result || null;
    }
  ];

  for (const fn of endpoints) {
    try {
      const out = await fn();
      if (out && String(out).trim().length > 0) return String(out).trim();
    } catch {}
  }
  throw new Error('AI servers are currently busy. Try again in a moment.');
}

module.exports = [
  {
    name: 'ai',
    aliases: ['gpt', 'ask', 'chatgpt'],
    category: 'ai',
    desc: 'Ask AI anything (English / Sinhala supported)',
    usage: '<question>',
    cooldownMs: 2500,
    async execute(ctx) {
      const prompt = ctx.q || ctx.msg.quoted?.body;
      if (!prompt) return ctx.msg.reply(`🤖 Usage: \`${ctx.prefix}ai Explain quantum physics in simple Sinhala\``);
      await ctx.msg.react('🤖');
      const answer = await askFreeAI(prompt);
      await ctx.msg.reply(`🤖 *AI RESPONSE*\n\n${answer}\n\n${config.BOT_FOOTER}`);
      await ctx.msg.react('✅');
    }
  },

  {
    name: 'imagine',
    aliases: ['aiimg', 'dalle', 'genimg'],
    category: 'ai',
    desc: 'Generate high-quality AI artwork from a text prompt',
    usage: '<image prompt>',
    cooldownMs: 4000,
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`🎨 Usage: \`${ctx.prefix}imagine cyberpunk neon city in Sri Lanka, 4k\``);
      await ctx.msg.react('🎨');
      const seed = Math.floor(Math.random() * 999999);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(ctx.q)}?width=1024&height=1024&seed=${seed}&nologo=true`;
      const { data } = await axios.get(url, { responseType: 'arraybuffer', timeout: 45000 });
      await ctx.sock.sendMessage(ctx.msg.from, {
        image: Buffer.from(data),
        caption: `🎨 *AI IMAGINE*\n• *Prompt:* ${ctx.q}\n\n${config.BOT_FOOTER}`
      }, { quoted: ctx.msg.raw });
      await ctx.msg.react('✅');
    }
  },

  {
    name: 'tr',
    aliases: ['translate', 'trt'],
    category: 'ai',
    desc: 'Translate text to Sinhala (si), English (en), or any language',
    usage: '<lang_code> <text or reply>',
    async execute(ctx) {
      let targetLang = 'si';
      let text = '';

      if (ctx.args.length >= 1 && /^[a-z]{2}(-[a-z]{2})?$/i.test(ctx.args[0])) {
        targetLang = ctx.args[0].toLowerCase();
        text = ctx.args.slice(1).join(' ') || ctx.msg.quoted?.body || '';
      } else {
        text = ctx.q || ctx.msg.quoted?.body || '';
      }

      if (!text) {
        return ctx.msg.reply(`🌐 Usage:\n• \`${ctx.prefix}tr si Good morning friend\`\n• \`${ctx.prefix}tr en සුභ උදෑසනක්\`\n• Or reply to a message with \`${ctx.prefix}tr si\``);
      }

      await ctx.msg.react('🌐');
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
      const { data } = await axios.get(url, { timeout: 15000 });
      const translated = Array.isArray(data?.[0]) ? data[0].map((seg) => seg[0]).join('') : '';
      const detected = data?.[2] || 'auto';
      if (!translated) return ctx.msg.reply('❌ Translation failed.');

      await ctx.msg.reply(`🌐 *TRANSLATOR (${detected.toUpperCase()} ➔ ${targetLang.toUpperCase()})*\n\n${translated}`);
    }
  }
];
