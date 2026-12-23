// Mirar la página «a fondo»: dentro de cajas invisibles, de trozos cerrados (shadow DOM) y de textos
// que solo pinta el CSS. Lo usan la limpieza de los «puente» antiguos y los informes.
//
// Los «puente» son los archivos puente-contexto / puente-desde-… que la app adjuntaba hasta la 2.5.
// Se reconocen por SUS LETRAS (sin guiones, espacios ni signos), porque Claude puede partir el nombre
// en trozos, cambiar el guion por otro parecido o pintarlo desde un atributo.
const HONDO = (() => {
  const host = () => document.getElementById('puente-ia');
  const letras = t => String(t || '').normalize('NFKD').toLowerCase().replace(/[^a-z]/g, '');
  const NOMBRE = /puente(contexto|desde(claude|gemini))/;
  const NOMBRES = /puente(contexto|desde(claude|gemini))/g;
  // Palabras que acompañan a un archivo en su ficha: si quitándolas no queda nada, es una ficha
  const ACOMPANA = /(lineas?|lines?|txt|textplain|textos?|text|plain|archivos?|files?|documentos?|documents?|kb|mb|bytes|quitar|eliminar|borrar|remove|delete|abrir|open|vistaprevia|preview|adjuntos?|attachments?|cargando|subiendo|uploading|loading|ver)/g;
  const soloFicha = l => NOMBRE.test(l) && l.replace(NOMBRES, '').replace(ACOMPANA, '').length <= 1;

  // La raíz escondida de un elemento, esté abierta o cerrada
  function raiz(el) {
    if (el.shadowRoot) return el.shadowRoot;
    try { return el.tagName.includes('-') || /^(DIV|SPAN|SECTION|ARTICLE|MAIN|ASIDE|HEADER|FOOTER|NAV|P)$/.test(el.tagName) ? chrome.dom.openOrClosedShadowRoot(el) : null; } catch (e) { return null; }
  }
  function hijos(el) {
    const r = raiz(el);
    let out = r ? [...r.children, ...el.children] : [...el.children];
    if (el.tagName === 'IFRAME') { try { if (el.contentDocument && el.contentDocument.body) out = [el.contentDocument.body]; } catch (e) {} }
    return out;
  }
  const padre = el => el.parentElement || (el.getRootNode && el.getRootNode().host) || null;
  const pintado = (el, p) => { try { const c = getComputedStyle(el, p).content; return c && c !== 'none' && c !== 'normal' && c.length < 300 ? c : ''; } catch (e) { return ''; } };
  function propio(el) {
    let t = '';
    const r = raiz(el);
    for (const n of (r ? [...r.childNodes, ...el.childNodes] : el.childNodes)) if (n.nodeType === 3) t += n.data;
    if (el.tagName === 'INPUT' && el.type !== 'password' && el.type !== 'file') t += ' ' + el.value;
    return t;
  }
  const atributos = el => { let t = ''; for (const a of el.attributes || []) if (a.value && a.value.length < 300 && a.name !== 'class' && a.name !== 'style' && a.name !== 'd') t += ' ' + a.value; return t; };

  const SALTAR = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META', 'svg', 'SVG', 'CANVAS', 'VIDEO', 'AUDIO']);
  // Las respuestas de Claude no llevan archivos tuyos y pueden ser enormes: no se recorren
  const RESPUESTA = '[data-testid*="assistant-message"], .font-claude-response, .font-claude-message, [data-testid="sidebar"], nav';
  // Donde un nombre suelto es texto de verdad, no una ficha
  const TEXTO = 'p, li, pre, code, td, th, h1, h2, h3, h4, blockquote, a[href^="/chat"], a[href^="/app"], [contenteditable="true"], textarea, [data-puente-clon]';

  // Busca las fichas de los «puente» dentro de un elemento. pseudo: mirar también lo que pinta el CSS.
  function fichas(desde, { pseudo = true } = {}) {
    const hits = [];
    let vistos = 0;
    // Devuelve las letras de todo lo que hay dentro (cortado) y apunta los más pequeños con el nombre
    const baja = el => {
      if (SALTAR.has(el.tagName) || el === host() || vistos++ > 60000) return '';
      if (el.matches && el.matches('[contenteditable="true"], textarea')) return '~';
      if (el.matches && el.matches(RESPUESTA)) return '~';
      let t = letras(propio(el)), dentro = false;
      const h = hijos(el);
      for (const k of h) { const x = baja(k); if (x === '!') dentro = true; else if (t.length < 4000) t += x; }
      if (dentro) return '!';
      if (!h.length || t.length < 200) {
        if (pseudo && t.length < 200) t += letras(pintado(el, '::before')) + letras(pintado(el, '::after'));
        if (!NOMBRE.test(t) && NOMBRE.test(letras(atributos(el)))) t += letras(atributos(el)).match(NOMBRE)[0];
      }
      if (NOMBRE.test(t)) { if (!el.closest(TEXTO) && soloFicha(t)) hits.push(el); return t.length > 200 ? '~' : '!'; }
      return t;
    };
    baja(desde);
    return [...new Set(hits.map(subir))];
  }
  // Letras de lo que se ve en un elemento (sin atributos)
  function visto(el, tope = 600) {
    let t = '';
    const b = e => { if (t.length > tope || SALTAR.has(e.tagName)) return; if (e.matches('[contenteditable="true"], textarea')) { t += '~~~~'; return; } t += letras(pintado(e, '::before')) + letras(propio(e)); hijos(e).forEach(b); t += letras(pintado(e, '::after')); };
    b(el); return t;
  }
  const grande = e => { const r = e.getBoundingClientRect(); return r.width > 460 || r.height > 260; };
  const LIMITE = '[contenteditable="true"], textarea, input[type="file"], [data-testid="user-message"], [data-testid*="assistant-message"], [data-testid="model-selector-dropdown"], main, form, fieldset';
  // De lo más pequeño se sube hasta la ficha entera, sin llevarse otros archivos ni la caja
  function subir(el) {
    for (let k = 0; k < 9; k++) {
      const p = padre(el);
      if (!p || p === document.body || p === document.documentElement || p.matches(LIMITE) || p.querySelector(LIMITE) || grande(p)) break;
      const t = visto(p);
      if ((t.match(NOMBRES) || []).length > 1 || (NOMBRE.test(t) && !soloFicha(t)) || (!NOMBRE.test(t) && t.replace(ACOMPANA, '').length > 1)) break;
      if ([...p.querySelectorAll('img, video, canvas')].some(i => !el.contains(i))) break;
      if (p.children.length > 1 && [...p.children].filter(c => c !== el && !(c.compareDocumentPosition(el) & 16) && c.getClientRects().length && /^(BUTTON|DIV|SPAN|A)$/.test(c.tagName) && c.querySelector && c.querySelector('[role="listitem"], .ficha')).length) break;
      el = p;
    }
    return el;
  }

  /* ---------- Esconder y quitar ---------- */
  const escondidas = new Set();
  function esconder(el) {
    el.setAttribute('data-puente-oculto', '');
    el.style.setProperty('display', 'none', 'important');   // por si la página quita las hojas de estilo ajenas
    escondidas.add(el);
  }
  // Si dentro de algo escondido aparece un archivo tuyo, se vuelve a enseñar
  function repasar() {
    for (const el of escondidas) {
      if (!el.isConnected) { escondidas.delete(el); continue; }
      const t = visto(el);
      if (soloFicha(t) || (!t && NOMBRE.test(letras(atributos(el)))) || (NOMBRE.test(letras(atributos(el))) && t.replace(ACOMPANA, '').length <= 1)) continue;
      el.removeAttribute('data-puente-oculto'); el.style.removeProperty('display'); escondidas.delete(el);
    }
  }
  const todos = (el, css) => { const out = []; const b = e => { if (e.matches && e.matches(css)) out.push(e); hijos(e).forEach(b); }; b(el); return out; };
  const etiqueta = el => ['aria-label', 'title', 'data-testid', 'name'].map(a => el.getAttribute(a) || '').join(' ');
  const QUITA = /remove|quitar|eliminar|borrar|delete|descartar|discard|close|cerrar|dismiss/i;
  function botonQuitar(f) {
    const bs = todos(f, 'button, [role="button"]');
    return bs.find(b => QUITA.test(etiqueta(b))) || bs.find(b => QUITA.test(b.textContent)) || (bs.length > 1 ? bs.slice().reverse().find(b => !letras(b.textContent) || letras(b.textContent) === 'x') : null) || null;
  }
  function raton(el, tipos) {
    const r = el.getBoundingClientRect(), o = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerType: 'mouse', pointerId: 1, isPrimary: true };
    for (const t of tipos) { try { el.dispatchEvent(t.startsWith('pointer') ? new PointerEvent(t, o) : new MouseEvent(t, o)); } catch (e) {} }
  }
  const pasar = f => { for (const e of [f, ...todos(f, '*').slice(0, 12)]) raton(e, ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']); };

  return { letras, NOMBRE, soloFicha, raiz, hijos, padre, propio, pintado, atributos, fichas, visto, esconder, repasar, escondidas, botonQuitar, raton, pasar, todos };
})();
