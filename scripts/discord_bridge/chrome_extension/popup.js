const channel = document.querySelector('#channel');
const token = document.querySelector('#token');
const status = document.querySelector('#status');
const buttons = [...document.querySelectorAll('button')];
async function call(message) {
  buttons.forEach(button => button.disabled = true);
  try {
    const response = await chrome.runtime.sendMessage(message);
    if (!response?.ok) throw new Error(response?.error || 'Extension unavailable; reload it.');
    status.dataset.error = 'false';
    return response.result;
  } catch (error) {
    status.dataset.error = 'true'; status.textContent = error.message;
    return null;
  } finally {buttons.forEach(button => button.disabled = false);}
}
async function refresh() {
  const result = await call({type: 'STATUS'});
  if (result) {channel.value = result.channel; status.textContent = `${result.enabled ? 'ON' : 'OFF'} · ${result.lastStatus}`;}
}
document.querySelector('#connect').addEventListener('submit', async event => {
  event.preventDefault();
  const secret = token.value; token.value = '';
  const result = await call({type: 'START', channel: channel.value, token: secret});
  if (result) await refresh();
});
document.querySelector('#stop').addEventListener('click', async () => {if (await call({type: 'STOP'})) await refresh();});
void refresh();
