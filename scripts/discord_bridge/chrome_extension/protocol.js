export const BACKEND = 'http://127.0.0.1:8000';
export function channelFrom(value) {
  if (/^\d{15,22}$/.test(value.trim())) return value.trim();
  try {
    const url = new URL(value);
    const match = url.pathname.match(/^\/channels\/\d+\/(\d{15,22})\/?$/);
    if (url.origin === 'https://discord.com' && match) return match[1];
  } catch { /* A channel ID is also accepted above. */ }
  throw new Error('Paste the Discord channel link or its numeric channel ID.');
}
export function validateAlert(payload, channel, senderUrl, now = Date.now()) {
  const url = new URL(senderUrl);
  if (url.origin !== 'https://discord.com' || url.pathname.split('/')[3] !== channel) throw new Error('Wrong source channel.');
  if (!payload || payload.source !== 'discord' || payload.channel_id !== channel) throw new Error('Wrong source channel.');
  for (const [name, max] of [['author', 256], ['raw_text', 16000]]) {
    if (typeof payload[name] !== 'string' || !payload[name].trim() || payload[name].length > max) throw new Error('Incomplete message.');
  }
  const timestamp = Date.parse(payload.timestamp);
  if (!Number.isFinite(timestamp) || now - timestamp > 30000 || timestamp - now > 5000) throw new Error('Message is stale or has no valid timestamp.');
  return {source: 'discord', channel_id: channel, author: payload.author.trim(), raw_text: payload.raw_text.trim(), timestamp: new Date(timestamp).toISOString()};
}
