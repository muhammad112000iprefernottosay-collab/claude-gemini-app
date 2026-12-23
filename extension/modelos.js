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
  // Los tipos, de menos a más: puntual, sencilla, normal, trabajo, delicado, grande.
  const FIN = '(me|lo|la|los|las|melo|mela|nos)?';
  const CREAR = '(crea|haz|disena|programa|desarrolla|construye|implementa|escribe|redacta|monta|genera|prepara|elabora|inventa|planifica|organiza|crear|hacer|disenar|programar|desarrollar|construir|implementar|escribir|redactar|montar|generar|preparar|elaborar|inventar|planificar|organizar)' + FIN + '|create|build|make|write|design|develop|implement';
  // Cosas que, si se piden, son un proyecto entero
  const OBRA = '(videojuegos?|juegos?|minijuego|app|apps|aplicacion|aplicaciones|web|webs|pagina|paginas|sitio|tienda|plataforma|programa|software|extension|bot|bots|sistema|base de datos|api|servidor|novela|libro|tesis|tfg|tfm|curso|plan de negocio|negocio|empresa|startup|game|website|landing|platform|novel|book|chatbot|simulador|clon|editor|motor)';
  // Cosas cortas: aunque se diga «haz», no hace falta el modelo grande
  const CORTO = '(resumen|resumir|correo|email|mail|mensaje|frase|frases|titulo|titulos|lista|chiste|chistes|poema|rima|tweet|tuit|post|descripcion|nombre|nombres|tabla|esquema|caso|gracia|receta|felicitacion|parrafo|biografia|bio|pie de foto|caption|summary|list|joke|title|message|paragraph|pregunta|preguntas|ejemplo|ejemplos|foto|cuenta|favor|horario)';
  const ENTRE = '(\\s+[\\w]+){0,';
  const RE_CREAR = new RegExp('\\b(' + CREAR + ')\\b');
  const RE_OBRA = new RegExp('\\b((' + CREAR + ')' + ENTRE + '4}|(quiero|quisiera|necesito|me gustaria)(\\s+(tener|un|una|mi|otro|otra|nuevo|nueva)){1,3}|i want an?|i need an?)\\s+' + OBRA + '\\b');
  const RE_CORTO = new RegExp('\\b(' + CREAR + ')' + ENTRE + '2}\\s+' + CORTO + '\\b');
  const COMO = /^(y )?(como|how)( (se|puedo|podria|to|do i|can i|debo|hay que))? (hacer|hace|hacen|hago|preparar|prepara|escribir|escribe|make|write|organizar|organizo)\b/;
  const INVESTIGAR = /\b(investiga(r|cion|me|lo|la)?|a fondo|en profundidad|exhaustiv[oa]s?|con todo detalle|lo mas (completo|detallado) posible|research|in depth|deep dive)\b/;
  // Pensar o trabajar de verdad, sin llegar a proyecto
  const PENSAR = /\b(analiza|analizar|analisis|compara|comparar|comparativa|evalua|evaluar|estudia|optimiza|optimizar|estrategia|ensayo|informe|presentacion|refactoriza|refactor|depura|debug|demuestra|razona|analy[sz]e|compare)(me|lo|la|los|las)?\b/;
  const TECNICO = /\b(codigo|funcion|script|bug|bugs|error|errores|fallo|fallos|excepcion|compila|compilar|consulta sql|sql|regex|python|javascript|java|html|css|php|stack trace|code|function)\b/;
  const ARREGLAR = /\b(arregla|arreglar|corrige|corregir|revisa|revisar|soluciona|solucionar|repara|mejora|mejorar|cambia|cambiar|anade|anadir|modifica|modificar|quita|quitar|pon|poner|implementa|implementar|termina|terminar|completa|fix|improve|change|add|remove|falla|no funciona|no va|sigue sin|sigue igual)(me|lo|la|los|las|melo|mela)?\b/;
  const SEGUIR_YA = /^((ok|vale|si|perfecto|genial|bien|venga|bueno|yes)[\s,.!]*)*(sigue|continua|adelante|hazlo|hazla|dale|venga|procede|empieza|a por ello|go ahead|continue|go on|do it|proceed)([\s,.!]*(ya|con eso|asi|por favor|porfa|bro|tio))*[\s.!]*$/;
  // Temas en los que equivocarse sale caro: nunca se baja el modelo
  const DELICADO = /\b(dosis|medicament\w*|medicinas?|pastillas?|ibuprofeno|paracetamol|antibiotic\w*|vacunas?|vacunar\w*|sintomas?|enferm\w*|embaraz\w*|dolor(es)?|duelen?|fiebre|alergi\w*|hospital|medicos?|suicid\w*|autolesi\w*|drogas?|alcohol|ansiedad|depresi\w*|denuncias?|denunciar\w*|multas?|abogad\w*|legal(es|mente)?|ley|leyes|juicios?|contratos?|despidos?|despedid[oa]|impuestos?|hacienda|la renta|irpf|iva|autonomos?|invertir|inversion(es)?|hipotecas?|prestamos?|deudas?|mis acciones|criptomonedas?|cripto|bitcoins?|contrasenas?|dose|medications?|symptoms?|pregnan\w*|lawyers?|lawsuit|tax(es)?|invest|investing|mortgage)\b/;
  // Depende de ti, del contexto o de una opinión
  const PERSONAL = /\b(mi|mis|me|yo|nuestro|nuestra|este|esta|esto|estos|estas|ese|esa|eso|esos|esas|aquel|aquello|anterior|adjunt[oa]|deberia|deberiamos|recomiend\w*|recomendacion\w*|conviene|crees|opinas|opinion|piensas|mejor opcion|vale la pena|merece la pena|should|recommend|my|this|that|these|those|opinion)\b/;
  const PEDIR = /\b(ayuda(me)?|ensena(me)?|quiero|quisiera|necesito|me gustaria|podrias|puedes|ideas|plan de|paso a paso|tutorial|guia|detallad[oa]s?|pros y contras|resume(me)?|help me|i want|i need|step by step)\b/;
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
    '(cual es la |que )?diferencias?( hay)? entre ', 'traduce(me)?\\b', 'por ?que ', 'convierte \\d', 'como funciona ', 'what does ', 'translate ', 'why '
  ].join('|') + ')');
  const CUENTA = /\d\s*([+\-*/x×÷^%]|por|entre|mas|menos)\s*\d|\b(raiz|porcentaje|logaritmo)\b|\d\s*%/;
  const SEGUIR = /^(y |e |ok|vale|gracias|perfecto|genial|si\b|no\b|seguro|en serio|ah|aja|bien|entiendo|thanks|and )/;
  const PESADOS = ['trabajo', 'delicado', 'grande'];

  // chat: de qué va la conversación. { ultimo: tipo del mensaje anterior, pesado: el más exigente de los últimos }
  function clasificar(texto, { ultimo = '', pesado = '' } = {}) {
    const crudo = String(texto || '').trim();
    const t = normal(crudo);
    if (!t) return '';
    if (/^(hola|buenas|hey|ey|gracias|muchas gracias|ok|vale|perfecto|genial|hi|hello|thanks|que tal|buenos dias|buenas (tardes|noches))[\s!.?]*$/.test(t)) return 'puntual';
    // «sigue», «hazlo»: es dar luz verde a lo que se estaba haciendo
    if (SEGUIR_YA.test(t)) return pesado || 'normal';
    const palabras = t.split(' ').length;
    const n = t.replace(SALUDO, '').trim() || t;
    const dato = DATO.test(n), facil = SENCILLA.test(n);
    // «quién creó…», «cuándo se empezó a construir…»: preguntan un dato aunque salga un verbo de hacer
    const pideMas = new RegExp('\\b(y|and)\\b.{0,20}\\b(' + CREAR + '|investiga|analiza|explica)').test(n);
    const preguntaDato = dato && /^(y )?(quien|cuando|donde|en que|who|when|where)\b/.test(n) && palabras <= 16 && !pideMas;
    if (!preguntaDato) {
      if (INVESTIGAR.test(n)) return 'grande';
      if (RE_OBRA.test(n) && !RE_CORTO.test(n) && !/\b(haz|hacer|make) que\b/.test(n)) return 'grande';
    }
    if (DELICADO.test(n) && !(preguntaDato && !PERSONAL.test(n))) return 'delicado';
    if (/```/.test(crudo) || crudo.length > 1200) return 'trabajo';
    if (!preguntaDato) {
      if (RE_CORTO.test(n) && !TECNICO.test(n)) return 'normal';
      if (PENSAR.test(n)) return 'trabajo';
      if (ARREGLAR.test(n)) return TECNICO.test(n) || PESADOS.includes(pesado) ? 'trabajo' : 'normal';
      if (COMO.test(n)) return 'normal';
      if (RE_CREAR.test(n)) return 'trabajo';
      if (TECNICO.test(n) && PERSONAL.test(n)) return 'trabajo';
    }
    if (/https?:\/\//.test(crudo) || crudo.length > 260 || crudo.split('\n').filter(l => l.trim()).length > 2) return pesado || 'normal';
    if (!preguntaDato && PEDIR.test(n)) return 'normal';
    // «¿y la de Italia?»: sigue siendo una pregunta rápida
    if (ultimo === 'puntual' && palabras <= 10 && SEGUIR.test(t) && !/\b(mi|me|yo|conviene|deberia|recomiend\w*|opinas|crees)\b/.test(n)) return 'puntual';
    if (palabras > 24 || (n.match(/\?/g) || []).length > 1) return pesado || 'normal';
    if (!/^(traduce|translate)/.test(n) && PERSONAL.test(n.replace(/^(y )?donde esta\b/, 'donde'))) return pesado === 'delicado' ? 'delicado' : 'normal';
    if (CUENTA.test(n) && palabras <= 14) return 'sencilla';
    if (facil && palabras <= 18) return 'sencilla';
    if (dato && palabras <= 18) return /\b(mejor|mejores|peor|peores|best|worst)\b/.test(n) && !/\b(1[89]|20)\d\d\b/.test(n) ? 'normal' : 'puntual';
    return 'normal';
  }
  // De qué va el chat, a partir de tus últimos mensajes
  function contexto(textos) {
    const c = { ultimo: '', pesado: '' };
    for (const x of textos) {
      const k = clasificar(x, c); if (!k) continue;
      c.ultimo = k;
      if (PESADOS.indexOf(k) > PESADOS.indexOf(c.pesado)) c.pesado = k;
    }
    return c;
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
  return { clasificar, contexto, normal, leer, poner, mirar, abrirNormal, modeloDe, clave, texto, FAM, NIVEL, num, NIVEL_NOMBRE, get ocupado() { return ocupado; }, get foto() { return foto; }, get visto() { return visto; } };
})();
