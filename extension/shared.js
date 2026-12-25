// Datos comunes de la app: memoria compartida (con quién guardó cada cosa),
// instrucciones, chats compartidos, proyectos enlazados y ajustes.
// Todo se guarda en este ordenador, dentro del perfil de la app.
const PUENTE = (() => {
  const S = chrome.storage.local;
  const REPO = 'muhammad112000iprefernottosay-collab/claude-gemini-app';
  const INFORMES = 'muhammad112000iprefernottosay-collab/claude-gemini-informes';
  const MARK = '⟦Puente⟧';
  const END = '⟦/Puente⟧';
  const NAME = { claude: 'Claude', gemini: 'Gemini', tu: 'Tú' };
  const DEF = { ctx: true, capture: true, back: true, barPos: null, barMin: false, lastVer: '' };
  const KEYS = ['mem', 'gone', 'cfg', 'instr', 'chats', 'projects', 'limits', 'update', 'away', 'sabe', 'buzon', 'tarea', 'planes', 'gh', 'perfilPlan'];
  const norm = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').replace(/[.;,:!¡¿?\s]+$/g, '').trim();
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  async function get() {
    const d = await S.get(KEYS);
    return {
      mem: Array.isArray(d.mem) ? d.mem : [],
      gone: Array.isArray(d.gone) ? d.gone : [],
      cfg: { ...DEF, ...(d.cfg || {}) },
      instr: typeof d.instr === 'string' ? d.instr : '',
      chats: d.chats && typeof d.chats === 'object' ? d.chats : {},
      projects: Array.isArray(d.projects) ? d.projects : [],
      limits: d.limits && typeof d.limits === 'object' ? d.limits : {},
      update: d.update || null,
      away: d.away || null,
      sabe: d.sabe || {},
      buzon: d.buzon || null,
      tarea: d.tarea || null,
      planes: d.planes && typeof d.planes === 'object' ? d.planes : {},
      perfilPlan: d.perfilPlan && typeof d.perfilPlan === 'object' ? d.perfilPlan : {},   // lo que marcas en «Planes»
      ghOk: !!(d.gh && d.gh.token && d.gh.status === 'ok')   // la llave en sí no sale de aquí
    };
  }
  // Freno para no entrar en un bucle de recargas: como mucho 3 por versión cada hora
  async function puedeRecargar() {
    const ver = chrome.runtime.getManifest().version;
    const { recargas } = await S.get('recargas');
    const t = (recargas && recargas.ver === ver ? recargas.t : []).filter(x => Date.now() - x < 3600 * 1000);
    if (t.length >= 3) return false;
    await S.set({ recargas: { ver, t: t.concat(Date.now()) } });
    return true;
  }
  async function save(obj) {
    try { await S.set(obj); }
    catch (e) { throw new Error('No se ha podido guardar: ' + (e && e.message || e)); }
  }
  function clean(t) {
    return String(t || '')
      .replace(/^\s*(?:[-•*·]|\d+[.)])\s*/, '')
      .replace(/^\s*\**\s*recordar\s*\**\s*:\s*/i, '')
      .replace(/^\((claude|gemini|yo|tú|tu)\)\s*/i, '')
      .replace(/\*\*/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 300);
  }

  /* ---------- Memoria ---------- */
  // by: 'claude' | 'gemini' (lo guardó esa IA) | 'tu' (lo añadiste tú)
  async function addMem(texts, by, k = 'd') {
    const { mem, gone } = await get();
    const have = new Set(mem.map(m => norm(m.text)));
    const goneSet = new Set(gone);
    const added = [];
    for (const raw of texts) {
      const t = clean(raw);
      if (t.length < 2) continue;
      const n = norm(t);
      if (have.has(n)) continue;
      if (by !== 'tu' && goneSet.has(n)) continue;
      mem.push({ id: newId(), text: t, t: Date.now(), by, k });
      have.add(n);
      added.push(t);
    }
    if (added.length) await save({ mem });
    return added;
  }
  async function delMem(id) {
    const { mem, gone } = await get();
    const it = mem.find(m => m.id === id);
    if (!it) return;
    const n = norm(it.text);
    await save({ mem: mem.filter(m => m.id !== id), gone: [...gone.filter(x => x !== n), n].slice(-300) });
  }
  async function editMem(id, text) {
    const { mem } = await get();
    const it = mem.find(m => m.id === id);
    if (!it) return;
    const t = clean(text);
    if (!t) return delMem(id);
    it.text = t;
    await save({ mem });
  }
  async function clearMem() {
    const { mem, gone } = await get();
    await save({ mem: [], gone: [...gone, ...mem.map(m => norm(m.text))].slice(-300) });
  }
  async function setCfg(patch) {
    const { cfg } = await get();
    await save({ cfg: { ...cfg, ...patch } });
  }

  /* ---------- Chats compartidos ---------- */
  // chat = { id, title, claude: '/chat/…' | null, gemini: '/app/…' | null,
  //          log: { claude: [turnos], gemini: [turnos] }, seen: { claude: n, gemini: n },
  //          project: id | null, t }
  function newChat(title) {
    return { id: newId(), title: title || 'Chat compartido', claude: null, gemini: null, log: { claude: [], gemini: [] }, seen: { claude: 0, gemini: 0 }, project: null, t: Date.now() };
  }
  async function putChat(chat) {
    const { chats } = await get();
    chat.t = Date.now();
    chats[chat.id] = chat;
    const ids = Object.keys(chats).sort((a, b) => chats[b].t - chats[a].t);
    for (const id of ids.slice(400)) delete chats[id];
    await save({ chats });
    return chat;
  }
  async function delChat(id) {
    const { chats } = await get();
    delete chats[id];
    await save({ chats });
  }
  function findChat(chats, site, path) {
    if (!path) return null;
    return Object.values(chats).find(c => c[site] === path) || null;
  }

  /* ---------- Proyectos enlazados ---------- */
  async function putProject(p) {
    const { projects } = await get();
    const i = projects.findIndex(x => x.id === p.id);
    if (i > -1) projects[i] = p; else projects.push(p);
    await save({ projects });
    return p;
  }
  async function delProject(id) {
    const { projects, chats } = await get();
    for (const c of Object.values(chats)) if (c.project === id) c.project = null;
    await save({ projects: projects.filter(p => p.id !== id), chats });
  }

  /* ---------- Conversación que se pasa a la otra IA ---------- */
  // Lo que recibe la otra IA al pasarle una conversación. o: { header, conv:{site, turns}, nota }
  // nota: la de sincro.js con lo que se sabe de ti (ya viene con sus marcas; aquí se quitan)
  function block(o) {
    const out = [MARK + ' ' + o.header + ' Lo añade mi app automáticamente: tenlo en cuenta, pero no lo comentes ni lo resumas.'];
    if (o.nota) out.push(o.nota.replace(MARK, '').replace(END, '').trim());
    if (o.conv && o.conv.turns.length) {
      const name = NAME[o.conv.site];
      let conv = o.conv.turns.map(t => (t.role === 'user' ? 'Yo: ' : name + ': ') + t.text).join('\n\n');
      const MAX = 30000; let cut = false;
      if (conv.length > MAX) { conv = conv.slice(conv.length - MAX); const i = conv.indexOf('\n\n'); if (i > -1) conv = conv.slice(i + 2); cut = true; }
      out.push(`[Conversación con ${name}${cut ? ', sin los mensajes más antiguos' : ''}]\n` + conv);
    }
    out.push(END);
    return out.join('\n\n');
  }
  // Separa lo que escribió la persona de lo que añadió la app, vaya delante o detrás
  function stripBlock(text) {
    const t = String(text || ''), i = t.indexOf(MARK);
    if (i < 0) return { had: false, rest: t };
    const j = t.lastIndexOf(END);
    return { had: true, rest: (t.slice(0, i).trim() + '\n\n' + (j > i ? t.slice(j + END.length).trim() : '')).trim() };
  }

  function cmpVer(a, b) {
    const pa = String(a || '0').split('.').map(n => parseInt(n, 10) || 0);
    const pb = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  return { puedeRecargar, REPO, INFORMES, MARK, END, NAME, DEF, get, save, clean, norm, newId, addMem, delMem, editMem, clearMem, setCfg,
    newChat, putChat, delChat, findChat, putProject, delProject, block, stripBlock, cmpVer };
})();
