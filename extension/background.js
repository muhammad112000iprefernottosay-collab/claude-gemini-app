// Recuerda cuándo vuelve cada IA, avisa cuando vuelve, busca versiones nuevas en GitHub
// y manda los informes de la revisión propia (si algo deja de funcionar) a tu repositorio privado.
importScripts('shared.js');

// Tiene que ser igual que «version» en manifest.json y version.json (lo vigila pruebas/probar.py)
const CODIGO = '2.4.0';

const URLS = { claude: 'https://claude.ai/new', gemini: 'https://gemini.google.com/app' };
const NAME = { claude: 'Claude', gemini: 'Gemini' };

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === 'codigo') {
        if (sender.tab) maximizar(sender.tab.windowId);
        sendResponse({ ok: true, codigo: CODIGO });
      } else if (msg.type === 'limit') {
        const { limits = {} } = await chrome.storage.local.get('limits');
        limits[msg.site] = { at: Date.now(), resetAt: msg.resetAt || null, guess: !!msg.guess };
        await chrome.storage.local.set({ limits });
        if (msg.resetAt && msg.resetAt > Date.now()) chrome.alarms.create('reset:' + msg.site, { when: msg.resetAt + 30 * 1000 });
        sendResponse({ ok: true });
      } else if (msg.type === 'checkUpdate') {
        sendResponse({ ok: true, update: await checkUpdate() });
      } else if (msg.type === 'report') {
        sendResponse(await handleReport(msg.payload, !!msg.force));
      } else if (msg.type === 'formatReport') {
        sendResponse(formatReport(msg.payload));
      } else if (msg.type === 'ghSave') {
        sendResponse(await ghSave(msg.repo, msg.token, !!msg.remove));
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
  if (a.name === 'update') { checkUpdate(); flushReports(); return; }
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

// La app se abre con la ventana maximizada (la barra de tareas sigue viéndose). Solo una vez cada
// vez que se abre: si después la haces pequeña, se queda pequeña.
let maximizada = false;
async function maximizar(id) {
  if (maximizada || id == null) return;
  maximizada = true;
  try {
    if ((await chrome.storage.session.get('maximizada')).maximizada) return;
    await chrome.storage.session.set({ maximizada: true });
    await chrome.windows.update(id, { state: 'maximized' });
  } catch (e) {}
}
chrome.runtime.onStartup.addListener(async () => {
  try {
    const [v] = await chrome.windows.getAll({ windowTypes: ['normal', 'app', 'popup'] });
    if (v) await maximizar(v.id);
  } catch (e) {}
});

/* =================== Informes de la revisión propia =================== */
// Se mandan como «issue» a un repositorio PRIVADO tuyo con una llave que solo permite crear
// issues ahí. Llevan la estructura de la página (botones, etiquetas), nunca el texto de tus chats.
const NOMBRE_SITIO = { claude: 'Claude', gemini: 'Gemini' };
const DAY = 24 * 3600 * 1000;
const FENCE = '`'.repeat(3);

function formatReport(p) {
  const n = k => (p.nombres && p.nombres[k]) || k;
  const que = (p.bad.length ? p.bad : p.warn).map(n).join(', ');
  const title = `[${p.tipo}] ${NOMBRE_SITIO[p.site]} ${p.ver}` + (que ? `: ${que}` : '');
  const icon = { ok: '✓ bien', aviso: '~ plan B', fallo: '✗ fallo' };
  const hace = t => { const h = Math.round((Date.now() - t) / 3600000); return h < 1 ? 'hace menos de 1 h' : h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`; };
  const rows = Object.entries(p.checks || {}).map(([k, v]) => {
    const ok = p.okHist && p.okHist[k];
    return `| ${n(k)} | ${icon[v.st] || v.st} | ${String(v.como || '').replace(/\|/g, '\\|').replace(/`/g, "'")} | ${ok ? `${ok.ver}, ${hace(ok.t)}` : 'nunca'} |`;
  }).join('\n');
  const datos = { site: p.site, ver: p.ver, tipo: p.tipo, kind: p.kind, path: p.path, bad: p.bad, warn: p.warn, checks: p.checks, okHist: p.okHist, chrome: p.chrome, vp: p.vp, lang: p.lang, t: new Date(p.t).toISOString() };
  let snap = String(p.snapshot || '').split(FENCE).join("'''");
  const head = [
    '<!-- informe-puente v1 -->',
    `**Tipo:** ${p.tipo} · **Sitio:** ${NOMBRE_SITIO[p.site]} · **Versión de la app:** ${p.ver} · **Página:** ${p.kind} (\`${p.path}\`)`,
    `**Navegador:** ${p.chrome} · **Ventana:** ${p.vp} · **Idioma de la página:** ${p.lang || '?'} · **Fecha:** ${datos.t}`,
    '',
    '| Pieza | Estado | Forma usada | Última vez que funcionó |',
    '|---|---|---|---|',
    rows,
    '',
    '<details><summary>Datos</summary>',
    '',
    FENCE + 'json',
    JSON.stringify(datos, null, 1),
    FENCE,
    '</details>',
    '',
    '<details><summary>Estructura de la página (sin el texto de tus chats)</summary>',
    '',
    FENCE,
    ''
  ].join('\n');
  const tail = '\n' + FENCE + '\n</details>\n';
  const room = 64000 - head.length - tail.length;
  if (snap.length > room) snap = snap.slice(0, room - 20) + '\n… (cortado)';
  return { title, body: head + snap + tail };
}

async function ghPost(gh, rep) {
  const r = await fetch(`https://api.github.com/repos/${gh.repo}/issues`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${gh.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: rep.title, body: rep.body })
  });
  if (r.status === 201) { const j = await r.json(); return { ok: true, url: j.html_url }; }
  let msg = '';
  try { msg = (await r.json()).message || ''; } catch (e) {}
  return { ok: false, code: r.status, msg: r.status === 401 ? 'llave caducada o incorrecta' : r.status === 403 || r.status === 404 ? 'la llave no tiene permiso para crear avisos en ese repositorio' : msg || 'error ' + r.status };
}

async function handleReport(p, force) {
  if (!p || !p.sig) return { ok: false };
  const st = await chrome.storage.local.get(['gh', 'reported', 'postTimes', 'informes']);
  const reported = st.reported || {};
  for (const k of Object.keys(reported)) if (Date.now() - reported[k] > 14 * DAY) delete reported[k];
  if (!force && reported[p.sig] && Date.now() - reported[p.sig] < 7 * DAY) return { ok: true, skipped: 'repetido' };
  const times = (st.postTimes || []).filter(t => Date.now() - t < DAY);
  if (!force && times.length >= 4) return { ok: true, skipped: 'límite diario' };
  const rep = formatReport(p);
  const gh = st.gh || {};
  reported[p.sig] = Date.now();
  if (!gh.token || !gh.repo) {
    const informes = [{ ...rep, sig: p.sig, t: Date.now() }].concat(st.informes || []).slice(0, 5);
    await chrome.storage.local.set({ reported, informes });
    return { ok: true, posted: false, saved: true };
  }
  let res;
  try { res = await ghPost(gh, rep); } catch (e) { res = { ok: false, msg: 'sin conexión' }; }
  if (res.ok) {
    times.push(Date.now());
    await chrome.storage.local.set({ reported, postTimes: times, gh: { ...gh, status: 'ok', lastUrl: res.url, lastAt: Date.now() } });
    return { ok: true, posted: true, url: res.url };
  }
  const informes = [{ ...rep, sig: p.sig, t: Date.now() }].concat(st.informes || []).slice(0, 5);
  const patch = { reported, informes };
  if (res.code) patch.gh = { ...gh, status: 'error', code: res.code, msg: res.msg };
  await chrome.storage.local.set(patch);
  return { ok: false, posted: false, error: res.msg };
}

// Manda los informes que se guardaron sin poder enviarse (sin llave o sin conexión)
async function flushReports() {
  const { gh = {}, informes = [] } = await chrome.storage.local.get(['gh', 'informes']);
  if (!gh.token || !gh.repo || !informes.length) return;
  const left = [];
  for (const rep of informes.slice(0, 3)) {
    if (Date.now() - rep.t > 7 * DAY) continue;
    let r; try { r = await ghPost(gh, rep); } catch (e) { r = { ok: false }; }
    if (!r.ok) left.push(rep);
  }
  await chrome.storage.local.set({ informes: left });
}

async function ghSave(repo, token, remove) {
  const { gh = {} } = await chrome.storage.local.get('gh');
  repo = String(repo || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/+$/, '');
  if (remove) { await chrome.storage.local.set({ gh: { repo: repo || gh.repo } }); return { ok: true }; }
  token = String(token || '').trim() || gh.token;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return { ok: false, msg: 'el repositorio debe ser usuario/nombre' };
  if (!token) return { ok: false, msg: 'falta la llave' };
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${repo}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  } catch (e) { return { ok: false, msg: 'sin conexión' }; }
  if (!r.ok) {
    const msg = r.status === 401 ? 'la llave no es válida' : r.status === 404 ? 'la llave no tiene acceso a ese repositorio (o no existe)' : 'error ' + r.status;
    await chrome.storage.local.set({ gh: { repo, token, status: 'error', code: r.status, msg } });
    return { ok: false, msg };
  }
  const j = await r.json();
  await chrome.storage.local.set({ gh: { repo, token, status: 'ok', checked: Date.now() } });
  flushReports();
  return { ok: true, private: !!j.private };
}

// Al actualizarse la app con Chrome cerrado, Chrome lee el manifest nuevo pero puede seguir
// ejecutando la copia guardada de ESTE archivo. Por eso se compara CODIGO (escrito aquí dentro)
// con la versión del manifest: si no coinciden, esta copia es vieja y hay que recargar.
async function selfReload() {
  if (CODIGO === chrome.runtime.getManifest().version) return;
  if (await PUENTE.puedeRecargar()) chrome.runtime.reload();
}
chrome.alarms.clear('selfReload'); // la usaba la 2.1.2
// Normalmente lo pide antes la página (checkFondo en content.js), cuando ya está cargada. Esto es
// el plan B, con espera: recargar mientras se abre una página la dejaría sin la barra.
setTimeout(selfReload, 20000);
