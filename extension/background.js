// Recuerda cuándo vuelve cada IA, avisa cuando vuelve, busca versiones nuevas en GitHub
// y manda los informes de la revisión propia (si algo deja de funcionar) a tu repositorio privado.
importScripts('shared.js', 'sincro.js');

// Tiene que ser igual que «version» en manifest.json y version.json (lo vigila pruebas/probar.py)
const CODIGO = '2.10.0';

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
      } else if (msg.type === 'estado') {
        sendResponse(await estado(msg));
      } else if (msg.type === 'buzon') {
        sendResponse(await buzon(!!msg.ya));
      } else if (msg.type === 'mirarGemini') {
        sendResponse(await mirarGemini(!!msg.ya, sender));
      } else if (msg.type === 'oculta?') {
        sendResponse({ ok: true, oculta: await esOculta(sender) });
      } else if (msg.type === 'ocultaFin') {
        if (await esOculta(sender)) await cerrarOculta(msg);
        sendResponse({ ok: true });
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
  if (a.name === 'buzon') { buzon(false); return; }
  if (a.name === 'disco') { mirarDisco(); return; }
  if (a.name === 'oculta') { cerrarOculta(null); return; }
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
  chrome.alarms.create('buzon', { delayInMinutes: 0.5, periodInMinutes: 60 });
  chrome.alarms.create('disco', { delayInMinutes: 1, periodInMinutes: 1 });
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

/* =================== Ponerse al día sin cerrar la app =================== */
// app/vigilar.ps1 cambia los archivos con la app abierta. Aquí se nota (Chrome sigue con la copia de antes, pero el
// manifest se lee del disco) y se recarga la extensión cuando no molesta. Después, content.js refresca la página.
const PAGINAS = ['https://claude.ai/*', 'https://gemini.google.com/*'];
let mirando = false;
async function mirarDisco() {
  if (mirando) return;
  mirando = true;
  try {
    const yo = chrome.runtime.getManifest().version, lee = f => fetch(chrome.runtime.getURL(f), { cache: 'no-store' });
    const m = await (await lee('manifest.json')).json();
    if (!(PUENTE.cmpVer(m.version, yo) > 0)) return;
    // Entera: están todos los archivos que nombra y el de fondo es ya el de esa versión
    const f = [...new Set(m.content_scripts.flatMap(c => [...(c.js || []), ...(c.css || [])]))];
    for (const x of f) if (!(await lee(x)).ok) return;
    if (!(await (await lee(m.background.service_worker)).text()).includes(`CODIGO = '${m.version}'`)) return;
    const { caliente } = await chrome.storage.local.get('caliente');
    if (caliente && caliente.a === m.version && caliente.de === yo) return;   // ya se intentó y no entró: entrará al volver a abrir
    if ((await chrome.storage.session.get('oculta')).oculta) return;
    for (const t of await chrome.tabs.query({ url: PAGINAS })) {
      if (t.audible || t.status === 'loading') return;
      const r = await chrome.tabs.sendMessage(t.id, { type: 'ocupado' }).catch(() => null);
      if (r && r.ocupado) return;
    }
    if (!(await PUENTE.puedeRecargar())) return;
    await chrome.storage.local.set({ caliente: { de: yo, a: m.version, t: Date.now() } });
    chrome.runtime.reload();
  } catch (e) {} finally { mirando = false; }
}

/* =================== Leer el plan de Gemini sin que entres =================== */
// Si aún no se sabe, se abre Gemini en una ventana minimizada, content.js lee ahí el plan (soloPlan) y se cierra.
// Solo hasta que se sabe: después se repasa cuando el usuario entra en Gemini.
let abriendo = null;
async function esOculta(sender) {
  if (abriendo) await abriendo.catch(() => {});
  const { oculta } = await chrome.storage.session.get('oculta');
  return !!(oculta && sender.tab && sender.tab.id === oculta.tab);
}
async function mirarGemini(ya, sender) {
  const { planes = {}, planOculto: antes = {} } = await chrome.storage.local.get(['planes', 'planOculto']), g = planes.gemini || {};
  if (g.p && g.de !== 'quiza') return { ok: false, msg: 'ya se sabe' };
  if (abriendo || (await chrome.storage.session.get('oculta')).oculta) return { ok: true, msg: 'en ello' };
  const n = antes.ver === CODIGO ? antes.n || 0 : 0;
  if (n >= 4 || (antes.ver === CODIGO && Date.now() - antes.t < (ya ? 10 * 60 * 1000 : 12 * 3600 * 1000))) return { ok: false, msg: 'ya se ha intentado' };
  abriendo = (async () => {
    await chrome.storage.local.set({ planOculto: { ver: CODIGO, n: n + 1, t: Date.now(), r: 'abriendo' } });
    const v = sender && sender.tab ? await chrome.windows.get(sender.tab.windowId).catch(() => null) : null;
    const w = await chrome.windows.create({ url: URLS.gemini, type: 'popup', state: 'minimized' });
    await chrome.storage.session.set({ oculta: { tab: w.tabs[0].id } });
    chrome.alarms.create('oculta', { delayInMinutes: 1 });
    // Por si Windows le ha quitado el sitio a la ventana de la app: solo se le devuelve si lo tenía
    if (v && v.focused) await chrome.windows.update(v.id, { focused: true }).catch(() => {});
  })();
  try { await abriendo; return { ok: true }; }
  catch (e) { await finOculto('no se ha podido abrir: ' + String(e && e.message || e).slice(0, 80)); return { ok: false, msg: 'no se ha podido abrir' }; }
  finally { abriendo = null; }
}
async function finOculto(r, cab) {
  const { planOculto = {} } = await chrome.storage.local.get('planOculto');
  await chrome.storage.local.set({ planOculto: { ...planOculto, r, cab: String(cab || '').slice(0, 3000), fin: Date.now() } });
}
async function cerrarOculta(m) {   // m: lo que ha visto la página; null si no ha contestado a tiempo
  const { oculta } = await chrome.storage.session.get('oculta');
  chrome.alarms.clear('oculta');
  if (!oculta) return;
  await finOculto(m ? (m.p ? 'leído ' + m.p : 'no se ha podido leer (' + (m.msg || '?') + ')') : 'sin respuesta', m && !m.p ? m.cab : '');
  await chrome.storage.session.remove('oculta');
  await chrome.tabs.remove(oculta.tab).catch(() => {});
}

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
  const rep = formatReport(p);
  const gh = st.gh || {};
  // Con muchos avisos en un día, el resto se guarda y sale más tarde. Nunca se tira: hasta la 2.6 se
  // tiraban en silencio y nadie se enteraba de los fallos.
  if (!force && times.length >= 12) {
    reported[p.sig] = Date.now();
    await chrome.storage.local.set({ reported, informes: [{ ...rep, sig: p.sig, t: Date.now() }].concat(st.informes || []).slice(0, 12) });
    return { ok: true, posted: false, saved: true };
  }
  reported[p.sig] = Date.now();
  if (!gh.token || !gh.repo) {
    const informes = [{ ...rep, sig: p.sig, t: Date.now() }].concat(st.informes || []).slice(0, 12);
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
  const informes = [{ ...rep, sig: p.sig, t: Date.now() }].concat(st.informes || []).slice(0, 12);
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
  for (const [i, rep] of informes.entries()) {
    if (Date.now() - rep.t > 7 * DAY) continue;
    if (i >= 6) { left.push(rep); continue; }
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

const cabeceras = gh => ({ Authorization: `Bearer ${gh.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
const con = (gh, ruta, metodo = 'GET', body) => fetch(`https://api.github.com/repos/${gh.repo}${ruta}`, { method: metodo, cache: 'no-store', headers: { ...cabeceras(gh), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });

/* =================== El buzón: lo que Claude tiene en su memoria =================== */
// Es un aviso de tu repositorio privado donde Claude deja su lista. Aquí solo se lee.
let leyendo = null;
function buzon(ya) { return leyendo || (leyendo = leerElBuzon(ya).finally(() => { leyendo = null; })); }
async function leerElBuzon(ya) {
  const { gh = {}, buzon: antes = {} } = await chrome.storage.local.get(['gh', 'buzon']);
  if (!gh.token || !gh.repo) return { ok: false, msg: 'sin llave' };
  if (!ya && antes.leido && Date.now() - antes.leido < 3 * 60 * 1000) return { ok: true, reciente: true };
  await leerTarea(gh).catch(() => {});
  let b = null, error = '';
  try {
    if (antes.n) { const r = await con(gh, '/issues/' + antes.n); if (r.ok) { const j = await r.json(); if (j.title === SINCRO.BUZON) b = j; } }
    if (!b) { const r = await con(gh, '/issues?state=all&per_page=100&sort=updated'); if (r.ok) b = (await r.json()).find(i => i.title === SINCRO.BUZON) || null; else error = 'error ' + r.status; }
  } catch (e) { error = 'sin conexión'; }
  const d = b && SINCRO.leerBuzon(b.body);
  if (b && !d) error = 'no se entiende';
  const nuevo = { ...antes, leido: Date.now(), error, n: b ? b.number : antes.n || 0 };
  if (d && d.t > (antes.t || 0)) {
    const cur = await PUENTE.get(), p = SINCRO.poner(cur.mem, 'claude', d, { espejo: true, gone: cur.gone, id: PUENTE.newId });
    const { sabe } = await chrome.storage.local.get('sabe'), x = SINCRO.leerSabe(sabe); x.claude.lista = Math.max(x.claude.lista, Math.min(d.t, Date.now()));
    nuevo.t = d.t;
    await PUENTE.save({ mem: p.mem, sabe: x, buzon: nuevo });
    return { ok: true, nuevos: p.nuevos.length };
  }
  await PUENTE.save({ buzon: nuevo });
  return { ok: !error, msg: error };
}

/* =================== La tarea diaria =================== */
// Claude revisa los avisos una vez al día y apunta en este otro aviso cuándo ha pasado y qué ha visto
// (pruebas/mirar.py). Aquí se lee para enseñarlo en Ajustes: la primera tarea se borró y nadie se enteró.
const TAREA = '[tarea] Revisión diaria';
async function leerTarea(gh) {
  const { tarea: antes = {} } = await chrome.storage.local.get('tarea');
  let i = null;
  if (antes.n) { const r = await con(gh, '/issues/' + antes.n); if (r.ok) { const j = await r.json(); if (j.title === TAREA) i = j; } }
  if (!i) { const r = await con(gh, '/issues?state=all&per_page=100&sort=updated'); if (!r.ok) return; i = (await r.json()).find(x => x.title === TAREA) || null; }
  let d = null; try { d = JSON.parse(String(i && i.body).match(/\{[\s\S]*\}/)[0]); } catch (e) {}
  const t = d && Date.parse(d.t);
  await chrome.storage.local.set({ tarea: { n: i ? i.number : 0, t: t && t < Date.now() + 864e5 ? t : 0, que: d ? String(d.que || '').slice(0, 200) : '' } });
}

/* =================== Parte de estado =================== */
// Un solo aviso, «[estado] …», que se va actualizando con cómo ha ido cada página, también si va bien.
const ESTADO = '[estado] Claude + Gemini';
let turno = Promise.resolve();
function estado(m) { const p = turno.then(() => ponerEstado(m)); turno = p.catch(() => {}); return p; }
async function ponerEstado(m) {
  const { gh = {}, partes = {}, caliente, planOculto } = await chrome.storage.local.get(['gh', 'partes', 'caliente', 'planOculto']);
  const k = m.site + ' · ' + m.kind, antes = partes[k];
  const firma = x => x && JSON.stringify([x.d.ver, Object.entries(x.d.checks).map(([a, v]) => a + v.st).sort(), x.d.limpieza && [x.d.limpieza.aLaVista, x.d.limpieza.error], x.d.memoria.claude, x.d.memoria.gemini, x.d.visto.notasOk, x.d.visto.sinNota, x.d.visto.error, x.d.visto.lista, x.d.visto.menu, (x.d.menu || {}).con, x.menu, Object.entries(x.d.planes || {}).map(([a, v]) => a + v.p + v.de)]);
  partes[k] = { d: m.d, caja: String(m.caja || '').slice(0, 13000), mensaje: String(m.mensaje || '').slice(0, 5000), menu: String(m.menu || '').slice(0, 9000), cab: String(m.cab || '').slice(0, 3000), t: Date.now() };
  await chrome.storage.local.set({ partes });
  if (!gh.token || !gh.repo) return { ok: false, msg: 'sin llave' };
  if (antes && firma(antes) === firma(partes[k]) && Date.now() - (gh.estadoAt || 0) < 30 * 60 * 1000) return { ok: true, igual: true };
  const body = textoEstado(partes, { caliente, planOculto });
  try {
    let r = null;
    if (gh.estadoN) r = await con(gh, '/issues/' + gh.estadoN, 'PATCH', { body, state: 'open' });
    if (!r || r.status === 404 || r.status === 410) {
      // ¿Hay ya uno de antes (otra instalación)? Se aprovecha
      const l = await con(gh, '/issues?state=all&per_page=100&sort=updated'), ya = l.ok ? (await l.json()).find(i => i.title === ESTADO) : null;
      r = ya ? await con(gh, '/issues/' + ya.number, 'PATCH', { body, state: 'open' }) : await con(gh, '/issues', 'POST', { title: ESTADO, body });
    }
    if (!r.ok) return { ok: false, msg: 'error ' + r.status };
    const j = await r.json(), g = (await chrome.storage.local.get('gh')).gh || gh;
    await chrome.storage.local.set({ gh: { ...g, estadoN: j.number, estadoAt: Date.now() } });
    return { ok: true, n: j.number };
  } catch (e) { return { ok: false, msg: 'sin conexión' }; }
}
function textoEstado(partes, { caliente: K, planOculto: O } = {}) {
  const V = { ok: '✓', aviso: '~', fallo: '✗' }, ks = Object.keys(partes).sort((a, b) => partes[b].t - partes[a].t), max = Math.max(...ks.map(k => partes[k].t));
  const fecha = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ') + 'Z';
  const conMenu = ks.find(k => partes[k].menu);   // una vez basta: el aviso tiene un tope de tamaño
  const out = ['<!-- estado-puente v1 -->', `Último parte: **${fecha(max)}** · app **${partes[ks[0]].d.ver}**`, ''];
  if (K) out.push(`Última puesta al día con la app abierta: de la ${K.de} a la ${K.a}, ${fecha(K.t)}`, '');
  if (O) out.push(`Leer el plan de Gemini en una ventana minimizada: ${O.r}, ${O.n} ${O.n === 1 ? 'vez' : 'veces'} con la ${O.ver}, ${fecha(O.fin || O.t)}`, '', ...(O.cab ? [FENCE, O.cab.split(FENCE).join("'''"), FENCE, ''] : []));
  for (const k of ks) {
    const p = partes[k], c = Object.entries(p.d.checks || {}), L = p.d.limpieza;
    out.push(`### ${k} · ${p.d.ver} · ${fecha(p.t)}`, c.map(([a, v]) => `${V[v.st] || '?'} ${a}${v.st !== 'ok' && v.como ? ` (${v.como})` : ''}`).join(' · ') || 'sin comprobar nada');
    if (L) out.push(`Puentes: a la vista ${L.aLaVista}, vistos ${L.vistos}, quitados ${L.quitados}, del borrador ${L.ls + L.idb}, sin poder quitar ${L.quedan || 0}${L.error ? ', error: ' + L.error : ''}`);
    const M = p.d.memoria, v = p.d.visto;
    out.push(`Memoria: Claude ${M.claude}, Gemini ${M.gemini}, tuyas ${M.tu}, sin pasar a Claude ${M.sinPasar}${M.buzon ? `, buzón ${M.buzon.t ? fecha(M.buzon.t) : 'sin leer'}${M.buzon.error ? ' (' + M.buzon.error + ')' : ''}` : ''}. Notas puestas ${v.notas}, confirmadas ${v.notasOk}${v.sinNota ? ', no puesta: ' + v.sinNota : ''}${v.lista ? '. Al pedirle la lista, ' + v.lista : ''}${v.menu ? '. Al cambiar de modelo, ' + v.menu : ''}${v.error ? '. ERRORES: ' + v.error : ''}`);
    const A = p.d.ias; if (A && k.startsWith('claude')) out.push(`Panel de IAs: datos del ${A.fecha}${A.sinFicha.length ? ', SIN FICHA: ' + A.sinFicha.join(', ') : ', todos los modelos de la cuenta tienen ficha'}`);
    const Q = Object.entries(p.d.planes || {}); if (Q.length) out.push('Planes: ' + Q.map(([a, v]) => `${NAME[a]} ${v.p} (${{ pagina: 'lo pone la página', tu: 'lo ha marcado él', quiza: 'solo se supone' }[v.de] || '?'})`).join(' · '));
    out.push('', '<details><summary>Datos y caja de escribir</summary>', '', FENCE + 'json', JSON.stringify(p.d, null, 1).split(FENCE).join("'''"), FENCE, '', FENCE, (p.caja || '(sin caja)').split(FENCE).join("'''"), FENCE, ...(p.mensaje ? ['', 'Un mensaje con archivos:', '', FENCE, p.mensaje.split(FENCE).join("'''"), FENCE] : []), ...(p.cab ? ['', p.d.planes && p.d.planes.gemini && p.d.planes.gemini.de === 'pagina' ? 'De dónde se ha leído su plan de Gemini:' : 'La parte de arriba de la página (aún no se ha podido leer qué plan tiene):', '', FENCE, p.cab.split(FENCE).join("'''"), FENCE] : []), ...(p.menu && k === conMenu ? ['', 'El menú de modelos de Claude:', '', FENCE, p.menu.split(FENCE).join("'''"), FENCE] : []), '</details>', '');
  }
  return out.join('\n').slice(0, 64000);
}

// Al actualizarse la app con Chrome cerrado, Chrome lee el manifest nuevo pero puede seguir
// ejecutando la copia guardada de ESTE archivo. Por eso se compara CODIGO (escrito aquí dentro)
// con la versión del manifest: si no coinciden, esta copia es vieja y hay que recargar.
async function selfReload() {
  if (CODIGO === chrome.runtime.getManifest().version) return;
  if (await PUENTE.puedeRecargar()) chrome.runtime.reload();
}
chrome.alarms.clear('selfReload'); // la usaba la 2.1.2
chrome.alarms.get('disco').then(a => { if (!a) schedule(); }).catch(() => {});
// Una sola vez: la palabra suelta «informes» se coló como dato al configurar los avisos
(async () => {
  const { mem, hecho27 } = await chrome.storage.local.get(['mem', 'hecho27']);
  if (hecho27) return;
  await chrome.storage.local.set({ hecho27: true, ...(Array.isArray(mem) ? { mem: mem.filter(m => !(m.by === 'tu' && PUENTE.norm(m.text) === 'informes')) } : {}) });
  await chrome.storage.local.remove(['juntar', 'avisoJuntar']);   // de la 2.6
})().catch(() => {}).finally(() => setTimeout(() => buzon(false).catch(() => {}), 1200));
// Una sola vez: restos de la recomendación de modelo, que se quitó en la 2.8
(async () => {
  const { cfg, hecho28, saludOk } = await chrome.storage.local.get(['cfg', 'hecho28', 'saludOk']);
  if (hecho28) return;
  if (cfg) delete cfg.recomendar;
  if (saludOk && saludOk.claude) delete saludOk.claude.recomendacion;
  await chrome.storage.local.set({ hecho28: true, ...(cfg ? { cfg } : {}), ...(saludOk ? { saludOk } : {}) });
})().catch(() => {});
// Normalmente lo pide antes la página (checkFondo en content.js), cuando ya está cargada. Esto es
// el plan B, con espera: recargar mientras se abre una página la dejaría sin la barra.
setTimeout(selfReload, 20000);
