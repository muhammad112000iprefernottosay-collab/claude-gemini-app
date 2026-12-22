// Modelo y esfuerzo en Claude.
//  - clasificar(): decide, aquí mismo y sin gastar uso, qué tipo de mensaje se está escribiendo. Solo
//    sirve para RECOMENDAR: nunca cambia el modelo ni envía nada.
//  - leer()/poner(): leen y cambian el modelo y el esfuerzo con el propio menú de Claude. poner() solo
//    se llama cuando el usuario pulsa una casilla del selector rápido o la recomendación.
const MODELOS = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- Clasificar el mensaje ---------- */
  const ABREV = { q: 'que', d: 'de', k: 'que', xq: 'porque', pq: 'porque', porq: 'porque', x: 'por', tmb: 'tambien', dl: 'del', cm: 'como', cn: 'con', dnd: 'donde', cuant: 'cuanto', kien: 'quien', cuales: 'cual', quienes: 'quien' };
  function normal(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[¿¡]/g, '').replace(/\s+/g, ' ').trim()
      .replace(/[a-z]+/g, w => ABREV[w] || w);
  }
  // Pedir que se haga, se piense o se investigue algo
  const HACER = new RegExp('\\b(' + [
    '(crea|haz|disena|programa|desarrolla|construye|implementa|escribe|redacta|prepara|genera|monta|planifica|organiza|mejora|optimiza|arregla|corrige|revisa|depura|investiga|analiza|compara|estudia|evalua|elabora|inventa|resuelve|completa|continua|sigue|anade|cambia|modifica|convierteme|ayuda|ensena)(me|lo|la|los|las|melo|mela|nos)?',
    '(crear|hacer|disenar|programar|desarrollar|construir|implementar|escribir|redactar|preparar|generar|montar|planificar|organizar|mejorar|optimizar|arreglar|corregir|revisar|investigar|analizar|comparar|estudiar|evaluar|elaborar|inventar|aprender|emprender|resolver)(me|lo|la|los|las|melo|mela|nos)?',
    '(quiero|quisiera|necesito|me gustaria|vamos a|podrias|puedes|hagamos|busco)',
    'investigacion|a fondo|en profundidad|detallad[oa]s?|detalladamente|paso a paso|exhaustiv[oa]|con todo detalle|informe|ensayo|estrategia|plan de|ideas|lluvia de ideas|pros y contras|tutorial|guia',
    '(create|build|make|write|design|develop|implement|research|analy[sz]e|compare|plan|improve|fix|refactor|debug|draft|help me|i want|i need|can you|could you|step by step|in depth|detailed)'
  ].join('|') + ')\\b');
  // Verbos de trabajo claros: si aparecen, es «grande» y no solo «duda»
  const GRANDE = new RegExp('\\b(' + [
    '(crea|haz|disena|programa|desarrolla|construye|implementa|escribe|redacta|monta|planifica|investiga|analiza|estudia|elabora|inventa|optimiza)(me|lo|la|los|las|melo|mela|nos)?\\b(?! caso)',
    '(crear|hacer|disenar|programar|desarrollar|construir|implementar|escribir|redactar|montar|planificar|investigar|analizar|estudiar|elaborar|inventar|optimizar)(me|lo|la|los|las|melo|mela|nos)?',
    'investigacion|a fondo|en profundidad|exhaustiv[oa]|estrategia|ensayo|lluvia de ideas',
    '(create|build|make|write|design|develop|implement|research|analy[sz]e|refactor)'
  ].join('|') + ')\\b');
  // Temas en los que equivocarse sale caro: nunca se baja el modelo
  const DELICADO = /\b(dosis|medicament|medicina|pastilla|ibuprofeno|paracetamol|antibiotic|vacuna|sintoma|enferm|embaraz|dolor|duele|fiebre|alergi|hospital|medico|suicid|autolesi|droga|alcohol|ansiedad|depresi|denuncia|multa|abogad|legal|ley|juicio|contrato|despido|impuesto|hacienda|renta|irpf|iva|autonomo|invertir|inversion|hipoteca|prestamo|deuda|acciones|cripto|bitcoin|contrasena|dose|medication|symptom|pregnan|lawyer|lawsuit|tax|invest|mortgage)/;
  // Depende de ti, del contexto o de una opinión
  const PERSONAL = /\b(mi|mis|me|yo|nuestro|nuestra|este|esta|esto|estos|estas|ese|esa|eso|esos|esas|aquel|aquello|anterior|adjunt[oa]|deberia|deberiamos|recomiend\w*|recomendacion\w*|conviene|crees|opinas|opinion|piensas|mejor opcion|vale la pena|merece la pena|should|recommend|my|this|that|these|those|opinion)\b/;
  const SALUDO = /^((hola|buenas|buenos dias|oye|hey|ey|bro|tio|vale|ok|a ver|por favor|porfa|una pregunta|una duda|pregunta rapida|dime|di|sabes|sabrias decirme|me dices|podrias decirme|puedes decirme|recuerdame|hi|hello|tell me|do you know)[\s,:.!]+)+/;
  const DATO = new RegExp('^(' + [
    '(y )?(cual|quien|cuando|donde)\\b', '(en|de|a|desde|hasta|por) (que|cual|cuantos|quien) ', 'cuant[oa]s? ',
    'que (dia|hora|ano|siglo|pais|ciudad|idioma|moneda|edad|altura|equipo|persona|actor|actriz|autor|libro|pelicula|juego|videojuego|planeta|animal|elemento|color|numero|temperatura|significa)\\b',
    '(la |el )?(capital|poblacion|moneda|autor|autora|fecha|significado|sinonimos?|antonimos?|altura|edad|simbolo) (de|del|para)\\b',
    'como se (dice|escribe|llama|llamaba|pronuncia)\\b',
    '(what|which|who|when|where)( is| are| was| were|s|\'s)? ', 'how (many|much|old|tall|far|long) '
  ].join('|') + ')');
  const SENCILLA = new RegExp('^(' + [
    'que (es|son|era|fue|eran|quiere decir)\\b', 'explica(me)?( en (una|dos|pocas) (frase|frases|palabras|lineas))?( brevemente)? que (es|son|significa)', 'define ', 'definicion de',
    '(cual es la |que )?diferencias?( hay)? entre ', 'traduce(me)?\\b', 'por ?que ', 'convierte \\d', 'como funciona ', 'what does ', 'translate ', 'define ', 'why '
  ].join('|') + ')');
  const CUENTA = /\d\s*([+\-*/x×÷^%]|por|entre|mas|menos)\s*\d|\b(raiz|porcentaje|logaritmo|derivada|integral|ecuacion)\b|\d\s*%/;
  const SEGUIR = /^(y |e |ok|vale|gracias|perfecto|genial|si\b|no\b|seguro|en serio|ah|aja|bien|entiendo|thanks|and )/;

  // enPuntual: el chat ya empezó como pregunta rápida
  function clasificar(texto, { enPuntual = false } = {}) {
    const crudo = String(texto || '').trim();
    const t = normal(crudo);
    if (!t) return '';
    if (/^(hola|buenas|hey|ey|gracias|ok|vale|perfecto|genial|hi|hello|thanks|que tal|buenos dias|buenas (tardes|noches))[\s!.?]*$/.test(t)) return enPuntual ? 'sigue' : 'puntual';
    const palabras = t.split(' ').length;
    let n = t.replace(SALUDO, '').trim();
    const dato = DATO.test(n), facil = SENCILLA.test(n);
    // «quién creó…», «cuándo se empezó a construir…»: preguntan un dato aunque salga un verbo de hacer
    const preguntaDato = dato && /^(y )?(quien|cuando|donde|en que|who|when|where)\b/.test(n) && palabras <= 16 && !/\b(y|and)\b.{0,20}\b(haz|crea|escribe|investiga|analiza|disena|programa|explica)\w*/.test(n);
    if (!preguntaDato && GRANDE.test(n)) return 'grande';
    if (/```/.test(crudo) || crudo.length > 1200) return 'grande';
    if (DELICADO.test(n)) return 'delicado';
    if (/https?:\/\//.test(crudo) || crudo.length > 260 || crudo.split('\n').filter(l => l.trim()).length > 2) return 'normal';
    if (!preguntaDato && HACER.test(n)) return 'normal';
    if (enPuntual && palabras <= 10 && SEGUIR.test(t) && !/\b(mi|me|yo|conviene|deberia|recomiend\w*|opinas|crees)\b/.test(n)) return 'sigue';
    if (palabras > 24 || (n.match(/\?/g) || []).length > 1) return 'normal';
    if (!/^(traduce|translate)/.test(n) && PERSONAL.test(n.replace(/^(y )?donde esta\b/, 'donde'))) return 'normal';
    if (CUENTA.test(n) && palabras <= 14) return 'sencilla';
    if (facil && palabras <= 18) return 'sencilla';
    if (dato && palabras <= 18) return /\b(mejor|mejores|peor|peores|best|worst)\b/.test(n) && !/\b(1[89]|20)\d\d\b/.test(n) ? 'normal' : 'puntual';
    return 'normal';
  }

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
  return { clasificar, normal, leer, poner, mirar, abrirNormal, modeloDe, clave, texto, FAM, NIVEL, num, NIVEL_NOMBRE, get ocupado() { return ocupado; }, get foto() { return foto; }, get visto() { return visto; } };
})();
