const {
  generateWAMessageFromContent,
  prepareWAMessageMedia,
  proto
} = require('baileys');
const config = require('../config');
const { caches } = require('./cache');

function registerNumberMenu({ botNumber, chatJid, senderJid, msgId, handlers, ttlMs = 5 * 60 * 1000 }) {
  const payload = { handlers, createdAt: Date.now() };
  if (msgId) caches.replyMenus.set(`msg:${botNumber}:${msgId}`, payload, ttlMs);
  caches.replyMenus.set(`last:${botNumber}:${chatJid}:${senderJid}`, payload, Math.min(ttlMs, 90 * 1000));
}

function resolveNumberReply({ botNumber, chatJid, senderJid, quotedId, text }) {
  const clean = String(text || '').trim();
  if (!/^[0-9]+(\.[0-9]+)?$/.test(clean)) return null;

  if (quotedId) {
    const byMsg = caches.replyMenus.get(`msg:${botNumber}:${quotedId}`);
    if (byMsg?.handlers?.[clean]) return byMsg.handlers[clean];
  }
  const byLast = caches.replyMenus.get(`last:${botNumber}:${chatJid}:${senderJid}`);
  return byLast?.handlers?.[clean] || null;
}

function formatNumberedItems(items) {
  if (!items || !items.length) return '';
  const lines = items.map((item) => {
    const tag = item.badge ? ` _[${item.badge}]_` : '';
    return `┃ *${item.num}.* ${item.icon || '▸'} *${item.title}*${tag}${item.desc ? `\n┃    ╰ _${item.desc}_` : ''}`;
  });
  return [
    '┏━━━〔 *🔢 ɴᴜᴍʙᴇʀ ʀᴇᴘʟʏ ᴍᴇɴᴜ* 〕━━━┓',
    ...lines,
    '┗━━━━━━━━━━━━━━━━━━━━━━━━┛',
    '> _Reply with a number (e.g. *1*) to select!_'
  ].join('\n');
}

/**
 * Sends a true WhatsApp NativeFlow Interactive Message (single_select, quick_reply,
 * cta_url, cta_copy, bottom_sheet + optional header image) directly via official Baileys
 * using relayMessage + required WhatsApp biz/native_flow/bot binary nodes.
 * Zero broken third-party Baileys forks required!
 */
async function relayInteractiveNativeFlow(sock, jid, {
  bodyText,
  footer = config.BOT_FOOTER,
  imageUrl = null,
  offerTitle = null,
  listTitle = config.BOT_NAME,
  buttonTitle = '⚡ Open Menu',
  quickButtons = [],
  singleSelectSections = null,
  urlButtons = [],
  copyButtons = [],
  quoted = null
}) {
  const buttons = [];

  if (singleSelectSections && singleSelectSections.length > 0) {
    buttons.push({
      name: 'single_select',
      buttonParamsJson: JSON.stringify({
        title: buttonTitle || '⚡ Select Option',
        sections: singleSelectSections
      })
    });
  }

  for (const qb of quickButtons) {
    buttons.push({
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({
        display_text: qb.text,
        id: qb.id
      })
    });
  }

  for (const ub of urlButtons) {
    buttons.push({
      name: 'cta_url',
      buttonParamsJson: JSON.stringify({
        display_text: ub.text,
        url: ub.url,
        merchant_url: ub.url
      })
    });
  }

  for (const cb of copyButtons) {
    buttons.push({
      name: 'cta_copy',
      buttonParamsJson: JSON.stringify({
        display_text: cb.text,
        copy_code: cb.code
      })
    });
  }

  // Upload optional header image safely (falls back to text header if URL unreachable)
  let headerObj = {
    title: '',
    hasMediaAttachment: false
  };

  if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
    try {
      const media = await prepareWAMessageMedia(
        { image: { url: imageUrl } },
        { upload: sock.waUploadToServer }
      );
      if (media?.imageMessage) {
        headerObj = {
          title: '',
          hasMediaAttachment: true,
          imageMessage: media.imageMessage
        };
      }
    } catch {
      // Proceed cleanly with text header
    }
  }

  const interactiveMessage = proto.Message.InteractiveMessage.create({
    header: proto.Message.InteractiveMessage.Header.create(headerObj),
    body: proto.Message.InteractiveMessage.Body.create({
      text: bodyText
    }),
    footer: proto.Message.InteractiveMessage.Footer.create({
      text: footer || config.BOT_FOOTER
    }),
    nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
      buttons,
      messageParamsJson: JSON.stringify({
        bottom_sheet: {
          in_thread_buttons_limit: Math.min(3, Math.max(2, quickButtons.length || 2)),
          divider_indices: buttons.map((_, i) => i + 1),
          list_title: listTitle || config.BOT_NAME,
          button_title: buttonTitle || '⚡ Open Menu'
        },
        ...(offerTitle
          ? {
              limited_time_offer: {
                text: offerTitle,
                url: config.WEB_URL || config.CHANNEL_LINK,
                copy_code: config.OWNER_NAME,
                expiration_time: Date.now() + 86400000
              }
            }
          : {})
      })
    })
  });

  const waMsg = generateWAMessageFromContent(
    jid,
    {
      viewOnceMessage: {
        message: {
          messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2
          },
          interactiveMessage
        }
      }
    },
    {
      userJid: sock.user?.id,
      quoted: quoted || undefined
    }
  );

  // Required WhatsApp binary node wrappers so nativeFlow buttons render on both Groups & 1:1 DMs
  const additionalNodes = [
    {
      tag: 'biz',
      attrs: {},
      content: [
        {
          tag: 'interactive',
          attrs: { type: 'native_flow', v: '1' },
          content: [
            {
              tag: 'native_flow',
              attrs: { v: '9', name: 'mixed' }
            }
          ]
        }
      ]
    }
  ];

  if (!String(jid).endsWith('@g.us')) {
    additionalNodes.push({
      tag: 'bot',
      attrs: { biz_bot: '1' }
    });
  }

  await sock.relayMessage(jid, waMsg.message, {
    messageId: waMsg.key.id,
    additionalNodes
  });

  return waMsg;
}

/**
 * Unified Dual-Engine Sender:
 * Adapts automatically to per-user menuStyle: 'both' | 'button' | 'number'
 */
async function sendDualMenu(ctx, options) {
  const { sock, msg, settings, botNumber } = ctx;
  const style = (options.forceStyle || settings.menuStyle || config.DEFAULTS.menuStyle || 'both').toLowerCase();

  const {
    headerText,
    footer = config.BOT_FOOTER,
    image = config.MENU_IMAGE,
    items = [],
    quickButtons = [],
    urlButtons = [],
    copyButtons = [],
    listTitle = config.BOT_NAME,
    buttonTitle = '⚡ Open Panel',
    offerTitle = `${config.BOT_NAME} V${config.BOT_VERSION}`
  } = options;

  const replyHandlers = {};
  for (const item of items) {
    replyHandlers[String(item.num)] = item.handler || item.id;
  }

  const showNumbers = style === 'number' || style === 'both';
  const showButtons = style === 'button' || style === 'both';
  const fullCaption = showNumbers && items.length > 0
    ? `${headerText}\n\n${formatNumberedItems(items)}`
    : headerText;

  let sent = null;

  if (showButtons) {
    const mappedQuick = quickButtons.length > 0
      ? quickButtons
      : items.slice(0, 4).map((it) => ({ text: `${it.icon || '▸'} ${it.title}`, id: it.id }));

    const sections = items.length > 0
      ? [{
          title: listTitle,
          highlight_label: 'LIVE',
          rows: items.map((it) => ({
            header: it.badge || '',
            title: `${it.icon || '▸'} ${it.title}`,
            description: it.desc || `Tap or reply ${it.num}`,
            id: it.id
          }))
        }]
      : null;

    try {
      sent = await relayInteractiveNativeFlow(sock, msg.from, {
        bodyText: fullCaption,
        footer,
        imageUrl: image,
        offerTitle,
        listTitle,
        buttonTitle,
        quickButtons: mappedQuick,
        singleSelectSections: sections,
        urlButtons,
        copyButtons,
        quoted: msg.raw
      });
    } catch (relayErr) {
      // Graceful fallback to standard image + numbered menu
      try {
        sent = await sock.sendMessage(msg.from, {
          image: { url: image },
          caption: `${fullCaption}\n\n${footer}`
        }, { quoted: msg.raw });
      } catch {
        sent = await sock.sendMessage(msg.from, {
          text: `${fullCaption}\n\n${footer}`
        }, { quoted: msg.raw });
      }
    }
  } else {
    try {
      sent = await sock.sendMessage(msg.from, {
        image: { url: image },
        caption: `${fullCaption}\n\n${footer}`
      }, { quoted: msg.raw });
    } catch {
      sent = await sock.sendMessage(msg.from, {
        text: `${fullCaption}\n\n${footer}`
      }, { quoted: msg.raw });
    }
  }

  if (items.length > 0 && showNumbers) {
    registerNumberMenu({
      botNumber,
      chatJid: msg.from,
      senderJid: msg.sender,
      msgId: sent?.key?.id,
      handlers: replyHandlers
    });
  }

  return sent;
}

async function sendActionCard(ctx, { caption, image, buttons = [], items = [], footer = config.BOT_FOOTER }) {
  return sendDualMenu(ctx, {
    headerText: caption,
    image: image || config.MENU_IMAGE,
    quickButtons: buttons,
    items,
    footer,
    buttonTitle: '⚡ Quick Actions'
  });
}

module.exports = {
  registerNumberMenu,
  resolveNumberReply,
  formatNumberedItems,
  relayInteractiveNativeFlow,
  sendDualMenu,
  sendActionCard
};
