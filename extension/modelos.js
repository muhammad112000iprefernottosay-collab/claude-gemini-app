// Modelo y esfuerzo en Claude: leer los que hay puestos y cambiarlos con el propio menú de Claude.
// poner() solo se llama cuando el usuario pulsa una casilla del selector rápido o la recomendación.
// Qué recomendar lo decide recomendar.js.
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
  const usable = el => PIEZAS.visible(el) && el.getAttribute('aria-disabled') !== 'true' && !el.disabled && !el.hasAttribute('data-disabled');
  const rotulo = el => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  let previos = new Set();     // menús o diálogos que ya estaban abiertos: no se tocan
  const menus = () => [...document.querySelectorAll(MENU)].filter(m => PIEZAS.visible(m) && !previos.has(m));
  function items() {
    const s = new Set();
    for (const m of menus()) for (const i of m.querySelectorAll(ITEM)) if (usable(i)) s.add(i);
    return [...s];
  }
  async function espera(f, ms) {
    const fin = Date.now() + ms;
    for (;;) { const r = f(); if (r) return r; if (Date.now() > fin) return null; await sleep(25); }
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
  const esSub = el => el.hasAttribute('aria-haspopup');
  const itemsModelo = () => items().filter(el => !esSub(el)).map(el => ({ el, m: modeloDe(rotulo(el)) })).filter(x => x.m && !nivelDe(x.m.resto.replace(/^[\s·•,:-]+/, '')));
  const itemsNivel = () => items().map(el => ({ el, niv: nivelDe(rotulo(el)) })).filter(x => x.niv && !/^(effort|esfuerzo)/.test(normal(rotulo(x.el))));
  const num = v => v.split('.').reduce((a, n, i) => a + (+n || 0) / 100 ** i, 0);
  function elegirModelo(q) {
    const c = itemsModelo().filter(x => x.m.fam === q.fam);
    if (q.ver) return c.find(x => x.m.ver === q.ver) || null;
    return c.sort((a, b) => num(b.m.ver) - num(a.m.ver))[0] || null;
  }
  async function abrirSub(re, listo) {
    const it = items().find(el => re.test(normal(rotulo(el)))); if (!it) return false;
    await pulsar(it);
    if (await espera(listo, 350)) return true;
    if (!it.isConnected) return false;
    raton(it, ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']);
    if (await espera(listo, 500)) return true;
    it.focus(); tecla(it, 'ArrowRight');
    return !!(await espera(listo, 400));
  }
  const RE_ESF = /^(effort|esfuerzo)/, RE_MAS = /^(more models|mas modelos|otros modelos|all models|todos los modelos|modelos?\b|models?\b)/;
  // Despliega las listas de modelos escondidas hasta que se cumpla listo()
  async function verModelos(listo) {
    if (listo()) return true;
    if (await abrirSub(RE_MAS, listo)) return true;
    for (const it of items().filter(el => esSub(el) && !RE_ESF.test(normal(rotulo(el))) && !RE_MAS.test(normal(rotulo(el))))) {
      const t = normal(rotulo(it));
      if (await abrirSub({ test: x => x === t }, listo)) return true;
    }
    return !!listo();
  }
  // Lo que se ha visto en el menú: { modelos: [nombres], niveles: { nombre: [...] } }
  let visto = { modelos: [], niveles: {} };
  const apuntaModelos = () => { visto.modelos = [...new Set(visto.modelos.concat(itemsModelo().map(x => x.m.nombre)))]; };
  const apuntaNiveles = () => { const a = leer(), n = itemsNivel().map(x => x.niv); if (a && n.length > 1) visto.niveles[a.nombre] = [...new Set(n)]; };
  async function verNiveles() {
    if (itemsNivel().length > 1) return true;
    return abrirSub(RE_ESF, () => itemsNivel().length > 1);
  }

  let ocupado = false, foto = '';
  // Oculta el menú mientras se usa, para que no parpadee
  function tapar() {
    const s = document.createElement('style');
    s.textContent = `${MENU}{opacity:0!important;transition:none!important;animation:none!important}`;
    document.documentElement.appendChild(s);
    return () => s.remove();
  }
  async function conMenu(f) {
    if (ocupado) return { ok: false, motivo: 'ocupado' };
    ocupado = true; foto = ''; visto = { modelos: [], niveles: {} };
    previos = new Set([...document.querySelectorAll(MENU)].filter(m => PIEZAS.visible(m)));
    const destapar = tapar();
    try { return await f(); }
    catch (e) { return { ok: false, motivo: String(e && e.message || e) }; }
    finally { await cerrar(); destapar(); ocupado = false; }
  }
  const fallo = motivo => { try { foto = PIEZAS.snapshot(); } catch (e) {} return { ok: false, motivo, ahora: leer() }; };
  // q: { fam, ver?, niv? }. Sin versión, la más nueva que haya. Comprueba que ha quedado puesto.
  function poner(q) {
    return conMenu(async () => {
      let a = leer(); if (!a) return fallo('no encuentro el botón del modelo');
      if (a.fam !== q.fam || (q.ver && a.ver !== q.ver)) {
        if (!await abrir()) return fallo('no se abre el menú del modelo');
        await verModelos(() => elegirModelo(q));
        apuntaModelos();
        const x = elegirModelo(q);
        if (!x) return { ...fallo('no encuentro ' + q.fam + ' ' + (q.ver || '') + ' en el menú'), falta: true };
        const quiero = x.m;
        await pulsar(x.el);
        if (!await espera(() => { a = leer(); return a && a.fam === quiero.fam && a.ver === quiero.ver; }, 1500)) return fallo('he elegido el modelo y no ha cambiado');
      }
      if (q.niv && a.niv !== q.niv) {
        if (!await abrir()) return fallo('no se abre el menú del modelo');
        if (!await verNiveles()) return fallo('no encuentro los niveles de esfuerzo');
        const hay = itemsNivel(); apuntaNiveles();
        // Si ese nivel no existe en este modelo, el más cercano por debajo
        let niv = q.niv; while (niv && !hay.some(h => h.niv === niv)) niv = NIVEL[NIVEL.indexOf(niv) - 1];
        if (!niv) return fallo('no está el esfuerzo ' + q.niv);
        const it = hay.find(h => h.niv === niv).el;
        await pulsar(it);
        if (!await espera(() => { a = leer(); return a && a.niv === niv; }, 1500)) return fallo('he elegido el esfuerzo y no ha cambiado');
      }
      return { ok: true, ahora: a };
    });
  }
  // Lee la lista completa de modelos, sin cambiar nada (botón «Ver más modelos»)
  function mirar() {
    return conMenu(async () => {
      if (!leer()) return fallo('no encuentro el botón del modelo');
      if (!await abrir()) return fallo('no se abre el menú del modelo');
      await sleep(60); const n = itemsModelo().length;
      await verModelos(() => itemsModelo().length > n);
      apuntaModelos();
      return visto.modelos.length ? { ok: true } : fallo('no reconozco los modelos del menú');
    });
  }
  // Abre el menú normal de Claude, a la vista
  const abrirNormal = () => { previos = new Set(); return abrir(); };
  return { normal, leer, poner, mirar, abrirNormal, modeloDe, clave, texto, FAM, NIVEL, num, NIVEL_NOMBRE, get ocupado() { return ocupado; }, get foto() { return foto; }, get visto() { return visto; } };
})();
