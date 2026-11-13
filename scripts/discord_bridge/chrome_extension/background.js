import {BACKEND, channelFrom, validateAlert} from './protocol.js';
const ready = Promise.all([
  chrome.storage.local.setAccessLevel({accessLevel: 'TRUSTED_CONTEXTS'}),
  chrome.storage.session.setAccessLevel({accessLevel: 'TRUSTED_CONTEXTS'}),
]);
let delivery = Promise.resolve();
let queued = 0;
let controlVersion = 0;
async function config() {
  await ready;
  const local = await chrome.storage.local.get(['channel', 'enabled', 'generation', 'startedAt', 'lastStatus']);
  const {token} = await chrome.storage.session.get('token');
  return {...local, token, enabled: Boolean(local.enabled && token)};
}
function popupSender(sender) {
  return sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL('popup.html');
}
async function status(text, failed = false) {
  await chrome.storage.local.set({lastStatus: text});
  await chrome.action.setBadgeText({text: failed ? '!' : ''});
  if (failed) await chrome.action.setBadgeBackgroundColor({color: '#EF4444'});
}
async function backend(path, token, payload) {
  let response;
  try {
    response = await fetch(BACKEND + path, {method: payload ? 'POST' : 'GET',
      headers: {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'},
      body: payload ? JSON.stringify(payload) : undefined, signal: AbortSignal.timeout(5000), redirect: 'error', cache: 'no-store'});
  } catch { throw new Error('Backend unreachable. Start the trading app on this computer.'); }
  if (response.status === 401 || response.status === 403) throw new Error('Backend refused the API token.');
  if (payload && response.status === 409) return {duplicate: true};
  if (!response.ok) throw new Error(`Backend refused the request (${response.status}).`);
  return response.json();
}
async function handle(message, sender) {
  if (sender.id !== chrome.runtime.id) throw new Error('Untrusted sender.');
  if (popupSender(sender)) {
    if (message.type === 'STATUS') {
      const current = await config();
      return {enabled: current.enabled, channel: current.channel || '', lastStatus: current.lastStatus || 'Not connected'};
    }
    if (message.type === 'STOP') {
      controlVersion++;
      await chrome.storage.local.set({enabled: false, generation: Date.now()});
      await chrome.storage.session.remove('token');
      await status('Capture stopped');
      return {enabled: false};
    }
    if (message.type === 'START') {
      const version = ++controlVersion;
      // Stop old capture before testing/replacing its configuration.
      await chrome.storage.local.set({enabled: false});
      await chrome.storage.session.remove('token');
      const channel = channelFrom(String(message.channel || ''));
      if (typeof message.token !== 'string' || message.token.length < 16 || message.token.length > 1024) throw new Error('Enter the trading API token (at least 16 characters).');
      const health = await backend('/api/status', message.token);
      if (!health || typeof health.state !== 'string') throw new Error('Unexpected backend status response.');
      if (version !== controlVersion) throw new Error('Connection canceled by a newer action.');
      await chrome.storage.session.set({token: message.token});
      if (version !== controlVersion) throw new Error('Connection canceled by a newer action.');
      await chrome.storage.local.set({enabled: true, channel, generation: crypto.randomUUID(), startedAt: Date.now()});
      await status(`Backend connected · ${health.state} · refresh the Discord channel`);
      return {enabled: true};
    }
    throw new Error('Unknown popup action.');
  }
  const url = new URL(sender.url || '');
  if (!sender.tab || sender.frameId !== 0 || url.origin !== 'https://discord.com' || !url.pathname.startsWith('/channels/')) throw new Error('Untrusted capture context.');
  const current = await config();
  if (message.type === 'CONFIG') return {enabled: current.enabled, channel: current.channel, generation: current.generation, startedAt: current.startedAt};
  if (message.type !== 'ALERT' || !current.enabled) throw new Error('Capture is stopped.');
  if (message.generation !== current.generation) throw new Error('Capture session changed; old alert discarded.');
  const payload = validateAlert(message.payload, current.channel, sender.url);
  const result = await backend('/api/ingest/alert', current.token, payload);
  await status(result.duplicate ? 'Duplicate skipped' : 'Alert delivered · ' + new Date().toLocaleTimeString());
  return result;
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const deliver = async () => {
    try {respond({ok: true, result: await handle(message || {}, sender)});}
    catch (error) {
      const text = error instanceof Error ? error.message : 'Bridge failed.';
      try {await status(text, true);} catch { /* Still respond if browser storage is unavailable. */ }
      respond({ok: false, error: text});
    }
  };
  // Popup stop/config changes must not wait behind network requests. Every
  // queued alert re-reads enabled/channel/token before sending to the backend.
  if (message?.type !== 'ALERT') {void deliver(); return true;}
  if (queued >= 100) {respond({ok: false, error: 'Bridge queue full; message dropped.'}); return false;}
  queued++;
  delivery = delivery.then(deliver).finally(() => {queued--;});
  return true;
});
