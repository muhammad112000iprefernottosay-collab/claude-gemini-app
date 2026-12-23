// Piezas de la página que usa la extensión (caja de texto, botón de enviar, mensajes...).
// Cada pieza se busca de varias formas, de la más exacta a la más general. Si la primera
// deja de funcionar porque Claude o Gemini cambian su diseño, se usa la siguiente y la
// revisión lo apunta como «aviso» para arreglarlo antes de que fallen todas.
//
// Para arreglar la extensión cuando cambia una página, normalmente basta con tocar este
// archivo: añadir la forma nueva al principio de la lista de la pieza que falla.
const PIEZAS = (() => {
  const SITE = location.hostname.endsWith('gemini.google.com') ? 'gemini' : 'claude';
  const host = () => document.getElementById('puente-ia');
  const mine = el => { const h = host(); return !!(h && (el === h || h.contains(el))); };
  const visible = el => !!(el && el.isConnected && el.getClientRects().length);
  const LABEL = el => ((el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '') + ' ' + (el.getAttribute('data-testid') || '')).trim();

  /* ---------- Formas generales (último recurso) ---------- */
  // La zona de escribir más grande de la parte de abajo de la ventana
  function biggestEditable() {
    let best = null, area = 0;
    for (const el of document.querySelectorAll('[contenteditable="true"], textarea')) {
      if (mine(el) || !visible(el)) continue;
      if (el.parentElement && el.parentElement.closest('[contenteditable="true"]')) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom < innerHeight * 0.35) continue;
      const a = r.width * Math.max(r.height, 20);
      if (a > area) { area = a; best = el; }
    }
    return best;
  }
  // Un botón cerca de la caja de texto cuya etiqueta diga «enviar»
  function nearComposer(re, nombre) {
    const f = () => {
      const ed = one('composer');
      if (!ed) return null;
      let p = ed.parentElement;
      for (let k = 0; k < 7 && p; k++, p = p.parentElement) {
        const found = [...p.querySelectorAll('button, [role="button"]')].filter(b => !mine(b) && visible(b) && re.test(LABEL(b)));
        if (found.length) return found[found.length - 1];
      }
      return null;
    };
    Object.defineProperty(f, 'name', { value: nombre });
    return f;
  }
  const zonaGrande = biggestEditable;
  Object.defineProperty(zonaGrande, 'name', { value: 'la zona de escribir más grande' });
  // El botón del modelo se reconoce por su texto («Opus 5.5 Alto»)
  function botonModelo() {
    const ed = one('composer'); let p = ed && ed.parentElement;
    for (let k = 0; k < 8 && p; k++, p = p.parentElement) {
      const b = [...p.querySelectorAll('button')].find(x => !mine(x) && visible(x) && /^\s*(claude\s+)?(haiku|sonnet|opus|fable|mythos)\b/i.test(x.innerText || ''));
      if (b) return b;
    }
    return null;
  }
  Object.defineProperty(botonModelo, 'name', { value: 'botón con el nombre del modelo junto a la caja' });
  const SEND_RE = /\b(send|enviar|submit)\b/i;
  const STOP_RE = /\b(stop|detener|parar)\b/i;

  /* ---------- Las piezas de cada página ---------- */
  const DEF = {
    claude: {
      composer: ['div.ProseMirror[contenteditable="true"]', 'fieldset [contenteditable="true"]', '[contenteditable="true"][role="textbox"]', 'textarea', zonaGrande],
      send: ['button[aria-label*="Send message" i], button[aria-label*="Enviar mensaje" i], button[aria-label="Send" i], button[aria-label="Enviar" i], button[data-testid="send-button"]', 'button[data-testid*="send" i], button[aria-label*="send" i], button[aria-label*="enviar" i]', nearComposer(SEND_RE, 'botón «enviar» junto a la caja')],
      stop: ['button[aria-label*="Stop" i], button[aria-label*="Detener" i], button[data-testid="stop-button"]', nearComposer(STOP_RE, 'botón «detener» junto a la caja')],
      user: ['[data-testid="user-message"]', '[data-testid*="user-message" i]', '[data-testid*="user" i][data-testid*="message" i]'],
      ai: ['[data-testid="assistant-message"]', '.font-claude-response, .font-claude-message', '[data-testid*="assistant-message" i]', '[class*="claude-response" i], [class*="claude-message" i]'],
      model: ['button[data-testid="model-selector-dropdown"]', 'button[data-testid*="model" i]', botonModelo],
      fileInput: ['input[type="file"]'],
      chatLink: ['a[href^="/chat/"]']
    },
    gemini: {
      composer: ['rich-textarea [contenteditable="true"]', '.ql-editor[contenteditable="true"]', '[contenteditable="true"][role="textbox"]', 'textarea', zonaGrande],
      send: ['button.send-button, button[aria-label*="Send message" i], button[aria-label*="Enviar mensaje" i], button[aria-label="Send" i], button[aria-label="Enviar" i]', 'button[class*="send" i], button[aria-label*="send" i], button[aria-label*="enviar" i]', nearComposer(SEND_RE, 'botón «enviar» junto a la caja')],
      stop: ['button[aria-label*="Stop" i], button[aria-label*="Detener" i]', nearComposer(STOP_RE, 'botón «detener» junto a la caja')],
      user: ['user-query', '[data-test-id*="user-query" i]', '[class*="user-query" i]'],
      ai: ['model-response', '[data-test-id*="model-response" i]', '[class*="model-response" i]'],
      fileInput: ['input[type="file"]'],
      chatLink: ['a[href^="/app/"]', 'a[href*="/app/"]']
    }
  }[SITE];

  // Qué forma ha funcionado la última vez para cada pieza: 0 = la principal; >0 = plan B
  const via = {};
  const cssList = name => DEF[name].filter(s => typeof s === 'string');

  function run(s, scope, all) {
    if (typeof s === 'string') {
      const els = [...(scope || document).querySelectorAll(s)].filter(e => !mine(e));
      return all ? els : els.filter(visible);
    }
    if (scope && scope !== document) return [];
    const r = s();
    return r ? [].concat(r).filter(e => e && !mine(e)) : [];
  }
  // El primer elemento visible de la pieza
  function one(name, scope) {
    const list = DEF[name] || [];
    for (let i = 0; i < list.length; i++) {
      const els = run(list[i], scope, false);
      if (els.length) { if (!scope) via[name] = i; return els[0]; }
    }
    if (!scope) via[name] = -1;
    return null;
  }
  // Todos los elementos de la pieza (con la primera forma que encuentre alguno)
  function all(name, scope) {
    const list = DEF[name] || [];
    for (let i = 0; i < list.length; i++) {
      const els = run(list[i], scope, true);
      if (els.length) { if (!scope) via[name] = i; return els; }
    }
    if (!scope) via[name] = -1;
    return [];
  }
  // Selector CSS que funciona ahora para la pieza (para matches/closest)
  let cache = {};
  function css(name) {
    const c = cache[name];
    if (c && Date.now() - c.t < 3000) return c.s;
    const list = cssList(name);
    for (const x of list) if (document.querySelector(x)) { cache[name] = { s: x, t: Date.now() }; return x; }
    return list.join(', ') || '*';   // aún no hay ninguno: valen todas las formas, y no se guarda
  }
  // ¿Es este elemento la pieza? (por cualquiera de sus formas)
  function is(name, el) {
    if (!el || el.nodeType !== 1) return false;
    for (const s of cssList(name)) { try { if (el.matches(s) || el.closest(s)) return true; } catch (e) {} }
    const f = one(name);
    return !!(f && (f === el || f.contains(el)));
  }
  const strategy = (name, i) => {
    const s = (DEF[name] || [])[i];
    return s === undefined ? 'ninguna' : typeof s === 'string' ? s : (s.name || 'forma general');
  };

  /* ---------- Estructura de la página para los informes (sin texto tuyo) ---------- */
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'LINK', 'META', 'TEMPLATE', 'BR', 'HR']);
  const SOLO = new Set(['IFRAME', 'CANVAS', 'VIDEO', 'AUDIO', 'PICTURE', 'IMG', 'svg', 'SVG']);
  const mask = t => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\d{5,}/g, '#').replace(/\s+/g, ' ').trim();
  const cut = (t, n) => (t.length > n ? t.slice(0, n) + '…' : t);
  const pathPattern = p => p.replace(/\/[0-9a-f]{6,}[\w-]*/gi, '/:id').replace(/\/[\w-]{20,}/g, '/:id');
  // Lo único que se copia como texto son palabras de botones y avisos. De cualquier otro texto se pone
  // solo cuántas letras tiene, y de los archivos tuyos, solo la extensión. Los «puente» sí se nombran.
  const UI = new Set(('pro plus ultra auto helium neon carbon lock locked google free gratis gratuito enviar envía mensaje send message detener parar stop respuesta response responder reply escribe escriba para ver las skills su consulta claude gemini adjuntar añadir añade attach add archivos archivo file files foto fotos imagen image quitar eliminar borrar remove delete cerrar close descartar dismiss dictar dictado dictation voz voice usar use modo mode modelo model models modelos esfuerzo effort bajo medio alto extra máximo low medium high max opus sonnet haiku fable mythos más more opciones options menú menu automático automatic auto buscar search web herramientas tools conectores connectors y and el la los un una a de del with con puedes como adjuntos selecciona menos límite limit uso usage alcanzado has tu your you reached until hasta se renueva resets líneas líneas. lines line txt pdf png jpg docx pasted pegado subiendo uploading cargando loading error errores reintentar retry copiar copy editar edit compartir share nuevo new chat aceptar accept cancelar cancel continuar continue activar abrir open ver ayuda help es ia ai puede cometer make can mistakes crédito créditos credit credits plan planes plans pago paga pay paid aparte incluido incluida included requiere requires disponible available semanal weekly mejorar upgrade rápido fast tareas tasks anteriores older').split(' '));
  function textoUI(t, n) {
    t = mask(t); if (!t) return '';
    if (typeof HONDO !== 'undefined' && HONDO.soloFicha(HONDO.letras(t))) return cut(t, 60);
    return cut(t.replace(/[^\s]+/g, w => {
      const ext = w.match(/\.(\w{2,5})$/); if (ext) return '·.' + ext[1];
      const x = w.toLowerCase().replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
      return !x || UI.has(x) || /^\d+([.,]\d+)?%?$/.test(x) ? w : '·';
    }).replace(/(·\s*){3,}/g, '··· '), n);
  }
  function zona() {
    const ed = one('composer'); if (!ed) return null;
    const f = ed.closest('form, fieldset'); if (f) return f.closest('form') || f;
    let z = ed;
    for (let k = 0; k < 8 && z.parentElement && z.parentElement !== document.body && z.parentElement.getBoundingClientRect().height < innerHeight * 0.5; k++) z = z.parentElement;
    return z;
  }

  // desde: solo esa parte (la caja de escribir), con todos los detalles
  function snapshot(maxLines = 1400, maxChars = 50000, desde = null) {
    const msgCss = cssList('user').concat(cssList('ai')).join(', ');
    const uiRoot = desde || zona();
    const lines = []; let chars = 0, stop = false;
    const push = l => { if (stop) return; if (lines.length >= maxLines || chars + l.length > maxChars) { lines.push('… (cortado)'); stop = true; return; } lines.push(l); chars += l.length + 1; };
    // si: ocupa sitio · contents: no ocupa, pero lo de dentro sí se ve · no: escondido
    const forma = el => { if (el.getClientRects().length) return 'si'; let d = ''; try { d = getComputedStyle(el).display; } catch (e) {} return d === 'contents' ? 'contents' : 'no'; };
    function sig(el, ctx) {
      let s = el.tagName.toLowerCase();
      if (el.id && !/\d{4,}/.test(el.id)) s += '#' + cut(el.id, 30);
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean) : [];
      if (cls.length) s += '.' + cls.slice(0, 4).map(c => cut(c, 28)).join('.') + (cls.length > 4 ? '…' : '');
      const at = [];
      const role = el.getAttribute('role'); if (role) at.push('role=' + role);
      for (const a of ['data-testid', 'data-test-id', 'data-model-id', 'type', 'name']) { const v = el.getAttribute(a); if (v) at.push(a + '=' + (ctx.ui && a === 'name' ? textoUI(v, 40) : cut(a === 'data-model-id' ? v : mask(v), 40))); }
      if (el.isContentEditable && el.getAttribute('contenteditable') === 'true') at.push('editable');
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') at.push('disabled');
      if (el.hasAttribute('aria-expanded')) at.push('expanded=' + el.getAttribute('aria-expanded'));
      if (el.hasAttribute('aria-haspopup')) at.push('haspopup');
      if (el.getAttribute('aria-checked') === 'true') at.push('marcado');
      if (el.hasAttribute('data-puente-oculto')) at.push('ESCONDIDO-POR-LA-APP');
      if (ctx.ui && !ctx.private) {
        for (const a of ['aria-label', 'placeholder', 'data-placeholder', 'title', 'alt']) { const v = el.getAttribute(a); if (v) at.push(`${a.replace('aria-label', 'aria')}="${textoUI(v, 50)}"`); }
        for (const a of el.attributes) if (/^data-/.test(a.name) && !/^data-(testid|test-id|model-id|placeholder|puente)/.test(a.name) && a.value.length < 200) at.push(a.name + (a.value ? '=' + textoUI(a.value, 30) : ''));
      }
      if (el.tagName === 'A') { const h = el.getAttribute('href') || ''; if (h.startsWith('/')) at.push('href=' + cut(pathPattern(h), 50)); else if (h) at.push('href=externo'); }
      if (at.length) s += ' [' + at.join(' ') + ']';
      return s;
    }
    const ownText = el => { let t = ''; for (const n of el.childNodes) if (n.nodeType === 3) t += n.data; return t.trim(); };
    const raiz = el => (typeof HONDO !== 'undefined' ? HONDO.raiz(el) : el.shadowRoot);
    function walk(el, depth, ctx) {
      if (stop || depth > 60) return;
      if (SKIP.has(el.tagName) || mine(el)) return;
      const isFile = el.tagName === 'INPUT' && el.type === 'file', f = forma(el), c = { ...ctx };
      if (f === 'no' && !isFile && el.tagName !== 'BODY' && !el.hasAttribute('data-puente-oculto')) { if (c.ui && (c.esc = (c.esc || 0) + 1) > 2) return; if (!c.ui) return; }
      const role = el.getAttribute('role') || '';
      if (el.tagName === 'NAV' || el.tagName === 'ASIDE' || role === 'navigation' || el.tagName === 'A') c.private = true;
      let isMsg = false;
      try { isMsg = !!(msgCss && el.matches(msgCss)); } catch (e) {}
      if (isMsg) { c.private = true; c.msg = true; }
      // El título invisible de cada mensaje repite lo que dice el mensaje
      if (/^H[1-6]$/.test(el.tagName) && el.closest('article, [data-testid="transcript-row"]')) c.private = true;
      if (el === uiRoot) c.ui = true;
      else { try { if (el.matches('[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [role="alert"], [role="status"], [role="tooltip"]')) c.ui = true; } catch (e) {} }
      let line = '  '.repeat(depth) + sig(el, c) + (f === 'contents' ? ' {contents}' : f === 'no' ? ' {escondido}' : '') + (isMsg ? '  «mensaje: sin texto»' : '');
      const editable = (el.isContentEditable && el.getAttribute('contenteditable') === 'true') || el.tagName === 'TEXTAREA', t = editable ? '' : ownText(el);
      if (t && c.ui && !c.private) line += '  "' + textoUI(t, 120) + '"';
      else if (t) line += `  (${t.length} letras)`;
      if (c.ui && !c.private && !editable) for (const p of ['::before', '::after']) { let x = ''; try { x = getComputedStyle(el, p).content; } catch (e) {} if (x && x !== 'none' && x !== 'normal' && x !== '""') line += ` ${p}=${textoUI(x, 40)}`; }
      push(line);
      if (SOLO.has(el.tagName)) return;
      if (editable) { push('  '.repeat(depth + 1) + '(contenido de la caja de texto: omitido)'); return; }
      if (c.msg && (c.msgDepth || 0) >= 4) return;
      if (c.msg) c.msgDepth = (c.msgDepth || 0) + 1;
      const r = raiz(el);
      if (r) { push('  '.repeat(depth + 1) + `#sombra (${r.mode})`); for (const k of r.children) walk(k, depth + 2, c); }
      // Hijos repetidos (listas largas): se enseñan los 3 primeros y el último de cada tanda
      const kids = [...el.children].filter(k => !SKIP.has(k.tagName)), sg = kids.map(k => sig(k, { private: true }) + forma(k) + k.childElementCount);
      for (let i = 0; i < kids.length && !stop; i++) {
        let j = i; while (j + 1 < kids.length && sg[j + 1] === sg[i]) j++;
        if (j - i > 3) { for (let k = i; k < i + 3; k++) walk(kids[k], depth + 1, c); push('  '.repeat(depth + 1) + `… ×${j - i - 3} más iguales`); walk(kids[j], depth + 1, c); i = j; }
        else walk(kids[i], depth + 1, c);
      }
    }
    walk(desde || document.body, 0, { private: false, ui: !!desde });
    return lines.join('\n');
  }

  return { SITE, one, all, css, is, via, strategy, list: name => DEF[name] || [], snapshot, zona, pathPattern, visible };
})();
