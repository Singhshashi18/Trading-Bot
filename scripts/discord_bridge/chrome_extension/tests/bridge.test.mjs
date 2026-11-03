import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {channelFrom, validateAlert} from '../protocol.js';
const CHANNEL = '222222222222222222';
const URL = `https://discord.com/channels/111111111111111111/${CHANNEL}`;
const now = Date.now();
const alert = {source: 'discord', channel_id: CHANNEL, author: 'Analyst', raw_text: 'BUY SPY', timestamp: new Date(now).toISOString()};
test('channel URLs and alert trust checks', () => {
  assert.equal(channelFrom(URL), CHANNEL);
  assert.equal(channelFrom(CHANNEL), CHANNEL);
  assert.throws(() => channelFrom('https://evil.invalid/channels/1/' + CHANNEL));
  assert.equal(validateAlert(alert, CHANNEL, URL, now).author, 'Analyst');
  assert.throws(() => validateAlert(alert, CHANNEL, 'https://evil.invalid', now));
  assert.throws(() => validateAlert({...alert, author: ''}, CHANNEL, URL, now));
  assert.throws(() => validateAlert({...alert, timestamp: 'invalid'}, CHANNEL, URL, now));
  assert.throws(() => validateAlert({...alert, timestamp: new Date(now - 31000).toISOString()}, CHANNEL, URL, now));
});

test('worker keeps token private, checks health, routes only selected-channel alerts', async () => {
  const store = () => {const values = {}; return {values, async setAccessLevel() {}, async get(keys) {return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter(k => k in values).map(k => [k, values[k]]));}, async set(data) {Object.assign(values, data);}, async remove(key) {delete values[key];}};};
  let listener;
  const local = store(), session = store();
  const calls = [];
  globalThis.chrome = {storage: {local, session}, runtime: {id: 'test', getURL: path => 'chrome-extension://test/' + path, onMessage: {addListener: callback => {listener = callback;}}}, action: {async setBadgeText() {}, async setBadgeBackgroundColor() {}}};
  globalThis.fetch = async (url, options) => {calls.push({url, options}); return {ok: true, status: 200, async json() {return url.endsWith('/status') ? {state: 'RUNNING'} : {status: 'queued'};}};};
  await import('../background.js');
  const send = (message, sender) => new Promise(resolve => listener(message, sender, resolve));
  const popup = {id: 'test', url: 'chrome-extension://test/popup.html'};
  const content = {id: 'test', url: URL, frameId: 0, tab: {id: 1}};
  const token = 'session-only-test-token';
  assert.equal((await send({type: 'START', channel: URL, token}, popup)).ok, true);
  assert.equal(calls[0].url, 'http://127.0.0.1:8000/api/status');
  assert.equal(local.values.token, undefined);
  assert.equal(session.values.token, token);
  const config = await send({type: 'CONFIG'}, content);
  assert.equal(JSON.stringify(config).includes(token), false);
  assert.equal((await send({type: 'ALERT', payload: alert}, content)).ok, true);
  assert.equal(calls.at(-1).options.headers.Authorization, 'Bearer ' + token);
  const before = calls.length;
  assert.equal((await send({type: 'ALERT', payload: alert}, {...content, url: URL.replace(CHANNEL, '333333333333333333')})).ok, false);
  assert.equal((await send({type: 'START', channel: CHANNEL, token}, content)).ok, false);
  assert.equal(calls.length, before);
  await send({type: 'STOP'}, popup);
  assert.equal(session.values.token, undefined);
  assert.equal((await send({type: 'ALERT', payload: alert}, content)).ok, false);
});

test('DOM observer skips history, missing authors and edits; captures new text once', async () => {
  let interval, nodes = [], sent = [];
  const generation = Date.now() - 1000;
  const make = (id, text, author = 'Analyst', stamp = Date.now()) => ({id, querySelector(selector) {
    if (selector.includes('message-content')) return {textContent: text};
    if (selector.includes('message-username')) return author ? {textContent: author} : null;
    return {dateTime: new Date(stamp).toISOString()};
  }});
  nodes = [make('old', 'OLD ALERT')];
  const context = {chrome: {runtime: {id: 'test', async sendMessage(message) {
    if (message.type === 'CONFIG') return {ok: true, result: {enabled: true, channel: CHANNEL, generation}};
    sent.push(message); return {ok: true};
  }}}, location: {pathname: `/channels/1/${CHANNEL}`}, document: {body: {}, querySelectorAll() {return nodes;}},
  MutationObserver: class {observe() {}}, setInterval(callback) {interval = callback;}, setTimeout, clearTimeout, console, Date, Set};
  vm.runInNewContext(fs.readFileSync(new globalThis.URL('../content.js', import.meta.url), 'utf8'), context);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  await flush();
  assert.equal(sent.length, 0);
  nodes.push(make('new', 'NEW ALERT'), make('anonymous', 'SKIP', ''), make('history', 'OLD SCROLLBACK', 'Analyst', Date.now() - 60000));
  await interval(); await flush();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].payload.raw_text, 'NEW ALERT');
  await interval(); await flush();
  assert.equal(sent.length, 1);
});
