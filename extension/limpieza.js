// Solo en claude.ai y antes de que cargue la página: quita los archivos «puente» que la app dejó en
// los borradores hasta la versión 2.5. No depende de cómo los dibuje Claude:
//  1. Los borra del borrador guardado en el navegador (localStorage e IndexedDB), antes de que la
//     página lo lea.
//  2. Si aun así salen, pulsa su botón de quitar.
//  3. Y mientras tanto, los esconde. Lo mismo en los mensajes antiguos que los llevaban.
// Al final mira si queda alguno A LA VISTA: eso es lo que cuenta para la revisión propia.
const LIMPIEZA = (() => {
  if (location.hostname !== 'claude.ai') return null;
  const E = { ls: 0, idb: 0, vistos: 0, quitados: 0, escondidos: 0, aLaVista: 0, rondas: 0, error: '', listo: false };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- 1. El borrador guardado ---------- */
  const ES = s => typeof s === 'string' && s.length < 120 && /^puente-(contexto|desde-(claude|gemini))(\.txt)?$/i.test(s.trim());
  const PISTA = /puente-(contexto|desde-)/i;
  const plano = o => o && typeof o === 'object' && !(o instanceof Blob) && !(o instanceof Date) && !ArrayBuffer.isView(o) && !(o instanceof ArrayBuffer);
  // Un archivo de los nuestros: el propio File, o una ficha con su nombre en una propiedad (o dentro de su
  // «file», «meta»…). Una lista de varias fichas NO lo es: ahí puede haber archivos tuyos.
  const directo = o => Object.values(o).some(v => ES(v) || (v instanceof File && ES(v.name)));
  const ENVOLTORIO = /^(file|archivo|attachment|upload|meta|metadata|data|info|blob|value|content|document|payload)$/i;
  function esPuente(o) {
    if (o instanceof File) return ES(o.name);
    if (!plano(o) || Array.isArray(o) || o instanceof Map || o instanceof Set) return false;
    return directo(o) || Object.entries(o).some(([k, v]) => ENVOLTORIO.test(k) && plano(v) && !Array.isArray(v) && !(v instanceof Map) && !(v instanceof Set) && directo(v));
  }
  const idsDe = (o, ids) => { if (plano(o)) for (const k of ['id', 'uuid', 'key', 'localId', 'clientId', 'file_uuid', 'fileId', 'tempId']) if (typeof o[k] === 'string' && o[k].length >= 5) ids.add(o[k]); };
  // Devuelve el valor limpio. c.n: cuántos se han quitado; c.ids: sus identificadores (para quitar las referencias)
  function limpio(v, c, nivel = 0) {
    if (nivel > 14 || v == null) return v;
    if (typeof v === 'string') {
      if (v.length > 20 && v.length < 3e7 && PISTA.test(v) && /^\s*[[{]/.test(v)) { try { const a = c.n, x = limpio(JSON.parse(v), c, nivel + 1); if (c.n !== a) return JSON.stringify(x); } catch (e) {} }
      return v;
    }
    if (!plano(v)) return v;
    if (Array.isArray(v)) {
      const out = [];
      for (const x of v) { if (esPuente(x) || ES(x)) { c.n++; idsDe(x, c.ids); } else out.push(limpio(x, c, nivel + 1)); }
      return out;
    }
    if (v instanceof Map) { const m = new Map(); for (const [k, x] of v) { if (esPuente(x)) { c.n++; idsDe(x, c.ids); if (typeof k === 'string' && k.length >= 2) c.claves.add(k); } else m.set(k, limpio(x, c, nivel + 1)); } return m; }
    if (v instanceof Set) { const m = new Set(); for (const x of v) { if (esPuente(x)) c.n++; else m.add(limpio(x, c, nivel + 1)); } return m; }
    for (const k of Object.keys(v)) {
      if (esPuente(v[k])) { c.n++; idsDe(v[k], c.ids); c.claves.add(k); delete v[k]; }
      else { const x = limpio(v[k], c, nivel + 1); if (x !== v[k]) v[k] = x; }
    }
    return v;
  }
  // Segunda pasada: quita de las listas los identificadores de lo borrado, para no dejar el borrador roto
  function sinReferencias(v, ids, nivel = 0) {
    if (nivel > 14 || !plano(v)) return v;
    if (Array.isArray(v)) return v.filter(x => !(typeof x === 'string' && ids.has(x))).map(x => sinReferencias(x, ids, nivel + 1));
    if (v instanceof Map) { for (const k of [...v.keys()]) if (ids.has(k)) v.delete(k); return v; }
    if (v instanceof Set) { for (const k of [...v]) if (ids.has(k)) v.delete(k); return v; }
    for (const k of Object.keys(v)) { if (ids.has(k)) delete v[k]; else v[k] = sinReferencias(v[k], ids, nivel + 1); }
    return v;
  }
  function pasada(v) {
    const c = { n: 0, ids: new Set(), claves: new Set() };
    let x = limpio(v, c);
    if (!c.n) return null;
    const ids = new Set([...c.ids, ...[...c.claves].filter(k => !/^(file|archivo|attachment|value|data|draft|item|document)s?$/i.test(k))]);
    if (ids.size) { if (typeof x === 'string') { try { x = JSON.stringify(sinReferencias(JSON.parse(x), ids)); } catch (e) {} } else x = sinReferencias(x, ids); }
    return { x, n: c.n, ids };
  }
  function almacenes() {
    for (const A of [localStorage, sessionStorage]) {
      try {
        for (const k of Object.keys(A)) {
          const v = A.getItem(k);
          if (!v || v.length > 3e7 || !PISTA.test(v)) continue;
          const p = pasada(v);
          if (p) { A.setItem(k, p.x); E.ls += p.n; }
        }
      } catch (e) { E.error = E.error || 'ls: ' + String(e).slice(0, 80); }
    }
  }
  const pide = r => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  async function base(nombre) {
    const db = await new Promise((ok, mal) => {
      const r = indexedDB.open(nombre);
      r.onupgradeneeded = () => { r.transaction.abort(); };   // no existía: no se crea nada
      r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); r.onblocked = () => mal(new Error('ocupada'));
    });
    db.onversionchange = () => db.close();
    try {
      const ids = new Set();
      for (const s of [...db.objectStoreNames]) {
        for (const vuelta of [1, 2]) {
          if (vuelta === 2 && !ids.size) break;
          const t = db.transaction(s, 'readwrite'), st = t.objectStore(s), fin = new Promise(r => { t.oncomplete = t.onabort = t.onerror = r; });
          await new Promise((ok, mal) => {
            const q = st.openCursor();
            q.onerror = () => mal(q.error);
            q.onsuccess = () => {
              const c = q.result; if (!c) return ok();
              try {
                if (vuelta === 1) {
                  if (esPuente(c.value)) { idsDe(c.value, ids); if (typeof c.primaryKey === 'string') ids.add(c.primaryKey); c.delete(); E.idb++; }
                  else { const p = pasada(c.value); if (p) { p.ids.forEach(i => ids.add(i)); c.update(p.x); E.idb += p.n; } }
                } else { const a = JSON.stringify(c.value, (k, v) => v instanceof Blob ? '' : v) || ''; if ([...ids].some(i => a.includes(i))) c.update(sinReferencias(c.value, ids)); }
              } catch (e) { E.error = E.error || 'idb: ' + String(e).slice(0, 80); }
              c.continue();
            };
          });
          await fin;
        }
      }
    } finally { db.close(); }
  }
  async function bases() {
    try { for (const d of await indexedDB.databases()) { try { await base(d.name); } catch (e) { E.error = E.error || 'idb ' + String(e && e.message || e).slice(0, 80); } } } catch (e) {}
  }

  /* ---------- 2 y 3. Los que ya se ven en la página ---------- */
  const caja = () => document.querySelector('[data-testid="chat-input"], div.ProseMirror[contenteditable="true"], [contenteditable="true"][role="textbox"]');
  function zona() {
    let z = caja(); if (!z) return null;
    const f = z.closest('form, fieldset'); if (f) return f.closest('form') || f;
    for (let k = 0; k < 8 && z.parentElement && z.parentElement !== document.body && z.parentElement.getBoundingClientRect().height < innerHeight * 0.6; k++) z = z.parentElement;
    return z;
  }
  // Está en la caja de escribir, o al menos fuera de los mensajes ya enviados
  const enCaja = f => { const z = zona(); for (let e = f; e; e = HONDO.padre(e)) { if (e === z) return true; if (e.matches && e.matches('[role="feed"], article, [data-testid="transcript-list"], [data-testid="transcript-row"], [data-testid="user-message"]')) return false; } return !document.querySelector('[data-testid="user-message"]'); };
  const seVe = f => { const a = e => !!(e.getClientRects && [...e.getClientRects()].some(r => r.width > 2 && r.height > 2)); return a(f) || HONDO.hijos(f).some(seVe); };
  let t0 = 0, ocupado = false, otra = false;
  const probados = new WeakMap();
  function mirar(desde) {
    const l = HONDO.fichas(desde || document.body);
    for (const f of l) if (!HONDO.escondidas.has(f)) { E.vistos++; E.escondidos++; HONDO.esconder(f); }
    HONDO.repasar();
    return l;
  }
  async function limpiar() {
    if (ocupado) { otra = true; return; }
    ocupado = true;
    try {
      if (!document.body) return;
      let l = mirar().filter(enCaja);
      for (let r = 0; r < 14 && l.length; r++) {
        E.rondas++;
        const foco = document.activeElement, antes = l.length;
        for (const f of l) {
          const n = probados.get(f) || 0; if (n > 3) continue;
          probados.set(f, n + 1);
          let b = HONDO.botonQuitar(f);
          if (!b) { HONDO.pasar(f); await sleep(40); b = HONDO.botonQuitar(f); }
          if (!b) continue;
          if (n % 2 === 0) b.click(); else HONDO.raton(b, ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
        }
        await sleep(180);
        l = mirar().filter(enCaja);
        E.quitados += Math.max(0, antes - l.length);
        if (foco && foco.isConnected && document.activeElement !== foco && foco === caja()) foco.focus();
        if (l.length && l.every(f => (probados.get(f) || 0) > 3)) break;
      }
      E.aLaVista = HONDO.fichas(document.body).filter(seVe).length;
      E.quedan = l.length;
    } catch (e) { E.error = E.error || 'dom: ' + String(e && e.message || e).slice(0, 100); }
    finally { ocupado = false; if (otra) { otra = false; pronto(200); } }
  }
  function pronto(ms) { clearTimeout(t0); t0 = setTimeout(limpiar, ms); }
  // En cuanto la página pinta algo en la caja (fuera del texto que escribes) se mira y se esconde en el
  // acto, antes de que el navegador llegue a dibujarlo. Lo que cambia en otros sitios se mira después.
  let ult = 0, coste = 0, cuadro = 0;
  const mo = new MutationObserver(ms => {
    const ed = caja(), z = zona();
    let toca = false, aqui = false;
    for (const m of ms) {
      const e = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (!e || e.id === 'puente-ia' || (ed && ed.contains(e))) continue;
      if (z && (z.contains(e) || [...m.addedNodes].some(n => n.contains && n.contains(z)))) { toca = aqui = true; break; }
      if (!(e.closest && e.closest('[data-testid*="assistant-message"], [data-testid="sidebar"]'))) toca = true;
    }
    if (!toca) return;
    const t = performance.now();
    const ya = () => { const a = performance.now(); try { const q = zona(); if (q) mirar(q); } catch (e) {} ult = performance.now(); coste = ult - a; };
    // Si se acaba de mirar, se vuelve a mirar justo antes del siguiente dibujado: nunca se pinta sin haber mirado
    if (aqui) { if (t - ult > coste * 3) ya(); else if (!cuadro) cuadro = requestAnimationFrame(() => { cuadro = 0; ya(); }); }
    pronto(120);
  });

  almacenes();
  mo.observe(document.documentElement, { childList: true, subtree: true });
  const idb = bases();
  // Repasos sueltos por si algo entra sin tocar la página (borradores que llegan tarde)
  for (const ms of [400, 1200, 2500, 5000, 9000]) setTimeout(limpiar, ms);
  setTimeout(() => { E.listo = true; }, 9600);
  return { estado: E, limpiar, zona, seVe, idb, _pasada: pasada };
})();
