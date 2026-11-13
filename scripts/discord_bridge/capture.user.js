// ==UserScript==
// @name         Local Discord Alert Bridge
// @match        https://discord.com/channels/*
// @grant        GM_xmlhttpRequest
// @connect      127.0.0.1
// @run-at       document-idle
// ==/UserScript==
(() => {
  'use strict';
  // Set the ONE source channel ID before enabling capture.
  const CHANNEL_ID = 'REPLACE_WITH_CHANNEL_ID';
  const apiToken = window.prompt('Local trading API token (kept in this tab only)');
  if (!apiToken) return;
  const seen = new Set();
  let initialized = false;
  let activeChannel = '';
  function scan() {
    const channel = location.pathname.split('/')[3];
    if (channel !== activeChannel) {
      activeChannel = channel;
      initialized = false;
      seen.clear();
    }
    if (channel !== CHANNEL_ID) return;
    const messages = [...document.querySelectorAll('[id^="chat-messages-"]')];
    if (!messages.length) return;
    for (const message of messages) {
      if (seen.has(message.id)) continue;
      const content = message.querySelector('[id^="message-content-"]');
      const timestamp = message.querySelector('time')?.dateTime;
      if (!content?.textContent.trim() || !timestamp) continue;
      seen.add(message.id);
      if (!initialized) continue; // Never replay loaded history on attachment.
      // Reject older history loaded by scrolling (and messages after long disconnects).
      if (Math.abs(Date.now() - Date.parse(timestamp)) > 30000) continue;
      const author = message.querySelector('[id^="message-username-"]')?.textContent
        || '';
      if (!author.trim()) {
        console.error('Alert bridge skipped message without author metadata');
        continue;
      }
      const payload = {source: 'discord', channel_id: channel, author,
        raw_text: content.textContent.trim(), timestamp};
      GM_xmlhttpRequest({method: 'POST', url: 'http://127.0.0.1:8000/api/ingest/alert',
        headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiToken}, data: JSON.stringify(payload),
        timeout: 5000, onload: r => {
          if (![202, 409].includes(r.status)) console.error('Alert bridge delivery failed', r.status);
        }, onerror: () => console.error('Alert bridge backend unavailable'),
        ontimeout: () => console.error('Alert bridge request timed out')});
    }
    initialized = true;
    if (seen.size > 5000) {
      const visible = new Set(messages.map(m => m.id));
      for (const id of seen) if (!visible.has(id)) seen.delete(id);
    }
  }
  let scheduled = false;
  new MutationObserver(() => {
    if (!scheduled) {
      scheduled = true;
      setTimeout(() => { scheduled = false; scan(); }, 100);
    }
  }).observe(document.body, {childList: true, subtree: true, characterData: true});
  scan();
})();
