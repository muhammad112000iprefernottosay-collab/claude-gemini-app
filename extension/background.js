// Recuerda cuándo vuelve cada IA, avisa cuando vuelve y busca versiones nuevas en GitHub.
importScripts('shared.js');

const URLS = { claude: 'https://claude.ai/new', gemini: 'https://gemini.google.com/app' };
const NAME = { claude: 'Claude', gemini: 'Gemini' };

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === 'limit') {
        const { limits = {} } = await chrome.storage.local.get('limits');
        limits[msg.site] = { at: Date.now(), resetAt: msg.resetAt || null, guess: !!msg.guess };
        await chrome.storage.local.set({ limits });
        if (msg.resetAt && msg.resetAt > Date.now()) chrome.alarms.create('reset:' + msg.site, { when: msg.resetAt + 30 * 1000 });
        sendResponse({ ok: true });
      } else if (msg.type === 'checkUpdate') {
        sendResponse({ ok: true, update: await checkUpdate() });
      } else {
        sendResponse({ ok: false });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String(e && e.message || e) });
    }
  })();
  return true;
});

chrome.alarms.onAlarm.addListener(async a => {
  if (a.name === 'update') { checkUpdate(); return; }
  if (!a.name.startsWith('reset:')) return;
  const site = a.name.slice(6);
  const { limits = {} } = await chrome.storage.local.get('limits');
  delete limits[site];
  await chrome.storage.local.set({ limits });
  chrome.notifications.create('reset:' + site, {
    type: 'basic',
    iconUrl: 'icons/128.png',
    title: `${NAME[site]} vuelve a estar disponible`,
    message: `Ya puedes volver a usar ${NAME[site]}.`
  });
});

chrome.notifications.onClicked.addListener(async id => {
  chrome.notifications.clear(id);
  const tabs = await chrome.tabs.query({ url: ['https://claude.ai/*', 'https://gemini.google.com/*'] });
  if (tabs.length) {
    await chrome.tabs.update(tabs[0].id, { active: true });
    await chrome.windows.update(tabs[0].windowId, { focused: true });
  } else if (id.startsWith('reset:')) {
    chrome.tabs.create({ url: URLS[id.slice(6)] || URLS.claude });
  }
});

// En una ventana sin barra de herramientas no se ve el icono, pero en Chrome normal
// pulsar el icono abre el panel en la pestaña actual.
chrome.action.onClicked.addListener(tab => {
  if (tab.id) chrome.tabs.sendMessage(tab.id, { type: 'togglePanel' }).catch(() => {});
});

async function checkUpdate() {
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${PUENTE.REPO}/main/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const v = await r.json();
    const update = { version: String(v.version || ''), notas: String(v.notas || ''), checked: Date.now() };
    await chrome.storage.local.set({ update });
    return update;
  } catch (e) { return null; }
}

function schedule() {
  chrome.alarms.create('update', { delayInMinutes: 1, periodInMinutes: 360 });
}
chrome.runtime.onInstalled.addListener(async () => {
  schedule();
  // Si venías de la versión 1 (memoria en chrome.storage.sync), se trae aquí.
  try {
    const old = await chrome.storage.sync.get('mem');
    const { mem } = await chrome.storage.local.get('mem');
    if (Array.isArray(old.mem) && old.mem.length && !(Array.isArray(mem) && mem.length)) {
      await chrome.storage.local.set({ mem: old.mem.map(m => ({ ...m, by: 'tu' })) });
    }
  } catch (e) {}
});
chrome.runtime.onStartup.addListener(schedule);
