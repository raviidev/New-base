const {
  getContentType,
  jidNormalizedUser,
  downloadContentFromMessage,
  downloadMediaMessage
} = require('baileys');

function unwrapMessage(msgObj) {
  let current = msgObj;
  let isViewOnce = false;
  let guard = 0;

  while (current && guard < 8) {
    guard++;
    if (current.ephemeralMessage?.message) { current = current.ephemeralMessage.message; continue; }
    if (current.viewOnceMessage?.message) { isViewOnce = true; current = current.viewOnceMessage.message; continue; }
    if (current.viewOnceMessageV2?.message) { isViewOnce = true; current = current.viewOnceMessageV2.message; continue; }
    if (current.viewOnceMessageV2Extension?.message) { isViewOnce = true; current = current.viewOnceMessageV2Extension.message; continue; }
    if (current.documentWithCaptionMessage?.message) { current = current.documentWithCaptionMessage.message; continue; }
    if (current.editedMessage?.message) { current = current.editedMessage.message; continue; }
    break;
  }

  return { message: current || {}, isViewOnce };
}

function extractBody(message, type) {
  if (!message || !type) return { body: '', isButtonReply: false };

  if (type === 'interactiveResponseMessage') {
    try {
      const paramsJson = message.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
      if (paramsJson) {
        const parsed = JSON.parse(paramsJson);
        const id = parsed.id || parsed.selectedId || parsed.selected_row_id || '';
        if (id) return { body: String(id).trim(), isButtonReply: true };
      }
      return { body: String(message.interactiveResponseMessage?.body?.text || '').trim(), isButtonReply: true };
    } catch {
      return { body: '', isButtonReply: true };
    }
  }

  if (type === 'buttonsResponseMessage') {
    const id = message.buttonsResponseMessage?.selectedButtonId || message.buttonsResponseMessage?.selectedDisplayText || '';
    return { body: String(id).trim(), isButtonReply: true };
  }

  if (type === 'templateButtonReplyMessage') {
    const id = message.templateButtonReplyMessage?.selectedId || message.templateButtonReplyMessage?.selectedDisplayText || '';
    return { body: String(id).trim(), isButtonReply: true };
  }

  if (type === 'listResponseMessage') {
    const id = message.listResponseMessage?.singleSelectReply?.selectedRowId || message.listResponseMessage?.title || '';
    return { body: String(id).trim(), isButtonReply: true };
  }

  const text =
    (type === 'conversation' && message.conversation) ||
    (type === 'extendedTextMessage' && message.extendedTextMessage?.text) ||
    (type === 'imageMessage' && message.imageMessage?.caption) ||
    (type === 'videoMessage' && message.videoMessage?.caption) ||
    (type === 'documentMessage' && message.documentMessage?.caption) ||
    '';

  return { body: String(text || '').trim(), isButtonReply: false };
}

async function downloadMedia(sock, targetNode, rawMsgFallback = null) {
  if (!targetNode) throw new Error('No media node provided');

  const { message } = unwrapMessage(targetNode);
  const type = getContentType(message);
  if (!type) throw new Error('Unsupported or empty media type');

  const mediaObj = message[type];
  const mediaKind = type.replace('Message', '');

  if (mediaObj && (mediaObj.mediaKey || mediaObj.directPath || mediaObj.url)) {
    try {
      const stream = await downloadContentFromMessage(mediaObj, mediaKind);
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const buffer = Buffer.concat(chunks);
      if (buffer.length > 0) {
        return { buffer, type, mediaKind, mediaObj, mimetype: mediaObj.mimetype || '' };
      }
    } catch (err) {
      if (!rawMsgFallback) throw err;
    }
  }

  if (rawMsgFallback) {
    const buffer = await downloadMediaMessage(
      rawMsgFallback,
      'buffer',
      {},
      { reuploadRequest: sock?.updateMediaMessage }
    );
    if (buffer && buffer.length > 0) {
      return { buffer, type, mediaKind, mediaObj, mimetype: mediaObj?.mimetype || '' };
    }
  }

  throw new Error('Media expired or missing mediaKey/directPath on WhatsApp servers');
}

function serializeMessage(sock, raw, botNumber) {
  if (!raw || !raw.message) return null;

  const { message, isViewOnce } = unwrapMessage(raw.message);
  const type = getContentType(message);
  if (!type || type === 'protocolMessage' || type === 'senderKeyDistributionMessage') return null;

  const from = raw.key.remoteJid || '';
  const isGroup = from.endsWith('@g.us');
  const fromMe = Boolean(raw.key.fromMe);
  const rawSender = fromMe
    ? (sock.user?.id || `${botNumber}@s.whatsapp.net`)
    : (isGroup ? (raw.key.participant || from) : from);

  const sender = jidNormalizedUser(rawSender);
  const senderNumber = sender.split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
  const { body, isButtonReply } = extractBody(message, type);

  const contextInfo = message[type]?.contextInfo || {};
  let quoted = null;

  if (contextInfo.quotedMessage) {
    const uq = unwrapMessage(contextInfo.quotedMessage);
    const qType = getContentType(uq.message);
    const qSender = contextInfo.participant ? jidNormalizedUser(contextInfo.participant) : '';
    const qFakeMsg = {
      key: {
        remoteJid: from,
        fromMe: qSender === jidNormalizedUser(sock.user?.id || ''),
        id: contextInfo.stanzaId || '',
        participant: isGroup ? qSender : undefined
      },
      message: uq.message
    };

    quoted = {
      id: contextInfo.stanzaId || '',
      sender: qSender,
      senderNumber: qSender.split('@')[0].split(':')[0].replace(/[^0-9]/g, ''),
      type: qType,
      isViewOnce: uq.isViewOnce || Boolean(uq.message?.[qType]?.viewOnce),
      body: extractBody(uq.message, qType).body,
      message: uq.message,
      raw: qFakeMsg,
      download: () => downloadMedia(sock, uq.message, qFakeMsg)
    };
  }

  return {
    id: raw.key.id,
    key: raw.key,
    from,
    isGroup,
    fromMe,
    sender,
    senderNumber,
    pushName: raw.pushName || 'User',
    type,
    isViewOnce: isViewOnce || Boolean(message[type]?.viewOnce),
    body,
    isButtonReply,
    mentionedJid: contextInfo.mentionedJid || [],
    quoted,
    message,
    raw,
    reply: (text, extra = {}) =>
      sock.sendMessage(from, { text: String(text), ...extra }, { quoted: raw }),
    react: (emoji) =>
      sock.sendMessage(from, { react: { text: emoji, key: raw.key } }).catch(() => {}),
    download: () => downloadMedia(sock, message, raw)
  };
}

module.exports = { unwrapMessage, extractBody, downloadMedia, serializeMessage };
