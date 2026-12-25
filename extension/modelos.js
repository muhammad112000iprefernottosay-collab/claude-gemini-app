// Modelo y esfuerzo en Claude: leer los que hay puestos y cambiarlos con el propio menú de Claude.
// poner() solo se llama cuando el usuario pulsa una casilla del selector rápido.
const MODELOS = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const normal = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

  /* ---------- Leer el modelo puesto ---------- */
  const FAM = ['haiku', 'sonnet', 'opus', 'fable', 'mythos'];
  const NIVEL = ['bajo', 'medio', 'alto', 'extra', 'max'];
  const NIVEL_NOMBRE = { bajo: 'Bajo', medio: 'Medio', alto: 'Alto', extra: 'Extra alto', max: 'Máximo' };
  function nivelDe(t) {
    const n = normal(t).replace(/^(effort|esfuerzo)\s*:?\s*/, '');
    if (/^(extra|xhigh|muy alto|x-high)/.test(n)) return 'extra';
    if (/^(max|maximo|maxima)\b/.test(n)) return 'max';
    if (/^(low|bajo|baja)\b/.test(n)) return 'bajo';
    if (/^(medium|medio|media)\b/.test(n)) return 'medio';
    if (/^(high|alto|alta)\b/.test(n)) return 'alto';
    return null;
  }
  function modeloDe(t) {
    const m = String(t || '').match(/^\s*(?:claude\s+)?(haiku|sonnet|opus|fable|mythos)\s*(\d+(?:\.\d+)?)?/i);
    return m ? { fam: m[1].toLowerCase(), ver: m[2] || '', nombre: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + (m[2] ? ' ' + m[2] : ''), resto: String(t).slice(m[0].length) } : null;
  }
  // El nombre interno que Claude pone en cada fila: claude-opus-5-6, claude-3-opus-20240229…
  function deId(id) {
    const p = String(id || '').toLowerCase().replace(/\[.*$/, '').split(/[^a-z0-9]+/), i = p.findIndex(x => FAM.includes(x)); if (i < 0) return null;
    const n = x => /^\d{1,2}$/.test(x || ''), v = [];
    for (let k = i + 1; n(p[k]); k++) v.push(p[k]);
    if (!v.length) for (let k = i - 1; n(p[k]); k--) v.unshift(p[k]);
    const ver = v.join('.');
    return { fam: p[i], ver, nombre: p[i][0].toUpperCase() + p[i].slice(1) + (ver ? ' ' + ver : ''), resto: '' };
  }
  const boton = () => PIEZAS.one('model');
  function leer() {
    const b = boton(); if (!b) return null;
    const t = (b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim() || b.getAttribute('aria-label') || '';
    const i = t.search(/haiku|sonnet|opus|fable|mythos/i);
    const m = i >= 0 ? modeloDe(t.slice(i)) : null;
    if (!m) return null;
    return { fam: m.fam, ver: m.ver, nombre: m.nombre, niv: nivelDe(m.resto.replace(/^[\s·•,:-]+/, '')) };
  }
  const clave = x => x ? `${x.fam} ${x.ver} ${x.niv || '-'}` : '';
  const texto = x => x ? x.nombre + (x.niv ? ' · ' + NIVEL_NOMBRE[x.niv] : '') : '';

  /* ---------- Cambiarlo con el menú de Claude ---------- */
  const MENU = '[role="menu"], [role="listbox"], [role="dialog"], [data-radix-popper-content-wrapper], [data-base-ui-portal]';
  const ITEM = '[role^="menuitem"], [role="option"], [role="radio"], [role="switch"], button';
  const apagado = el => el.getAttribute('aria-disabled') === 'true' || !!el.disabled || el.hasAttribute('data-disabled');
  const usable = el => PIEZAS.visible(el) && !apagado(el);
  const rotulo = el => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  let previos = new Set();     // menús o diálogos que ya estaban abiertos: no se tocan
  const avisito = m => !!m.closest('[class*="toast" i]');   // los avisos que salen y se van solos
  const menus = () => [...document.querySelectorAll(MENU)].filter(m => PIEZAS.visible(m) && !previos.has(m) && !avisito(m));
  function items(todos) {
    const s = new Set();
    for (const m of menus()) for (const i of m.querySelectorAll(ITEM)) if (todos ? PIEZAS.visible(i) : usable(i)) s.add(i);
    return [...s];
  }
  // Leer la lista se deja a medias en cuanto el usuario elige algo: lo suyo va primero
  let leyendo = false, suelto = false;
  const soltar = () => { if (leyendo) suelto = true; };
  async function espera(f, ms) {
    const fin = Date.now() + ms;
    for (;;) { const r = f(); if (r) return r; if (suelto || Date.now() > fin) return null; await sleep(25); }
  }
  function raton(el, tipos) {
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerType: 'mouse', pointerId: 1, isPrimary: true };
    for (const t of tipos) el.dispatchEvent(t.startsWith('pointer') ? new PointerEvent(t, { ...o, buttons: t === 'pointerdown' ? 1 : 0 }) : new MouseEvent(t, { ...o, buttons: t === 'mousedown' ? 1 : 0 }));
  }
  const tecla = (el, key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true, composed: true }));
  async function abrir() {
    if (items().length) return true;
    const b = boton(); if (!b) return false;
    b.click();
    if (await espera(() => items().length, 350)) return true;
    raton(b, ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
    if (await espera(() => items().length, 450)) return true;
    b.focus(); tecla(b, 'Enter');
    return !!(await espera(() => items().length, 350));
  }
  async function cerrar() {
    for (let i = 0; i < 4 && menus().length; i++) {
      const m = menus().pop();
      const a = document.activeElement;
      tecla(a && m.contains(a) ? a : m, 'Escape');
      if (await espera(() => !menus().length, 200)) return;
      if (i >= 2) raton(document.body, ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
    }
  }
  async function pulsar(el) { el.click(); await sleep(30); }
  // Claude dibuja su menú por partes: primero una fila y, un poco después, el resto. No se puede decir
  // que algo no está hasta que el menú lleva «calma» ms sin cambiar.
  async function quieto(listo, calma) {
    const fin = Date.now() + calma * 4 + 600; let antes = null, desde = Date.now();
    for (;;) {
      const r = listo(); if (r) return r;
      const f = menus().map(m => m.getElementsByTagName('*').length + ',' + (m.textContent || '').length).join('|');
      if (f !== antes) { antes = f; desde = Date.now(); }
      if (suelto || Date.now() - desde >= calma || Date.now() > fin) return null;
      await sleep(25);
    }
  }
  const esSub = el => el.hasAttribute('aria-haspopup');
  // Filas de modelos. Si llevan el nombre interno, mandan ellas: así no se cuela un aviso que empiece por
  // «Fable…». Con todos: también las que Claude enseña apagadas.
  function itemsModelo(todos) {
    const l = [];
    for (const el of items(todos)) {
      if (esSub(el)) continue;
      const d = el.hasAttribute('data-model-id') ? el : el.querySelector('[data-model-id]'), id = d && deId(d.getAttribute('data-model-id')), t = modeloDe(rotulo(el));
      if (!id && (!t || nivelDe(t.resto.replace(/^[\s·•,:-]+/, '')))) continue;
      // Del texto sale la versión que ve el usuario; el nombre interno decide si el texto no la lleva
      l.push({ el, id: !!id, m: t && t.ver && (!id || t.fam === id.fam) ? t : id || t, apagado: apagado(el) });
    }
    return l.some(x => x.id) ? l.filter(x => x.id) : l;
  }
  const itemsNivel = () => items().map(el => ({ el, niv: nivelDe(rotulo(el)) })).filter(x => x.niv && !/^(effort|esfuerzo)/.test(normal(rotulo(x.el))));
  const num = v => v.split('.').reduce((a, n, i) => a + (+n || 0) / 100 ** i, 0);
  function elegirModelo(q) {
    const c = itemsModelo().filter(x => x.m.fam === q.fam);
    if (q.ver) return c.find(x => x.m.ver === q.ver) || null;
    return c.sort((a, b) => num(b.m.ver) - num(a.m.ver))[0] || null;
  }
  async function abrirSub(re, listo, calma) {
    const it = items().find(el => re.test(normal(rotulo(el)))); if (!it) return false;
    await pulsar(it);
    if (await quieto(listo, Math.max(calma, 300))) return true;
    if (!it.isConnected) return false;
    raton(it, ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']);
    if (await quieto(listo, 400)) return true;
    it.focus(); tecla(it, 'ArrowRight');
    return !!(await quieto(listo, 160));
  }
  const RE_ESF = /^(effort|esfuerzo)/, RE_MAS = /^(more models|mas modelos|otros modelos|all models|todos los modelos|modelos?\b|models?\b)/;
  // «Esfuerzo» y «Más modelos» van al final del menú: si ya están, el menú está entero
  const entero = listo => quieto(() => (listo && listo()) || items().some(esSub), 700);
  // Despliega las listas de modelos escondidas hasta que se cumpla listo()
  async function verModelos(listo, calma) {
    await entero(listo); if (listo()) return true;
    if (await abrirSub(RE_MAS, listo, calma)) return true;
    for (const it of items().filter(el => esSub(el) && !RE_ESF.test(normal(rotulo(el))) && !RE_MAS.test(normal(rotulo(el))))) {
      const t = normal(rotulo(it));
      if (await abrirSub({ test: x => x === t }, listo, calma)) return true;
    }
    return !!listo();
  }
  // Lo que se ha visto en el menú: { modelos: [nombres], niveles: { nombre: [...] } }
  let visto = { modelos: [], niveles: {} };
  const apuntaModelos = () => { visto.modelos = [...new Set(visto.modelos.concat(itemsModelo().map(x => x.m.nombre)))]; };
  const apuntaNiveles = () => { const a = leer(), n = itemsNivel().map(x => x.niv); if (a && n.length > 1) visto.niveles[a.nombre] = [...new Set(n)]; };
  async function verNiveles(calma) {
    const listo = () => itemsNivel().length > 1;
    // Con «Esfuerzo» ya en el menú no hace falta esperar a que se quede quieto
    await quieto(() => listo() || items().some(el => RE_ESF.test(normal(rotulo(el)))), 700);
    if (!listo() && !await abrirSub(RE_ESF, listo, calma)) return false;
    await quieto(() => false, 60);   // esa lista también puede llegar por partes
    return true;
  }

  let ocupado = false, foto = '', fotoMenu = '', pasos = [], destapar = () => {};
  const paso = t => { pasos.push(`${Math.round(performance.now() - pasos.t0)} ms ${t}`); };
  const cuenta = () => { const l = itemsModelo(true); return `${l.length} modelos${l.some(x => x.apagado) ? ` (${l.filter(x => x.apagado).map(x => x.m.nombre).join(', ')} sin poder pulsarse)` : ''}`; };
  // El menú tal como está ahora (sin nada tuyo), para poder arreglar la app si un día cambia
  function retrato() {
    const ms = menus(); fotoMenu = ms.filter(m => !ms.some(o => o !== m && o.contains(m))).map(m => PIEZAS.snapshot(260, 9000, m)).join('\n\n') || fotoMenu;
  }
  // Oculta el menú mientras se usa, para que no parpadee
  function tapar() {
    const s = document.createElement('style');
    s.textContent = `${MENU}{opacity:0!important;transition:none!important;animation:none!important}`;
    document.documentElement.appendChild(s);
    return () => s.remove();
  }
  async function conMenu(f) {
    if (ocupado) return { ok: false, motivo: 'ocupado' };
    ocupado = true; foto = fotoMenu = ''; visto = { modelos: [], niveles: {} }; pasos = []; pasos.t0 = performance.now();
    previos = new Set([...document.querySelectorAll(MENU)].filter(m => PIEZAS.visible(m)));
    destapar = tapar();
    let r = null; suelto = false;
    try { r = await f(); return r; }
    catch (e) { return fallo(String(e && e.message || e)); }
    // Si Claude está preguntando algo, su ventana se queda abierta y a la vista: contesta el usuario
    finally { leyendo = suelto = false; if (!(r && r.pregunta)) await cerrar(); destapar(); ocupado = false; }
  }
  // La página entera puede no caber en el aviso: la caja, que es donde están los botones, va delante
  const caja = () => { const z = PIEZAS.zona(); return z ? PIEZAS.snapshot(300, 10000, z) : '(no la encuentro)'; };
  const fallo = motivo => {
    paso(motivo);
    try { retrato(); foto = `PASOS: ${pasos.join(' → ')}\n\nMENÚ DE CLAUDE:\n${fotoMenu || '(no se llegó a abrir)'}\n\nCAJA DE ESCRIBIR:\n${caja()}\n\nPÁGINA:\n${PIEZAS.snapshot(900, 30000)}`; } catch (e) {}
    return { ok: false, motivo, ahora: leer() };
  };
  const PACIENCIA = [160, 450, 900];   // cada intento espera más a que el menú termine de dibujarse
  // Ventanas que abre Claude para preguntar algo (por ejemplo, que ese modelo se paga aparte)
  const ventanas = () => [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].filter(d => PIEZAS.visible(d) && !avisito(d) && !d.querySelector('[data-model-id]'));
  async function elegir(q) {
    let a = leer(), x = null, abierto = false, off = null;
    for (const calma of PACIENCIA) {
      if (await abrir()) {
        abierto = true;
        await verModelos(() => elegirModelo(q), calma);
        x = elegirModelo(q); apuntaModelos(); retrato(); paso(`${calma}: ${cuenta()}`);
        if (x) break;
        off = itemsModelo(true).find(y => y.apagado && y.m.fam === q.fam && (!q.ver || y.m.ver === q.ver));
        if (off && calma > PACIENCIA[0]) break;
      }
      await cerrar(); await sleep(150);
    }
    if (!abierto) return fallo('no se abre el menú del modelo');
    if (!x && off) return { ok: false, apagado: true, motivo: 'Claude lo enseña apagado en su menú', ahora: leer() };
    if (!x) return { ...fallo('no encuentro ' + q.fam + ' ' + (q.ver || '') + ' en el menú'), falta: true };
    const quiero = x.m, antes = new Set(ventanas()), pregunta = () => ventanas().some(v => !antes.has(v));
    await pulsar(x.el);
    const cambia = () => { a = leer(); return !!a && a.fam === quiero.fam && (!quiero.ver || !a.ver || a.ver === quiero.ver); };
    const hecho = await espera(() => cambia() || pregunta(), 2500);
    if (hecho) await espera(pregunta, 120);   // la ventana puede salir un instante después de cambiar
    if (pregunta()) { destapar(); return { ok: false, pregunta: true, motivo: 'Claude pregunta algo antes de ponerlo', ahora: leer() }; }
    if (!hecho) return fallo('he elegido el modelo y no ha cambiado');
    return { ok: true, ahora: a };
  }
  async function nivelar(q) {
    let hay = [];
    for (const calma of PACIENCIA) {
      if (await abrir() && await verNiveles(calma)) { hay = itemsNivel(); apuntaNiveles(); paso(`${calma}: ${hay.length} esfuerzos`); if (hay.some(h => h.niv === q.niv) || calma > PACIENCIA[0]) break; }
      else { retrato(); paso(`${calma}: sin esfuerzos, ${cuenta()}`); }   // la foto, antes de cerrar el menú
      await cerrar(); await sleep(150);
    }
    if (!hay.length) return fallo('no encuentro los niveles de esfuerzo');
    // Si ese nivel no existe en este modelo, el más cercano por debajo
    let niv = q.niv; while (niv && !hay.some(h => h.niv === niv)) niv = NIVEL[NIVEL.indexOf(niv) - 1];
    if (!niv) return fallo('no está el esfuerzo ' + q.niv);
    if (niv === (leer() || {}).niv) return { ok: true, ahora: leer() };
    await pulsar(hay.find(h => h.niv === niv).el);
    let a = null;
    if (!await espera(() => { a = leer(); return a && a.niv === niv; }, 2000)) return fallo('he elegido el esfuerzo y no ha cambiado');
    return { ok: true, ahora: a };
  }
  // q: { fam, ver?, niv? }. Sin versión, la más nueva que haya. Comprueba que ha quedado puesto.
  function poner(q) {
    return conMenu(async () => {
      let a = leer(); if (!a) return fallo('no encuentro el botón del modelo');
      if (a.fam !== q.fam || (q.ver && a.ver !== q.ver)) { const r = await elegir(q); if (!r.ok) return r; a = r.ahora; }
      if (q.niv && a.niv !== q.niv) { const r = await nivelar(q); if (!r.ok) return r; a = r.ahora; }
      return { ok: true, ahora: a };
    });
  }
  // Lee la lista completa de modelos, sin cambiar nada (para que el selector los tenga todos)
  function mirar() {
    return conMenu(async () => {
      leyendo = true;
      if (!leer()) return fallo('no encuentro el botón del modelo');
      const abierto = await abrir(); if (suelto) return { ok: false, soltado: true };
      if (!abierto) return fallo('no se abre el menú del modelo');
      await entero(); await quieto(() => false, 100);
      const n = itemsModelo().length;
      if (!suelto) await verModelos(() => itemsModelo().length > n, 160);
      await quieto(() => false, 200); if (suelto) return { ok: false, soltado: true };
      apuntaModelos(); retrato();
      return visto.modelos.length ? { ok: true } : fallo('no reconozco los modelos del menú');
    });
  }
  // Abre el menú normal de Claude, a la vista
  const abrirNormal = () => { previos = new Set(); return abrir(); };
  return { normal, leer, poner, mirar, soltar, abrirNormal, modeloDe, deId, clave, texto, FAM, NIVEL, num, NIVEL_NOMBRE, get ocupado() { return ocupado; }, get foto() { return foto; }, get fotoMenu() { return fotoMenu; }, get visto() { return visto; } };
})();
