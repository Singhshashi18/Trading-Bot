(() => {
  let generation = null;
  let baseline = false;
  let activeChannel = '';
  const seen = new Set();
  let scanning = false;
  async function scan() {
    if (scanning || !chrome.runtime?.id) return;
    scanning = true;
    try {
      const response = await chrome.runtime.sendMessage({type: 'CONFIG'});
      if (!response?.ok) return;
      const config = response.result;
      const channel = location.pathname.split('/')[3];
      if (!config.enabled || channel !== config.channel) {
        baseline = false; seen.clear(); return;
      }
      if (generation !== config.generation || activeChannel !== channel) {
        generation = config.generation; activeChannel = channel; baseline = false; seen.clear();
      }
      const nodes = [...document.querySelectorAll('li[id^="chat-messages-"], [role="listitem"][id^="chat-messages-"]')];
      if (!nodes.length) return;
      for (const node of nodes) {
        if (seen.has(node.id)) continue;
        const text = node.querySelector('[id^="message-content-"]')?.textContent?.trim();
        const author = node.querySelector('[id^="message-username-"]')?.textContent?.trim();
        const timestamp = node.querySelector('time')?.dateTime;
        if (!text || !author || !timestamp) continue;
        seen.add(node.id);
        if (!baseline || !Number.isFinite(Date.parse(timestamp)) || Date.now() - Date.parse(timestamp) > 30000 || Date.parse(timestamp) < config.startedAt) continue;
        const delivered = await chrome.runtime.sendMessage({type: 'ALERT', generation, payload: {source: 'discord', channel_id: channel, author, raw_text: text, timestamp}});
        if (!delivered?.ok) console.error('Discord bridge:', delivered?.error || 'delivery failed');
      }
      baseline = true;
      if (seen.size > 5000) {
        const visible = new Set(nodes.map(node => node.id));
        for (const id of seen) if (!visible.has(id)) seen.delete(id);
      }
    } catch { /* Extension reload requires refreshing this tab. */ }
    finally {scanning = false;}
  }
  let timer;
  new MutationObserver(() => {clearTimeout(timer); timer = setTimeout(scan, 100);})
    .observe(document.body, {childList: true, subtree: true, characterData: true});
  setInterval(scan, 1000);
  void scan();
})();
