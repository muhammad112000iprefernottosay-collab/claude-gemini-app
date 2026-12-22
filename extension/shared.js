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
  const DEF = { mode: 'auto', ctx: true, capture: true, back: true, countdown: 5, barPos: null, barMin: false, lastVer: '', autoModelo: true, askGrande: true, updToast: '' };
  const KEYS = ['mem', 'gone', 'cfg', 'instr', 'chats', 'projects', 'limits', 'update', 'away'];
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
      away: d.away || null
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
  async function addMem(texts, by) {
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
      mem.push({ id: newId(), text: t, t: Date.now(), by });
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

  /* ---------- Bloque de contexto que reciben las IAs ---------- */
  function memLines(mem) {
    const who = { claude: 'Claude', gemini: 'Gemini', tu: 'yo' };
    return mem.map(m => `- (${who[m.by] || 'yo'}) ${m.text}`).join('\n');
  }
  // parts: { header, instr, mem, project, conv:{site, turns}, withMem }
  function block(o) {
    const out = [MARK + ' ' + (o.header || 'Contexto compartido entre Claude y Gemini.') +
      ' Lo añade mi app automáticamente: tenlo en cuenta, pero no lo comentes ni lo resumas.'];
    if (o.withMem) {
      if (o.instr && o.instr.trim()) out.push('[Mis instrucciones para las dos IAs]\n' + o.instr.trim());
      if (o.project && o.project.instr && o.project.instr.trim()) out.push(`[Instrucciones del proyecto «${o.project.name}»]\n` + o.project.instr.trim());
      out.push(o.mem && o.mem.length
        ? '[Lo que sabéis de mí. Entre paréntesis, quién lo guardó]\n' + memLines(o.mem)
        : '[Lo que sabéis de mí: todavía no hay nada guardado]');
      out.push('Si te cuento algo nuevo y duradero sobre mí, termina tu respuesta con una línea que empiece por «Recordar:» seguida del dato. Si te pregunto qué recuerdas de mí, incluye también estos datos y di quién guardó cada uno.');
    }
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
  // Separa lo que escribió la persona del bloque de contexto
  function stripBlock(text) {
    const t = String(text || '');
    if (!t.includes(MARK)) return { had: false, rest: t };
    const i = t.lastIndexOf(END);
    return { had: true, rest: i > -1 ? t.slice(i + END.length).trim() : '' };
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
    newChat, putChat, delChat, findChat, putProject, delProject, block, stripBlock, memLines, cmpVer };
})();
