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

function buildNativeFlowPayload({
  title,
  footer,
  thumbnail,
  offerTitle,
  offerUrl,
  copyCode,
  listTitle,
  buttonTitle,
  quickButtons = [],
  singleSelectSections = null,
  urlButtons = [],
  copyButtons = []
}) {
  const buttons = [];

  if (singleSelectSections && singleSelectSections.length > 0) {
    buttons.push({
      name: 'single_select',
      buttonParamsJson: JSON.stringify({
        title: buttonTitle || 'Select Option',
        sections: singleSelectSections
      })
    });
  } else {
    buttons.push({
      name: 'single_select',
      buttonParamsJson: JSON.stringify({ has_multiple_buttons: true })
    });
  }

  for (const qb of quickButtons) {
    buttons.push({
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({ display_text: qb.text, id: qb.id })
    });
  }

  for (const ub of urlButtons) {
    buttons.push({
      name: 'cta_url',
      buttonParamsJson: JSON.stringify({ display_text: ub.text, url: ub.url, merchant_url: ub.url })
    });
  }

  for (const cb of copyButtons) {
    buttons.push({
      name: 'cta_copy',
      buttonParamsJson: JSON.stringify({ display_text: cb.text, copy_code: cb.code })
    });
  }

  return {
    interactiveMessage: {
      title,
      footer: footer || config.BOT_FOOTER,
      thumbnail: thumbnail || config.MENU_IMAGE,
      nativeFlowMessage: {
        messageParamsJson: JSON.stringify({
          limited_time_offer: {
            text: offerTitle || `${config.BOT_NAME} ⚡`,
            url: offerUrl || config.WEB_URL,
            copy_code: copyCode || config.OWNER_NAME,
            expiration_time: Date.now() + 86400000
          },
          bottom_sheet: {
            in_thread_buttons_limit: Math.min(3, Math.max(2, quickButtons.length)),
            divider_indices: buttons.map((_, i) => i + 1),
            list_title: listTitle || config.BOT_NAME,
            button_title: buttonTitle || '⚡ Open Menu'
          }
        }),
        buttons
      }
    }
  };
}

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
      : items.slice(0, 5).map((it) => ({ text: `${it.icon || '▸'} ${it.title}`, id: it.id }));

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

    const payload = buildNativeFlowPayload({
      title: fullCaption,
      footer,
      thumbnail: image,
      offerTitle,
      listTitle,
      buttonTitle,
      quickButtons: mappedQuick,
      singleSelectSections: sections,
      urlButtons,
      copyButtons
    });

    try {
      sent = await sock.sendMessage(msg.from, payload, { quoted: msg.raw });
    } catch {
      try {
        sent = await sock.sendMessage(msg.from, {
          image: { url: image },
          caption: fullCaption,
          footer,
          buttons: mappedQuick.slice(0, 3).map((b) => ({
            buttonId: b.id,
            buttonText: { displayText: b.text },
            type: 1
          })),
          headerType: 4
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
  const { sock, msg, settings } = ctx;
  const style = (settings.menuStyle || config.DEFAULTS.menuStyle || 'both').toLowerCase();

  if (style === 'number' && items.length > 0) {
    return sendDualMenu(ctx, { headerText: caption, image, items, footer, forceStyle: 'number' });
  }

  const finalCaption = (style === 'both' && items.length > 0)
    ? `${caption}\n\n${formatNumberedItems(items)}`
    : caption;

  let sent = null;
  try {
    sent = await sock.sendMessage(msg.from, {
      image: { url: image || config.MENU_IMAGE },
      caption: finalCaption,
      footer,
      buttons: buttons.map((b) => ({
        buttonId: b.id,
        buttonText: { displayText: b.text },
        type: 1
      })),
      headerType: 4
    }, { quoted: msg.raw });
  } catch {
    sent = await sock.sendMessage(msg.from, { text: `${finalCaption}\n\n${footer}` }, { quoted: msg.raw });
  }

  if (items.length > 0 && (style === 'both' || style === 'number')) {
    const handlers = {};
    for (const it of items) handlers[String(it.num)] = it.handler || it.id;
    registerNumberMenu({
      botNumber: ctx.botNumber,
      chatJid: msg.from,
      senderJid: msg.sender,
      msgId: sent?.key?.id,
      handlers
    });
  }

  return sent;
}

module.exports = {
  registerNumberMenu,
  resolveNumberReply,
  formatNumberedItems,
  buildNativeFlowPayload,
  sendDualMenu,
  sendActionCard
};
