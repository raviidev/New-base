const yts = require('yt-search');
const axios = require('axios');
const config = require('../config');
const { sendDualMenu } = require('../core/ui');

async function resolveYoutubeStream(url, format = 'mp3') {
  const endpoints = format === 'mp3'
    ? [
        async () => (await axios.get(`https://api.davidcyriltech.my.id/download/ytmp3?url=${encodeURIComponent(url)}`, { timeout: 25000 })).data?.result?.download_url,
        async () => (await axios.get(`https://api.siputzx.my.id/api/d/ytmp3?url=${encodeURIComponent(url)}`, { timeout: 25000 })).data?.data?.dl
      ]
    : [
        async () => (await axios.get(`https://api.davidcyriltech.my.id/download/ytmp4?url=${encodeURIComponent(url)}`, { timeout: 25000 })).data?.result?.download_url,
        async () => (await axios.get(`https://api.siputzx.my.id/api/d/ytmp4?url=${encodeURIComponent(url)}`, { timeout: 25000 })).data?.data?.dl
      ];

  for (const fn of endpoints) {
    try {
      const dl = await fn();
      if (dl && /^https?:\/\//i.test(dl)) return dl;
    } catch {}
  }
  throw new Error('Download servers are temporarily busy. Try again shortly.');
}

async function deliverYoutube(ctx, video, mode) {
  await ctx.msg.react('⏳');
  const dlUrl = await resolveYoutubeStream(video.url, mode === 'video' ? 'mp4' : 'mp3');

  if (mode === 'video') {
    await ctx.sock.sendMessage(ctx.msg.from, {
      video: { url: dlUrl },
      mimetype: 'video/mp4',
      caption: `🎬 *${video.title}*\n⏱️ ${video.timestamp}\n\n${config.BOT_FOOTER}`
    }, { quoted: ctx.msg.raw });
  } else if (mode === 'doc') {
    await ctx.sock.sendMessage(ctx.msg.from, {
      document: { url: dlUrl },
      mimetype: 'audio/mpeg',
      fileName: `${video.title.replace(/[^\w\s-]/g, '').slice(0, 50)}.mp3`,
      caption: `📄 *${video.title}*`
    }, { quoted: ctx.msg.raw });
  } else {
    await ctx.sock.sendMessage(ctx.msg.from, {
      audio: { url: dlUrl },
      mimetype: 'audio/mpeg',
      ptt: false
    }, { quoted: ctx.msg.raw });
  }
  await ctx.msg.react('✅');
}

async function deliverApk(ctx, app) {
  await ctx.msg.react('⏳');
  const dlUrl = app?.file?.path || app?.file?.path_alt;
  if (!dlUrl) return ctx.msg.reply('❌ Direct APK download link unavailable for this app.');

  const sizeMB = app.size ? `${(app.size / 1024 / 1024).toFixed(1)} MB` : 'Unknown';
  await ctx.msg.reply(`📦 *Sending APK:* ${app.name} (${sizeMB})...`);

  await ctx.sock.sendMessage(ctx.msg.from, {
    document: { url: dlUrl },
    mimetype: 'application/vnd.android.package-archive',
    fileName: `${app.name.replace(/[^\w\s.-]/g, '').slice(0, 45)}.apk`,
    caption: `🤖 *${app.name}*\n• *Version:* ${app.file?.vername || 'Latest'}\n• *Size:* ${sizeMB}\n• *Package:* \`${app.package}\`\n\n${config.BOT_FOOTER}`
  }, { quoted: ctx.msg.raw });
  await ctx.msg.react('✅');
}

module.exports = [
  {
    name: 'song',
    aliases: ['play', 'yt', 'music', 'video'],
    category: 'download',
    desc: 'YouTube downloader with Interactive Buttons + Number Reply (1/2/3)',
    usage: '<song name or YouTube URL>',
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`🎵 Usage: \`${ctx.prefix}song Alan Walker Faded\``);
      await ctx.msg.react('🔍');
      const search = await yts(ctx.q);
      const video = search?.videos?.[0];
      if (!video) return ctx.msg.reply('❌ No YouTube results found.');

      const headerText = [
        `*🎵 YOUTUBE SMART DOWNLOADER*`,
        `╭──────────────────────┈⊷`,
        `│ • *Title:* ${video.title}`,
        `│ • *Channel:* ${video.author?.name || 'Unknown'}`,
        `│ • *Duration:* ${video.timestamp}`,
        `│ • *Views:* ${video.views?.toLocaleString() || 'N/A'}`,
        `╰──────────────────────┈⊷`,
        `> _Tap a button OR reply *1*, *2*, or *3* to download!_`
      ].join('\n');

      const { prefix } = ctx;
      await sendDualMenu(ctx, {
        headerText,
        image: video.thumbnail || config.MENU_IMAGE,
        listTitle: 'Choose Format',
        buttonTitle: '📥 Select Format',
        items: [
          { num: '1', icon: '🎧', title: 'Audio (MP3)', desc: 'Playable WhatsApp music', id: `${prefix}ytdl audio ${video.url}`, handler: (r) => deliverYoutube(r, video, 'audio') },
          { num: '2', icon: '🎬', title: 'Video (MP4)', desc: 'Standard HD video clip', id: `${prefix}ytdl video ${video.url}`, handler: (r) => deliverYoutube(r, video, 'video') },
          { num: '3', icon: '📄', title: 'Audio Document', desc: 'Send MP3 as file', id: `${prefix}ytdl doc ${video.url}`, handler: (r) => deliverYoutube(r, video, 'doc') }
        ],
        quickButtons: [
          { text: '🎧 Audio MP3', id: `${prefix}ytdl audio ${video.url}` },
          { text: '🎬 Video MP4', id: `${prefix}ytdl video ${video.url}` },
          { text: '📄 Document', id: `${prefix}ytdl doc ${video.url}` }
        ],
        urlButtons: [{ text: '▶️ Watch on YouTube', url: video.url }]
      });
    }
  },

  {
    name: 'ytdl',
    aliases: [],
    category: 'download',
    desc: 'Internal button handler for YouTube downloads',
    usage: '<audio|video|doc> <url>',
    async execute(ctx) {
      const mode = (ctx.args[0] || 'audio').toLowerCase();
      const url = ctx.args[1];
      if (!url) return ctx.msg.reply('Missing YouTube URL.');
      const video = (await yts(url))?.videos?.[0] || { title: 'YouTube Media', timestamp: '-', url };
      await deliverYoutube(ctx, video, mode);
    }
  },

  {
    name: 'tiktok',
    aliases: ['tt', 'ttdl'],
    category: 'download',
    desc: 'Download watermark-free TikTok video',
    usage: '<tiktok url>',
    async execute(ctx) {
      if (!ctx.q || !ctx.q.includes('tiktok.com')) return ctx.msg.reply(`Usage: \`${ctx.prefix}tiktok https://vt.tiktok.com/...\``);
      await ctx.msg.react('⏳');
      const { data } = await axios.get(`https://www.tikwm.com/api/?url=${encodeURIComponent(ctx.q)}`, { timeout: 20000 });
      const playUrl = data?.data?.play;
      if (!playUrl) return ctx.msg.reply('❌ Could not fetch TikTok video.');
      await ctx.sock.sendMessage(ctx.msg.from, {
        video: { url: playUrl },
        caption: `🎵 *TikTok Download*\n${data.data.title || ''}\n\n${config.BOT_FOOTER}`
      }, { quoted: ctx.msg.raw });
      await ctx.msg.react('✅');
    }
  },

  {
    name: 'fb',
    aliases: ['facebook', 'fbdl'],
    category: 'download',
    desc: 'Download Facebook Reel / Video',
    usage: '<facebook url>',
    async execute(ctx) {
      if (!ctx.q || !/(facebook\.com|fb\.watch)/i.test(ctx.q)) {
        return ctx.msg.reply(`📘 Usage: \`${ctx.prefix}fb https://www.facebook.com/...\``);
      }
      await ctx.msg.react('⏳');
      let videoUrl = null;
      const apis = [
        async () => {
          const { data } = await axios.get(`https://api.davidcyriltech.my.id/facebook?url=${encodeURIComponent(ctx.q)}`, { timeout: 25000 });
          return data?.result?.downloads?.hd?.url || data?.result?.downloads?.sd?.url || data?.result?.hd || data?.result?.sd;
        },
        async () => {
          const { data } = await axios.get(`https://api.siputzx.my.id/api/d/facebook?url=${encodeURIComponent(ctx.q)}`, { timeout: 25000 });
          return data?.data?.[0]?.url || data?.data?.hd || data?.data?.sd;
        }
      ];
      for (const fn of apis) {
        try { const u = await fn(); if (u) { videoUrl = u; break; } } catch {}
      }
      if (!videoUrl) return ctx.msg.reply('❌ Could not fetch Facebook video (ensure the video is public).');
      await ctx.sock.sendMessage(ctx.msg.from, {
        video: { url: videoUrl },
        caption: `📘 *Facebook Video Downloaded*\n\n${config.BOT_FOOTER}`
      }, { quoted: ctx.msg.raw });
      await ctx.msg.react('✅');
    }
  },

  {
    name: 'ig',
    aliases: ['instagram', 'igdl'],
    category: 'download',
    desc: 'Download Instagram Reel / Post video',
    usage: '<instagram url>',
    async execute(ctx) {
      if (!ctx.q || !ctx.q.includes('instagram.com')) {
        return ctx.msg.reply(`📸 Usage: \`${ctx.prefix}ig https://www.instagram.com/reel/...\``);
      }
      await ctx.msg.react('⏳');
      let mediaUrl = null;
      const apis = [
        async () => {
          const { data } = await axios.get(`https://api.davidcyriltech.my.id/instagram?url=${encodeURIComponent(ctx.q)}`, { timeout: 25000 });
          return data?.downloadUrl || data?.result?.[0]?.url;
        },
        async () => {
          const { data } = await axios.get(`https://api.siputzx.my.id/api/d/igdl?url=${encodeURIComponent(ctx.q)}`, { timeout: 25000 });
          return data?.data?.[0]?.url;
        }
      ];
      for (const fn of apis) {
        try { const u = await fn(); if (u) { mediaUrl = u; break; } } catch {}
      }
      if (!mediaUrl) return ctx.msg.reply('❌ Could not fetch Instagram media.');
      await ctx.sock.sendMessage(ctx.msg.from, {
        video: { url: mediaUrl },
        caption: `📸 *Instagram Download*\n\n${config.BOT_FOOTER}`
      }, { quoted: ctx.msg.raw });
      await ctx.msg.react('✅');
    }
  },

  {
    name: 'apk',
    aliases: ['app', 'apkdl'],
    category: 'download',
    desc: 'Search & download Android APKs via Dual Button + Number Reply (1-5)',
    usage: '<app name>',
    async execute(ctx) {
      if (!ctx.q) return ctx.msg.reply(`🤖 Usage: \`${ctx.prefix}apk WhatsApp\``);
      await ctx.msg.react('🔍');
      const { data } = await axios.get(`https://ws75.aptoide.com/api/7/apps/search/query=${encodeURIComponent(ctx.q)}/limit=5`, { timeout: 20000 });
      const apps = data?.datalist?.list || [];
      if (!apps.length) return ctx.msg.reply('❌ No Android APKs found.');

      if (apps.length === 1) return deliverApk(ctx, apps[0]);

      const headerText = [
        `*🤖 ANDROID APK SEARCH: ${ctx.q}*`,
        `> _Tap a button OR reply *1-${apps.length}* to download the APK!_`
      ].join('\n');

      await sendDualMenu(ctx, {
        headerText,
        image: apps[0].icon || config.MENU_IMAGE,
        listTitle: 'Select Android APK',
        buttonTitle: '📦 Pick APK',
        items: apps.map((a, i) => ({
          num: String(i + 1),
          icon: '📦',
          title: a.name.slice(0, 42),
          badge: a.size ? `${(a.size / 1024 / 1024).toFixed(1)}MB` : 'APK',
          desc: `v${a.file?.vername || '?'} • ${a.package}`,
          id: `${ctx.prefix}apkget ${a.package}`,
          handler: (rCtx) => deliverApk(rCtx, a)
        }))
      });
    }
  },

  {
    name: 'apkget',
    aliases: [],
    category: 'download',
    desc: 'Internal APK button callback by package name',
    async execute(ctx) {
      if (!ctx.q) return;
      const { data } = await axios.get(`https://ws75.aptoide.com/api/7/apps/search/query=${encodeURIComponent(ctx.q)}/limit=1`, { timeout: 20000 });
      const app = data?.datalist?.list?.[0];
      if (!app) return ctx.msg.reply('❌ APK not found.');
      await deliverApk(ctx, app);
    }
  }
];
