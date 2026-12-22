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
      ai: ['.font-claude-response, .font-claude-message', '[data-testid*="assistant-message" i]', '[class*="claude-response" i], [class*="claude-message" i]'],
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
    let s = list[0] || '*';
    for (const x of list) { if (document.querySelector(x)) { s = x; break; } }
    cache[name] = { s, t: Date.now() };
    return s;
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
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'LINK', 'META', 'TEMPLATE', 'IFRAME', 'CANVAS', 'VIDEO', 'AUDIO', 'PICTURE', 'IMG', 'BR', 'HR']);
  const UI_ROLES = /^(button|menuitem|menuitemradio|menuitemcheckbox|option|tab|switch|checkbox|radio|combobox|dialog|alert|status|tooltip)$/;
  const mask = t => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\d{5,}/g, '#').replace(/\s+/g, ' ').trim();
  const cut = (t, n) => (t.length > n ? t.slice(0, n) + '…' : t);
  const pathPattern = p => p.replace(/\/[0-9a-f]{6,}[\w-]*/gi, '/:id').replace(/\/[\w-]{20,}/g, '/:id');
  // Solo se copia texto o etiquetas de la zona de la caja de texto (botones de enviar, modelo,
  // adjuntar...) y de menús y avisos. Del resto de la página solo va la estructura, porque si un
  // mensaje deja de reconocerse como mensaje su texto podría colarse.
  const UI_ZONE = '[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [role="alert"], [role="status"], [role="tooltip"]';

  function snapshot(maxLines = 1400, maxChars = 50000) {
    const msgCss = cssList('user').concat(cssList('ai')).join(', ');
    // Zona de la caja de texto: se sube desde la caja mientras siga siendo una franja baja
    // (menos del 40 % de alto de la ventana) y no contenga mensajes ni enlaces
    let uiRoot = one('composer');
    for (let k = 0; k < 8 && uiRoot; k++) {
      const p = uiRoot.parentElement;
      if (!p || p === document.body || p === document.documentElement) break;
      if (p.getBoundingClientRect().height > innerHeight * 0.4) break;
      let hasMsg = false; try { hasMsg = !!(msgCss && p.querySelector(msgCss)); } catch (e) {}
      if (hasMsg || p.querySelector('a[href]')) break;
      uiRoot = p;
    }
    const lines = [];
    let chars = 0, stop = false;
    const push = l => { if (stop) return; if (lines.length >= maxLines || chars + l.length > maxChars) { lines.push('… (cortado)'); stop = true; return; } lines.push(l); chars += l.length + 1; };

    function sig(el, ctx) {
      let s = el.tagName.toLowerCase();
      if (el.id && !/\d{4,}/.test(el.id)) s += '#' + cut(el.id, 30);
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean) : [];
      if (cls.length) s += '.' + cls.slice(0, 4).map(c => cut(c, 28)).join('.') + (cls.length > 4 ? '…' : '');
      const at = [];
      const role = el.getAttribute('role'); if (role) at.push('role=' + role);
      for (const a of ['data-testid', 'data-test-id', 'type', 'name']) { const v = el.getAttribute(a); if (v) at.push(a + '=' + cut(mask(v), 40)); }
      if (el.isContentEditable && el.getAttribute('contenteditable') === 'true') at.push('editable');
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') at.push('disabled');
      if (el.hasAttribute('aria-expanded')) at.push('expanded=' + el.getAttribute('aria-expanded'));
      if (el.hasAttribute('aria-haspopup')) at.push('haspopup');
      if (ctx.ui && !ctx.private) {
        const al = el.getAttribute('aria-label'); if (al) at.push('aria="' + cut(mask(al), 50) + '"');
        const ph = el.getAttribute('placeholder') || el.getAttribute('data-placeholder'); if (ph) at.push('placeholder="' + cut(mask(ph), 50) + '"');
      }
      if (el.tagName === 'A') { const h = el.getAttribute('href') || ''; if (h.startsWith('/')) at.push('href=' + cut(pathPattern(h), 50)); else if (h) at.push('href=externo'); }
      if (at.length) s += ' [' + at.join(' ') + ']';
      return s;
    }
    function ownText(el) {
      let t = '';
      for (const n of el.childNodes) if (n.nodeType === 3) t += n.data;
      return mask(t);
    }
    function walk(el, depth, ctx) {
      if (stop || depth > 40) return;
      if (SKIP.has(el.tagName) || mine(el)) return;
      const isFile = el.tagName === 'INPUT' && el.type === 'file';
      if (!isFile && !el.getClientRects().length && el.tagName !== 'BODY') return;
      const c = { ...ctx };
      const role = el.getAttribute('role') || '';
      if (el.tagName === 'NAV' || el.tagName === 'ASIDE' || role === 'navigation' || el.tagName === 'A') c.private = true;
      let isMsg = false;
      try { isMsg = !!(msgCss && el.matches(msgCss)); } catch (e) {}
      if (isMsg) { c.private = true; c.msg = true; }
      if (el === uiRoot) c.ui = true;
      else { try { if (el.matches(UI_ZONE)) c.ui = true; } catch (e) {} }
      let line = '  '.repeat(depth) + sig(el, c) + (isMsg ? '  «mensaje: sin texto»' : '');
      if (el.tagName === 'svg' || el.tagName === 'SVG') { push(line); return; }
      const editable = (el.isContentEditable && el.getAttribute('contenteditable') === 'true') || el.tagName === 'TEXTAREA';
      if (c.ui && !c.private && !editable) {
        const ui = /^(BUTTON|LABEL|SUMMARY|OPTION)$/.test(el.tagName) || UI_ROLES.test(role);
        const t = ui ? mask(el.innerText || '') : ownText(el);
        if (t) line += '  "' + cut(t, ui ? 40 : 140) + '"';
      } else if (!editable && !c.private && ownText(el)) line += '  (texto)';
      push(line);
      if (editable) { push('  '.repeat(depth + 1) + '(contenido de la caja de texto: omitido)'); return; }
      if (c.msg && (c.msgDepth || 0) >= 3) return;
      if (c.msg) c.msgDepth = (c.msgDepth || 0) + 1;
      // Hijos repetidos (listas largas): se enseñan 3 y se dice cuántos más hay
      const kids = [...el.children];
      let prev = '', same = 0;
      for (const k of kids) {
        if (stop) return;
        const s = sig(k, c);
        if (s === prev) { same++; if (same > 2) continue; } else { if (same > 2) push('  '.repeat(depth + 1) + `… ×${same - 2} más iguales`); prev = s; same = 0; }
        walk(k, depth + 1, c);
      }
      if (same > 2) push('  '.repeat(depth + 1) + `… ×${same - 2} más iguales`);
    }
    walk(document.body, 0, { private: false, ui: false });
    return lines.join('\n');
  }

  return { SITE, one, all, css, is, via, strategy, list: name => DEF[name] || [], snapshot, pathPattern, visible };
})();
