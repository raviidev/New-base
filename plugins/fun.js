const axios = require('axios');

const FONT_MAPS = [
  { name: 'Small Caps', map: 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ' },
  { name: 'Bold Sans', lower: '𝗮𝗯𝗰𝗱𝗲𝗳𝗴𝗵𝗶𝗷𝗸𝗹𝗺𝗻𝗼𝗽𝗾𝗿𝘀𝘁𝘂𝘃𝘄𝘅𝘆𝘇', upper: '𝗔𝗕𝗖𝗗𝗘𝗙𝗚𝗛𝗜𝗝𝗞𝗟𝗠𝗡𝗢𝗣𝗤𝗥𝗦𝗧𝗨𝗩𝗪𝗫𝗬𝗭' },
  { name: 'Bold Serif', lower: '𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳', upper: '𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙' },
  { name: 'Italic Bold', lower: '𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯', upper: '𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕' },
  { name: 'Monospace', lower: '𝚊𝚋𝚌𝚍𝚎𝚏𝚐𝚑𝚒𝚓𝚔𝚕𝚖𝚗𝚘𝚙𝚚𝚛𝚜𝚝𝚞𝚟𝚠𝚡𝚢𝚣', upper: '𝙰𝙱𝙲𝙳𝙴𝙵𝙶𝙷𝙸𝙹𝙺𝙻𝙼𝙽𝙾𝙿𝚀𝚁𝚂𝚃𝚄𝚅𝚆𝚇𝚈𝚉' },
  { name: 'Double Struck', lower: '𝕒𝕓𝕔𝕕𝕖𝕗𝕘𝕙𝕚𝕛𝕜𝕝𝕞𝕟𝕠𝕡𝕢𝕣𝕤𝕥𝕦𝕧𝕨𝕩𝕪𝕫', upper: '𝔸𝔹ℂ𝔻𝔼𝔽𝔾ℍ𝕀𝕁𝕂𝕃𝕄ℕ𝕆ℙℚℝ𝕊𝕋𝕌𝕍𝕎𝕏𝕐ℤ' },
  { name: 'Gothic Bold', lower: '𝖆𝖇𝖈𝖉𝖊𝖋𝖌𝖍𝖎𝖏𝖐𝖑𝖒𝖓𝖔𝖕𝖖𝖗𝖘𝖙𝖚𝖛𝖜𝖝𝖞𝖟', upper: '𝕬𝕭𝕮𝕯𝕰𝕱𝕲𝕳𝕴𝕵𝕶𝕷𝕸𝕹𝕺𝕻𝕼𝕽𝕾𝕿𝖀𝖁𝖂𝖃𝖄𝖅' },
  { name: 'Bubble', lower: 'ⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ', upper: 'ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏ' },
  { name: 'Square', lower: '🄰🄱🄲🄳🄴🄵🄶🄷🄸🄹🄺🄻🄼🄽🄾🄿🅀🅁🅂🅃🅄🅅🅆🅇🅈🅉', upper: '🄰🄱🄲🄳🄴🄵🄶🄷🄸🄹🄺🄻🄼🄽🄾🄿🅀🅁🅂🅃🅄🅅🅆🅇🅈🅉' }
];

function stylize(text, style) {
  const lo = style.lower ? [...style.lower] : [...style.map];
  const up = style.upper ? [...style.upper] : [...style.map];
  return [...text].map((ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 97 && code <= 122) return lo[code - 97] || ch;
    if (code >= 65 && code <= 90) return up[code - 65] || ch;
    return ch;
  }).join('');
}

const TRUTHS = [
  'What is the most embarrassing thing in your phone gallery right now?',
  'Who was the last person you stalked on WhatsApp or Instagram?',
  'What is a secret talent nobody in this chat knows about?',
  'Have you ever pretended your battery died just to avoid someone?',
  'What is the biggest lie you told this month?',
  'Who in this group would survive a zombie apocalypse first?'
];

const DARES = [
  'Send a voice note singing the chorus of your favorite song for 10 seconds!',
  'Change your WhatsApp About/Bio to "DARK ALONE Fan #1 ⚡" for 1 hour.',
  'Send the 5th photo in your gallery with zero context.',
  'Type your next 3 messages in this chat backwards.',
  'Tag someone in this group and give them a genuine compliment.'
];

const BALL8 = [
  'Yes — 100% definitely! ✅', 'Without a doubt! 🔥', 'Signs point to YES ✨',
  'Ask again later... ⏳', 'Cannot predict now 🌫️', 'Concentrate and ask again 🔮',
  'Don’t count on it ❌', 'My sources say NO 🚫', 'Very doubtful 👀'
];

module.exports = [
  {
    name: 'fancy',
    aliases: ['font', 'styletext'],
    category: 'fun',
    desc: 'Convert text into 9 stylish Unicode fonts instantly',
    usage: '<text>',
    async execute(ctx) {
      const text = ctx.q || 'DARK ALONE';
      const lines = FONT_MAPS.map((f, i) => `*${i + 1}. ${f.name}:*\n${stylize(text, f)}`);
      await ctx.msg.reply(`*✨ FANCY FONT GENERATOR*\n\n${lines.join('\n\n')}`);
    }
  },

  {
    name: 'quote',
    aliases: ['motivation', 'quotes'],
    category: 'fun',
    desc: 'Get an inspiring quote',
    async execute(ctx) {
      try {
        const { data } = await axios.get('https://zenquotes.io/api/random', { timeout: 10000 });
        const item = Array.isArray(data) ? data[0] : null;
        if (item?.q) return ctx.msg.reply(`💬 *"${item.q}"*\n\n— _${item.a || 'Unknown'}_`);
      } catch {}
      await ctx.msg.reply('💬 *"Discipline beats motivation every single day."*\n\n— _Mindset_');
    }
  },

  {
    name: 'joke',
    aliases: ['funny'],
    category: 'fun',
    desc: 'Get a random joke',
    async execute(ctx) {
      const { data } = await axios.get('https://official-joke-api.appspot.com/random_joke', { timeout: 10000 });
      await ctx.msg.reply(`😂 *${data.setup}*\n\n👉 _${data.punchline}_`);
    }
  },

  {
    name: 'fact',
    aliases: ['facts'],
    category: 'fun',
    desc: 'Get a random interesting fact',
    async execute(ctx) {
      const { data } = await axios.get('https://uselessfacts.jsph.pl/api/v2/facts/random', { timeout: 10000 });
      await ctx.msg.reply(`🧠 *DID YOU KNOW?*\n\n${data.text}`);
    }
  },

  {
    name: 'truth',
    aliases: [],
    category: 'fun',
    desc: 'Get a random Truth question',
    async execute(ctx) {
      const pick = TRUTHS[Math.floor(Math.random() * TRUTHS.length)];
      await ctx.msg.reply(`🎯 *TRUTH:*\n\n${pick}`);
    }
  },

  {
    name: 'dare',
    aliases: [],
    category: 'fun',
    desc: 'Get a random Dare challenge',
    async execute(ctx) {
      const pick = DARES[Math.floor(Math.random() * DARES.length)];
      await ctx.msg.reply(`🔥 *DARE:*\n\n${pick}`);
    }
  },

  {
    name: '8ball',
    aliases: ['magic8'],
    category: 'fun',
    desc: 'Ask the Magic 8-Ball a yes/no question',
    usage: '<question>',
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`🔮 Usage: \`${ctx.prefix}8ball Will I become a millionaire?\``);
      const ans = BALL8[Math.floor(Math.random() * BALL8.length)];
      await ctx.msg.reply(`🔮 *Q:* ${ctx.q}\n*A:* ${ans}`);
    }
  },

  {
    name: 'coin',
    aliases: ['flip', 'coinflip'],
    category: 'fun',
    desc: 'Flip a coin (Heads or Tails)',
    async execute(ctx) {
      const res = Math.random() < 0.5 ? '🪙 *HEADS!*' : '🪙 *TAILS!*';
      await ctx.msg.reply(res);
    }
  },

  {
    name: 'ship',
    aliases: ['love', 'match'],
    category: 'fun',
    desc: 'Fun compatibility meter between two tagged people',
    usage: '@user1 @user2',
    groupOnly: true,
    async execute(ctx) {
      const mentions = ctx.msg.mentionedJid || [];
      const p1 = mentions[0] || ctx.msg.sender;
      const p2 = mentions[1] || ctx.msg.quoted?.sender;
      if (!p2) return ctx.msg.reply(`💘 Tag two people or reply to someone with \`${ctx.prefix}ship\``);
      const pct = Math.floor(Math.random() * 101);
      const filled = Math.round(pct / 10);
      const bar = '❤️'.repeat(Math.min(5, Math.ceil(filled / 2))) + '🖤'.repeat(Math.max(0, 5 - Math.ceil(filled / 2)));
      await ctx.sock.sendMessage(ctx.msg.from, {
        text: `💘 *COMPATIBILITY METER*\n\n@${p1.split('@')[0]} 💞 @${p2.split('@')[0]}\n\n*Score:* \`${pct}%\` ${bar}`,
        mentions: [p1, p2]
      }, { quoted: ctx.msg.raw });
    }
  }
];
