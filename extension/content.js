// Se ejecuta dentro de claude.ai y gemini.google.com (las páginas reales).
// Añade: barra para cambiar de IA, chats y proyectos compartidos, memoria común,
// y el paso de una IA a la otra cuando se acaba el uso.
// En Claude nunca envía mensajes por su cuenta (sus condiciones no lo permiten):
// lo hablado en Gemini va adjunto al siguiente mensaje que envíes tú.
(() => {
  'use strict';
  if (window.__puenteIA2) return;
  window.__puenteIA2 = true;

  const SITE = location.hostname.endsWith('gemini.google.com') ? 'gemini' : 'claude';
  const OTHER = SITE === 'claude' ? 'gemini' : 'claude';
  const NAME = { claude: 'Claude', gemini: 'Gemini', tu: 'Tú' };
  const COLOR = { claude: '#d9603b', gemini: '#3d7fe0', tu: '#6b6b73' };
  const ORIGIN = { claude: 'https://claude.ai', gemini: 'https://gemini.google.com' };
  const HOME = { claude: 'https://claude.ai/new', gemini: 'https://gemini.google.com/app' };
  const VER = chrome.runtime.getManifest().version;
  // Las piezas de la página se buscan en piezas.js, de varias formas cada una.
  // SEL da el selector que funciona ahora mismo para cada pieza.
  const SEL = {
    get user() { return PIEZAS.css('user'); },
    get ai() { return PIEZAS.css('ai'); },
    get send() { return PIEZAS.css('send'); }
  };
  const msgScope = () => SEL.user + ', ' + SEL.ai + (SITE === 'gemini' ? ', message-content, model-thoughts' : '');
  const LIMIT_RE = SITE === 'claude'
    ? /(\d+\s*-?\s*hour limit reached|reached your (weekly |usage |message |session )?limit|usage limit reached|out of (free )?messages|message limit until|límite de \d+\s*horas|límite semanal|límite de (uso|mensajes)|has alcanzado (tu|el) límite|has llegado al límite)/i
    : /(reached your ([\w.\- ]{0,30})?limit|limit reached|has alcanzado (tu|el) límite|has llegado al (tu |el )?límite|límite de uso|usage limit)/i;
  const KEY_RE = /limit|límite/i;

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const alive = () => { try { return !!chrome.runtime?.id; } catch (e) { return false; } };
  const hhmm = t => new Date(t).toLocaleString('es-ES', { weekday: (t - Date.now() > 20 * 3600 * 1000) ? 'long' : undefined, hour: '2-digit', minute: '2-digit' });

  let D = null; // copia de los datos guardados
  async function refresh() { if (!alive()) return D; try { D = await PUENTE.get(); } catch (e) {} renderBar(); return D; }
  const available = site => { const l = D && D.limits[site]; return !l || (l.resetAt && l.resetAt <= Date.now()); };

  /* =================== Interfaz propia (en un shadow DOM, aislada de la página) =================== */
  const host = document.createElement('div');
  host.id = 'puente-ia';
  host.style.cssText = 'all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483646;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{all:initial}
    *{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:normal}
    .w{--bg:#fff;--ink:#1c1c1f;--mut:#6b6b73;--line:#e3e1dc;--soft:#f4f3f0;--c:${COLOR.claude};--g:${COLOR.gemini};--me:${COLOR[SITE]};--ot:${COLOR[OTHER]};color:var(--ink);font-size:14px;line-height:1.45}
    @media (prefers-color-scheme:dark){.w{--bg:#232327;--ink:#ececf0;--mut:#a0a0aa;--line:#3a3a41;--soft:#2c2c31}}
    button{font:inherit;color:inherit;cursor:pointer}
    [hidden]{display:none!important}
    .bar{position:fixed;top:8px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:4px;background:var(--bg);border:1px solid var(--line);border-radius:999px;box-shadow:0 4px 18px #00000024;padding:3px 4px;user-select:none}
    .bar.moved{transform:none}
    .grip{cursor:grab;color:var(--mut);padding:0 3px 0 6px;font-size:12px;letter-spacing:-2px}
    .seg{display:flex;background:var(--soft);border-radius:999px;padding:2px}
    .s{border:0;background:none;border-radius:999px;padding:4px 11px;font-size:13px;font-weight:600;display:flex;align-items:center;gap:6px;color:var(--mut)}
    .s i{width:8px;height:8px;border-radius:50%;display:block}
    .s small{font-weight:500;font-size:11px;opacity:.85}
    .s.on{background:var(--bg);color:var(--ink);box-shadow:0 1px 4px #0000001f}
    .s.off i{opacity:.35}
    .ib{border:0;background:none;width:28px;height:28px;border-radius:50%;font-size:14px;color:var(--mut);position:relative;display:grid;place-items:center;padding:0}
    .ib:hover{background:var(--soft);color:var(--ink)}
    .ib .dot{position:absolute;top:4px;right:4px;width:7px;height:7px;border-radius:50%;background:#e0453b}
    .ib .dot.warn{background:#e8a317;top:auto;bottom:4px}
    .hl{display:flex;gap:8px;align-items:flex-start;font-size:13px;padding:5px 2px;border-bottom:1px solid var(--line)}
    .hl:last-child{border-bottom:0}
    .hl b{width:18px;flex:none;text-align:center}
    .hl small{display:block;color:var(--mut);font-size:11.5px;overflow-wrap:anywhere}
    .mode{border:1px solid var(--line);background:none;border-radius:999px;padding:3px 9px;font-size:12px;font-weight:600;color:var(--mut)}
    .mode.auto{color:#1f8a4c;border-color:#1f8a4c55}
    .mini{position:fixed;top:8px;right:8px;width:30px;height:30px;border-radius:50%;border:1px solid var(--line);background:var(--bg);box-shadow:0 4px 14px #0003;display:flex;align-items:center;justify-content:center;gap:3px;padding:0}
    .mini i{width:7px;height:7px;border-radius:50%;display:block}
    .chip{position:fixed;top:48px;left:50%;transform:translateX(-50%);background:var(--bg);border:1px solid var(--line);border-left:4px solid var(--ot);border-radius:12px;box-shadow:0 6px 20px #0000002a;padding:7px 8px 7px 12px;font-size:13px;display:flex;align-items:center;gap:8px;max-width:min(560px,94vw)}
    .chip button{border:0;background:none;color:var(--mut);font-size:15px;padding:0 4px}
    .chip #chipb{background:var(--ink);color:var(--bg);border-radius:8px;padding:5px 11px;font:600 13px system-ui,sans-serif;cursor:pointer}
    .panel{position:fixed;top:0;right:0;width:min(390px,100vw);height:100vh;background:var(--bg);border-left:1px solid var(--line);box-shadow:-10px 0 40px #00000030;display:flex;flex-direction:column}
    .ph{display:flex;align-items:center;justify-content:space-between;padding:14px 14px 8px}
    .ph b{font-size:16px}.ph small{color:var(--mut);font-weight:400;margin-left:6px;font-size:12px}
    .x{border:0;background:none;font-size:22px;line-height:1;color:var(--mut);width:32px;height:32px;border-radius:8px}
    .x:hover{background:var(--soft)}
    .tabs{display:flex;gap:2px;padding:0 10px;border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:none}
    .tb{border:0;background:none;padding:8px 9px;font-size:13px;color:var(--mut);border-bottom:2px solid transparent;white-space:nowrap}
    .tb.on{color:var(--ink);border-bottom-color:var(--ink);font-weight:600}
    .body{flex:1;overflow:auto;padding:12px 14px 20px}
    .sh{font-size:12px;font-weight:600;color:var(--mut);margin:14px 0 6px;display:flex;justify-content:space-between;align-items:center;gap:8px}
    .sh:first-child{margin-top:0}
    .filters{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px}
    .f{border:1px solid var(--line);background:none;border-radius:999px;padding:3px 10px;font-size:12px}
    .f.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
    .list{display:flex;flex-direction:column;gap:5px}
    .mi{display:flex;gap:6px;align-items:flex-start;background:var(--soft);border-radius:10px;padding:7px 6px 7px 9px;font-size:13px}
    .mi .txt{flex:1;overflow-wrap:anywhere}
    .mi input{flex:1;min-width:0;border:1px solid var(--line);border-radius:7px;padding:4px 6px;font:inherit;font-size:13px;background:var(--bg);color:var(--ink)}
    .who{font-size:10.5px;font-weight:700;border-radius:6px;padding:1px 6px;color:#fff;flex:none;margin-top:1px}
    .ic{border:0;background:none;color:var(--mut);font-size:14px;line-height:1;padding:2px 4px;flex:none}
    .ic:hover{color:var(--ink)}
    .empty{color:var(--mut);font-size:13px}
    .row{display:flex;gap:6px;margin-top:8px}
    .row input,.ta,select{flex:1;min-width:0;border:1px solid var(--line);border-radius:9px;padding:7px 9px;background:var(--bg);color:var(--ink);font:inherit;font-size:13px}
    .ta{width:100%;min-height:120px;resize:vertical;display:block}
    .sec{border:1px solid var(--line);background:var(--bg);border-radius:10px;padding:7px 10px;font-size:13px}
    .sec:hover{border-color:var(--mut)}
    .pri{border:0;border-radius:10px;background:var(--ot);color:#fff;font-weight:600;padding:9px 13px}
    .full{width:100%;margin-top:6px}
    .card{border:1px solid var(--line);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px}
    .card b{font-size:13.5px;overflow-wrap:anywhere}
    .tags{display:flex;gap:5px;flex-wrap:wrap;align-items:center}
    .tag{font-size:11px;border-radius:6px;padding:1px 6px;border:1px solid var(--line);color:var(--mut)}
    .btns{display:flex;gap:6px;flex-wrap:wrap}
    .btns .sec{padding:5px 9px;font-size:12.5px}
    .tg{display:flex;gap:9px;align-items:flex-start;font-size:13px;margin-top:10px;cursor:pointer}
    .tg input{accent-color:var(--me);width:16px;height:16px;margin:1px 0 0;flex:none}
    .note{font-size:12px;color:var(--mut);margin-top:8px}
    .upd{background:#fff4d6;color:#5b4300;border-radius:10px;padding:9px 11px;font-size:13px;margin-bottom:10px}
    .banner{position:fixed;top:52px;left:50%;transform:translateX(-50%);width:min(560px,94vw);background:var(--bg);border:1px solid var(--line);border-left:5px solid var(--ot);border-radius:14px;box-shadow:0 14px 44px #00000040;padding:14px 16px;display:flex;flex-direction:column;gap:10px}
    .banner b{font-size:15px}
    .banner .bb{display:flex;gap:8px;flex-wrap:wrap}
    .rec{position:fixed;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:999px;padding:4px 11px;font-size:12.5px;box-shadow:0 3px 12px #0000001f;white-space:nowrap}
    .rec span,.rec i{color:var(--mut);font-style:normal}.rec u{margin-left:5px;color:#b8482a;font-weight:600;text-decoration:none}
    .rec:not(:disabled){cursor:pointer}.rec:not(:disabled):hover{border-color:var(--c)}.rec:disabled{opacity:.85}
    .sel{position:fixed;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 14px 44px #00000040;padding:10px;max-width:calc(100vw - 16px);overflow:auto}
    .sel{width:min(400px,calc(100vw - 16px));padding:12px}
    .sel .st{font-size:12px;font-weight:600;color:var(--mut);margin:0 2px 6px}
    .sel .fi{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.sel .fi:last-child{margin-bottom:0}
    .sel .c{border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:9px;height:34px;font-size:13px;padding:0 12px;cursor:pointer}
    .sel .c:hover{background:var(--soft);border-color:var(--mut)}
    .sel .c.on,.sel .c.on:hover{background:var(--ink);color:var(--bg);border-color:var(--ink);font-weight:600}
    .sel .c.re{outline:2px solid var(--c);outline-offset:1px}
    .sel .recbtn{width:100%;text-align:left;border:1px solid var(--line);background:var(--soft);color:var(--ink);border-radius:9px;padding:8px 11px;font-size:13px}
    .sel .recbtn span{color:var(--mut)}.sel .recbtn u{float:right;color:#b8482a;font-weight:600;text-decoration:none}
    .sel .recbtn:not(:disabled){cursor:pointer}.sel .recbtn:not(:disabled):hover{border-color:var(--c)}
    .toast{position:fixed;bottom:22px;left:50%;transform:translate(-50%,8px);background:#1c1c1f;color:#fff;border-radius:12px;padding:9px 16px;font-size:13.5px;opacity:0;pointer-events:none;transition:.2s;max-width:min(560px,92vw);text-align:center}
    .toast.on{opacity:1;transform:translate(-50%,0)}
    .pill{position:fixed;border:0;background:#1c1c1f;color:#fff;border-radius:999px;padding:7px 12px;font-size:13px;box-shadow:0 6px 20px #0004}
  </style>
  <div class="w">
    <div class="bar" id="bar" hidden>
      <span class="grip" id="grip" title="Arrastra para mover">⋮⋮</span>
      <div class="seg">
        <button class="s" data-site="claude" title="Ir a Claude"><i style="background:var(--c)"></i>Claude<small id="lclaude"></small></button>
        <button class="s" data-site="gemini" title="Ir a Gemini"><i style="background:var(--g)"></i>Gemini<small id="lgemini"></small></button>
      </div>
      <button class="ib" id="carry" title="Llevar este chat a ${NAME[OTHER]}" aria-label="Llevar este chat a ${NAME[OTHER]}">⇄</button>
      <button class="mode" id="mode" title="Cambiar entre automático y manual"></button>
      <button class="ib" id="menu" title="Memoria, chats, proyectos y ajustes" aria-label="Menú">☰<span class="dot" id="dot" hidden></span><span class="dot warn" id="wdot" hidden></span></button>
      <button class="ib" id="min" title="Ocultar la barra" aria-label="Ocultar la barra">–</button>
    </div>
    <button class="mini" id="mini" hidden title="Mostrar la barra" aria-label="Mostrar la barra"><i style="background:var(--c)"></i><i style="background:var(--g)"></i></button>
    <div class="chip" id="chip" hidden role="status"><span id="chipt"></span><button id="chipb" hidden></button><button id="chipx" title="Quitar" aria-label="Quitar">✕</button></div>
    <div class="panel" id="panel" hidden role="dialog" aria-label="Claude + Gemini">
      <div class="ph"><b>Claude + Gemini<small>v${VER}</small></b><button class="x" id="close" aria-label="Cerrar">×</button></div>
      <div class="tabs" id="tabs">
        <button class="tb on" data-tab="mem">Memoria</button>
        <button class="tb" data-tab="chats">Chats</button>
        <button class="tb" data-tab="proj">Proyectos</button>
        <button class="tb" data-tab="instr">Instrucciones</button>
        <button class="tb" data-tab="cfg">Ajustes</button>
      </div>
      <div class="body" id="pbody"></div>
    </div>
    <button class="rec" id="rec" hidden></button>
    <div class="sel" id="sel" hidden role="dialog" aria-label="Elegir modelo y esfuerzo"></div>
    <div class="banner" id="banner" hidden role="alert"></div>
    <button class="pill" id="pill" hidden>Guardar en la memoria</button>
    <div class="toast" id="toast" role="status"></div>
    <input type="file" id="impfile" accept=".json,application/json" hidden>
  </div>`;
  document.documentElement.appendChild(host);
  const $ = id => root.getElementById(id);

  // Estilos para lo que se añade dentro de la propia página (marcas en la lista de chats)
  const pageCss = document.createElement('style');
  pageCss.textContent = `.puente-badge{display:inline-flex!important;align-items:center;margin-left:6px;padding:0 5px;border-radius:999px;font:700 9.5px/16px system-ui,sans-serif!important;color:#fff!important;background:linear-gradient(90deg,${COLOR.claude},${COLOR.gemini});vertical-align:middle;flex:none;letter-spacing:.2px}
  .puente-hide{display:none!important}
  [data-puente-oculto]{display:none!important}
  .puente-ctx{border:1px solid #8884;border-left:4px solid ${COLOR[OTHER]};border-radius:10px;padding:7px 10px;margin:4px 0;font:13px/1.4 system-ui,sans-serif;color:inherit;background:#8881}
  .puente-ctx button{border:0;background:none;color:${COLOR[OTHER]};font:600 13px system-ui,sans-serif;cursor:pointer;padding:0;margin-left:6px}
  .puente-ctx .q{margin-top:6px;white-space:pre-wrap}`;
  (document.head || document.documentElement).appendChild(pageCss);

  let toastT = 0;
  function toast(t, ms = 4500) {
    const el = $('toast'); el.textContent = t; el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms);
  }
  function stopKeys(el) { ['keydown', 'keyup', 'keypress'].forEach(k => el.addEventListener(k, e => e.stopPropagation())); }
  stopKeys($('panel')); stopKeys($('banner'));

  /* =================== Caja de escribir de la página =================== */
  const visible = el => !!(el && el.isConnected && el.getClientRects().length);
  function findComposer() {
    const el = PIEZAS.one('composer');
    return el && visible(el) && !host.contains(el) ? el : null;
  }
  async function waitComposer(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) { const el = findComposer(); if (el) return el; await sleep(300); }
    return null;
  }
  const composerText = el => (el ? (el.tagName === 'TEXTAREA' ? el.value : el.innerText) : '').replace(/\u200b/g, '').trim();
  function caretEnd(el) {
    el.focus();
    if (el.tagName === 'TEXTAREA') { el.selectionStart = el.selectionEnd = el.value.length; return; }
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function selectAll(el) {
    el.focus();
    if (el.tagName === 'TEXTAREA') { el.select(); return; }
    const r = document.createRange(); r.selectNodeContents(el);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  async function insertText(el, text, replace) {
    const sq = x => String(x || '').replace(/\s+/g, ' ').trim();
    const before = replace ? '' : sq(composerText(el));
    const tail = sq(text).slice(-24);
    const ok = () => { const now = sq(composerText(el)); return now.length >= before.length + Math.min(10, sq(text).length) && now.includes(tail); };
    replace ? selectAll(el) : caretEnd(el);
    try {
      const dt = new DataTransfer(); dt.setData('text/plain', text);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    } catch (e) {}
    await sleep(300);
    if (ok()) return true;
    replace ? selectAll(el) : caretEnd(el);
    try { document.execCommand('insertText', false, text); } catch (e) {}
    await sleep(250);
    if (ok()) return true;
    if (el.tagName === 'TEXTAREA') {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, (replace ? '' : el.value) + text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    return false;
  }
  const generating = () => !!PIEZAS.one('stop');
  function sendButton() {
    const ed = findComposer();
    const scope = ed ? ed.closest('form, fieldset, .input-area-container, input-area-v2, .text-input-field') : null;
    return (scope && PIEZAS.one('send', scope)) || PIEZAS.one('send');
  }
  let sending = false;
  // Solo se usa en Gemini (sus condiciones no lo prohíben); en Claude envías tú.
  async function sendGemini() {
    if (SITE !== 'gemini') return false;
    sending = true;
    try {
      for (let i = 0; i < 12; i++) {
        const b = sendButton();
        if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') { b.click(); return true; }
        await sleep(250);
      }
      const ed = findComposer(); if (!ed) return false;
      ed.focus();
      const ev = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true });
      ev.__puente = true;
      ed.dispatchEvent(ev);
      return true;
    } finally { setTimeout(() => { sending = false; }, 400); }
  }
  /* ---------- Archivos en Claude ---------- */
  // Hasta la 2.5 la app adjuntaba «puente-contexto» en cada chat nuevo. Ya no se adjunta nada, pero
  // Claude guarda los borradores con sus archivos: aquí se quitan los que quedaron.
  const VIEJO = /puente-(contexto|desde-(claude|gemini))/;
  const pegado = t => String(t || '').replace(/[\u200b\u200c\u200d\u2060\u00ad\ufeff]/g, '');
  const NO_FICHA = '[contenteditable="true"], textarea, [data-testid="user-message"], [data-testid*="assistant-message"], .font-claude-response, .font-claude-message, nav, aside, script, style';
  const LIMITE = '[contenteditable="true"], textarea, input[type="file"], [data-testid="user-message"], [data-testid*="assistant-message"], [data-testid="model-selector-dropdown"]';
  const ETIQ = el => ['aria-label', 'title', 'alt'].map(a => el.getAttribute(a) || '').join(' ');
  // Se mira el elemento entero y no cada trozo de texto: Claude puede partir el nombre en varios trozos
  function fichasViejas() {
    if (!VIEJO.test(pegado(document.body.textContent)) && !document.querySelector('[aria-label*="puente-"], [title*="puente-"], [alt*="puente-"]')) return [];
    const tiene = el => VIEJO.test(pegado(el.textContent)) || VIEJO.test(ETIQ(el));
    const out = new Set();
    const baja = el => {
      if (el === host || el.matches(NO_FICHA)) return;
      const hijos = [...el.children].filter(h => tiene(h) || h.querySelector('[aria-label*="puente-"], [title*="puente-"], [alt*="puente-"]'));
      if (hijos.length) return hijos.forEach(baja);
      if (tiene(el)) out.add(ficha(el));
    };
    baja(document.body);
    return [...out];
  }
  // De la etiqueta con el nombre se sube hasta la ficha entera, sin llevarse otros archivos ni la caja
  function ficha(el) {
    const n = x => (pegado(x.textContent).match(/puente-(contexto|desde-(claude|gemini))/g) || []).length;
    while (el.parentElement && el.parentElement !== document.body) {
      const p = el.parentElement;
      if (p.querySelector(LIMITE) || n(p) > 1 || pegado(p.textContent).replace(/\s+/g, ' ').trim().length > 70) break;
      const completa = /TXT|líneas|lines/i.test(el.textContent);
      if ([...p.children].some(h => h !== el && (h.matches('img') || h.querySelector('img') || (completa && h.textContent.trim())))) break;
      el = p;
    }
    return el;
  }
  const enCaja = el => { for (let k = 0, q = el; k < 14 && q && q !== document.body; k++, q = q.parentElement) if (q.querySelector('[contenteditable="true"], textarea')) return !q.querySelector('[data-testid="user-message"]'); return false; };
  const intentos = new WeakMap();
  let limpiaT = 0, limpiaAviso = false;
  function limpiarFichas() { if (SITE === 'claude' && !limpiaT) limpiaT = setTimeout(() => { limpiaT = 0; limpiarYa(); }, 150); }
  function limpiarYa() {
    const l = fichasViejas(); if (!l.length) return;
    for (const f of l) {
      f.setAttribute('data-puente-oculto', '');
      if (!enCaja(f) || (intentos.get(f) || 0) >= 3) continue;
      intentos.set(f, (intentos.get(f) || 0) + 1);
      const bs = [...f.querySelectorAll('button, [role="button"]')];
      const x = bs.find(b => /remove|quitar|eliminar|borrar|delete|descartar|discard|close|cerrar/i.test(ETIQ(b) + ' ' + (b.getAttribute('data-testid') || ''))) || (bs.length > 1 && bs.find(b => !b.textContent.trim()));
      if (x) x.click();
    }
    // Si a pesar de todo se sigue viendo alguna, se manda un informe con la página de verdad
    setTimeout(() => {
      const mal = fichasViejas().some(f => visible(f));
      if (mal && !limpiaAviso) { limpiaAviso = true; funcCheck('fichas', false); }
      else if (fichasViejas().some(enCaja)) limpiarFichas();
    }, 1200);
  }

  // Adjunta un texto como archivo en Claude (como si lo arrastraras). Solo se usa para traer una
  // conversación de Gemini. Se hace UNA vez: si no se ve claro que ha entrado, no se repite.
  async function attachFile(text, name) {
    const file = new File([text], name, { type: 'text/plain' });
    const stem = name.replace(/\.txt$/, ''), ed = findComposer();
    let zona = ed; for (let k = 0; k < 8 && zona && zona.parentElement && !(zona.matches('form, fieldset')); k++) zona = zona.parentElement;
    const huella = () => (pegado(document.body.textContent).split(stem).length - 1) + (zona && zona.isConnected ? zona.querySelectorAll('button, img, [role="button"]').length : 0);
    const base = huella(), seen = () => huella() > base;
    const inputs = PIEZAS.all('fileInput');
    let inp = null, puesto = false;
    if (ed) { let p = ed.parentElement; for (let k = 0; k < 8 && p && !inp; k++, p = p.parentElement) inp = p.querySelector('input[type="file"]'); }
    inp = inp || inputs[0];
    const dt = new DataTransfer(); dt.items.add(file);
    if (inp) {
      try { inp.files = dt.files; puesto = true; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    }
    if (!puesto && ed) {
      try { caretEnd(ed); ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); } catch (e) {}
    }
    for (let i = 0; i < 48; i++) { if (seen()) return true; await sleep(250); }
    return false;
  }

  /* =================== Leer la página =================== */
  const path = () => location.pathname.replace(/\/+$/, '') || '/';
  function convPath() {
    const p = path();
    const m = SITE === 'claude' ? p.match(/^\/chat\/[\w-]+/) : p.match(/^\/(?:app|gem\/[^/]+)\/[\w-]{4,}/);
    return m ? m[0] : null;
  }
  const isHome = () => !convPath() && (SITE === 'claude'
    ? /^\/(new)?$/.test(path()) || /^\/project\/[^/]+$/.test(path())
    : /^\/(app|gem\/[^/]+|notebooks?\/[^/]+)$/.test(path()));
  function projectPath() {
    const p = path();
    if (SITE === 'claude') {
      const m = p.match(/^\/project\/[\w-]+/); if (m) return m[0];
      const a = [...document.querySelectorAll('main a[href^="/project/"], header a[href^="/project/"]')].find(visible);
      return a ? new URL(a.href).pathname.match(/^\/project\/[\w-]+/)?.[0] || null : null;
    }
    const m = p.match(/^\/notebooks?\/[\w-]+/); if (m) return m[0];
    const a = [...document.querySelectorAll('main a[href*="/notebook"], header a[href*="/notebook"]')].find(visible);
    return a ? new URL(a.href).pathname.match(/^\/notebooks?\/[\w-]+/)?.[0] || null : null;
  }
  function projectName() {
    const h = [...document.querySelectorAll('main h1, main h2, header h1')].find(visible);
    return (h && h.innerText.trim().slice(0, 80)) || document.title.replace(/\s*[-–|]\s*(Claude|Gemini|Google Gemini)\s*$/i, '').trim() || 'Proyecto';
  }
  function userText(n) {
    let el = n;
    if (SITE === 'gemini') el = n.querySelector('.query-text') || n;
    let t = '';
    if (el.querySelector('.puente-ctx')) {
      t = [...el.childNodes].filter(c => !(c.classList && c.classList.contains('puente-ctx'))).map(c => c.textContent || '').join('\n');
    } else t = el.innerText || el.textContent || '';
    return t.replace(/\u200b/g, '').replace(/^(You said|Tú dijiste|Has dicho|Dijiste)\s*:?\s*\n+/i, '').trim();
  }
  function transcript() {
    const all = [...document.querySelectorAll(SEL.user + ', ' + SEL.ai)].filter(n => !host.contains(n));
    const nodes = all.filter(n => !all.some(o => o !== n && o.contains(n)));
    const turns = [];
    for (const n of nodes) {
      const isUser = n.matches(SEL.user);
      let t;
      if (isUser) {
        t = userText(n);
        const s = PUENTE.stripBlock(t);
        if (s.had) t = s.rest;
      } else {
        const el = SITE === 'gemini' ? (n.querySelector('message-content') || n) : n;
        t = (el.innerText || '').replace(/\u200b/g, '').replace(/^(Gemini said|Gemini ha dicho|Claude said)\s*:?\s*\n+/i, '').trim();
        t = t.replace(/^\s*(?:[-•*·]\s*|\d+[.)]\s*)?\**\s*[«"]?Recordar[»"]?\s*\**\s*:.*$/gim, '').trim();
      }
      if (t) turns.push({ role: isUser ? 'user' : 'ai', text: t.slice(0, 20000) });
    }
    return turns;
  }
  function chatTitle(turns) {
    const t = document.title.replace(/\s*[-–|]\s*(Claude|Gemini|Google Gemini)\s*$/i, '').trim();
    if (t && !/^(claude|gemini|google gemini|nuevo chat|new chat)$/i.test(t)) return t.slice(0, 90);
    const u = (turns || []).find(x => x.role === 'user');
    return u ? u.text.replace(/\s+/g, ' ').slice(0, 70) : 'Chat compartido';
  }

  /* =================== Chats compartidos =================== */
  function mergeLog(chat, turns) {
    const cur = chat.log[SITE] || [];
    if (turns.length >= cur.length) {
      const changed = turns.length !== cur.length || (turns.length && turns[turns.length - 1].text !== cur[cur.length - 1]?.text);
      chat.log[SITE] = turns;
      return changed;
    }
    return false;
  }
  let logT = 0;
  function scheduleLog() { clearTimeout(logT); logT = setTimeout(recordLog, 2500); }
  async function recordLog() {
    if (!alive() || !D) return;
    const p = convPath(); if (!p) return;
    const chat = PUENTE.findChat(D.chats, SITE, p); if (!chat) return;
    const turns = transcript();
    let changed = mergeLog(chat, turns);
    const tt = chatTitle(turns);
    if (tt && tt !== 'Chat compartido' && chat.title !== tt && SITE === 'claude') { chat.title = tt; changed = true; }
    if (changed) { try { await PUENTE.putChat(chat); } catch (e) {} }
  }
  const projectFor = (site, p) => (D.projects || []).find(x => x[site] && x[site] === p) || null;

  // Pasa a la otra IA. reason: 'limit' | 'manual' | 'carry' | 'back'
  async function switchTo(target, o = {}) {
    if (!alive()) { toast('La app se ha actualizado: recarga la página.'); return; }
    await refresh();
    const p = convPath();
    let chat = p ? PUENTE.findChat(D.chats, SITE, p) : null;
    const proj = projectFor(SITE, projectPath());
    let question = (o.question || '').trim();
    const wantCarry = o.reason === 'carry' || o.reason === 'limit' || o.reason === 'back' || !!chat;
    if (!wantCarry || (!p && !question)) {
      if (o.reason === 'limit' || o.reason === 'back') await saveAway(target, null);
      location.assign(proj && proj[target] ? ORIGIN[target] + proj[target] : HOME[target]);
      return;
    }
    const turns = p ? transcript() : [];
    if (!chat) { chat = PUENTE.newChat(chatTitle(turns)); if (p) chat[SITE] = p; }
    if (proj) chat.project = proj.id;
    mergeLog(chat, turns);
    let delta = (chat.log[SITE] || []).slice(chat.seen[SITE] || 0);
    if (!question && delta.length && delta[delta.length - 1].role === 'user') { question = delta[delta.length - 1].text; delta = delta.slice(0, -1); }
    else if (question && delta.length && delta[delta.length - 1].role === 'user' && delta[delta.length - 1].text === question) delta = delta.slice(0, -1);
    chat.seen[SITE] = (chat.log[SITE] || []).length;
    const first = !chat[target];
    const tproj = chat.project ? D.projects.find(x => x.id === chat.project) : null;
    const header = o.reason === 'limit'
      ? `Vengo de ${NAME[SITE]}: se me ha acabado el uso y seguimos aquí. Continúa con naturalidad, sin repetir lo que ya se ha dicho.`
      : first
        ? `Sigo aquí una conversación que tenía con ${NAME[SITE]}. Continúa con naturalidad, sin repetir lo que ya se ha dicho.`
        : `Mientras tanto he seguido esta conversación con ${NAME[SITE]}; esto es lo que hablamos allí. Continúa con naturalidad.`;
    const url = chat[target] ? ORIGIN[target] + chat[target] : (tproj && tproj[target] ? ORIGIN[target] + tproj[target] : HOME[target]);
    await PUENTE.putChat(chat);
    if (o.reason === 'limit' || o.reason === 'back') await saveAway(target, chat.id);
    if (!first && !delta.length && !question) { location.assign(url); return; }
    const text = PUENTE.block({ header, withMem: first, instr: D.instr, mem: D.mem, project: first ? tproj : null, conv: { site: SITE, turns: delta } });
    const mode = target === 'gemini' ? (question ? 'send' : 'prepend') : 'attach';
    await chrome.storage.local.set({ pending: { to: target, from: SITE, chatId: chat.id, mode, text, question, t: Date.now() } });
    location.assign(url);
  }
  // Recuerda que estamos en la otra IA porque se acabó el uso, para volver cuando se renueve
  async function saveAway(target, chatId) {
    if (target === 'gemini') await chrome.storage.local.set({ away: { from: 'claude', chatId, t: Date.now() } });
    else await chrome.storage.local.remove('away');
  }

  /* =================== Recibir lo que viene de la otra IA =================== */
  let prepend = null; // contexto que irá delante de tu próximo mensaje en Gemini
  let awaitLink = null; // { chatId, until }: enlazar el chat cuando la página tenga dirección propia
  let chipCerrar = null;
  function showChip(text, boton, hacer, cerrar) {
    $('chipt').textContent = text; $('chip').hidden = false; chipCerrar = cerrar || null;
    $('chipb').hidden = !boton; $('chipb').textContent = boton || ''; $('chipb').onclick = () => { hideChip(); hacer(); };
  }
  function hideChip() { $('chip').hidden = true; }
  $('chipx').onclick = () => { if (chipCerrar) chipCerrar(); else prepend = null; hideChip(); };
  function copyBanner(text, from) {
    const b = $('banner');
    b.innerHTML = `<b>He traído la conversación de ${esc(NAME[from])}, pero no he podido ponerla sola.</b><span>Pulsa «Copiar» y pégala en la caja de escribir con Ctrl+V.</span><div class="bb"><button class="pri" id="bcopy">Copiar</button><button class="sec" id="bclose">Cerrar</button></div>`;
    b.hidden = false;
    $('bcopy').onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Copiado: pégalo con Ctrl+V'); } catch (e) { toast('No se ha podido copiar'); } };
    $('bclose').onclick = () => { b.hidden = true; };
  }
  async function setAwaitLink(chatId) {
    if (!chatId) return;
    const p = convPath();
    if (p) { await linkHere(chatId, p); return; }
    awaitLink = { chatId, until: Date.now() + 60 * 60 * 1000 };
    try { await chrome.storage.local.set({ awaitLink: { ...awaitLink, site: SITE } }); } catch (e) {}
  }
  async function linkHere(chatId, p) {
    await refresh();
    const chat = D.chats[chatId]; if (!chat) return;
    if (chat[SITE] !== p) {
      const other = PUENTE.findChat(D.chats, SITE, p);
      if (other && other.id !== chatId) return;
      chat[SITE] = p;
      await PUENTE.putChat(chat);
    }
    awaitLink = null;
    try { await chrome.storage.local.remove('awaitLink'); } catch (e) {}
    paintBadges(true);
  }
  async function checkAwaitLink() {
    const p = convPath(); if (!p) return;
    if (!awaitLink) {
      try { const { awaitLink: a } = await chrome.storage.local.get('awaitLink'); if (a && a.site === SITE) awaitLink = a; } catch (e) {}
    }
    if (awaitLink && Date.now() < awaitLink.until) await linkHere(awaitLink.chatId, p);
  }
  async function processPending() {
    if (!alive()) return false;
    let pd;
    try { ({ pending: pd } = await chrome.storage.local.get('pending')); } catch (e) { return false; }
    if (!pd || pd.to !== SITE || Date.now() - pd.t > 5 * 60 * 1000) return false;
    await chrome.storage.local.remove('pending');
    const ed = await waitComposer(30000);
    const full = pd.text + (pd.question ? '\n\n' + pd.question : '');
    if (!ed) { copyBanner(full, pd.from); return true; }
    await sleep(700);
    if (pd.mode === 'send') {
      const ok = await insertText(ed, full, true);
      funcCheck('insertar', ok);
      if (!ok) { copyBanner(full, pd.from); return true; }
      await sleep(300);
      const before = PIEZAS.all('user').length;
      await sendGemini();
      const sent = await verifySent(before);
      funcCheck('enviar', sent, PIEZAS.strategy('send', PIEZAS.via.send));
      if (!sent) { copyBanner(full, pd.from); return true; }
      toast(`Seguimos en ${NAME[SITE]} con la conversación de ${NAME[pd.from]}.`, 6000);
      await setAwaitLink(pd.chatId);
      for (let i = 0; i < 40 && !convPath(); i++) await sleep(500);
      await checkAwaitLink();
    } else if (pd.mode === 'prepend') {
      prepend = { text: pd.text, chatId: pd.chatId, from: pd.from };
      showChip(`Lo hablado en ${NAME[pd.from]} irá junto a tu próximo mensaje.`);
      if (pd.question) await insertText(ed, pd.question, true);
      await setAwaitLink(pd.chatId);
    } else {
      const ok = await attachFile(pd.text, `Conversacion con ${NAME[pd.from]}.txt`);
      funcCheck('adjuntar', ok);
      if (!ok) await insertText(ed, pd.text + '\n\n');
      if (pd.question) await insertText(ed, pd.question);
      toast(pd.question
        ? `Tu pregunta está escrita y lo hablado en ${NAME[pd.from]} va adjunto. Pulsa Enter para enviarla.`
        : `Lo hablado en ${NAME[pd.from]} va adjunto: escribe tu mensaje y envíalo como siempre.`, 9000);
      await setAwaitLink(pd.chatId);
    }
    return true;
  }

  // Al enviar en Gemini con contexto pendiente, se pone delante y se envía todo junto.
  async function deliverPrepend(ed, txt) {
    const pre = prepend; prepend = null; hideChip();
    const ok = await insertText(ed, pre.text + '\n\n' + txt, true);
    funcCheck('insertar', ok);
    if (!ok) { prepend = pre; showChip('No he podido añadir el contexto. Vuelve a intentarlo.'); return; }
    await sleep(200);
    const before = PIEZAS.all('user').length;
    await sendGemini();
    const sent = await verifySent(before);
    funcCheck('enviar', sent, PIEZAS.strategy('send', PIEZAS.via.send));
    if (!sent) showChip('No he podido enviar el mensaje. Está escrito en la caja: envíalo tú con Enter.');
    if (pre.chatId) await setAwaitLink(pre.chatId);
  }
  async function interceptSend(e) {
    const ed = findComposer(); if (!ed) return false;
    const txt = composerText(ed);
    if (SITE === 'gemini' && prepend && txt) {
      e.preventDefault(); e.stopImmediatePropagation();
      deliverPrepend(ed, txt);
      return true;
    }
    if (SITE === 'claude' && D && D.cfg.mode === 'auto' && !available('claude') && available('gemini') && txt) {
      e.preventDefault(); e.stopImmediatePropagation();
      toast('Claude está agotado: tu mensaje va a Gemini.');
      switchTo('gemini', { reason: 'limit', question: txt });
      return true;
    }
    return false;
  }
  document.addEventListener('keydown', e => {
    if (e.__puente || sending || e.isComposing || e.key !== 'Enter' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    const ed = findComposer();
    if (!ed || !(e.target === ed || ed.contains(e.target))) return;
    interceptSend(e);
  }, true);
  document.addEventListener('click', e => {
    if (sending || host.contains(e.target)) return;
    const b = e.target.closest && e.target.closest('button, [role="button"]');
    if (b && PIEZAS.is('send', b)) interceptSend(e);
  }, true);

  /* =================== Modelo y esfuerzo en Claude: recomendación y selector rápido =================== */
  // La recomendación solo se enseña. El modelo cambia únicamente cuando el usuario pulsa una casilla
  // del selector o la propia recomendación. Aquí no se toca nunca el Enter ni el botón de enviar.
  const META = {
    puntual: { fam: 'haiku', niv: 'bajo' }, sencilla: { fam: 'sonnet', niv: 'bajo' }, normal: { fam: 'sonnet', niv: 'medio' },
    trabajo: { fam: 'opus', niv: 'medio' }, delicado: { fam: 'opus', niv: 'alto' }, grande: { fam: 'opus', niv: 'extra' }
  };
  const DE_SERIE = ['Opus 5.6', 'Opus 5.5', 'Sonnet 5.6', 'Haiku 5.5'];
  const mayus = t => t[0].toUpperCase() + t.slice(1);
  let menuVisto = { modelos: [], niveles: {}, t: 0 };
  const md = { adjunto: false };
  async function menuCargar() { try { const { menuModelos } = await chrome.storage.local.get('menuModelos'); if (menuModelos) menuVisto = { ...menuVisto, ...menuModelos }; } catch (e) {} }
  function menuApuntar(cambio) {
    const v = MODELOS.visto;
    let m = cambio.completo && v.modelos.length ? v.modelos : [...new Set((menuVisto.modelos.length ? menuVisto.modelos : DE_SERIE).concat(v.modelos))];
    if (cambio.quitar) m = m.filter(x => x !== cambio.quitar);
    menuVisto = { modelos: m, niveles: { ...menuVisto.niveles, ...v.niveles }, t: cambio.completo ? Date.now() : menuVisto.t };
    if (alive()) chrome.storage.local.set({ menuModelos: menuVisto }).catch(() => {});
  }
  function listaModelos() {
    const a = MODELOS.leer(), n = new Set(menuVisto.modelos.length ? menuVisto.modelos : DE_SERIE);
    if (a) n.add(a.nombre);
    return [...n].map(x => MODELOS.modeloDe(x)).filter(Boolean).sort((x, y) => MODELOS.FAM.indexOf(y.fam) - MODELOS.FAM.indexOf(x.fam) || MODELOS.num(y.ver) - MODELOS.num(x.ver));
  }
  const nuevoDe = fam => listaModelos().find(m => m.fam === fam);
  // Qué recomendar para lo que hay escrito. Siempre un modelo y un esfuerzo concretos: { fam, niv, nombre, puesto }
  function recomendacion() {
    if (SITE !== 'claude' || !D || !D.cfg.recomendar) return null;
    const txt = composerText(findComposer()); if (!txt || txt.startsWith('/')) return null;
    const a = MODELOS.leer(); if (!a) return null;
    // De qué va el chat: se mira en tus últimos mensajes de la página
    const chat = MODELOS.contexto(PIEZAS.all('user').slice(-5).map(x => (x.textContent || '').slice(0, 3000)));
    let tipo = MODELOS.clasificar(txt, chat);
    if (!tipo) return null;
    if (md.adjunto && (tipo === 'puntual' || tipo === 'sencilla')) tipo = 'normal';
    const q = META[tipo], m = a.fam === q.fam ? a : nuevoDe(q.fam); if (!m) return null;
    return { tipo, fam: q.fam, ver: m.ver, niv: q.niv, nombre: m.nombre, puesto: a.fam === q.fam && a.niv === q.niv };
  }
  // La caja de escribir entera (con sus botones), para colocarse al lado
  function cajaEscribir() {
    const ed = findComposer(), b = PIEZAS.one('model'); if (!ed) return null;
    let el = ed;
    while (el.parentElement && el.parentElement !== document.body && !(b && el.parentElement.contains(b)) && el.parentElement.getBoundingClientRect().height < innerHeight * 0.5) el = el.parentElement;
    return el.getBoundingClientRect();
  }
  function pintarRec() {
    const el = $('rec'); if (!el || SITE !== 'claude') return;
    const c = !$('sel').hidden || !$('panel').hidden ? null : recomendacion(), caja = c && cajaEscribir();
    if (!c || !caja) { el.hidden = true; return; }
    const html = c.puesto ? `<span>Recomendado:</span> <b>${esc(MODELOS.texto(c))}</b> <i>✓ ya puesto</i>`
      : `<span>Recomendado:</span> <b>${esc(MODELOS.texto(c))}</b> <u>Poner</u>`;
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    el.disabled = !!c.puesto;
    el.hidden = false;
    el.style.right = Math.max(8, innerWidth - caja.right + 10) + 'px';
    el.style.top = Math.max(50, caja.top - el.offsetHeight - 6) + 'px';
  }
  // Pone modelo y esfuerzo de una vez, a petición del usuario. Si elige otra cosa mientras se está
  // cambiando, se queda con lo último que haya marcado.
  let quiero = null, poniendo = false;
  async function ponerModelo(q) {
    if (generating()) return toast('Espera a que Claude termine de responder para cambiar el modelo.');
    quiero = q; $('rec').hidden = true; if (selPinta) selPinta();
    if (poniendo) return;
    poniendo = true;
    let r = null, u = q;
    try {
      while (MODELOS.ocupado) await sleep(50);   // por si aún se está leyendo la lista
      do { u = quiero; r = await MODELOS.poner(u); menuApuntar(r.falta ? { quitar: mayus(u.fam) + ' ' + u.ver } : {}); } while (quiero !== u);
    } finally { quiero = null; poniendo = false; }
    if (r.ok) {
      const igual = r.ahora.niv === u.niv;
      if (!igual || !selFin) toast(igual ? `Listo: ${MODELOS.texto(r.ahora)}` : `${r.ahora.nombre} no tiene ese esfuerzo. He puesto ${MODELOS.texto(r.ahora)}.`, igual ? 2200 : 6000);
      if (!(salud && salud.checks && salud.checks.modelo && salud.checks.modelo.st === 'ok')) funcCheck('modelo', true);
      if (selPinta) selPinta();
      const ed = findComposer(); if (ed) ed.focus();
    } else {
      // Nunca se queda atascado: se abre el menú de Claude y se avisa para arreglarlo
      cerrarSel();
      fotoMenu = MODELOS.foto;
      await funcCheck('modelo', false, r.motivo); fotoMenu = '';
      toast(`No he podido poner ${mayus(u.fam)} ${u.ver} · ${MODELOS.NIVEL_NOMBRE[u.niv]}. Te abro el menú de Claude.`, 7000);
      MODELOS.abrirNormal();
    }
    pintarRec();
  }
  // Selector: todos los modelos y todos los esfuerzos a la vista. Se marca lo que se quiera, no se
  // cierra al marcar, y cambiar de modelo conserva el esfuerzo marcado.
  let selFin = null, selPinta = null;
  function cerrarSel() { if (selFin) selFin(); }
  function abrirSel() {
    if (selFin) return cerrarSel();
    const el = $('sel'), b = PIEZAS.one('model'); if (!b) return;
    const marcado = () => {
      if (quiero) return { ...quiero, nombre: mayus(quiero.fam) + ' ' + quiero.ver };
      return MODELOS.leer() || {};
    };
    const pinta = selPinta = () => {
      const a = marcado(), re = recomendacion() || {}, hay = menuVisto.niveles[a.nombre];
      const bot = (attr, txt, on, m) => `<button class="c${on ? ' on' : ''}${m ? ' re' : ''}" ${attr} aria-pressed="${!!on}"${m ? ' title="Recomendado"' : ''}>${esc(txt)}</button>`;
      el.innerHTML = '<div class="st">Modelo</div><div class="fi">' + listaModelos().map(m => bot(`data-m="${esc(m.fam)}|${esc(m.ver)}"`, m.nombre, m.nombre === a.nombre, m.nombre === re.nombre)).join('') +
        '</div><div class="st">Esfuerzo</div><div class="fi">' + MODELOS.NIVEL.filter(n => !hay || hay.includes(n)).map(n => bot(`data-n="${n}"`, MODELOS.NIVEL_NOMBRE[n], n === a.niv, n === re.niv)).join('') + '</div>' +
        (re.nombre ? `<button class="recbtn" data-rec${re.puesto ? ' disabled' : ''}><span>Recomendado:</span> <b>${esc(MODELOS.texto(re))}</b>${re.puesto ? ' ✓ ya puesto' : ' <u>Poner los dos</u>'}</button>` : '');
      const r = b.getBoundingClientRect(), h = el.offsetHeight, w = el.offsetWidth;
      el.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
      el.style.top = Math.max(8, r.top - h - 8 >= 8 ? r.top - h - 8 : Math.min(innerHeight - h - 8, r.bottom + 8)) + 'px';
      el.querySelectorAll('[data-m]').forEach(x => x.onclick = () => { const [fam, ver] = x.dataset.m.split('|'), y = marcado(); if (y.fam !== fam || y.ver !== ver) ponerModelo({ fam, ver, niv: y.niv || 'medio' }); });
      el.querySelectorAll('[data-n]').forEach(x => x.onclick = () => { const y = marcado(); if (y.fam && y.niv !== x.dataset.n) ponerModelo({ fam: y.fam, ver: y.ver, niv: x.dataset.n }); });
      const rb = el.querySelector('[data-rec]'); if (rb) rb.onclick = () => ponerModelo({ fam: re.fam, ver: re.ver, niv: re.niv });
    };
    const fuera = e => { if (e.isTrusted && !e.composedPath().includes(el) && !(b.contains(e.target))) cerrarSel(); };
    const tecla = e => {
      if (!e.isTrusted) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrarSel(); const ed = findComposer(); if (ed) ed.focus(); }
      else if (!e.composedPath().includes(el)) cerrarSel();   // sigue escribiendo o envía
    };
    selFin = () => { el.hidden = true; selFin = selPinta = null; document.removeEventListener('pointerdown', fuera, true); removeEventListener('keydown', tecla, true); pintarRec(); };
    el.hidden = false; $('rec').hidden = true; pinta();
    document.addEventListener('pointerdown', fuera, true); addEventListener('keydown', tecla, true);
    // La lista completa se lee del menú de Claude al abrir el selector, como mucho una vez al día
    if (Date.now() - (menuVisto.t || 0) > 24 * 3600 * 1000 && !poniendo && !MODELOS.ocupado && !generating()) {
      MODELOS.mirar().then(q => { if (q.ok) menuApuntar({ completo: true }); if (selPinta) selPinta(); });
    }
  }
  if (SITE === 'claude') {
    // Pulsar el nombre del modelo abre el selector rápido en vez del menú de Claude
    const enBoton = e => e.isTrusted && !MODELOS.ocupado && D && D.cfg.selector && alive() && e.button !== 2 && !host.contains(e.target) && e.target.closest && PIEZAS.via.model !== -1 && (b => b && b.contains(e.target))(PIEZAS.one('model'));
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) addEventListener(t, e => {
      if (!enBoton(e)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (t === 'click') abrirSel();
    }, true);
    addEventListener('keydown', e => {
      // Décimas de segundo mientras se cambia: que las teclas no caigan en el menú oculto
      if ((MODELOS.ocupado || poniendo) && e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (/^(Enter| |ArrowDown|ArrowUp)$/.test(e.key) && enBoton(e)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) abrirSel(); }
    }, true);
    // Archivos del usuario (no los que adjunta la propia app)
    const conArchivos = e => { const d = e.type === 'change' ? e.target : e.dataTransfer || e.clipboardData; if (d && d.files && [...d.files].some(f => !/^(puente-|Conversacion con )/.test(f.name))) md.adjunto = true; };
    for (const t of ['change', 'drop', 'paste']) document.addEventListener(t, conArchivos, true);
    let recT = 0;
    document.addEventListener('input', () => { clearTimeout(recT); recT = setTimeout(pintarRec, 250); }, true);
    addEventListener('resize', () => { cerrarSel(); pintarRec(); });
    $('rec').onclick = () => { const c = recomendacion(); if (!c || c.puesto) return; ponerModelo({ fam: c.fam, ver: c.ver, niv: c.niv }); };
    let antes = '';
    setInterval(() => {
      const t = composerText(findComposer());
      if (antes && !t) md.adjunto = false;
      antes = t; if (!MODELOS.ocupado) pintarRec();
    }, 600);
  }

  /* =================== Contexto compartido en chats nuevos =================== */
  let ctxDoneFor = '';
  async function maybeContext() {
    if (!alive() || SITE !== 'gemini' || !isHome() || juntando()) return;
    const key = location.href;
    if (ctxDoneFor === key) return;
    ctxDoneFor = key;
    await refresh();
    if (!D.cfg.ctx) return;
    const proj = projectFor(SITE, projectPath());
    const text = PUENTE.block({ header: 'Contexto compartido entre Claude y Gemini.', withMem: true, instr: D.instr, mem: D.mem, project: proj });
    prepend = { text, chatId: null, from: null };
    showChip('Tu memoria e instrucciones compartidas irán con tu primer mensaje.');
  }

  /* =================== Juntar la memoria de Claude y la de Gemini =================== */
  // Cada IA tiene su propia memoria y ninguna deja leerla desde fuera, así que se le pide a ella: un
  // mensaje le da los datos que no sabe (los guarda en SU memoria) y le pide los suyos con «Recordar:»,
  // que capture() guarda. Orden: Claude → Gemini → Claude otra vez si Gemini sabía algo nuevo.
  // En Claude el mensaje queda escrito y lo envía el usuario; en Gemini se envía solo.
  const TITULO = 'Juntar mi memoria de Claude y Gemini.';
  const SITIO_PASO = { c1: 'claude', g: 'gemini', c2: 'claude' };
  let J = null;   // { paso, t, enviado, ids, instr }
  const juntando = () => !!(J && Date.now() - J.t < 20 * 60 * 1000);
  async function leerJ() { try { J = (await chrome.storage.local.get('juntar')).juntar || null; } catch (e) { J = null; } if (J && !juntando()) { J = null; } return J; }
  async function ponerJ(x) { J = x; if (x) await chrome.storage.local.set({ juntar: x }); else await chrome.storage.local.remove('juntar'); }
  async function sabeDe() { const { sabe = {} } = await chrome.storage.local.get('sabe'); return { claude: [], gemini: [], instr: {}, t: {}, ...sabe }; }
  // Lo que esa IA todavía no sabe
  async function nuevoPara(site) {
    const s = await sabeDe();
    return { mem: D.mem.filter(m => m.by !== site && !s[site].includes(m.id)), instr: D.instr.trim() && s.instr[site] !== D.instr.trim() ? D.instr.trim() : '', t: s.t[site] || 0 };
  }
  function mensajeJuntar(nu, pedir) {
    const p = [TITULO], ids = [];
    let largo = 0; const l = [];
    for (const m of nu.mem) { if (largo + m.text.length > 1800) break; l.push('- ' + m.text); ids.push(m.id); largo += m.text.length + 3; }
    const instr = nu.instr.length <= 700 ? nu.instr : '';
    if (l.length) p.push('Guarda en tu memoria estos datos sobre mí:\n' + l.join('\n'));
    if (instr) p.push('Guarda también cómo quiero que me respondas siempre:\n' + instr);
    if (pedir) p.push('Escríbeme todo lo que ya sabías de mí por tu memoria y nuestros chats' + (l.length ? ', sin repetir lo de arriba' : '') + ': quién soy, mis gustos, mis proyectos y cómo quiero que me respondas. Un dato por línea, y cada línea empezando por «Recordar:». No incluyas contraseñas ni datos bancarios.');
    p.push('Desde ahora, cuando te cuente algo nuevo y duradero sobre mí, termina tu respuesta con una línea que empiece por «Recordar:» y el dato.');
    return { text: p.join('\n\n'), ids, instr };
  }
  async function empezarJuntar(paso) {
    if (SITE === 'claude' && isHome() && composerText(findComposer()) && !composerText(findComposer()).startsWith(TITULO)) return toast('Tienes un mensaje a medias. Envíalo o bórralo y vuelve a pulsar.', 6000);
    await ponerJ({ paso, t: Date.now(), enviado: false });
    togglePanel(false);
    location.assign(HOME[SITIO_PASO[paso]]);
  }
  async function pasoJuntar() {
    if (!await leerJ() || SITIO_PASO[J.paso] !== SITE || J.enviado || !isHome()) return false;
    const ed = await waitComposer(20000);
    if (!ed) { await ponerJ(null); toast(`No he podido abrir ${NAME[SITE]}. ¿Tienes la sesión iniciada?`, 7000); return true; }
    if (composerText(ed).startsWith(TITULO)) return true;
    await refresh();
    const q = mensajeJuntar(await nuevoPara(SITE), J.paso !== 'c2');
    await sleep(500);
    const ok = await insertText(ed, q.text, true);
    if (!ok) { funcCheck('juntar', false, 'no se escribe el mensaje'); await ponerJ(null); toast('No he podido escribir el mensaje. Ya se ha avisado para arreglarlo.', 6000); return true; }
    await ponerJ({ ...J, ids: q.ids, instr: q.instr });
    if (SITE === 'gemini') { toast('Pidiéndole a Gemini lo que sabe de ti…', 6000); await sleep(400); await sendGemini(); }
    else toast(J.paso === 'c2' ? 'Último paso: pulsa Enter y Claude guardará lo que sabía Gemini.' : 'Pulsa Enter. Cuando Claude responda, sigo yo con Gemini.', 15000);
    return true;
  }
  let jIgual = 0, jAntes = '', jOcupado = false;
  async function vigilarJuntar() {
    if (jOcupado || !juntando() || SITIO_PASO[J.paso] !== SITE || !alive()) return;
    const mios = PIEZAS.all('user').map(x => x.innerText || ''), mio = mios.length && mios[mios.length - 1].includes(TITULO);
    if (!mio) return;
    jOcupado = true;
    try {
      if (!J.enviado) {
        const s = await sabeDe();
        s[SITE] = [...new Set(s[SITE].concat(J.ids || []))]; if (J.instr) s.instr[SITE] = J.instr; s.t[SITE] = Date.now();
        await chrome.storage.local.set({ sabe: s });
        await ponerJ({ ...J, enviado: true, t: Date.now() });
      }
      const ai = PIEZAS.all('ai'), txt = ai.length ? (ai[ai.length - 1].innerText || '').trim() : '';
      if (generating() || !txt || txt !== jAntes) { jAntes = txt; jIgual = 0; return; }
      if (++jIgual < 3) return;
      await capture();
      await refresh();
      const paso = J.paso;
      if (paso === 'c1') { await ponerJ({ paso: 'g', t: Date.now(), enviado: false }); location.assign(HOME.gemini); return; }
      const nu = paso === 'g' ? await nuevoPara('claude') : null;
      if (nu && (nu.mem.length || (nu.instr && nu.instr.length <= 700))) { await ponerJ({ paso: 'c2', t: Date.now(), enviado: false }); location.assign(HOME.claude); return; }
      await ponerJ(null);
      toast(`Memorias juntadas: ${D.mem.length} datos en total.`, 8000);
    } finally { jOcupado = false; }
  }
  setInterval(() => { vigilarJuntar().catch(() => {}); }, 1500);
  // Aviso en los chats nuevos de Claude: la primera vez, y cuando hay datos que Claude no sabe
  async function avisoJuntar() {
    if (SITE !== 'claude' || !isHome() || juntando()) return;
    await refresh();
    const nu = await nuevoPara('claude'), primera = !nu.t;
    if (!primera && !nu.mem.length) return;
    const firma = primera ? 'primera' : nu.mem.map(m => m.id).join();
    if ((await chrome.storage.local.get('avisoJuntar')).avisoJuntar === firma) return;
    showChip(primera ? 'La memoria de Claude y la de Gemini están separadas.' : `Hay ${nu.mem.length === 1 ? 'un dato nuevo' : nu.mem.length + ' datos nuevos'} sobre ti que Claude no sabe.`,
      primera ? 'Juntarlas' : 'Pasárselos', () => empezarJuntar(primera ? 'c1' : 'c2'), () => chrome.storage.local.set({ avisoJuntar: firma }));
  }

  /* =================== Guardar la memoria marcada con «Recordar:» =================== */
  let capT = 0;
  function scheduleCapture() { clearTimeout(capT); capT = setTimeout(capture, 4000); }
  async function capture() {
    if (!alive() || !D || (!D.cfg.capture && !juntando())) return;
    if (generating()) return scheduleCapture();   // a medias se guardarían datos cortados
    const found = [];
    for (const a of PIEZAS.all('ai').slice(-6)) {
      for (const m of (a.innerText || '').matchAll(/^\s*\**\s*Recordar\s*\**\s*:\s*\**\s*(.+?)\s*\**\s*$/gim)) found.push(m[1]);
    }
    if (!found.length) return;
    try {
      const added = await PUENTE.addMem(found, SITE);
      if (added.length) toast(added.length > 3 ? `${NAME[SITE]} ha guardado ${added.length} datos en la memoria compartida.` : `${NAME[SITE]} ha guardado en la memoria compartida: ` + added.join(' · '), 6000);
    } catch (e) { toast(e.message); }
  }

  /* =================== Marcas en la lista de chats y bloque plegado =================== */
  let badgeT = 0;
  function paintBadges(now) {
    clearTimeout(badgeT);
    badgeT = setTimeout(() => {
      if (!D) return;
      const linked = new Set(Object.values(D.chats).filter(c => c.claude && c.gemini).map(c => c[SITE]));
      const mine = convPath();
      for (const a of document.querySelectorAll('a[href]')) {
        if (host.contains(a)) continue;
        let p; try { p = new URL(a.href, location.href); } catch (e) { continue; }
        if (p.origin !== location.origin) continue;
        const pp = p.pathname.replace(/\/+$/, '');
        const has = a.querySelector(':scope .puente-badge');
        const want = linked.has(pp) && pp !== '';
        if (want && !has) {
          const b = document.createElement('span');
          b.className = 'puente-badge'; b.textContent = 'C+G'; b.title = 'Chat compartido entre Claude y Gemini';
          (a.querySelector('[class*="truncate"], .conversation-title, span') || a).appendChild(b);
        } else if (!want && has) has.remove();
      }
      $('carry').title = mine && linked.has(mine) ? `Seguir este chat compartido en ${NAME[OTHER]}` : `Llevar este chat a ${NAME[OTHER]}`;
    }, now ? 0 : 1200);
  }
  function foldBlocks() {
    for (const n of document.querySelectorAll(SEL.user)) {
      if (host.contains(n) || n.dataset.puente === '1') continue;
      const el = SITE === 'gemini' ? (n.querySelector('.query-text') || n) : n;
      const raw = el.textContent || '';
      if (!raw.includes(PUENTE.MARK)) continue;
      n.dataset.puente = '1';
      const from = NAME[OTHER];
      const count = (raw.match(/(^|\n)\s*(Yo|Claude|Gemini):\s/g) || []).length;
      const rest = PUENTE.stripBlock(el.innerText || raw).rest;
      const box = document.createElement('div');
      box.className = 'puente-ctx';
      box.innerHTML = `↪ Contexto de ${esc(from)}${count ? ` (${count} mensajes)` : ''} y memoria compartida<button type="button">Ver</button>${rest ? `<div class="q">${esc(rest)}</div>` : ''}`;
      el.classList.add('puente-hide');
      el.insertAdjacentElement('beforebegin', box);
      box.querySelector('button').onclick = ev => { ev.stopPropagation(); const h = el.classList.toggle('puente-hide'); ev.target.textContent = h ? 'Ver' : 'Ocultar'; };
    }
  }

  /* =================== Detectar que se ha acabado el uso =================== */
  function parseReset(t) {
    const days = { sun: 0, sunday: 0, domingo: 0, mon: 1, monday: 1, lunes: 1, tue: 2, tues: 2, tuesday: 2, martes: 2, wed: 3, wednesday: 3, miércoles: 3, miercoles: 3, thu: 4, thur: 4, thursday: 4, jueves: 4, fri: 5, friday: 5, viernes: 5, sat: 6, saturday: 6, sábado: 6, sabado: 6 };
    const m = t.match(/(?:resets?|until|hasta(?:\s+el)?|se restablece|se renueva|vuelve)\s*(?:el\s+)?(?:(\p{L}+)\.?\s+)?(?:at\s+|a\s+las\s+|a\s+la\s+)?(\d{1,2})(?:[:.h](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?/iu);
    if (!m) return null;
    let h = +m[2]; const mi = +(m[3] || 0); const ap = m[4]; const day = (m[1] || '').toLowerCase();
    if (ap) { const pm = /p/i.test(ap); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
    if (h > 23 || mi > 59) return null;
    const d = new Date(); d.setSeconds(0, 0); d.setHours(h, mi);
    if (day && day in days) { let add = (days[day] - d.getDay() + 7) % 7; if (add === 0 && d <= new Date()) add = 7; d.setDate(d.getDate() + add); }
    else if (d <= new Date()) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  const IGNORE = ', [contenteditable="true"], textarea, nav, aside, header, a, h1, h2, [role="navigation"], [role="menu"], [role="listbox"], [role="tooltip"], [role="button"], bard-sidenav, side-navigation-v2, conversations-list, mat-sidenav, .puente-ctx';
  const inMessage = el => !!el.closest(msgScope() + IGNORE);
  function blockOf(el) {
    let b = el;
    while (b && b !== document.body && b.parentElement && (b.innerText || '').length < 40) b = b.parentElement;
    return b;
  }
  function testEl(el) {
    if (!el || el === host || host.contains(el) || inMessage(el)) return;
    const b = blockOf(el);
    if (!b || inMessage(b)) return;
    const t = (b.innerText || '').trim();
    if (t.length < 8 || t.length > 600) return;
    if (LIMIT_RE.test(t)) onLimit(t);
  }
  function scan(node) {
    if (!node) return;
    if (node.nodeType === 3) { if (KEY_RE.test(node.data)) testEl(node.parentElement); return; }
    if (node.nodeType !== 1 || node === host) return;
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let n, k = 0;
    while ((n = w.nextNode()) && k++ < 20000) if (KEY_RE.test(n.data)) testEl(n.parentElement);
  }
  let limitAt = 0, countdown = 0;
  function closeBanner() { clearInterval(countdown); $('banner').hidden = true; }
  function countdownBanner(html, goLabel, stayLabel, secs, go, stay) {
    const b = $('banner');
    b.innerHTML = html.replace('{s}', `<b id="bsec">${secs}</b>`) + `<div class="bb"><button class="pri" id="bgo">${esc(goLabel)}</button><button class="sec" id="bno">${esc(stayLabel)}</button></div>`;
    b.hidden = false;
    clearInterval(countdown);
    const doGo = () => { closeBanner(); go(); };
    $('bgo').onclick = doGo;
    $('bno').onclick = () => { closeBanner(); if (stay) stay(); };
    if (secs > 0) {
      let s = secs;
      countdown = setInterval(() => { s--; const el = $('bsec'); if (el) el.textContent = s; if (s <= 0) doGo(); }, 1000);
    }
  }
  async function onLimit(text) {
    if (Date.now() - limitAt < 10 * 60 * 1000) return;
    limitAt = Date.now();
    let resetAt = parseReset(text); const guess = !resetAt;
    if (guess) resetAt = Date.now() + 5 * 3600 * 1000;
    try { await chrome.runtime.sendMessage({ type: 'limit', site: SITE, resetAt, guess }); } catch (e) {}
    await refresh();
    const when = guess ? '' : ' hasta ' + hhmm(resetAt);
    if (!available(OTHER)) {
      const l = D.limits[OTHER];
      const b = $('banner');
      b.innerHTML = `<b>Se ha acabado tu uso de ${NAME[SITE]}${esc(when)}.</b><span>${NAME[OTHER]} también está agotado${l && l.resetAt && !l.guess ? ' hasta ' + esc(hhmm(l.resetAt)) : ''}. Te aviso cuando vuelva uno de los dos.</span><div class="bb"><button class="sec" id="bno">Cerrar</button></div>`;
      b.hidden = false; $('bno').onclick = closeBanner;
      return;
    }
    const auto = D.cfg.mode === 'auto';
    const go = () => switchTo(OTHER, { reason: 'limit', question: composerText(findComposer()) });
    const msg = auto
      ? `<b>Se ha acabado tu uso de ${NAME[SITE]}${esc(when)}.</b><span>Seguimos en ${NAME[OTHER]} con esta conversación en {s} s…</span>`
      : `<b>Se ha acabado tu uso de ${NAME[SITE]}${esc(when)}.</b><span>Puedes seguir esta conversación en ${NAME[OTHER]}.</span>`;
    countdownBanner(msg, `Seguir en ${NAME[OTHER]} ahora`, auto ? 'Quedarme aquí' : 'Cerrar', auto ? Math.max(1, D.cfg.countdown) : 0, go);
  }

  /* =================== Volver a Claude cuando se renueva el uso =================== */
  let backAsked = false;
  async function backLoop() {
    if (!alive() || !D || SITE !== 'gemini' || backAsked) return;
    if (D.cfg.mode !== 'auto' || !D.cfg.back || !D.away || !available('claude')) return;
    if (generating() || composerText(findComposer()) || !$('banner').hidden) return;
    backAsked = true;
    const back = async () => { await chrome.storage.local.remove('away'); switchTo('claude', { reason: convPath() ? 'back' : 'manual' }); };
    countdownBanner(`<b>Claude vuelve a estar disponible.</b><span>Volvemos a Claude${convPath() ? ' con esta conversación' : ''} en {s} s…</span>`,
      'Volver a Claude ahora', 'Quedarme en Gemini', Math.max(3, D.cfg.countdown + 3), back,
      async () => { await chrome.storage.local.remove('away'); });
  }
  let homeChecked = false;
  async function homeRedirect() {
    if (homeChecked || SITE !== 'claude' || !isHome() || !D) return false;
    homeChecked = true;
    if (D.cfg.mode !== 'auto' || available('claude') || !available('gemini')) return false;
    const l = D.limits.claude;
    toast(`Claude está agotado${l && l.resetAt && !l.guess ? ' hasta ' + hhmm(l.resetAt) : ''}: te llevo a Gemini.`, 5000);
    await sleep(1500);
    await saveAway('gemini', null);
    location.assign(HOME.gemini);
    return true;
  }


  /* =================== Revisión propia: ¿sigue encontrando todo? =================== */
  // Comprueba que encuentra las piezas de la página que usa y que sus acciones dan el resultado
  // esperado. Si algo falla, avisa en la barra y manda un informe (sin el texto de tus chats)
  // para arreglarlo. Ver MANTENIMIENTO.md en el repositorio.
  const PIEZA_NOMBRE = {
    composer: 'caja de texto', send: 'botón de enviar', user: 'tus mensajes', ai: 'respuestas',
    fileInput: 'entrada para adjuntar', model: 'menú del modelo', modelo: 'cambiar modelo y esfuerzo', insertar: 'escribir en la caja', enviar: 'enviar en Gemini', adjuntar: 'adjuntar en Claude', fichas: 'quitar archivos «puente» antiguos', juntar: 'juntar las memorias'
  };
  let fotoMenu = '';         // estructura del menú del modelo cuando algo falla
  let salud = null;          // última revisión de este sitio
  let saludBusy = false;
  const estado = name => { const el = PIEZAS.one(name); const v = PIEZAS.via[name]; return { st: el ? (v > 0 ? 'aviso' : 'ok') : 'fallo', como: PIEZAS.strategy(name, v) }; };
  function loggedOut() {
    if (SITE === 'claude') return /^\/(login|signup|logout|magic-link)/.test(path()) || (!findComposer() && !!document.querySelector('input[type="email"]'));
    return !findComposer() && [...document.querySelectorAll('a, button')].some(b => /^(sign in|iniciar sesión|acceder)$/i.test((b.innerText || '').trim()));
  }
  const pageKind = () => convPath() ? 'chat' : isHome() ? 'inicio' : 'otra';

  async function loadSalud() {
    try { const { salud: all = {} } = await chrome.storage.local.get('salud'); salud = all[SITE] || null; } catch (e) {}
  }
  async function storeSalud(patch, kind) {
    if (!alive()) return null;
    const { salud: all = {}, saludOk = {} } = await chrome.storage.local.get(['salud', 'saludOk']);
    const cur = all[SITE] && all[SITE].ver === VER ? all[SITE] : { ver: VER, checks: {} };
    cur.checks = { ...cur.checks, ...patch };
    cur.t = Date.now(); if (kind) cur.kind = kind;
    all[SITE] = cur;
    const ok = saludOk[SITE] || {};
    for (const [k, v] of Object.entries(patch)) if (v.st === 'ok') ok[k] = { ver: VER, t: Date.now() };
    saludOk[SITE] = ok;
    await chrome.storage.local.set({ salud: all, saludOk });
    salud = cur;
    renderBar();
    return cur;
  }
  // Revisión al abrir cada página. Si algo falla se vuelve a mirar 10 s después antes de avisar,
  // por si la página aún estaba cargando.
  async function runHealth(now) {
    if (!alive() || saludBusy || loggedOut()) return;
    const kind = pageKind();
    if (kind === 'otra') return;
    saludBusy = true;
    try {
      const res = { composer: estado('composer') };
      if (kind === 'chat' && !generating()) {
        for (const k of ['user', 'ai']) { const n = PIEZAS.all(k).length; res[k] = { st: n ? (PIEZAS.via[k] > 0 ? 'aviso' : 'ok') : 'fallo', como: PIEZAS.strategy(k, PIEZAS.via[k]) }; }
      }
      if (SITE === 'claude' && findComposer()) {
        // La entrada de archivos está oculta a propósito: basta con que exista
        const n = PIEZAS.all('fileInput').length;
        if (D && (D.cfg.recomendar || D.cfg.selector)) { const m = estado('model'); res.model = m.st === 'fallo' ? { ...m, st: 'aviso' } : m; }
        res.fileInput = { st: n ? (PIEZAS.via.fileInput > 0 ? 'aviso' : 'ok') : 'aviso', como: PIEZAS.strategy('fileInput', PIEZAS.via.fileInput) };
      }
      const bad = Object.values(res).some(v => v.st === 'fallo');
      if (bad && !now) { setTimeout(() => runHealth(true), 10000); return; }
      await storeSalud(res, kind);
      if (bad || Object.values(res).some(v => v.st === 'aviso')) sendReport(false);
    } catch (e) {} finally { saludBusy = false; }
  }
  // Resultado de una acción (escribir, enviar, adjuntar)
  async function funcCheck(name, ok, como) {
    try {
      await storeSalud({ [name]: { st: ok ? 'ok' : 'fallo', como: como || '' } });
      if (!ok) sendReport(false);
    } catch (e) {}
  }
  // ¿Se ha enviado de verdad? (la caja se vacía o aparece tu mensaje)
  async function verifySent(before) {
    for (let i = 0; i < 20; i++) {
      await sleep(400);
      if (PIEZAS.all('user').length > before || !composerText(findComposer())) return true;
    }
    return false;
  }
  // Mientras escribes se mira, sin hacer nada, si se encuentra el botón de enviar
  let sendSeen = '';
  document.addEventListener('input', e => {
    const ed = findComposer();
    if (!ed || !(e.target === ed || ed.contains(e.target))) return;
    clearTimeout(sendSeen.t);
    sendSeen = { t: setTimeout(() => {
      if (!composerText(findComposer())) return;
      const r = estado('send');
      const prev = salud && salud.checks && salud.checks.send;
      if (!prev || prev.st !== r.st || salud.ver !== VER) { storeSalud({ send: r }); if (r.st !== 'ok') sendReport(false); }
    }, 900) };
  }, true);

  // Informe: lo arma la extensión y lo manda la parte de fondo (que tiene la llave de GitHub)
  async function buildReport(tipoForzado) {
    const { salud: all = {}, saludOk = {} } = await chrome.storage.local.get(['salud', 'saludOk']);
    const s = all[SITE]; if (!s) return null;
    const checks = s.checks || {};
    const bad = Object.keys(checks).filter(k => checks[k].st === 'fallo');
    const warn = Object.keys(checks).filter(k => checks[k].st === 'aviso');
    const okHist = saludOk[SITE] || {};
    const regres = bad.some(k => okHist[k] && okHist[k].ver !== VER && Date.now() - okHist[k].t < 48 * 3600 * 1000);
    const tipo = tipoForzado || (bad.length ? (regres ? 'posible regresión' : 'fallo') : warn.length ? 'aviso' : 'todo bien');
    return {
      sig: [SITE, VER, tipo, bad.sort().join(','), warn.sort().join(',')].join('|'),
      site: SITE, ver: VER, tipo, kind: s.kind || pageKind(), path: PIEZAS.pathPattern(path()),
      checks, okHist, nombres: PIEZA_NOMBRE, bad, warn,
      chrome: (navigator.userAgent.match(/Chrome\/[\d.]+/) || [''])[0], vp: innerWidth + 'x' + innerHeight,
      lang: document.documentElement.lang || '', t: Date.now(), snapshot: fotoMenu || PIEZAS.snapshot()
    };
  }
  async function sendReport(manual) {
    if (!alive()) return null;
    try {
      const payload = await buildReport(manual ? 'manual' : null);
      if (!payload || (!manual && !payload.bad.length && !payload.warn.length)) return null;
      const r = await chrome.runtime.sendMessage({ type: 'report', payload, force: !!manual });
      if (!manual && r && !r.skipped && payload.bad.length) {
        const que = payload.bad.map(k => PIEZA_NOMBRE[k] || k).join(', ');
        toast(r.posted
          ? `Algo ha cambiado en ${NAME[SITE]} (${que}). Ya he enviado el aviso para arreglarlo.`
          : `Algo ha cambiado en ${NAME[SITE]} (${que}). En ☰ → Ajustes → Estado puedes copiar el diagnóstico.`, 9000);
      }
      return r;
    } catch (e) { return null; }
  }

  /* =================== Barra superior =================== */
  function renderBar() {
    if (!D) return;
    const min = !!D.cfg.barMin;
    $('bar').hidden = min; $('mini').hidden = !min;
    for (const b of root.querySelectorAll('.s')) {
      const s = b.dataset.site;
      b.classList.toggle('on', s === SITE);
      const l = D.limits[s];
      const off = !available(s);
      b.classList.toggle('off', off);
      $('l' + s).textContent = off ? (l.resetAt && !l.guess ? ' · ' + hhmm(l.resetAt) : ' · agotado') : '';
      b.title = s === SITE ? `Estás en ${NAME[s]}` : (off ? `${NAME[s]} está agotado` : `Ir a ${NAME[s]}`);
    }
    $('mode').textContent = D.cfg.mode === 'auto' ? 'Auto' : 'Manual';
    $('mode').classList.toggle('auto', D.cfg.mode === 'auto');
    $('mode').title = D.cfg.mode === 'auto' ? 'Automático: si se acaba el uso, pasa sola a la otra IA. Pulsa para cambiar a manual.' : 'Manual: tú decides cuándo cambiar. Pulsa para cambiar a automático.';
    $('carry').hidden = !convPath();
    const upd = D.update && PUENTE.cmpVer(D.update.version, VER) > 0;
    $('dot').hidden = !upd;
    const hc = salud && salud.ver === VER ? Object.values(salud.checks || {}) : [];
    const hbad = hc.some(v => v.st === 'fallo');
    $('wdot').hidden = !hbad;
    $('menu').title = hbad ? 'Algo no funciona bien: mira ☰ → Ajustes → Estado' : 'Memoria, chats, proyectos y ajustes';
    if (D.cfg.barPos && !min) {
      const bar = $('bar');
      bar.classList.add('moved');
      bar.style.left = Math.min(Math.max(4, D.cfg.barPos.x), innerWidth - 120) + 'px';
      bar.style.top = Math.min(Math.max(4, D.cfg.barPos.y), innerHeight - 40) + 'px';
    }
  }
  for (const b of root.querySelectorAll('.s')) b.onclick = () => {
    const s = b.dataset.site;
    if (s === SITE) return;
    if (!available(s)) {
      const l = D.limits[s];
      toast(`${NAME[s]} está agotado${l && l.resetAt && !l.guess ? ' hasta ' + hhmm(l.resetAt) : ''}. Si ya ha vuelto, pulsa otra vez.`);
      D.limits[s] = null;
      chrome.storage.local.get('limits').then(({ limits = {} }) => { delete limits[s]; chrome.storage.local.set({ limits }); });
      return;
    }
    if (s === 'claude') chrome.storage.local.remove('away');
    switchTo(s, { reason: 'manual' });
  };
  $('carry').onclick = () => { if (OTHER === 'claude') chrome.storage.local.remove('away'); switchTo(OTHER, { reason: 'carry' }); };
  $('mode').onclick = async () => { await PUENTE.setCfg({ mode: D.cfg.mode === 'auto' ? 'manual' : 'auto' }); await refresh(); toast(D.cfg.mode === 'auto' ? 'Modo automático: si se acaba el uso, paso sola a la otra IA.' : 'Modo manual: cambias tú cuando quieras.'); };
  $('min').onclick = () => PUENTE.setCfg({ barMin: true });
  $('mini').onclick = () => PUENTE.setCfg({ barMin: false });
  $('menu').onclick = () => togglePanel();
  (() => {
    let drag = null;
    $('grip').addEventListener('pointerdown', e => {
      const r = $('bar').getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      $('grip').setPointerCapture(e.pointerId);
    });
    $('grip').addEventListener('pointermove', e => {
      if (!drag) return;
      const bar = $('bar'); bar.classList.add('moved');
      bar.style.left = Math.min(Math.max(4, e.clientX - drag.dx), innerWidth - 120) + 'px';
      bar.style.top = Math.min(Math.max(4, e.clientY - drag.dy), innerHeight - 40) + 'px';
    });
    $('grip').addEventListener('pointerup', () => {
      if (!drag) return; drag = null;
      const r = $('bar').getBoundingClientRect();
      PUENTE.setCfg({ barPos: { x: Math.round(r.left), y: Math.round(r.top) } });
    });
    $('grip').addEventListener('dblclick', () => { $('bar').classList.remove('moved'); $('bar').style.left = ''; $('bar').style.top = ''; PUENTE.setCfg({ barPos: null }); });
  })();

  /* =================== Panel =================== */
  let tab = 'mem', memFilter = 'all', editing = null;
  function togglePanel(force) {
    const p = $('panel');
    p.hidden = force === undefined ? !p.hidden : !force;
    if (!p.hidden) renderPanel();
  }
  $('close').onclick = () => togglePanel(false);
  $('tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; for (const x of root.querySelectorAll('.tb')) x.classList.toggle('on', x === b); renderPanel(); };
  const whoTag = by => `<span class="who" style="background:${COLOR[by] || COLOR.tu}">${esc(NAME[by] || 'Tú')}</span>`;
  async function renderPanel() {
    if (!alive()) return;
    await refresh();
    const body = $('pbody');
    const upd = D.update && PUENTE.cmpVer(D.update.version, VER) > 0
      ? `<div class="upd"><b>Hay una versión nueva (${esc(D.update.version)}).</b> Cierra la app y vuelve a abrirla para instalarla.${D.update.notas ? '<br>' + esc(D.update.notas) : ''}</div>` : '';
    if (tab === 'mem') {
      const jt = (await sabeDe()).t;
      const list = D.mem.slice().reverse().filter(m => memFilter === 'all' || (m.by || 'tu') === memFilter);
      const n = k => D.mem.filter(m => (m.by || 'tu') === k).length;
      body.innerHTML = upd + `
        <div class="filters">
          <button class="f ${memFilter === 'all' ? 'on' : ''}" data-f="all">Todo (${D.mem.length})</button>
          <button class="f ${memFilter === 'claude' ? 'on' : ''}" data-f="claude">Claude (${n('claude')})</button>
          <button class="f ${memFilter === 'gemini' ? 'on' : ''}" data-f="gemini">Gemini (${n('gemini')})</button>
          <button class="f ${memFilter === 'tu' ? 'on' : ''}" data-f="tu">Tú (${n('tu')})</button>
        </div>
        <div class="list">${list.length ? list.map(m => editing === m.id
          ? `<div class="mi">${whoTag(m.by || 'tu')}<input id="edinp" value="${esc(m.text)}"><button class="ic" data-save="${esc(m.id)}" title="Guardar">✓</button></div>`
          : `<div class="mi">${whoTag(m.by || 'tu')}<span class="txt">${esc(m.text)}</span><button class="ic" data-edit="${esc(m.id)}" title="Editar" aria-label="Editar">✎</button><button class="ic" data-del="${esc(m.id)}" title="Borrar" aria-label="Borrar">×</button></div>`).join('')
          : '<div class="empty">Todavía no hay nada. Las IAs guardan aquí lo que aprenden de ti, y tú puedes añadir cosas abajo o seleccionando texto en la página.</div>'}</div>
        <div class="row"><input id="newmem" placeholder="Añadir un dato sobre ti" aria-label="Nuevo dato"><button class="sec" id="addmem">Añadir</button></div>
        <button class="pri full" id="juntar">Juntar la memoria de Claude y Gemini</button>
        <p class="note" style="margin-top:4px">${jt.claude && jt.gemini ? 'Última vez: ' + esc(new Date(Math.min(jt.claude, jt.gemini)).toLocaleString('es-ES')) + '. ' : ''}Le pregunta a cada una qué sabe de ti, lo guarda aquí y se lo pasa a la otra. En Claude pulsas tú Enter; lo demás va solo.</p>
        <button class="sec full" id="askmem">Pedir a ${NAME[SITE]} que guarde lo que ha aprendido en este chat</button>
        <p class="note">Gemini recibe esta memoria al empezar cada chat. Claude la guarda en su propia memoria: cuando haya datos nuevos, la app te avisa para pasárselos.</p>`;
      body.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { memFilter = b.dataset.f; renderPanel(); });
      body.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await PUENTE.delMem(b.dataset.del); renderPanel(); });
      body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { editing = b.dataset.edit; renderPanel().then(() => { const i = $('pbody').querySelector('#edinp'); if (i) { i.focus(); i.select(); } }); });
      const saveEdit = async () => { const i = body.querySelector('#edinp'); if (i && editing) await PUENTE.editMem(editing, i.value); editing = null; renderPanel(); };
      body.querySelectorAll('[data-save]').forEach(b => b.onclick = saveEdit);
      const ei = body.querySelector('#edinp'); if (ei) ei.onkeydown = e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') { editing = null; renderPanel(); } };
      const add = async () => { const i = body.querySelector('#newmem'); const v = i.value.trim(); if (!v) return; try { await PUENTE.addMem([v], 'tu'); renderPanel(); } catch (e) { toast(e.message); } };
      body.querySelector('#addmem').onclick = add;
      body.querySelector('#newmem').onkeydown = e => { if (e.key === 'Enter') add(); };
      body.querySelector('#juntar').onclick = () => empezarJuntar('c1');
      body.querySelector('#askmem').onclick = async () => {
        const ed = findComposer(); if (!ed) { toast('No encuentro la caja de escribir'); return; }
        togglePanel(false);
        const ok = await insertText(ed, 'Antes de seguir: haz una lista de los datos duraderos sobre mí que hayas aprendido en esta conversación (mi nombre, a qué me dedico, mis gustos, mis proyectos, cómo quiero que me respondas…). Pon cada dato en una línea que empiece por «Recordar:». Si no hay ninguno nuevo, dilo.');
        if (ok) toast(SITE === 'claude' ? 'Pulsa Enter: lo que marque con «Recordar:» se guardará solo' : 'Pulsa Enter: lo que marque con «Recordar:» se guardará solo');
      };
    } else if (tab === 'chats') {
      const list = Object.values(D.chats).sort((a, b) => b.t - a.t);
      body.innerHTML = upd + (list.length ? '<div class="list">' + list.map(c => `
        <div class="card"><b>${esc(c.title)}</b>
          <div class="tags">${c.claude ? '<span class="tag" style="color:var(--c)">Claude</span>' : ''}${c.gemini ? '<span class="tag" style="color:var(--g)">Gemini</span>' : ''}${c.claude && c.gemini ? '<span class="puente-badge" style="display:inline-flex;margin:0;padding:0 5px;border-radius:999px;font:700 9.5px/16px system-ui;color:#fff;background:linear-gradient(90deg,var(--c),var(--g))">C+G</span>' : '<span class="tag">pendiente de enlazar</span>'}</div>
          <div class="btns">${c.claude ? `<button class="sec" data-open="claude" data-id="${esc(c.id)}">Abrir en Claude</button>` : ''}${c.gemini ? `<button class="sec" data-open="gemini" data-id="${esc(c.id)}">Abrir en Gemini</button>` : ''}<button class="sec" data-unlink="${esc(c.id)}" title="Deja de estar compartido; los chats siguen en cada IA">Dejar de compartir</button></div>
        </div>`).join('') + '</div>'
        : '<div class="empty">Todavía no hay chats compartidos. Se crean solos cuando una conversación pasa de una IA a la otra, o cuando pulsas ⇄ en la barra.</div>') +
        '<p class="note">Un chat compartido existe en las dos IAs, cada uno en su lista, con la marca C+G. Al cambiar, la otra recibe lo que se habló mientras tanto.</p>';
      body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => {
        const c = D.chats[b.dataset.id]; const s = b.dataset.open;
        if (s === 'claude') chrome.storage.local.remove('away');
        if (s === SITE) location.assign(ORIGIN[s] + c[s]);
        else switchToChat(c, s);
      });
      body.querySelectorAll('[data-unlink]').forEach(b => b.onclick = async () => { await PUENTE.delChat(b.dataset.unlink); await refresh(); paintBadges(true); renderPanel(); });
    } else if (tab === 'proj') {
      const here = projectPath();
      const linkedHere = here ? projectFor(SITE, here) : null;
      const free = D.projects.filter(p => !p[SITE]);
      body.innerHTML = upd + (here
        ? (linkedHere
          ? `<div class="card"><b>Estás en el proyecto «${esc(linkedHere.name)}».</b><span class="note" style="margin:0">${linkedHere[OTHER] ? `Enlazado con ${NAME[OTHER]}.` : `Falta enlazarlo en ${NAME[OTHER]}: abre allí el proyecto equivalente y pulsa «Enlazar».`}</span></div>`
          : `<div class="card"><b>Enlazar este proyecto de ${NAME[SITE]}</b>
              <select id="plink"><option value="new">Como proyecto compartido nuevo</option>${free.map(p => `<option value="${esc(p.id)}">Con «${esc(p.name)}» (ya enlazado en ${NAME[OTHER]})</option>`).join('')}</select>
              <button class="pri" id="plinkgo">Enlazar</button></div>`)
        : `<div class="empty">Para enlazar un proyecto, abre un proyecto de ${NAME[SITE]} (${SITE === 'claude' ? 'Proyectos' : 'Notebooks'}) y vuelve aquí.</div>`) +
        '<div class="sh">Proyectos compartidos</div>' +
        (D.projects.length ? '<div class="list">' + D.projects.map(p => `
          <div class="card"><b>${esc(p.name)}</b>
            <div class="tags"><span class="tag" style="color:var(--c)">Claude ${p.claude ? '✓' : '–'}</span><span class="tag" style="color:var(--g)">Gemini ${p.gemini ? '✓' : '–'}</span></div>
            <textarea class="ta" style="min-height:70px" data-pinstr="${esc(p.id)}" placeholder="Instrucciones del proyecto para las dos IAs">${esc(p.instr || '')}</textarea>
            <div class="btns">${p.claude ? `<button class="sec" data-popen="claude" data-id="${esc(p.id)}">Abrir en Claude</button>` : ''}${p.gemini ? `<button class="sec" data-popen="gemini" data-id="${esc(p.id)}">Abrir en Gemini</button>` : ''}<button class="sec" data-pdel="${esc(p.id)}">Quitar enlace</button></div>
          </div>`).join('') + '</div>'
          : '<div class="empty">Ninguno todavía.</div>') +
        `<p class="note">Los chats de un proyecto enlazado se pasan al proyecto equivalente de la otra IA, con sus instrucciones. Para que valgan en todos los chats del proyecto de Claude, pégalas también en sus instrucciones. Crear el proyecto en Claude lo haces tú (sus condiciones no dejan que lo haga un programa).</p>`;
      const go = body.querySelector('#plinkgo');
      if (go) go.onclick = async () => {
        const v = body.querySelector('#plink').value;
        const p = v === 'new' ? { id: PUENTE.newId(), name: projectName(), instr: '', claude: null, gemini: null } : D.projects.find(x => x.id === v);
        p[SITE] = here; if (v === 'new') p.name = projectName();
        await PUENTE.putProject(p); toast('Proyecto enlazado'); renderPanel();
      };
      body.querySelectorAll('[data-pinstr]').forEach(t => t.onchange = async () => { const p = D.projects.find(x => x.id === t.dataset.pinstr); if (p) { p.instr = t.value; await PUENTE.putProject(p); toast('Instrucciones del proyecto guardadas'); } });
      body.querySelectorAll('[data-popen]').forEach(b => b.onclick = () => { const p = D.projects.find(x => x.id === b.dataset.id); if (b.dataset.popen === 'claude') chrome.storage.local.remove('away'); location.assign(ORIGIN[b.dataset.popen] + p[b.dataset.popen]); });
      body.querySelectorAll('[data-pdel]').forEach(b => b.onclick = async () => { await PUENTE.delProject(b.dataset.pdel); renderPanel(); });
    } else if (tab === 'instr') {
      body.innerHTML = upd + `<div class="sh">Instrucciones para las dos IAs</div>
        <textarea class="ta" id="instr" placeholder="Por ejemplo: Háblame de tú, con respuestas cortas y directas.">${esc(D.instr)}</textarea>
        <div class="row"><button class="pri" id="instrsave">Guardar</button><button class="sec" id="instrcopy">Copiar</button></div>
        <p class="note">Gemini las recibe al empezar cada chat y Claude las guarda en su memoria al pulsar «Juntar la memoria». Si además las quieres en sus propios ajustes, cópialas y pégalas en Claude (Ajustes → General → preferencias personales) y en Gemini (Instrucciones para Gemini).</p>`;
      body.querySelector('#instrsave').onclick = async () => { await PUENTE.save({ instr: body.querySelector('#instr').value }); toast('Instrucciones guardadas'); };
      body.querySelector('#instrcopy').onclick = async () => { try { await navigator.clipboard.writeText(body.querySelector('#instr').value); toast('Copiadas'); } catch (e) { toast('No se han podido copiar'); } };
    } else {
      const c = D.cfg;
      await loadSalud();
      const { gh = {} } = await chrome.storage.local.get('gh');
      const icon = { ok: '✓', aviso: '~', fallo: '✗' };
      const hrows = salud && salud.ver === VER && Object.keys(salud.checks || {}).length
        ? Object.entries(salud.checks).map(([k, v]) => `<div class="hl"><b style="color:${v.st === 'ok' ? '#1f8a4c' : v.st === 'aviso' ? '#b7791f' : '#d23f31'}">${icon[v.st] || '?'}</b><span>${esc(PIEZA_NOMBRE[k] || k)}${v.st === 'aviso' ? '<small>Funciona con el plan B: ' + esc(v.como) + '</small>' : v.st === 'fallo' ? '<small>No funciona. ' + (gh.token && gh.status === 'ok' ? 'Ya se ha avisado para arreglarlo.' : 'Copia el diagnóstico o activa los avisos automáticos.') + '</small>' : ''}</span></div>`).join('')
        : '<p class="empty">Aún no se ha revisado esta página.</p>';
      const ghState = !gh.token ? 'Desactivados: falta la llave de GitHub.'
        : gh.status === 'ok' ? 'Activados.' + (gh.lastUrl ? ' Último aviso enviado: ' + esc(new Date(gh.lastAt).toLocaleString('es-ES')) + '.' : '')
        : gh.status === 'error' ? 'La llave no funciona (' + esc(gh.msg || gh.code) + '). Crea una nueva y pégala aquí.' : 'Sin probar.';
      body.innerHTML = upd + `<div class="sh">Estado en ${NAME[SITE]}<span style="font-weight:400">${salud && salud.t ? esc(new Date(salud.t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })) : ''}</span></div>
        <div>${hrows}</div>
        <div class="btns" style="margin-top:8px"><button class="sec" id="hrun">Revisar ahora</button><button class="sec" id="hsend">Enviar informe</button><button class="sec" id="hcopy">Copiar diagnóstico</button></div>
        <div class="sh">Avisos automáticos a GitHub</div>
        <div class="note" style="margin-top:0">${ghState}</div>
        <div class="row"><input id="ghrepo" value="${esc(gh.repo || PUENTE.INFORMES)}" placeholder="usuario/repositorio" spellcheck="false"></div>
        <div class="row"><input id="ghtok" type="password" placeholder="${gh.token ? 'Llave guardada (pega otra para cambiarla)' : 'Pega aquí la llave (github_pat_…)'}" autocomplete="off" spellcheck="false"></div>
        <div class="row"><button class="pri" id="ghsave">Guardar y probar</button>${gh.token ? '<button class="sec" id="ghdel">Quitar llave</button>' : ''}</div>
        <p class="note">La llave solo sirve para crear avisos en ese repositorio privado. Los avisos llevan la estructura de la página (botones, etiquetas), nunca el texto de tus chats.</p>
        <div class="sh">Modelo y esfuerzo en Claude</div>
        <label class="tg"><input type="checkbox" id="recomendar" ${c.recomendar ? 'checked' : ''}><span><b>Recomendarme</b> modelo y esfuerzo mientras escribo. No cambia nada si no lo pulso.</span></label>
        <label class="tg"><input type="checkbox" id="selector" ${c.selector ? 'checked' : ''}><span><b>Selector rápido:</b> al pulsar el nombre del modelo, ver todos los modelos y esfuerzos y marcar el que quieras.</span></label>
        <div class="sh">Cuando se acaba el uso</div>
        <label class="tg"><input type="radio" name="mode" value="auto" ${c.mode === 'auto' ? 'checked' : ''}><span><b>Automático.</b> Pasa sola a la otra IA con la conversación, tras una cuenta atrás de <input id="cd" type="number" min="1" max="60" value="${esc(c.countdown)}" style="width:52px;border:1px solid var(--line);border-radius:6px;padding:1px 4px;background:var(--bg);color:var(--ink)"> s.</span></label>
        <label class="tg"><input type="radio" name="mode" value="manual" ${c.mode === 'manual' ? 'checked' : ''}><span><b>Manual.</b> Te avisa y cambias tú.</span></label>
        <label class="tg"><input type="checkbox" id="back" ${c.back ? 'checked' : ''}><span>Volver sola a Claude cuando se renueve su uso (en automático)</span></label>
        <div class="sh">Memoria</div>
        <label class="tg"><input type="checkbox" id="ctx" ${c.ctx ? 'checked' : ''}><span>Pasar la memoria y las instrucciones a Gemini al empezar cada chat nuevo</span></label>
        <label class="tg"><input type="checkbox" id="capture" ${c.capture ? 'checked' : ''}><span>Guardar sola lo que cada IA marque con «Recordar:»</span></label>
        <div class="sh">Tus datos</div>
        <div class="btns"><button class="sec" id="exp">Exportar copia</button><button class="sec" id="imp">Importar copia</button><button class="sec" id="wipe">Borrar la memoria</button></div>
        <div class="sh">Versión</div>
        <div class="note" style="margin-top:0">Versión ${esc(VER)}. ${D.update && D.update.checked ? 'Última comprobación: ' + esc(new Date(D.update.checked).toLocaleString('es-ES')) + '.' : ''}</div>
        <button class="sec full" id="chk">Buscar actualizaciones</button>`;
      body.querySelector('#hrun').onclick = async () => { toast('Revisando…'); await runHealth(true); renderPanel(); toast('Revisión hecha'); };
      body.querySelector('#hsend').onclick = async () => {
        await runHealth(true);
        const r = await sendReport(true);
        toast(r && r.posted ? 'Informe enviado' : r && r.error ? 'No se ha podido enviar: ' + r.error : 'Guardado. Activa los avisos automáticos o copia el diagnóstico.', 6000);
        renderPanel();
      };
      body.querySelector('#hcopy').onclick = async () => {
        await runHealth(true);
        const p = await buildReport('manual');
        const r = p && await chrome.runtime.sendMessage({ type: 'formatReport', payload: p });
        try { await navigator.clipboard.writeText(r.title + '\n\n' + r.body); toast('Diagnóstico copiado: pégalo en el chat con Claude.', 6000); }
        catch (e) { toast('No se ha podido copiar'); }
      };
      body.querySelector('#ghsave').onclick = async () => {
        const repo = body.querySelector('#ghrepo').value.trim();
        const token = body.querySelector('#ghtok').value.trim();
        toast('Probando la llave…');
        const r = await chrome.runtime.sendMessage({ type: 'ghSave', repo, token });
        toast(r && r.ok ? (r.private ? 'Llave guardada y funcionando.' : 'Funciona, pero ese repositorio es público: los avisos se verían. Mejor usa uno privado.') : 'No funciona: ' + (r && (r.msg || r.error) || 'la parte interna de la extensión no respondió; reinicia la app'), 8000);
        renderPanel();
      };
      const del = body.querySelector('#ghdel');
      if (del) del.onclick = async () => { await chrome.runtime.sendMessage({ type: 'ghSave', repo: body.querySelector('#ghrepo').value.trim(), token: '', remove: true }); toast('Llave quitada'); renderPanel(); };
      body.querySelectorAll('input[name=mode]').forEach(r => r.onchange = () => PUENTE.setCfg({ mode: r.value }));
      body.querySelector('#cd').onchange = e => PUENTE.setCfg({ countdown: Math.min(60, Math.max(1, parseInt(e.target.value, 10) || 5)) });
      ['back', 'ctx', 'capture', 'recomendar', 'selector'].forEach(id => body.querySelector('#' + id).onchange = e => PUENTE.setCfg({ [id]: e.target.checked }));
      body.querySelector('#exp').onclick = async () => {
        const d = await chrome.storage.local.get(['mem', 'instr', 'chats', 'projects', 'cfg']);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'claude-gemini', v: VER, ...d }, null, 1)], { type: 'application/json' }));
        a.download = 'claude-gemini-copia.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      };
      body.querySelector('#imp').onclick = () => $('impfile').click();
      body.querySelector('#wipe').onclick = async () => { if (confirm('¿Borrar toda la memoria compartida? No se puede deshacer.')) { await PUENTE.clearMem(); toast('Memoria borrada'); renderPanel(); } };
      body.querySelector('#chk').onclick = async () => {
        toast('Buscando…');
        try {
          const r = await chrome.runtime.sendMessage({ type: 'checkUpdate' });
          if (!r || !r.update) toast('No he podido comprobarlo ahora.');
          else if (PUENTE.cmpVer(r.update.version, VER) > 0) toast(`Hay una versión nueva (${r.update.version}). Cierra la app y vuelve a abrirla.`, 7000);
          else toast('Tienes la última versión.');
        } catch (e) { toast('No he podido comprobarlo ahora.'); }
        renderPanel();
      };
    }
  }
  $('impfile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'claude-gemini') throw new Error('x');
      const cur = await PUENTE.get();
      const have = new Set(cur.mem.map(m => PUENTE.norm(m.text)));
      const mem = cur.mem.concat((d.mem || []).filter(m => m && m.text && !have.has(PUENTE.norm(m.text))));
      await PUENTE.save({ mem, instr: d.instr || cur.instr, chats: { ...(d.chats || {}), ...cur.chats }, projects: cur.projects.concat((d.projects || []).filter(p => !cur.projects.some(x => x.id === p.id))) });
      toast('Copia importada'); renderPanel();
    } catch (err) { toast('Ese archivo no es una copia de esta app'); }
  };
  async function switchToChat(c, s) {
    // Abrir un chat compartido en la otra IA llevando lo último que se habló aquí
    if (convPath() && c[SITE] === convPath()) { switchTo(s, { reason: 'manual' }); return; }
    location.assign(ORIGIN[s] + c[s]);
  }

  /* =================== Guardar texto seleccionado =================== */
  let pillText = '';
  document.addEventListener('mouseup', e => {
    setTimeout(() => {
      if (e.composedPath().includes(host)) return;
      const s = getSelection(); const t = s && s.rangeCount ? s.toString().trim() : '';
      const a = s && s.anchorNode ? (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement) : null;
      if (!t || t.length < 3 || t.length > 2000 || (a && a.closest('[contenteditable="true"], textarea, input'))) { $('pill').hidden = true; return; }
      const r = s.getRangeAt(0).getBoundingClientRect();
      const p = $('pill');
      p.style.left = Math.min(innerWidth - 190, Math.max(8, r.left + r.width / 2 - 80)) + 'px';
      p.style.top = (r.top > 52 ? r.top - 44 : r.bottom + 8) + 'px';
      p.hidden = false; pillText = t;
    }, 10);
  });
  document.addEventListener('mousedown', e => { if (!e.composedPath().includes($('pill'))) $('pill').hidden = true; }, true);
  $('pill').onclick = async () => {
    $('pill').hidden = true;
    const lines = pillText.split(/\n+/).map(l => PUENTE.clean(l)).filter(l => l.length > 1).slice(0, 20);
    try {
      const added = await PUENTE.addMem(lines.length > 1 ? lines : [pillText], 'tu');
      toast(added.length ? `Guardado en la memoria compartida (${added.length})` : 'Eso ya estaba en la memoria');
      getSelection().removeAllRanges();
    } catch (e) { toast(e.message); }
  };

  /* =================== Arranque y cambios de página =================== */
  try {
    chrome.runtime.onMessage.addListener(m => { if (m && m.type === 'togglePanel') togglePanel(); });
    chrome.storage.onChanged.addListener(async (ch, area) => {
      if (area !== 'local') return;
      await refresh();
      if (ch.chats) paintBadges();
      if (!$('panel').hidden && !(ch.chats && Object.keys(ch).length === 1 && tab !== 'chats')) {
        const a = root.activeElement;
        if (!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'))) renderPanel();
      }
    });
  } catch (e) {}

  let lastHref = '';
  async function onNav() {
    lastHref = location.href;
    cerrarSel();
    if (SITE === 'claude') await menuCargar();
    if (prepend && prepend.chatId === null && !isHome()) { prepend = null; hideChip(); }
    await checkAwaitLink();
    if (await homeRedirect()) return;
    const got = await processPending();
    if (!got && !await pasoJuntar()) { maybeContext(); avisoJuntar(); }
    if (SITE === 'claude' && !isHome() && chipCerrar) hideChip();
    limpiarFichas();
    scheduleCapture(); scheduleLog(); paintBadges(); renderBar();
    clearTimeout(healthT); healthT = setTimeout(() => runHealth(false), 8000);
  }
  let healthT = 0;
  async function versionNotes() {
    const c = D.cfg;
    if (c.lastVer && PUENTE.cmpVer(VER, c.lastVer) > 0) toast(`App actualizada a la versión ${VER}.`, 6000);
    if (c.lastVer !== VER) await PUENTE.setCfg({ lastVer: VER });
    if (D.update && PUENTE.cmpVer(D.update.version, VER) > 0 && c.updToast !== D.update.version) {
      setTimeout(() => toast(`Hay una versión nueva (${D.update.version}). Cierra la app y vuelve a abrirla para instalarla.`, 8000), 6500);
      await PUENTE.setCfg({ updToast: D.update.version });
    }
  }
  const mo = new MutationObserver(muts => {
    for (const m of muts) {
      if (m.type === 'characterData') scan(m.target);
      else for (const n of m.addedNodes) scan(n);
    }
    scheduleCapture(); scheduleLog(); paintBadges(); foldBlocks(); limpiarFichas();
  });
  // Si la parte de fondo sigue en una versión vieja tras actualizar, se recarga la extensión.
  async function checkFondo() {
    let r = null;
    try { r = await chrome.runtime.sendMessage({ type: 'codigo' }); } catch (e) {}
    if (r && r.codigo === VER) return;
    if (!chrome.runtime || !chrome.runtime.id) return;
    const f = document.createElement('iframe');
    f.style.display = 'none';
    f.src = chrome.runtime.getURL('recargar.html');
    document.documentElement.appendChild(f);
    setTimeout(() => f.remove(), 15000);
  }
  // Al recargarse la extensión, lo que hay en esta página queda suelto: se refresca la página,
  // pero nunca mientras haya algo escrito sin enviar o una respuesta a medias.
  const SONDA = chrome.runtime.getURL('recargar.html');
  let sueltoDesde = 0, lista = 0, sondeo = false;
  const suelto = setInterval(async () => {
    let vivo = false;
    try { vivo = !!(chrome.runtime && chrome.runtime.id); } catch (e) {}
    if (vivo || sondeo) return;
    if (!sueltoDesde) sueltoDesde = Date.now();
    // Hay que esperar a que la extensión vuelva: si se refresca antes, la página sale sin la barra
    if (!lista) {
      sondeo = true;
      try { if ((await fetch(SONDA, { cache: 'no-store' })).ok) lista = Date.now(); } catch (e) {}
      sondeo = false;
      if (!lista && Date.now() - sueltoDesde > 15000) lista = Date.now();
    }
    if (!lista || Date.now() - lista < 1500) return;
    if (composerText(PIEZAS.one('composer')) || PIEZAS.one('stop')) return;
    clearInterval(suelto);
    location.reload();
  }, 500);
  (async () => {
    checkFondo();
    await loadSalud();
    await refresh();
    await waitComposer(20000);
    renderBar();
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    scan(document.body);
    foldBlocks();
    await versionNotes();
    onNav();
    setInterval(() => { if (location.href !== lastHref) onNav(); }, 700);
    setInterval(() => { backLoop(); if (D) renderBar(); }, 15000);
    setTimeout(backLoop, 4000);
    addEventListener('resize', renderBar);
  })();
})();
