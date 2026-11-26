const yts = require('yt-search');
const axios = require('axios');
const config = require('../config');
const { sendDualMenu } = require('../core/ui');

function decodeXml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]+>/g, '')
    .trim();
}

module.exports = [
  {
    name: 'yts',
    aliases: ['ytsearch', 'searchyt'],
    category: 'search',
    desc: 'Search YouTube (Top 5) & tap Button or reply 1-5 to download',
    usage: '<query>',
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`🔍 Usage: \`${ctx.prefix}yts Sinhala rap\``);
      await ctx.msg.react('🔍');
      const res = await yts(ctx.q);
      const videos = (res?.videos || []).slice(0, 5);
      if (!videos.length) return ctx.msg.reply('❌ No YouTube videos found.');

      const headerText = [
        `*🔍 YOUTUBE SEARCH: ${ctx.q}*`,
        `> _Select a video below (Button OR Number 1-${videos.length}) to open download options!_`
      ].join('\n');

      await sendDualMenu(ctx, {
        headerText,
        image: videos[0].thumbnail || config.MENU_IMAGE,
        listTitle: 'YouTube Search Results',
        buttonTitle: '🎬 Pick a Video',
        items: videos.map((v, i) => ({
          num: String(i + 1),
          icon: '🎬',
          title: v.title.slice(0, 48),
          badge: v.timestamp,
          desc: `${v.author?.name || 'Channel'} • ${(v.views || 0).toLocaleString()} views`,
          id: `${ctx.prefix}song ${v.url}`
        }))
      });
    }
  },

  {
    name: 'wiki',
    aliases: ['wikipedia'],
    category: 'search',
    desc: 'Instant Wikipedia summary (English or Sinhala with si:)',
    usage: '<topic> or si:<topic>',
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`📚 Usage: \`${ctx.prefix}wiki Sri Lanka\` or \`${ctx.prefix}wiki si:ශ්‍රී ලංකාව\``);
      await ctx.msg.react('📚');
      const isSi = ctx.q.toLowerCase().startsWith('si:');
      const lang = isSi ? 'si' : 'en';
      const topic = isSi ? ctx.q.slice(3).trim() : ctx.q.trim();

      const { data } = await axios.get(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic)}`, { timeout: 15000 });
      if (!data?.extract) return ctx.msg.reply('❌ No Wikipedia article found.');

      const text = `*📚 WIKIPEDIA — ${data.title}*\n\n${data.extract}\n\n🔗 ${data.content_urls?.desktop?.page || ''}`;
      if (data.thumbnail?.source) {
        await ctx.sock.sendMessage(ctx.msg.from, { image: { url: data.thumbnail.source }, caption: text }, { quoted: ctx.msg.raw });
      } else {
        await ctx.msg.reply(text);
      }
    }
  },

  {
    name: 'weather',
    aliases: ['wt', 'climate'],
    category: 'search',
    desc: 'Live city weather forecast',
    usage: '<city>',
    async execute(ctx) {
      const city = ctx.q || 'Colombo';
      await ctx.msg.react('🌤️');
      const { data } = await axios.get(`https://wttr.in/${encodeURIComponent(city)}?format=j1`, { timeout: 15000 });
      const cur = data?.current_condition?.[0];
      const area = data?.nearest_area?.[0];
      if (!cur) return ctx.msg.reply('❌ Weather data not available for that location.');

      const place = `${area?.areaName?.[0]?.value || city}, ${area?.country?.[0]?.value || ''}`;
      await ctx.msg.reply([
        `*🌤️ LIVE WEATHER — ${place}*`,
        `╭────────────────────┈⊷`,
        `│ • *Condition:* ${cur.weatherDesc?.[0]?.value || 'N/A'}`,
        `│ • *Temp:* ${cur.temp_C}°C _(Feels ${cur.FeelsLikeC}°C)_`,
        `│ • *Humidity:* ${cur.humidity}%`,
        `│ • *Wind:* ${cur.windspeedKmph} km/h (${cur.winddir16Point})`,
        `│ • *UV Index:* ${cur.uvIndex}`,
        `╰────────────────────┈⊷`
      ].join('\n'));
    }
  },

  {
    name: 'github',
    aliases: ['gh', 'gitstalk'],
    category: 'search',
    desc: 'Inspect any GitHub user profile & stats',
    usage: '<username>',
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`🐙 Usage: \`${ctx.prefix}github Akarshana0\``);
      await ctx.msg.react('🐙');
      const { data } = await axios.get(`https://api.github.com/users/${encodeURIComponent(ctx.q.trim())}`, { timeout: 15000 });
      const caption = [
        `*🐙 GITHUB PROFILE*`,
        `╭────────────────────┈⊷`,
        `│ • *Name:* ${data.name || data.login}`,
        `│ • *Username:* @${data.login}`,
        `│ • *Bio:* ${data.bio || 'No bio'}`,
        `│ • *Public Repos:* ${data.public_repos}`,
        `│ • *Followers:* ${data.followers} | *Following:* ${data.following}`,
        `│ • *Location:* ${data.location || 'N/A'}`,
        `│ • *URL:* ${data.html_url}`,
        `╰────────────────────┈⊷`
      ].join('\n');
      await ctx.sock.sendMessage(ctx.msg.from, { image: { url: data.avatar_url }, caption }, { quoted: ctx.msg.raw });
    }
  },

  {
    name: 'npm',
    aliases: ['npmpkg'],
    category: 'search',
    desc: 'Look up any NPM package version & details',
    usage: '<package>',
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`📦 Usage: \`${ctx.prefix}npm express\``);
      const { data } = await axios.get(`https://registry.npmjs.org/${encodeURIComponent(ctx.q.trim())}`, { timeout: 15000 });
      const latest = data?.['dist-tags']?.latest || 'N/A';
      const info = data?.versions?.[latest] || {};
      await ctx.msg.reply([
        `*📦 NPM PACKAGE: ${data.name}*`,
        `• *Latest:* \`v${latest}\``,
        `• *License:* ${info.license || 'N/A'}`,
        `• *Description:* ${data.description || 'No description'}`,
        `• *Install:* \`npm i ${data.name}\``,
        `• *Link:* https://www.npmjs.com/package/${data.name}`
      ].join('\n'));
    }
  },

  {
    name: 'lyrics',
    aliases: ['lyric'],
    category: 'search',
    desc: 'Find song lyrics instantly',
    usage: '<artist - song> or <song name>',
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`🎤 Usage: \`${ctx.prefix}lyrics Alan Walker Faded\``);
      await ctx.msg.react('🎤');
      let title = ctx.q;
      let lyricsText = '';

      try {
        const { data } = await axios.get(`https://lrclib.net/api/search?q=${encodeURIComponent(ctx.q)}`, { timeout: 15000 });
        const hit = Array.isArray(data) ? data.find((d) => d.plainLyrics) : null;
        if (hit) {
          title = `${hit.artistName} — ${hit.trackName}`;
          lyricsText = hit.plainLyrics;
        }
      } catch {}

      if (!lyricsText) return ctx.msg.reply('❌ Lyrics not found for that song.');
      await ctx.msg.reply(`*🎤 LYRICS: ${title}*\n\n${lyricsText.slice(0, 3800)}\n\n${config.BOT_FOOTER}`);
    }
  },

  {
    name: 'news',
    aliases: ['slnews', 'adaderana'],
    category: 'search',
    desc: 'Latest Sri Lanka & World breaking news headlines',
    async execute(ctx) {
      await ctx.msg.react('📰');
      const feeds = [
        { name: 'Ada Derana (Sri Lanka)', url: 'https://www.adaderana.lk/rss.php' },
        { name: 'BBC World News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' }
      ];

      let items = [];
      let sourceName = '';
      for (const f of feeds) {
        try {
          const { data } = await axios.get(f.url, { timeout: 12000 });
          const matches = [...String(data).matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, 6);
          if (matches.length) {
            sourceName = f.name;
            items = matches.map((m) => {
              const block = m[1];
              const title = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
              const link = decodeXml((block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1]);
              return { title, link };
            }).filter((x) => x.title);
            break;
          }
        } catch {}
      }

      if (!items.length) return ctx.msg.reply('❌ News feed is temporarily unreachable.');
      const formatted = items.map((it, i) => `*${i + 1}.* ${it.title}\n   🔗 ${it.link}`).join('\n\n');
      await ctx.msg.reply(`*📰 LATEST HEADLINES — ${sourceName}*\n\n${formatted}\n\n${config.BOT_FOOTER}`);
    }
  }
];
