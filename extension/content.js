// Se ejecuta dentro de claude.ai y gemini.google.com (las páginas reales).
// Añade: barra para cambiar de IA, chats y proyectos compartidos, lo que sabe cada IA de ti compartido
// solo (sincro.js), selector rápido de modelo y esfuerzo (modelos.js), el panel de en qué destaca cada
// IA (ias.js), el panel que explica la app (info.js) y el paso de una IA a la otra cuando se acaba el uso. Los «puente» antiguos los quita limpieza.js.
// En Claude nunca envía mensajes por su cuenta (sus condiciones no lo permiten): lo que añade va detrás
// del mensaje que envías tú con tu Enter, sin retenerlo.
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
  let ultimoGesto = Date.now();   // la última vez que has tocado algo
  for (const t of ['keydown', 'pointerdown', 'pointermove', 'wheel']) addEventListener(t, e => { if (e.isTrusted) ultimoGesto = Date.now(); }, { capture: true, passive: true });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const alive = () => { try { return !!chrome.runtime?.id; } catch (e) { return false; } };
  // «hoy a las 10:55», «ayer a las 10:55», «el lunes a las 10:55»
  const cuando = t => { const d = x => new Date(x).setHours(0, 0, 0, 0), n = Math.round((d(Date.now()) - d(t)) / 864e5), h = new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); return (n === 0 ? 'hoy' : n === 1 ? 'ayer' : n < 7 ? 'el ' + new Date(t).toLocaleDateString('es-ES', { weekday: 'long' }) : 'el ' + new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })) + ' a las ' + h; };
  const hhmm = t => new Date(t).toLocaleString('es-ES', { weekday: (t - Date.now() > 20 * 3600 * 1000) ? 'long' : undefined, hour: '2-digit', minute: '2-digit' });

  // Lo que ha ido pasando en esta página, para la revisión propia
  const VISTO = { lista: '', notas: 0, notasOk: 0, sinNota: '', error: '' };
  const apuntarError = (donde, e) => { const t = donde + ': ' + String(e && e.message || e).slice(0, 120); if (!VISTO.error.includes(t)) VISTO.error = (VISTO.error ? VISTO.error + ' | ' : '') + t; VISTO.error = VISTO.error.slice(0, 600); };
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
    @media (max-width:450px){.bar .grip,.bar #min{display:none}}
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
    .panel{position:fixed;top:0;right:0;width:min(390px,100%);height:100vh;background:var(--bg);border-left:1px solid var(--line);box-shadow:-10px 0 40px #00000030;display:flex;flex-direction:column}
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
    .sel{position:fixed;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 14px 44px #00000040;padding:10px;max-width:calc(100vw - 16px);overflow:auto}
    .sel{width:min(400px,calc(100vw - 16px));padding:12px}
    .sel .st{font-size:12px;font-weight:600;color:var(--mut);margin:0 2px 6px}
    .sel .fi{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.sel .fi:last-child{margin-bottom:0}
    .sel .c{border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:9px;height:34px;font-size:13px;padding:0 12px;cursor:pointer}
    .sel .c:hover{background:var(--soft);border-color:var(--mut)}
    .sel .c.on,.sel .c.on:hover{background:var(--ink);color:var(--bg);border-color:var(--ink);font-weight:600}
    .sel .c.va{animation:late .7s ease-in-out infinite alternate}
    @keyframes late{to{opacity:.45}}
    @media (prefers-reduced-motion:reduce){.sel .c.va{animation:none;opacity:.6}}
    .sel .av{margin:-5px 2px 12px;font-size:12px;line-height:1.4;color:var(--mut)}
    .sel .lk{border:0;border-top:1px solid var(--line);background:none;width:100%;text-align:left;margin-top:12px;padding:10px 2px 0;font-size:13px;text-decoration:underline;text-decoration-color:var(--mut);text-underline-offset:3px}
    .sel .lk:hover{text-decoration-color:var(--ink)}
    .toast{position:fixed;bottom:22px;left:50%;transform:translate(-50%,8px);background:#1c1c1f;color:#fff;border-radius:12px;padding:9px 16px;font-size:13.5px;opacity:0;pointer-events:none;transition:.2s;max-width:min(560px,92vw);text-align:center}
    .toast.on{opacity:1;transform:translate(-50%,0)}
    .pill{position:fixed;border:0;background:#1c1c1f;color:#fff;border-radius:999px;padding:7px 12px;font-size:13px;box-shadow:0 6px 20px #0004}
    .w{--ct:#b0421f;--gt:#1f5fbf}
    @media (prefers-color-scheme:dark){.w{--ct:#f0906f;--gt:#8ab4f8}.mode.auto{color:#52c389;border-color:#52c38966}}
    ${IAS.css}
    ${INFO.css}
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
      <button class="mode" id="iasb" title="En qué destaca cada IA y qué plan te compensa" aria-expanded="false">IAs</button>
      <button class="mode" id="infob" title="Qué hace esta app y para qué es cada botón" aria-expanded="false">Info</button>
      <button class="ib" id="menu" title="Memoria, chats, proyectos y ajustes" aria-label="Menú">☰<span class="dot" id="dot" hidden></span><span class="dot warn" id="wdot" hidden></span></button>
      <button class="ib" id="min" title="Ocultar la barra" aria-label="Ocultar la barra">–</button>
    </div>
    <button class="mini" id="mini" hidden title="Mostrar la barra" aria-label="Mostrar la barra"><i style="background:var(--c)"></i><i style="background:var(--g)"></i></button>
    <div class="chip" id="chip" hidden role="status"><span id="chipt"></span><button id="chipx" title="Quitar" aria-label="Quitar">✕</button></div>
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
    <div class="panel ias" id="ias" hidden role="dialog" aria-label="Qué IA usar para qué">
      <div class="ph"><b>Qué IA usar para qué</b><button class="x" id="iasx" aria-label="Cerrar">×</button></div>
      <div class="tabs" id="iast"><button class="tb on" data-parte="tuyas">Las que tienes</button><button class="tb" data-parte="planes">Planes que compensan</button><button class="tb" data-parte="otras">Otras IAs</button></div>
      <div class="body" id="iasc" tabindex="-1"></div>
    </div>
    <div class="panel ias info" id="info" hidden role="dialog" aria-label="Qué hace esta app">
      <div class="ph"><b>Qué hace esta app<small>v${VER}</small></b><button class="x" id="infox" aria-label="Cerrar">×</button></div>
      <div class="body" id="infoc" tabindex="-1"></div>
    </div>
    <div class="sel" id="sel" hidden role="dialog" aria-label="Elegir modelo y esfuerzo"></div>
    <div class="banner" id="banner" hidden role="alert"></div>
    <button class="pill" id="pill" hidden>Guardar en la memoria</button>
    <div class="toast" id="toast" role="status"></div>
    <input type="file" id="impfile" accept=".json,application/json" hidden>
  </div>`;
  document.documentElement.appendChild(host);
  const $ = id => root.getElementById(id);

  let toastT = 0;
  function toast(t, ms = 4500) {
    const el = $('toast'); el.textContent = t; el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms);
  }
  function stopKeys(el) { ['keydown', 'keyup', 'keypress'].forEach(k => el.addEventListener(k, e => e.stopPropagation())); }
  stopKeys($('panel')); stopKeys($('banner')); stopKeys($('ias')); stopKeys($('info'));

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
  // Adjunta un texto como archivo en Claude (como si lo arrastraras). Solo se usa para traer una
  // conversación de Gemini. Se hace UNA vez: si no se ve claro que ha entrado, no se repite.
  async function attachFile(text, name) {
    const file = new File([text], name, { type: 'text/plain' }), stem = HONDO.letras(name.replace(/\.txt$/, ''));
    const ed = findComposer(), z = PIEZAS.zona() || document.body;
    const huella = () => (z.isConnected ? HONDO.visto(z, 20000).split(stem).length - 1 + HONDO.todos(z, 'button, img, [role="button"], [role="listitem"]').length : 0);
    const base = huella(), seen = () => huella() > base;
    const inp = HONDO.todos(z, 'input[type="file"]')[0] || PIEZAS.all('fileInput')[0];
    const dt = new DataTransfer(); dt.items.add(file);
    let puesto = false;
    if (inp) { try { inp.files = dt.files; puesto = true; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {} }
    if (!puesto && ed) { try { caretEnd(ed); ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); } catch (e) {} }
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
  // Tu mensaje sin lo que añadió la app (si está tapado, se lee de la copia que se ve)
  function userText(n) {
    let el = SITE === 'gemini' ? n.querySelector('.query-text:not([data-puente-clon])') || n : n;
    const c = tapados.get(el);
    let t;
    if (c && c.isConnected) { const k = c.cloneNode(true); k.querySelectorAll('.puente-ctx').forEach(x => x.remove()); t = textoLineas(k); }
    else t = PUENTE.stripBlock(el.innerText || el.textContent || '').rest;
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
      } else {
        const el = SITE === 'gemini' ? (n.querySelector('message-content') || n) : n;
        t = (el.innerText || '').replace(/\u200b/g, '').replace(/^(Gemini said|Gemini ha dicho|Claude said)\s*:?\s*\n+/i, '').trim();
        t = t.split('\n').filter(l => !SINCRO.esLinea(l)).join('\n').trim();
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
  // Hace f cuando la página lleva ms quieta. Hay páginas que no paran de moverse: con tope, lo hace igual.
  function conCalma(f, ms, tope) {
    let t = 0, desde = 0;
    return (m = ms) => { const ya = Date.now(); if (!desde) desde = ya; clearTimeout(t); t = setTimeout(() => { desde = 0; f(); }, Math.max(50, Math.min(m, desde + tope - ya))); };
  }
  const scheduleLog = conCalma(() => recordLog(), 2500, 8000);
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
    // A Gemini se le cuenta además lo que se sabe de ti. A Claude no hace falta: irá con tu mensaje.
    const nt = first && target === 'gemini' && !privado() ? SINCRO.notaGemini({ ...datosNota(), project: tproj }) : null;
    const text = PUENTE.block({ header, nota: nt && nt.texto, conv: { site: SITE, turns: delta } });
    const mode = target === 'gemini' ? (question ? 'send' : 'prepend') : 'attach';
    await chrome.storage.local.set({ pending: { to: target, from: SITE, chatId: chat.id, mode, text, question, nota: nt && { t: nt.t, i: nt.i }, t: Date.now() } });
    location.assign(url);
  }
  // Recuerda que estamos en la otra IA porque se acabó el uso, para volver cuando se renueve
  async function saveAway(target, chatId) {
    if (target === 'gemini') await chrome.storage.local.set({ away: { from: 'claude', chatId, t: Date.now() } });
    else await chrome.storage.local.remove('away');
  }

  /* =================== Recibir lo que viene de la otra IA =================== */
  let prepend = null; // conversación que irá delante de tu próximo mensaje en Gemini
  let awaitLink = null; // { chatId, until }: enlazar el chat cuando la página tenga dirección propia
  function showChip(text) { $('chipt').textContent = text; $('chip').hidden = false; }
  function hideChip() { $('chip').hidden = true; }
  $('chipx').onclick = () => { prepend = null; hideChip(); prepararNota(); };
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
    if (pd.mode === 'send') try {
      enviandoNota = !!pd.nota;
      const ok = await insertText(ed, full, true);
      funcCheck('insertar', ok);
      if (!ok) { copyBanner(full, pd.from); return true; }
      if (SINCRO.pideLista(pd.text)) pedida = { txt: SINCRO.llano(full).slice(0, 60) };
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
      if (pd.nota) await marcarDado(pd.nota);
    } finally { enviandoNota = false; }
    else if (pd.mode === 'prepend') {
      prepend = { text: pd.text, chatId: pd.chatId, from: pd.from, nota: pd.nota };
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

  // Al enviar en Gemini: la conversación que viene de Claude va delante; la nota de la app, detrás.
  async function deliverGemini(ed, txt) {
    const pre = prepend, nt = pre ? null : nota; prepend = nota = null; hideChip(); enviandoNota = true;
    try {
      if (nt && nt.pide) pedida = { txt: SINCRO.llano(txt).slice(0, 60) };
      // Con menciones (@Gmail) o imágenes en la caja no se reescribe tu mensaje: la nota se añade al final
      const rico = !pre && !!ed.querySelector('[contenteditable="false"], img, [data-mention], .mention');
      const ok = rico ? await insertText(ed, '\n\n' + nt.texto) : await insertText(ed, pre ? pre.text + '\n\n' + txt : txt + '\n\n' + nt.texto, true);
      funcCheck('insertar', ok); if (nt) VISTO.notas++;
      if (!ok) {
        // Tu mensaje no se pierde ni se queda sin enviar: va tal cual
        if (pre) { prepend = pre; showChip('No he podido añadir la conversación. Vuelve a intentarlo.'); return; }
        pedida = null; if (!rico) await insertText(ed, txt, true);
      }
      await sleep(200);
      const before = PIEZAS.all('user').length;
      await sendGemini();
      const sent = await verifySent(before);
      funcCheck('enviar', sent, PIEZAS.strategy('send', PIEZAS.via.send));
      if (!sent) showChip('No he podido enviar el mensaje. Está escrito en la caja: envíalo tú con Enter.');
      if (pre && pre.chatId) await setAwaitLink(pre.chatId);
      const dado = nt || (pre && pre.nota);
      if (ok && sent && dado) { if (nt) VISTO.notasOk++; await marcarDado(dado); }
    } finally { await refresh(); enviandoNota = false; prepararNota(); }
  }
  // Apunta que en este chat de Gemini ya está contado todo lo que se sabía hasta ese momento
  async function marcarDado(n) {
    for (let i = 0; i < 40 && !convPath(); i++) await sleep(500);   // un chat nuevo tarda en tener dirección
    const p = convPath(); if (!p) return;
    await guardarSabe(x => { x.gemini.chats = Object.fromEntries(Object.entries({ ...x.gemini.chats, [p]: { t: n.t, i: n.i } }).sort((a, b) => b[1].t - a[1].t).slice(0, 300)); });
  }
  const eligiendo = () => [...document.querySelectorAll('at-mentions-menu-v2 *')].some(visible);
  function interceptSend(e) {
    const ed = findComposer(); if (!ed) return false;
    const txt = composerText(ed); if (!txt) return false;
    if (isHome() && privado()) salePriv = true;
    // Mientras Gemini responde, su botón de enviar es el de parar: no se toca nada y la nota espera al siguiente.
    // Y con la lista de menciones (@) abierta, ese Enter es para elegir.
    if (SITE === 'gemini' && (prepend || nota) && !(convPath() && generating()) && !eligiendo()) {
      e.preventDefault(); e.stopImmediatePropagation();
      deliverGemini(ed, txt);
      return true;
    }
    if (SITE === 'claude' && D && D.cfg.mode === 'auto' && !available('claude') && available('gemini')) {
      e.preventDefault(); e.stopImmediatePropagation();
      toast('Claude está agotado: tu mensaje va a Gemini.');
      switchTo('gemini', { reason: 'limit', question: txt });
      return true;
    }
    if (SITE === 'claude') ponerNota(e, ed);   // el Enter sigue su camino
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

  /* =================== Modelo y esfuerzo en Claude: selector rápido =================== */
  // El modelo cambia únicamente cuando el usuario marca una casilla del selector. Aquí no se toca nunca
  // el Enter ni el botón de enviar.
  const DE_SERIE = ['Opus 5.6', 'Sonnet 5.6', 'Haiku 5.5', 'Opus 5.5'];
  const ORDEN = ['opus', 'sonnet', 'haiku', 'fable', 'mythos'];   // Fable al final: en el plan Pro se paga aparte
  const mayus = t => t[0].toUpperCase() + t.slice(1);
  // La lista de tu cuenta. ver: con qué versión de la app se leyó. foto: cómo es ese menú por dentro
  let menuVisto = { modelos: [], niveles: {}, t: 0, ver: '', foto: '' };
  async function menuCargar() { try { const { menuModelos } = await chrome.storage.local.get('menuModelos'); if (menuModelos) menuVisto = { ...menuVisto, ...menuModelos }; } catch (e) {} }
  function menuApuntar(cambio) {
    const v = MODELOS.visto;
    let m = cambio.completo && v.modelos.length ? v.modelos : [...new Set((menuVisto.modelos.length ? menuVisto.modelos : DE_SERIE).concat(v.modelos))];
    if (cambio.quitar) m = m.filter(x => x !== cambio.quitar);
    menuVisto = { modelos: m, niveles: { ...menuVisto.niveles, ...v.niveles }, t: cambio.completo ? Date.now() : menuVisto.t, ver: cambio.completo ? VER : menuVisto.ver, foto: MODELOS.fotoMenu || menuVisto.foto };
    if (alive()) chrome.storage.local.set({ menuModelos: menuVisto }).catch(() => {});
  }
  function listaModelos() {
    const a = MODELOS.leer(), n = new Set(menuVisto.modelos.length ? menuVisto.modelos : DE_SERIE);
    if (a) n.add(a.nombre);
    const l = [...n].map(x => MODELOS.modeloDe(x)).filter(Boolean);
    return l.filter(x => x.ver || !l.some(y => y.fam === x.fam && y.ver)).sort((x, y) => ORDEN.indexOf(x.fam) - ORDEN.indexOf(y.fam) || MODELOS.num(y.ver) - MODELOS.num(x.ver));
  }
  // Pone modelo y esfuerzo de una vez, a petición del usuario. Si elige otra cosa mientras se está
  // cambiando, se queda con lo último que haya marcado.
  let quiero = null, poniendo = false, enterPerdido = false;
  async function ponerModelo(q) {
    if (generating()) return toast('Espera a que Claude termine de responder para cambiar el modelo.');
    quiero = q; if (selPinta) selPinta();
    if (poniendo) return;
    poniendo = true;
    let r = null, u = q;
    try {
      MODELOS.soltar(); while (MODELOS.ocupado) await sleep(20);   // si se estaba leyendo la lista, se deja
      do { u = quiero; r = await MODELOS.poner(u); menuApuntar(r.falta ? { quitar: mayus(u.fam) + ' ' + u.ver } : {}); } while (quiero !== u);
    } finally { quiero = null; poniendo = false; }
    if (r.ok) {
      const igual = r.ahora.niv === u.niv;
      if (!igual || !selFin) toast(igual ? `Listo: ${MODELOS.texto(r.ahora)}` : `${r.ahora.nombre} no tiene ese esfuerzo. He puesto ${MODELOS.texto(r.ahora)}.`, igual ? 2200 : 6000);
      if (!(salud && salud.checks && salud.checks.modelo && salud.checks.modelo.st === 'ok')) funcCheck('modelo', true);
      const ed = findComposer(); if (ed) ed.focus();
      if (selPinta) selPinta();
      if (enterPerdido) { enterPerdido = false; toast(`Ya está puesto ${MODELOS.texto(r.ahora)}. Ahora sí: Enter para enviar.`, 5000); }
      return;
    }
    enterPerdido = false;
    const nom = mayus(u.fam) + (u.ver ? ' ' + u.ver : '');
    VISTO.menu = `${nom}: ${r.motivo}`;
    if (r.pregunta) {        // su ventana queda abierta: la app no contesta por ti, y menos si es de pago
      cerrarSel(); toast(`Claude te pregunta algo antes de poner ${nom}. Léelo y decide tú.`, 8000); mandarEstado();
    } else if (r.apagado) {
      if (selPinta) selPinta();
      toast(`Claude no deja poner ${nom} ahora: sale apagado en su menú.${u.fam === 'fable' ? ' En el plan Pro, Fable se paga aparte, con créditos.' : ''}`, 9000); mandarEstado();
    } else {
      // Nunca se queda atascado: se abre el menú de Claude y se avisa para arreglarlo
      cerrarSel();
      funcCheck('modelo', false, r.motivo, MODELOS.foto);   // la foto es la del momento del fallo
      toast(`No he podido poner ${nom} · ${MODELOS.NIVEL_NOMBRE[u.niv]}. Te abro el menú de Claude.`, 7000);
      MODELOS.abrirNormal();
    }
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
      const a = marcado(), ya = quiero ? MODELOS.leer() || {} : a, l = listaModelos(), hay = menuVisto.niveles[a.nombre];
      // Lo marcado late hasta que Claude lo tiene puesto de verdad
      const bot = (attr, txt, on, va) => `<button class="c${on ? ' on' : ''}${on && va ? ' va' : ''}" ${attr} aria-pressed="${!!on}">${esc(txt)}</button>`;
      el.innerHTML = '<div class="st">Modelo</div><div class="fi">' + l.map(m => bot(`data-m="${esc(m.fam)}|${esc(m.ver)}"`, m.nombre, m.nombre === a.nombre, a.nombre !== ya.nombre)).join('') + '</div>' +
        (l.some(m => m.fam === 'fable') ? '<p class="av">Fable: en el plan Pro se paga aparte, con créditos.</p>' : '') +
        '<div class="st">Esfuerzo</div><div class="fi">' + MODELOS.NIVEL.filter(n => !hay || hay.includes(n)).map(n => bot(`data-n="${n}"`, MODELOS.NIVEL_NOMBRE[n], n === a.niv, a.niv !== ya.niv || a.nombre !== ya.nombre)).join('') + '</div>' +
        '<button class="lk" data-ias>En qué destaca cada uno</button>';
      const r = b.getBoundingClientRect(), h = el.offsetHeight, w = el.offsetWidth;
      el.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
      el.style.top = Math.max(8, r.top - h - 8 >= 8 ? r.top - h - 8 : Math.min(innerHeight - h - 8, r.bottom + 8)) + 'px';
      el.querySelectorAll('[data-m]').forEach(x => x.onclick = () => { const [fam, ver] = x.dataset.m.split('|'), y = marcado(); if (y.fam !== fam || y.ver !== ver) ponerModelo({ fam, ver, niv: y.niv || 'medio' }); });
      el.querySelectorAll('[data-n]').forEach(x => x.onclick = () => { const y = marcado(); if (y.fam && y.niv !== x.dataset.n) ponerModelo({ fam: y.fam, ver: y.ver, niv: x.dataset.n }); });
      el.querySelector('[data-ias]').onclick = () => { cerrarSel(); abrirIas(true); };
    };
    const fuera = e => { if (e.isTrusted && !e.composedPath().includes(el) && !(b.contains(e.target))) cerrarSel(); };
    const tecla = e => {
      if (!e.isTrusted) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrarSel(); const ed = findComposer(); if (ed) ed.focus(); }
      else if (!e.composedPath().includes(el)) cerrarSel();   // sigue escribiendo o envía
    };
    selFin = () => { el.hidden = true; selFin = selPinta = null; document.removeEventListener('pointerdown', fuera, true); removeEventListener('keydown', tecla, true); };
    el.hidden = false; pinta();
    document.addEventListener('pointerdown', fuera, true); addEventListener('keydown', tecla, true);
    leerLista();
  }
  // La lista completa se lee del menú de Claude al abrir el selector: una vez al día y tras cada versión.
  // Si eliges antes de que acabe, se deja para la próxima vez: después de elegir viene tu Enter y no se puede perder.
  function leerLista() {
    if ((menuVisto.ver === VER && Date.now() - (menuVisto.t || 0) < 24 * 3600 * 1000) || poniendo || MODELOS.ocupado || generating()) return;
    MODELOS.mirar().then(q => { if (q.ok) { menuApuntar({ completo: true }); mandarEstado(); } if (selPinta && !q.soltado) selPinta(); });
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
      if ((MODELOS.ocupado || poniendo) && e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); MODELOS.soltar(); if (poniendo && e.key === 'Enter') enterPerdido = true; return; }
      if (/^(Enter| |ArrowDown|ArrowUp)$/.test(e.key) && enBoton(e)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) abrirSel(); }
    }, true);
    addEventListener('resize', cerrarSel);
    try { for (const k of Object.keys(sessionStorage)) if (k.startsWith('puente-nivel:')) sessionStorage.removeItem(k); } catch (e) {}   // de la 2.7
  }

  /* =================== Qué plan tienes en cada IA =================== */
  // Se lee en la propia página: Claude lo pone junto a tu nombre y Gemini en un letrero de arriba. Si no se
  // ve, lo marcas tú en el panel. de: 'pagina' (leído claro) · 'tu' (lo has marcado) · 'quiza' (solo se supone)
  const PLANES = { free: 'gratis', gratuito: 'gratis', gratis: 'gratis', plus: 'plus', pro: 'pro', max: 'max', ultra: 'ultra' };
  function verPlan() {
    const texto = el => (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (SITE === 'claude') {
      for (const b of document.querySelectorAll('[data-testid="user-menu-button"], aside button, nav button, [data-testid="sidebar"] button')) {
        if (!visible(b) || host.contains(b)) continue;
        const t = (b.innerText || '').replace(/\s+/g, ' ').trim(), abajo = b.getBoundingClientRect().bottom > innerHeight - 110;
        // «Marcos · Pro», «Plan Pro», «Pro plan»
        const m = t.match(/(?:^|\s)(?:plan (free|gratuito|gratis|pro|max|ultra)|(free|pro|max|ultra) plan)(?:\s|$)/i) || (abajo && t.length < 80 && t.match(/[·•\s](free|gratuito|gratis|pro|max|ultra)$/i));
        if (m) return { p: PLANES[(m[1] || m[2]).toLowerCase()], de: 'pagina' };
      }
      return null;
    }
    let quiza = null;
    for (const el of document.querySelectorAll('button, a, span, div')) {
      if (el.childElementCount || el.textContent.length > 40 || host.contains(el)) continue;
      const t = texto(el), m = t.match(/^(?:google ai )?(plus|pro|ultra)$/i), sube = !m && /^(upgrade|mejorar?( el| de)? plan|actualizar( el)? plan|(upgrade to|get|try|prueba|probar|consigue) google ai.*)$/i.test(t);
      if ((!m && !sube) || !visible(el) || el.getBoundingClientRect().top > 90) continue;   // solo la parte de arriba
      if (m) return { p: PLANES[m[1].toLowerCase()], de: 'pagina' };
      quiza = { p: 'gratis', de: 'quiza' };
    }
    return quiza;
  }
  async function ponerPlan(site, p, de, pag) {   // pag: lo último que ponía la página
    const { planes = {} } = await chrome.storage.local.get('planes'), ya = planes[site] || {};
    await chrome.storage.local.set({ planes: { ...planes, [site]: { p, de, pag: pag ?? ya.pag ?? '', t: Date.now() } } });
    await refresh();
  }
  // Lo más seguro en Gemini: su menú de modelos solo deja elegir los de tu plan. Gratis, solo Auto; con Plus se
  // añade Helium; con Pro, Neon; con Ultra, Carbon. Los demás no salen o salen con un candado.
  const MODOS = [['ultra', /^(?:gemini )?(?:[\d.]+ )?carbon\b/i], ['pro', /^(?:gemini )?(?:[\d.]+ )?(?:neon|argon)\b/i], ['plus', /^(?:gemini )?(?:[\d.]+ )?(?:helium|hydrogen)\b/i], ['gratis', /^auto(?:m[aá]tico)?(?![a-zá-ú])/i]];
  const botonModo = () => document.querySelector('button[data-test-id="bard-mode-menu-button"], [data-test-id="bard-mode-menu-button"] button, bard-mode-switcher button');
  let planFoto = '', leyendoPlan = false, planIntentos = 0, ultimaTecla = 0;
  if (SITE === 'gemini') addEventListener('keydown', e => { if (e.isTrusted) ultimaTecla = Date.now(); }, true);
  function leerModos() {
    const hay = new Set(); let caja = null;
    for (const f of document.querySelectorAll('.cdk-overlay-container [role^="menuitem"], .cdk-overlay-container [role="option"], .cdk-overlay-container button, [role="menu"] [role^="menuitem"], [role="listbox"] [role="option"]')) {
      if (!f.getClientRects().length || host.contains(f)) continue;
      // el nombre es la primera línea que empieza por un modelo; la explicación de Auto nombra a otros
      const lineas = (f.innerText || '').split('\n').map(l => l.trim()); let k = null;
      for (const l of lineas) { k = MODOS.find(([, r]) => r.test(l)); if (k) break; }
      if (!k) continue;
      caja = f.closest('.cdk-overlay-pane, [role="menu"], [role="listbox"]') || f.parentElement;
      const cerrado = f.disabled || f.getAttribute('aria-disabled') === 'true' || !!f.querySelector('[fonticon*="lock"], [data-mat-icon-name*="lock"], [aria-label*="lock" i]') || lineas.some(l => /^(lock(ed|_\w+)?|bloquead[oa]|upgrade.*|subscribe.*|suscr[ií].*|mejorar?( el| de)? plan.*)$/i.test(l));
      if (!cerrado) hay.add(k[0]);
    }
    if (caja) planFoto = PIEZAS.snapshot(70, 3000, caja);
    return hay.size ? MODOS.find(([p]) => hay.has(p))[0] : '';
  }
  // Abre ese menú sin que se vea (pagina.css lo hace transparente), lo lee y lo cierra. Nunca mientras escribes
  // Sin iniciar sesión también sale el menú, pero solo con Auto: no dice nada de tu plan
  const sinSesion = () => [...document.querySelectorAll('a[href*="accounts.google.com/ServiceLogin"], a[href*="accounts.google.com/v3/signin"], a[href*="accounts.google.com/signin"]')].some(visible);
  async function leerMenuPlan() {
    const b = botonModo(), ed = findComposer();
    if (leyendoPlan || planIntentos > 2 || sinSesion() || !b || !visible(b) || b.disabled || b.getAttribute('aria-expanded') === 'true' || generating() || !ed || composerText(ed) || Date.now() - ultimaTecla < 2500) return '';
    leyendoPlan = true; planIntentos++; const foco = document.activeElement; let p = '', antes = null;
    document.documentElement.setAttribute('data-puente-lee', '');
    try {
      b.click();
      for (let i = 0; i < 25; i++) { await sleep(80); p = leerModos(); if (p && p === antes) break; antes = p; }   // dos lecturas iguales: ya está entero
      const abierto = () => b.getAttribute('aria-expanded') === 'true' || !!document.querySelector('.cdk-overlay-backdrop');
      for (const cierra of [() => document.querySelector('.cdk-overlay-backdrop')?.click(), () => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true })), () => b.click()]) {
        if (!abierto()) break;
        cierra(); for (let i = 0; i < 10 && abierto(); i++) await sleep(60);
      }
    } catch (e) { apuntarError('leer plan', e); }
    finally {
      document.documentElement.removeAttribute('data-puente-lee'); leyendoPlan = false;
      if (foco && foco !== document.body && foco.isConnected && document.activeElement !== foco && !host.contains(document.activeElement)) foco.focus();
    }
    return p;
  }
  // Y si el menú lo abres tú, se aprovecha para mirarlo
  if (SITE === 'gemini') setInterval(() => { if (!leyendoPlan && alive() && D && !privado() && botonModo()?.getAttribute('aria-expanded') === 'true') { const p = leerModos(); if (p) aplicarPlan({ p, de: 'pagina' }).catch(() => {}); } }, 700);
  // Desde Claude, si aún no se sabe el de Gemini: que lo lea la parte de fondo, sin que tengas que entrar (soloPlan)
  let pidiendoPlan = false;
  async function pedirPlanGemini(ya) {
    if (SITE !== 'claude' || !alive() || !D || pidiendoPlan || (D.planes.gemini && D.planes.gemini.de !== 'quiza')) return;
    if (!ya) for (let i = 0; i < 200 && (generating() || Date.now() - ultimoGesto < 4000); i++) await sleep(3000);   // sin pisarte mientras escribes
    let r = null; try { r = await chrome.runtime.sendMessage({ type: 'mirarGemini', ya: !!ya }); } catch (e) {}
    pidiendoPlan = !!(r && r.ok); if (!pidiendoPlan) return;
    if (!$('ias').hidden) pintarIas();
    setTimeout(() => { if (pidiendoPlan) { pidiendoPlan = false; if (!$('ias').hidden) pintarIas(); } }, 75000);
  }
  // Esta página está en la ventana minimizada que ha abierto la app: solo lee el plan y avisa para que la cierren
  async function soloPlan() {
    let p = '', msg = 'no sale la caja de escribir';
    await refresh();
    for (let i = 0; i < 60 && !(botonModo() && findComposer()); i++) await sleep(500);
    if (sinSesion()) msg = 'sin sesión en Gemini';
    else if (!botonModo()) msg = 'no sale el botón del modelo';
    else { msg = 'el menú no dice nada'; for (let i = 0; i < 3 && !p; i++) { await sleep(1500); p = await leerMenuPlan(); } }
    if (!p) { const v = verPlan(); if (v && v.de === 'pagina') p = v.p; }
    if (p) await ponerPlan('gemini', p, 'pagina', p);
    await chrome.runtime.sendMessage({ type: 'ocultaFin', p, msg: msg + ', ' + innerWidth + 'x' + innerHeight, cab: planFoto || cabecera() });
  }
  async function mirarPlan() {
    if (!alive() || !D || privado()) return;
    pedirPlanGemini(false).catch(() => {});
    let v = verPlan(); const ya = D.planes[SITE] || {};
    if (SITE === 'gemini' && (!v || v.de === 'quiza') && (!ya.p || ya.de === 'quiza' || (ya.de === 'pagina' && Date.now() - ya.t > 7 * 864e5))) {
      const p = await leerMenuPlan();
      if (p) { await ponerPlan(SITE, p, 'pagina', p); if (!$('ias').hidden) pintarIas(); mandarEstado(); return; }
    }
    await aplicarPlan(v);
  }
  async function aplicarPlan(v) {
    const ya = D.planes[SITE] || {}; if (!v) return;
    if (v.de === 'quiza') { if (ya.p) return; }                          // una sospecha no cambia lo que ya se sabía
    else if (ya.pag === v.p && (ya.p === v.p || ya.de === 'tu')) return;   // si lo cambiaste tú viendo lo que ponía, manda lo tuyo
    await ponerPlan(SITE, v.p, v.de, v.de === 'pagina' ? v.p : ''); if (!$('ias').hidden) pintarIas();
  }
  // La parte de arriba de la página, para el parte: así se aprende dónde pone el plan si aún no se encuentra
  function cabecera() {
    if ((D.planes[SITE] || {}).de === 'pagina') return '';
    let e = [100, 60, 160, 240].map(x => document.elementFromPoint(innerWidth - x, 28)).find(x => x && x !== document.body && x !== document.documentElement && !host.contains(x));
    while (e && e.parentElement && e.parentElement !== document.body && e.parentElement.getBoundingClientRect().height < 130) e = e.parentElement;
    return e && e.getBoundingClientRect().height < 130 ? PIEZAS.snapshot(70, 3000, e) : '';
  }

  /* =================== Panel «Qué IA usar para qué» (datos en ias.js) =================== */
  let iasParte = 'tuyas';
  function pintarIas() {
    for (const x of $('iast').children) x.classList.toggle('on', x.dataset.parte === iasParte);
    try { $('iasc').innerHTML = IAS.html(iasParte, { sitio: SITE, puesto: SITE === 'claude' ? MODELOS.leer() : null, modelos: menuVisto.modelos, planes: D ? D.planes : {}, leyendo: pidiendoPlan }); }
    catch (e) { apuntarError('panel IAs', e); $('iasc').innerHTML = '<p class="empty">No he podido enseñar esta parte. Ya se ha avisado para arreglarlo.</p>'; funcCheck('panel', false, 'IAs: ' + String(e && e.message || e).slice(0, 80)); }
  }
  // El plan se puede cambiar a mano, con el desplegable o con los botones de «no veo tu plan»
  $('iasc').addEventListener('change', async e => { const s = e.target.closest('[data-plan]'); if (s) { await ponerPlan(s.dataset.plan, s.value, 'tu'); pintarIas(); const n = $('iasc').querySelector(`select[data-plan="${s.dataset.plan}"]`); if (n) n.focus(); } });
  $('iasc').addEventListener('click', async e => { const b = e.target.closest('[data-elige]'); if (b) { const [k, p] = b.dataset.elige.split('|'); await ponerPlan(k, p, 'tu'); pintarIas(); const n = $('iasc').querySelector(`select[data-plan="${k}"]`); if (n) n.focus(); } });
  function abrirIas(si) {
    const p = $('ias'); p.hidden = !(si === undefined ? p.hidden : si); $('iasb').setAttribute('aria-expanded', String(!p.hidden));
    if (p.hidden) { const ed = findComposer(); if (ed && $('panel').hidden) ed.focus(); return; }
    $('panel').hidden = true; abrirInfo(false); cerrarSel(); pintarIas(); $('iasc').scrollTop = 0; $('iasc').focus({ preventScroll: true });
    if (SITE === 'gemini' && !(D.planes.gemini || {}).p) mirarPlan().catch(() => {}); else pedirPlanGemini(true).catch(() => {});
  }
  $('iasb').onclick = () => abrirIas();
  $('iasx').onclick = () => abrirIas(false);
  $('iast').onclick = e => { const b = e.target.closest('[data-parte]'); if (b) { iasParte = b.dataset.parte; pintarIas(); $('iasc').scrollTop = 0; } };

  /* =================== Panel «Qué hace esta app» (textos en info.js) =================== */
  // Cómo está todo ahora mismo. ok: 1 bien · 0 solo informa · 2 algo no va
  function estadoInfo() {
    const S = SINCRO.leerSabe(D.sabe), cosas = k => (n => (n === 1 ? 'una cosa' : n + ' cosas'))(D.mem.filter(m => m.by === k).length), fc = SINCRO.falta('claude', D.mem, S).length, out = [];
    const nueva = D.update && PUENTE.cmpVer(D.update.version, VER) > 0;
    out.push(nueva ? [0, `Tienes la versión ${VER} y ya hay otra, la ${D.update.version}. Se instala sola, no tienes que hacer nada.`] : [1, `Tienes la última versión, la ${VER}.`]);
    const malas = salud && salud.ver === VER ? Object.entries(salud.checks || {}).filter(([, v]) => v.st === 'fallo').map(([k]) => PIEZA_NOMBRE[k] || k) : [];
    out.push(malas.length ? [2, `En ${NAME[SITE]} algo no va: ${malas.join(', ')}. ${D.ghOk ? 'Ya se ha avisado para arreglarlo.' : ''}`] : [1, `En ${NAME[SITE]} funciona todo lo que he podido comprobar.`]);
    for (const k of ['claude', 'gemini']) if (!available(k)) out.push([0, `${NAME[k]} está sin uso${D.limits[k].resetAt && !D.limits[k].guess ? ' hasta ' + hhmm(D.limits[k].resetAt) : ''}.`]);
    out.push([D.cfg.ctx ? 1 : 0, !D.cfg.ctx ? 'Compartir lo que saben de ti está apagado, en ☰ → Ajustes.' : `Claude ha contado ${cosas('claude')} de ti y Gemini, ${cosas('gemini')}. ${!S.gemini.lista ? 'Gemini contará lo que sabe con lo próximo que le escribas.' : fc ? `A Claude le ${fc === 1 ? 'falta una por saber: se la digo' : `faltan ${fc} por saber: se las digo`} con lo próximo que le escribas.` : 'Las dos están al día.'}`]);
    const T = D.tarea || {}, d = T.t ? (Date.now() - T.t) / 864e5 : -1;
    out.push(d < 0 ? [0, 'La revisión diaria todavía no ha pasado.'] : d > 3 ? [2, `La revisión diaria lleva ${Math.floor(d)} días sin pasar. Díselo a Claude.`] : [1, `Claude revisó la app ${cuando(T.t)}.`]);
    return out;
  }
  function pintarInfo() {
    try { $('infoc').innerHTML = INFO.html({ sitio: SITE, ver: VER, estado: estadoInfo(), notas: D.update && D.update.version === VER ? D.update.notas : '' }); }
    catch (e) { apuntarError('panel info', e); $('infoc').innerHTML = '<p class="empty">No he podido enseñar esta parte. Ya se ha avisado para arreglarlo.</p>'; funcCheck('panel', false, 'Info: ' + String(e && e.message || e).slice(0, 80)); }
  }
  function abrirInfo(si) {
    const p = $('info'), antes = p.hidden; p.hidden = !(si === undefined ? p.hidden : si); $('infob').setAttribute('aria-expanded', String(!p.hidden));
    if (p.hidden) { const ed = findComposer(); if (!antes && ed && $('panel').hidden && $('ias').hidden) ed.focus(); return; }
    $('panel').hidden = true; if (!$('ias').hidden) abrirIas(false); cerrarSel(); pintarInfo(); $('infoc').scrollTop = 0; $('infoc').focus({ preventScroll: true });
    chrome.runtime.sendMessage({ type: 'buzon' }).catch(() => {});   // de paso, cuándo pasó la revisión diaria
  }
  $('infob').onclick = () => abrirInfo();
  $('infox').onclick = () => abrirInfo(false);
  $('infoc').onclick = e => { const b = e.target.closest('[data-ir]'); if (!b) return; if (b.dataset.ir === 'ias') return abrirIas(true); tab = b.dataset.ir; for (const x of $('tabs').children) x.classList.toggle('on', x.dataset.tab === tab); togglePanel(true); };
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !e.isTrusted || ($('ias').hidden && $('info').hidden)) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!$('ias').hidden) abrirIas(false); else abrirInfo(false);
  }, true);

  /* =================== Lo que sabe cada IA de ti, compartido solo (textos en sincro.js) =================== */
  // Un chat de incógnito lo sigue siendo cuando coge dirección propia, aunque ya no lo ponga en ella
  let salePriv = false;
  const privados = () => { try { return JSON.parse(sessionStorage.getItem('puente-privados') || '[]'); } catch (e) { return []; } };
  function privado() {
    const q = new URLSearchParams(location.search), p = convPath(), si = ['incognito', 'temporary', 'temp'].some(k => q.has(k) && !/^(false|0)$/i.test(q.get(k)));
    if (!p) return si;
    const l = privados(); if (l.includes(p)) return true;
    if (!si && !salePriv) return false;
    salePriv = false; try { sessionStorage.setItem('puente-privados', JSON.stringify(l.concat(p).slice(-50))); } catch (e) {}
    return true;
  }
  // En los proyectos de Claude la memoria puede ir aparte: lo que se le cuente ahí quizá no valga fuera
  const enProyecto = () => /^\/project\//.test(path()) || [...document.querySelectorAll('header a[href^="/project/"], [data-testid="chat-header"] a[href^="/project/"]')].some(visible);
  const sitioNota = () => (isHome() || !!convPath()) && !privado() && !(SITE === 'claude' && enProyecto());
  let nota = null;            // lo que irá con tu próximo mensaje, en el chat que sea
  let enviandoNota = false;   // va de camino: no se prepara otra hasta saber cómo ha ido
  let notasMal = 0, sinNotaUna = false;
  const datosNota = () => ({ mem: D.mem, sabe: SINCRO.leerSabe(D.sabe), instr: D.instr });
  let colaSabe = Promise.resolve();   // de uno en uno, para que dos cambios seguidos no se pisen
  function guardarSabe(f) { return colaSabe = colaSabe.catch(() => {}).then(async () => { const { sabe } = await chrome.storage.local.get('sabe'), x = SINCRO.leerSabe(sabe); f(x); await PUENTE.save({ sabe: x }); }); }
  function prepararNota() {
    if (enviandoNota) return;
    nota = null;
    if (!alive() || !D || !D.cfg.ctx || notasMal > 1 || !sitioNota()) return;
    const p = convPath(), d = datosNota();
    if (pedida) d.sabe[SITE].lista = Date.now();   // ya se le ha pedido y está al caer: no se le pide otra vez
    nota = SITE === 'claude' ? SINCRO.notaClaude({ ...d, corta: !!p })
      : SINCRO.notaGemini({ ...d, viejo: !!p, dado: p ? d.sabe.gemini.chats[p] : null, project: projectFor(SITE, projectPath()) });
  }
  // En Claude: al pulsar tú Enter (o el botón de enviar), la nota se escribe detrás de tu mensaje en ese
  // mismo instante y tu Enter sigue su camino, sin retenerlo. Si por lo que sea no llega a enviarse, se
  // quita de la caja y tu texto se queda como estaba, y tu siguiente Enter va sin nota.
  const menus = () => [...document.querySelectorAll('[role="listbox"], [role="menu"], [data-tippy-root], .suggestion-menu')].filter(m => PIEZAS.visible(m) && !host.contains(m));
  // Se apunta desde cuándo se ve cada uno: el que lleva ahí más de 20 s es parte de la página, no un menú que hayas abierto
  const menuDesde = new WeakMap(); let bloqueos = 0;
  if (SITE === 'claude') setInterval(() => { for (const m of menus()) if (!menuDesde.has(m)) menuDesde.set(m, Date.now()); }, 1500);
  const hayMenu = () => menus().some(m => Date.now() - (menuDesde.get(m) || Date.now()) < 20000);
  // Cuántos mensajes tuyos llevan ya esta nota (se mira solo por las letras, por si la página cambia algún signo)
  const llevan = n => { const f = SINCRO.llano(n.texto).slice(0, 400); return PIEZAS.all('user').filter(x => { const t = x.textContent || ''; return t.includes('Nota de mi app') && SINCRO.llano(t).includes(f); }).length; };
  function ponerNota(e, ed) {
    const n = nota;
    if (!n || !e.isTrusted || !sitioNota() || (ed.textContent || '').includes(SINCRO.INI)) return;
    if (sinNotaUna) {
      sinNotaUna = false;      // ¿era la nota lo que no dejaba enviar? Si ahora sale, sí
      setTimeout(() => { if (!composerText(findComposer())) funcCheck('nota', false, 'con la nota el mensaje no salía, y sin ella sí'); }, 2500);
      return;
    }
    const no = generating() ? 'Claude estaba respondiendo' : hayMenu() ? 'había un menú abierto' : /^\//.test(composerText(ed)) ? 'era una orden de las que empiezan por /' : '';
    if (no) {   // si pasa siempre, algo se está mirando mal: que se sepa
      VISTO.sinNota = no; if (!no.startsWith('era') && ++bloqueos === (generating() ? 10 : 4)) funcCheck('nota', false, `${bloqueos} mensajes seguidos sin poder ponerla: ${no}`);
      return;
    }
    const antes = llevan(n); n.mio = SINCRO.llano(composerText(ed)).slice(0, 60);
    try { ed.focus(); caretEnd(ed); document.execCommand('insertText', false, ' ' + n.texto); } catch (err) { apuntarError('poner nota', err); }
    if (!(ed.textContent || '').includes(SINCRO.FIN)) { quitarNota(); notasMal++; VISTO.sinNota = 'la caja no la admite'; funcCheck('nota', false, VISTO.sinNota); prepararNota(); return; }
    nota = null; enviandoNota = true; VISTO.notas++;
    confirmarNota(n, antes).catch(e => apuntarError('confirmar nota', e));
  }
  function quitarNota() {
    const ed = findComposer(); if (!ed || !(ed.textContent || '').includes(SINCRO.INI)) return true;
    const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let a = null, b = null, t;
    while ((t = w.nextNode())) {
      if (!a) { const i = t.data.indexOf(SINCRO.INI); if (i > -1) a = [t, Math.max(0, i - (t.data[i - 1] === ' ' ? 1 : 0))]; }
      if (a) { const j = t.data.lastIndexOf(SINCRO.FIN); if (j > -1) b = [t, j + SINCRO.FIN.length]; }
    }
    if (!a) return true;
    if (!b) { const u = a[0]; b = [u, u.data.length]; }
    ed.focus();
    const r = document.createRange(); r.setStart(...a); r.setEnd(...b);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    document.execCommand('delete');
    return !(ed.textContent || '').includes(SINCRO.INI);
  }
  async function confirmarNota(n, antes) {
    try {
      for (let i = 0; i < 40; i++) {
        await sleep(i < 4 ? 60 : 250);
        if (llevan(n) > antes) {
          VISTO.notasOk++; VISTO.sinNota = ''; notasMal = bloqueos = 0; if (n.pide) pedida = { txt: n.mio };
          await guardarSabe(x => { x.claude.ids = [...new Set(x.claude.ids.concat(n.ids))].slice(-2000); if (n.instr) x.claude.instr = n.instr; });
          funcCheck('nota', true).then(mandarEstado);
          if (n.n) toast(`Claude ha recibido ${n.n === 1 ? 'un dato nuevo' : n.n + ' datos nuevos'} de lo que sabe Gemini de ti.`, 3500);
          return;
        }
        // Si en la caja solo queda la nota, tu mensaje ya salió sin ella: se quita en el acto. Si sigue tu
        // texto, se da medio segundo a que salga y luego se quita la nota y se deja tu texto.
        const ed = findComposer(), t = ed ? ed.textContent || '' : '';
        if (t.includes(SINCRO.INI) && (i >= 5 || !SINCRO.separar(t).resto)) quitarNota();
      }
      notasMal++;
      if (composerText(findComposer())) { sinNotaUna = true; VISTO.sinNota = 'el mensaje no salió'; }
      else { VISTO.sinNota = 'el mensaje se envió sin la nota'; funcCheck('nota', false, VISTO.sinNota); }
    } finally { await refresh(); enviandoNota = false; prepararNota(); }
  }

  /* ---------- Leer lo que contestan ---------- */
  let pedida = null, leyendoResp = false;   // pedida: se le ha pedido la lista y aún no se ha leído. txt: cómo empieza ese mensaje tuyo
  const scheduleCapture = conCalma(() => capture().catch(e => apuntarError('leer respuestas', e)), 2500, 4000);
  addEventListener('pagehide', () => { if (pedida) capture(true).catch(() => {}); });   // si te vas enseguida
  async function capture(ya) {
    if (!alive() || !D || privado() || leyendoResp) return;
    if (generating()) return ya ? undefined : scheduleCapture();        // a medias se guardarían datos cortados
    leyendoResp = true;
    try {
      const largo = () => PIEZAS.all('ai').slice(-4).map(x => (x.textContent || '').length).join(), antes = largo();
      if (!ya && antes) { await sleep(1200); if (generating() || largo() !== antes) return scheduleCapture(1500); }
      await leerRespuestas();
    } finally { leyendoResp = false; }
  }
  async function leerRespuestas() {
    const ai = PIEZAS.all('ai').slice(-4), mios = PIEZAS.all('user');
    // Se le ha pedido con este mensaje tuyo: vale lo que responda a ese, aunque la página recorte la nota
    const mia = !pedida ? null : mios.length === 1 ? mios[0] : mios.filter(m => pedida.txt && SINCRO.llano(m.textContent).includes(pedida.txt)).pop() || null;
    const antesDe = a => mios.filter(m => m.compareDocumentPosition(a) & 4).pop();   // el mensaje tuyo que va justo antes
    for (const a of ai) {
      const L = SINCRO.leerLineas(textoLineas(a)); if (!L.datos.length && !L.instrucciones.length && !L.nada) continue;
      // ¿Es la respuesta al mensaje que llevaba la petición de la lista entera?
      const u = antesDe(a), lista = (!!mia && u === mia) || !!(u && SINCRO.pideLista(u.textContent));
      if (!lista && (!D.cfg.capture || (L.nada && !L.datos.length && !L.instrucciones.length))) continue;
      if (lista) pedida = null;
      const marca = SITE + SINCRO.huella((convPath() || '') + L.datos.join('|') + L.instrucciones.join('|') + (L.nada ? 'nada' : ''));
      const { leidos = [] } = await chrome.storage.local.get('leidos');
      if (leidos.includes(marca)) continue;
      const cur = await PUENTE.get(), p = SINCRO.poner(cur.mem, SITE, L, { gone: cur.gone, id: PUENTE.newId });
      try {
        await PUENTE.save({ mem: p.mem, leidos: leidos.concat(marca).slice(-400) });
        if (lista) await guardarSabe(x => { x[SITE].lista = Date.now(); });
        if (p.nuevos.length) toast(p.nuevos.length > 2 ? `${NAME[SITE]} ha compartido ${p.nuevos.length} cosas que sabe de ti.${SITE === 'gemini' ? ' A Claude se las digo con lo próximo que le escribas.' : ''}` : `${NAME[SITE]} recordará: ` + p.nuevos.map(m => m.text).join(' · '), 5000);
        if (lista) { const k = L.datos.length + L.instrucciones.length; VISTO.lista = k ? `ha contado ${k} cosas` : 'dice que no sabe nada más'; await funcCheck('lista', true); mandarEstado(); }
      } catch (e) { toast(e.message); }
    }
    // Se le pidió la lista aquí mismo y ha terminado de contestar sin darla: hay que saberlo. Se le vuelve a
    // pedir sola más adelante.
    const a = mia && ai.filter(x => antesDe(x) === mia).pop();
    if (pedida && a && (a.textContent || '').trim().length > 1) {
      const L = SINCRO.leerLineas(textoLineas(a)); pedida = null;
      if (!L.datos.length && !L.instrucciones.length && !L.nada) { VISTO.lista = 'ha contestado sin contar lo que sabe'; await funcCheck('lista', false, VISTO.lista); mandarEstado(); }
    }
  }
  // Texto de una respuesta con un salto por línea, aunque esté tapado (innerText no los pone si no se ve)
  function textoLineas(el) {
    let t = '';
    const b = n => {
      if (n.nodeType === 3) { t += n.data; return; }
      if (n.nodeType !== 1 || (n !== el && n.hasAttribute('data-puente-clon')) || n.tagName === 'BUTTON') return;
      if (n.tagName === 'BR') { t += '\n'; return; }
      const bl = /^(P|LI|DIV|H[1-6]|PRE|TR|UL|OL|BLOCKQUOTE)$/.test(n.tagName);
      if (bl && t && !t.endsWith('\n')) t += '\n';
      n.childNodes.forEach(b);
      if (bl && !t.endsWith('\n')) t += '\n';
    };
    b(el); return t;
  }

  /* =================== Marcas en la lista de chats y bloque plegado =================== */
  const paintBadges = now => { now ? setTimeout(marcarChats, 0) : marcarLuego(); };
  const marcarLuego = conCalma(() => marcarChats(), 1200, 4000);
  function marcarChats() {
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
  }

  /* =================== Lo que la app añade a los mensajes no se ve =================== */
  // Se esconde el elemento de la página y en su sitio se pone una copia sin la nota. No se toca el texto
  // original: es de la página, y cambiarlo podría romperla.
  const tapados = new WeakMap(), hechos = new WeakMap();
  const esconder = el => { el.setAttribute('data-puente-oculto', ''); el.style.setProperty('display', 'none', 'important'); };
  const ensenar = el => { if (el.hasAttribute('data-puente-oculto')) { el.removeAttribute('data-puente-oculto'); el.style.removeProperty('display'); } };
  function copiaDe(el) {
    const c = el.cloneNode(true);
    for (const x of [c, ...c.querySelectorAll('*')]) { x.removeAttribute('id'); x.removeAttribute('data-testid'); x.removeAttribute('data-test-id'); }
    c.setAttribute('data-puente-clon', ''); c.style.removeProperty('display'); c.removeAttribute('data-puente-oculto');
    return c;
  }
  function podar(el) {   // quita lo que se ha quedado vacío
    for (const h of [...el.children]) { podar(h); if (!h.textContent.trim() && !h.querySelector('img, svg, video, canvas, input') && !/^(IMG|SVG|VIDEO|CANVAS|INPUT|BR)$/i.test(h.tagName)) h.remove(); }
    while (el.lastChild && ((el.lastChild.nodeType === 3 && !el.lastChild.data.trim()) || el.lastChild.nodeName === 'BR')) el.lastChild.remove();
    while (el.firstChild && ((el.firstChild.nodeType === 3 && !el.firstChild.data.trim()) || el.firstChild.nodeName === 'BR')) el.firstChild.remove();
  }
  function cortarNota(c) {
    const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let a = null, b = null, t, u = null;
    while ((t = w.nextNode())) { u = t; if (!a) { const i = t.data.indexOf(PUENTE.MARK); if (i > -1) a = [t, i]; } if (a) { const j = t.data.lastIndexOf(PUENTE.END); if (j > -1) b = [t, j + PUENTE.END.length]; } }
    if (!a) return;
    const r = document.createRange(); r.setStart(...a); if (b) r.setEnd(...b); else r.setEnd(u, u.data.length);
    r.deleteContents(); podar(c);
    const ul = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let z = null; while ((t = ul.nextNode())) if (t.data.trim()) z = t; if (z) z.data = z.data.trimEnd();
  }
  function taparMio(n) {
    const el = SITE === 'gemini' ? n.querySelector('.query-text:not([data-puente-clon])') || n : n;
    const raw = el.textContent || '', viejo = tapados.get(el);
    if (hechos.get(el) === raw && (!viejo || viejo.isConnected)) return;
    if (viejo) { viejo.remove(); tapados.delete(el); }
    hechos.set(el, raw);
    if (!raw.includes(PUENTE.MARK)) { ensenar(el); return; }
    const c = copiaDe(el); cortarNota(c);
    const turnos = raw.includes('[Conversación con ') ? (raw.split('[Conversación con ')[1].match(/(Yo|Claude|Gemini): /g) || []).length : 0;
    if (turnos) {
      const x = document.createElement('div'); x.className = 'puente-ctx'; x.textContent = `↪ Sigue lo hablado en ${NAME[OTHER]}`;
      const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Ver'; x.appendChild(b); c.prepend(x);
      b.onclick = ev => { ev.stopPropagation(); const v = el.hasAttribute('data-puente-oculto'); if (v) ensenar(el); else esconder(el); b.textContent = v ? 'Ocultar' : 'Ver'; };
    }
    el.insertAdjacentElement('beforebegin', c);
    tapados.set(el, c); esconder(el);
    if (!turnos && c.textContent.length < 500) {   // «Mostrar más» sale por lo larga que es la nota, no tu mensaje
      const m = n.closest('article, user-query, [data-testid="transcript-row"]') || n.parentElement;
      for (const b of m ? m.querySelectorAll('button') : []) if (/^(mostrar m[aá]s|ver m[aá]s|expandir|show more|expand)/i.test((b.getAttribute('aria-label') || b.textContent || '').trim())) esconder(b);
    }
  }
  // En las respuestas se esconden las líneas «Recordar:» e «Instrucción:»
  function taparSuyo(n, ultima) {
    const raw = n.textContent || '';
    if (hechos.get(n) === raw) return;
    hechos.set(n, raw);
    const fin = ultima && generating();
    if (!/recordar|instrucci/i.test(raw) && !fin && !n.querySelector('[data-puente-oculto]')) return;
    const hojas = [...n.querySelectorAll('p, li, pre, h1, h2, h3, h4, h5, h6')].filter(e => !e.closest('[data-puente-clon]') && !(e.tagName === 'LI' && e.querySelector('p, li')) && !(e.tagName !== 'PRE' && e.closest('pre')));
    hojas.forEach((e, i) => {
      const l = textoLineas(e).split('\n').map(x => x.trim()).filter(Boolean), sobra = l.map((x, k) => SINCRO.esLinea(x) || (fin && i === hojas.length - 1 && k === l.length - 1 && SINCRO.empieza(x)));
      const viejo = tapados.get(e); if (viejo) { viejo.remove(); tapados.delete(e); }
      if (!sobra.some(Boolean)) { ensenar(e); return; }
      if (!sobra.every(Boolean)) {   // un párrafo con líneas de las dos clases: copia sin las que sobran
        const c = copiaDe(e); let k = -1, linea = [], todas = [linea];
        for (const h of [...c.childNodes]) { if (h.nodeName === 'BR') { linea = []; todas.push(linea); linea.push(h); } else linea.push(h); }
        for (const x of todas) { if (!x.some(h => (h.textContent || '').trim())) continue; k++; if (sobra[k]) x.forEach(h => h.remove()); }
        podar(c); e.insertAdjacentElement('beforebegin', c); tapados.set(e, c);
      }
      esconder(e);
    });
    for (const u of n.querySelectorAll('ul, ol, div')) if (u.children.length && u.querySelector(':scope > [data-puente-oculto]')) {
      if ([...u.childNodes].every(h => (h.nodeType === 1 ? h.hasAttribute('data-puente-oculto') : !(h.textContent || '').trim()))) { if (/^(UL|OL)$/.test(u.tagName)) esconder(u); }
      else if (/^(UL|OL)$/.test(u.tagName)) ensenar(u);
    }
    // La raya que a veces ponen antes de esas líneas
    for (const h of n.querySelectorAll('hr')) { let x = h.nextElementSibling, algo = false, oc = false; while (x) { if (x.hasAttribute('data-puente-oculto')) oc = true; else if (x.textContent.trim()) algo = true; x = x.nextElementSibling; } if (oc && !algo) esconder(h); else ensenar(h); }
  }
  // Repaso por si la última línea entró sin más cambios en la página
  setInterval(() => { if (alive() && convPath()) tapar(); }, 1200);
  // todo: la página entera (al abrirla). Si no, solo los últimos, que son los que cambian.
  function tapar(todo) {
    try {
      const u = [...document.querySelectorAll(SEL.user)].filter(n => !host.contains(n) && !n.closest('[data-puente-clon]')), ai = [...document.querySelectorAll(SEL.ai)].filter(n => !host.contains(n));
      (todo ? u : u.slice(-3)).forEach(taparMio);
      (todo ? ai : ai.slice(-3)).forEach(n => taparSuyo(n, n === ai[ai.length - 1]));
    } catch (e) { apuntarError('tapar', e); }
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
    fileInput: 'entrada para adjuntar', model: 'menú del modelo', modelo: 'cambiar modelo y esfuerzo', insertar: 'escribir en la caja', enviar: 'enviar en Gemini', adjuntar: 'traer una conversación a Claude',
    puentes: 'sin archivos «puente» a la vista', nota: 'pasarle a Claude lo que no sabe', lista: 'lo que cuenta cada IA de ti', panel: 'panel de la app'
  };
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
  // ¿Queda algún archivo «puente» A LA VISTA? Se mira la página entera, los dibuje como los dibuje.
  function verPuentes() {
    if (SITE !== 'claude' || typeof LIMPIEZA === 'undefined' || !LIMPIEZA) return null;
    const L = LIMPIEZA.estado, v = HONDO.fichas(document.body).filter(LIMPIEZA.seVe).length; L.aLaVista = v;
    const n = L.quitados + L.ls + L.idb;
    // Escondidos pero sin poder quitarlos: no se ven, aunque irían con tu próximo mensaje. Hay que saberlo.
    return { st: v ? 'fallo' : L.quedan ? 'aviso' : 'ok', como: v ? `se ven ${v}` : L.quedan ? `escondidos, pero siguen puestos ${L.quedan}` : n ? `quitados ${n}` : '' };
  }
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
        if (D && D.cfg.selector) { const m = estado('model'); res.model = m.st === 'fallo' ? { ...m, st: 'aviso' } : m; }
        res.fileInput = { st: n ? (PIEZAS.via.fileInput > 0 ? 'aviso' : 'ok') : 'aviso', como: PIEZAS.strategy('fileInput', PIEZAS.via.fileInput) };
      }
      const vp = verPuentes(); if (vp) res.puentes = vp;
      const bad = Object.values(res).some(v => v.st === 'fallo');
      if (bad && !now) { setTimeout(() => runHealth(true), 10000); return; }
      await storeSalud(res, kind);
      if (bad || Object.values(res).some(v => v.st === 'aviso')) sendReport(false);
      mandarEstado();
    } catch (e) {} finally { saludBusy = false; }
  }
  // Resultado de una acción (escribir, enviar, adjuntar). foto: la estructura de la página en ese momento
  async function funcCheck(name, ok, como, foto) {
    try {
      await storeSalud({ [name]: { st: ok ? 'ok' : 'fallo', como: como || '' } });
      if (!ok) sendReport(false, foto);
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
  // Mientras la IA responde, ese botón es el de «detener»: que no esté el de enviar no es un fallo. Y antes de
  // darlo por perdido se mira otra vez, por si justo se estaba enviando.
  let sendSeen = '';
  document.addEventListener('input', e => {
    const ed = findComposer();
    if (!ed || !(e.target === ed || ed.contains(e.target))) return;
    clearTimeout(sendSeen.t);
    const mira = otra => {
      if (!composerText(findComposer()) || generating()) return;
      const r = estado('send');
      if (r.st === 'fallo' && !otra) { sendSeen = { t: setTimeout(() => mira(true), 4000) }; return; }
      const prev = salud && salud.checks && salud.checks.send;
      if (!prev || prev.st !== r.st || salud.ver !== VER) { storeSalud({ send: r }); if (r.st !== 'ok') sendReport(false); }
    };
    sendSeen = { t: setTimeout(mira, 900) };
  }, true);

  // Parte de estado: cada vez que se abre una página se manda cómo ha ido, TAMBIÉN cuando todo va bien.
  // Es un único aviso que se va actualizando. Sin él, «no llegan fallos» no quiere decir que no los haya.
  async function mandarEstado() {
    if (!alive() || pageKind() === 'otra' || privado()) return;
    try {
      await loadSalud(); await refresh();
      const n = k => D.mem.filter(m => (m.by || 'tu') === k).length, S = SINCRO.leerSabe(D.sabe), z = PIEZAS.zona();
      const filas = SITE === 'claude' ? [...document.querySelectorAll('[data-testid="transcript-row"], article')].filter(a => a.querySelector(SEL.user) && a.querySelector('button, img')).slice(-1) : [];
      await chrome.runtime.sendMessage({ type: 'estado', site: SITE, kind: pageKind(), d: {
        ver: VER, t: Date.now(), path: PIEZAS.pathPattern(path()), checks: (salud && salud.ver === VER && salud.checks) || {},
        limpieza: typeof LIMPIEZA !== 'undefined' && LIMPIEZA ? { ...LIMPIEZA.estado } : null, visto: { ...VISTO },
        memoria: { claude: n('claude'), gemini: n('gemini'), tu: n('tu'), instrucciones: !!D.instr.trim(), sinPasar: SINCRO.falta('claude', D.mem, S).length, buzon: D.buzon ? { t: D.buzon.t, leido: D.buzon.leido, error: D.buzon.error || '' } : null, lista: { claude: S.claude.lista, gemini: S.gemini.lista } },
        ajustes: { ctx: D.cfg.ctx, selector: D.cfg.selector, capture: D.cfg.capture },
        menu: SITE === 'claude' ? { modelos: menuVisto.modelos, niveles: menuVisto.niveles, puesto: MODELOS.leer(), leido: menuVisto.t, con: menuVisto.ver } : null,
        ias: { fecha: IAS.fecha, sinFicha: IAS.faltan(menuVisto.modelos) }, planes: D.planes,
        chrome: (navigator.userAgent.match(/Chrome\/[\d.]+/) || [''])[0], vp: innerWidth + 'x' + innerHeight, lang: document.documentElement.lang || ''
      }, caja: z ? PIEZAS.snapshot(420, 13000, z) : '', mensaje: filas[0] ? PIEZAS.snapshot(160, 5000, filas[0]) : '', menu: SITE === 'claude' ? menuVisto.foto || '' : '', cab: SITE === 'gemini' ? planFoto || cabecera() : '' });
    } catch (e) {}
  }
  // Informe: lo arma la extensión y lo manda la parte de fondo (que tiene la llave de GitHub)
  async function buildReport(tipoForzado, foto) {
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
      lang: document.documentElement.lang || '', t: Date.now(), snapshot: foto || PIEZAS.snapshot()
    };
  }
  async function sendReport(manual, foto) {
    if (!alive()) return null;
    try {
      const payload = await buildReport(manual ? 'manual' : null, foto);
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
    for (const b of root.querySelectorAll('#bar .s')) {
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
    const parada = !!(D.tarea && D.tarea.t && Date.now() - D.tarea.t > 3 * 864e5);
    $('wdot').hidden = !(hbad || parada);
    $('menu').title = hbad ? 'Algo no funciona bien: mira ☰ → Ajustes → Estado' : parada ? 'La revisión diaria se ha parado: mira ☰ → Ajustes' : 'Memoria, chats, proyectos y ajustes';
    if (D.cfg.barPos && !min) {
      const bar = $('bar');
      bar.classList.add('moved');
      bar.style.left = Math.min(Math.max(4, D.cfg.barPos.x), innerWidth - 120) + 'px';
      bar.style.top = Math.min(Math.max(4, D.cfg.barPos.y), innerHeight - 40) + 'px';
    }
  }
  for (const b of root.querySelectorAll('#bar .s')) b.onclick = () => {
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
    if (!p.hidden) { if (!$('ias').hidden) abrirIas(false); if (!$('info').hidden) abrirInfo(false); renderPanel(); }
  }
  $('close').onclick = () => togglePanel(false);
  $('tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; for (const x of $('tabs').children) x.classList.toggle('on', x === b); renderPanel(); };
  // En qué punto está lo compartido, en cristiano
  function estadoMem() {
    const S = SINCRO.leerSabe(D.sabe), hace = t => { const m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'ahora mismo' : m < 90 ? `hace ${m} min` : m < 2880 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
    const n = k => D.mem.filter(m => m.by === k).length, fc = SINCRO.falta('claude', D.mem, S).length + (D.instr.trim() && S.claude.instr !== SINCRO.huella(D.instr) ? 1 : 0);
    const fila = (ok, t) => `<div class="hl"><b style="color:${ok ? '#1f8a4c' : '#b7791f'}">${ok ? '✓' : '·'}</b><span>${t}</span></div>`;
    return fila(S.claude.lista > 0, S.claude.lista ? `<b>Claude</b> ha contado lo que sabe de ti ${hace(S.claude.lista)}: ${n('claude')} cosas.` : '<b>Claude</b> contará lo que sabe de ti en tu próximo chat nuevo.') +
      fila(S.gemini.lista > 0, S.gemini.lista ? (n('gemini') ? `<b>Gemini</b> ha contado lo que sabe de ti ${hace(S.gemini.lista)}: ${n('gemini')} cosas.` : `<b>Gemini</b> dice que no sabe nada más de ti (${hace(S.gemini.lista)}).`) : '<b>Gemini</b> contará lo que sabe de ti con lo próximo que le escribas.') +
      fila(!fc, fc ? `Hay ${fc === 1 ? 'una cosa' : fc + ' cosas'} que Claude aún no sabe. Se ${fc === 1 ? 'la' : 'las'} digo con lo próximo que le escribas, en el chat que sea.` : 'Claude está al día.') +
      fila(true, 'Gemini lo recibe todo en cada chat, y lo nuevo con tu siguiente mensaje.');
  }
  const whoTag = by => `<span class="who" style="background:${COLOR[by] || COLOR.tu}">${esc(NAME[by] || 'Tú')}</span>`;
  async function renderPanel() {
    try { await pintarPanel(); } catch (e) { apuntarError('panel ' + tab, e); $('pbody').innerHTML = '<p class="empty">No he podido enseñar esta parte. Ya se ha avisado para arreglarlo.</p>'; funcCheck('panel', false, String(e && e.message || e).slice(0, 80)); }
  }
  async function pintarPanel() {
    if (!alive()) return;
    await refresh();
    const body = $('pbody');
    const upd = D.update && PUENTE.cmpVer(D.update.version, VER) > 0
      ? `<div class="upd"><b>Hay una versión nueva (${esc(D.update.version)}).</b> Se instala sola, no tienes que hacer nada.${D.update.notas ? '<br>' + esc(D.update.notas) : ''}</div>` : '';
    if (tab === 'mem') {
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
          : `<div class="mi">${whoTag(m.by || 'tu')}<span class="txt">${m.k === 'i' ? '<b style="font-weight:600">Cómo responderte:</b> ' : ''}${esc(m.text)}</span><button class="ic" data-edit="${esc(m.id)}" title="Editar" aria-label="Editar">✎</button><button class="ic" data-del="${esc(m.id)}" title="Borrar" aria-label="Borrar">×</button></div>`).join('')
          : '<div class="empty">Todavía no hay nada. Las IAs guardan aquí lo que aprenden de ti, y tú puedes añadir cosas abajo o seleccionando texto en la página.</div>'}</div>
        <div class="row"><input id="newmem" placeholder="Añadir un dato sobre ti" aria-label="Nuevo dato"><button class="sec" id="addmem">Añadir</button></div>
        <div class="sh">Se comparte sola</div>
        ${estadoMem()}
        <button class="sec full" id="pedirmem">Volver a preguntarles qué saben de mí</button>`;
      body.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { memFilter = b.dataset.f; renderPanel(); });
      body.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await PUENTE.delMem(b.dataset.del); renderPanel(); });
      body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { editing = b.dataset.edit; renderPanel().then(() => { const i = $('pbody').querySelector('#edinp'); if (i) { i.focus(); i.select(); } }); });
      const saveEdit = async () => { const i = body.querySelector('#edinp'); if (i && editing) await PUENTE.editMem(editing, i.value); editing = null; renderPanel(); };
      body.querySelectorAll('[data-save]').forEach(b => b.onclick = saveEdit);
      const ei = body.querySelector('#edinp'); if (ei) ei.onkeydown = e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') { editing = null; renderPanel(); } };
      const add = async () => { const i = body.querySelector('#newmem'); const v = i.value.trim(); if (!v) return; try { await PUENTE.addMem([v], 'tu'); renderPanel(); } catch (e) { toast(e.message); } };
      body.querySelector('#addmem').onclick = add;
      body.querySelector('#newmem').onkeydown = e => { if (e.key === 'Enter') add(); };
      body.querySelector('#pedirmem').onclick = async () => { await guardarSabe(x => { x.claude.lista = 0; x.gemini.lista = 0; }); await chrome.runtime.sendMessage({ type: 'buzon', ya: true }).catch(() => {}); toast('Hecho: Gemini lo contará con lo próximo que le escribas, y Claude en tu próximo chat nuevo.', 6000); renderPanel(); };
      chrome.runtime.sendMessage({ type: 'buzon' }).catch(() => {});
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
        ${D.mem.some(m => m.k === 'i') ? '<div class="sh">Lo que ya sabe cada una</div><div class="list">' + D.mem.filter(m => m.k === 'i').map(m => `<div class="mi">${whoTag(m.by || 'tu')}<span class="txt">${esc(m.text)}</span></div>`).join('') + '</div>' : ''}
        <p class="note">Se comparten solas: Gemini las recibe en cada chat, y Claude las guarda en su memoria con tu próximo mensaje.</p>`;
      body.querySelector('#instrsave').onclick = async () => { await PUENTE.save({ instr: body.querySelector('#instr').value }); toast('Instrucciones guardadas'); };
      body.querySelector('#instrcopy').onclick = async () => { try { await navigator.clipboard.writeText(body.querySelector('#instr').value); toast('Copiadas'); } catch (e) { toast('No se han podido copiar'); } };
    } else {
      const c = D.cfg;
      await loadSalud();
      const { gh = {} } = await chrome.storage.local.get('gh'), tarea = D.tarea || {};
      chrome.runtime.sendMessage({ type: 'buzon' }).catch(() => {});   // de paso, mira cuándo pasó la revisión diaria
      const icon = { ok: '✓', aviso: '~', fallo: '✗' };
      const orden = SITE === 'claude' ? ['puentes', 'modelo', 'nota', 'composer', 'send', 'user', 'ai', 'model', 'fileInput'] : ['insertar', 'enviar', 'lista', 'composer', 'send', 'user', 'ai'];
      const hay = salud && salud.ver === VER ? salud.checks || {} : {}, claves = [...orden, ...Object.keys(hay).filter(k => !orden.includes(k))];
      const SIN = { modelo: 'Aún no has cambiado de modelo con la app.', nota: 'Aún no ha hecho falta.', lista: 'Aún no has hablado con Gemini desde la última versión.', enviar: 'Aún no ha hecho falta.', insertar: 'Aún no ha hecho falta.' };
      const hrows = claves.map(k => { const v = hay[k]; return v
        ? `<div class="hl"><b style="color:${v.st === 'ok' ? '#1f8a4c' : v.st === 'aviso' ? '#b7791f' : '#d23f31'}">${icon[v.st] || '?'}</b><span>${esc(PIEZA_NOMBRE[k] || k)}${v.st === 'aviso' ? '<small>Funciona con el plan B: ' + esc(v.como) + '</small>' : v.st === 'fallo' ? '<small>No funciona' + (v.como ? ': ' + esc(v.como) : '') + '. ' + (gh.token && gh.status === 'ok' ? 'Ya se ha avisado para arreglarlo.' : 'Copia el diagnóstico o activa los avisos automáticos.') + '</small>' : k === 'puentes' && v.como ? `<small>${esc(v.como)}</small>` : ''}</span></div>`
        : `<div class="hl"><b style="color:var(--mut)">·</b><span>${esc(PIEZA_NOMBRE[k] || k)}<small>Sin comprobar todavía. ${SIN[k] || ''}</small></span></div>`; }).join('');
      const ghState = !gh.token ? 'Desactivados: falta la llave de GitHub.'
        : gh.status === 'ok' ? 'Activados.' + (gh.lastUrl ? ' Último aviso enviado: ' + esc(new Date(gh.lastAt).toLocaleString('es-ES')) + '.' : '')
        : gh.status === 'error' ? 'La llave no funciona (' + esc(gh.msg || gh.code) + '). Crea una nueva y pégala aquí.' : 'Sin probar.';
      // La revisión diaria que hace Claude. Si lleva más de dos días sin pasar, es que la tarea se ha parado
      const dT = tarea.t ? Math.floor((Date.now() - tarea.t) / 864e5) : -1;
      const rev = !gh.token ? [0, 'Para que funcione, activa los avisos automáticos de abajo.'] : dT < 0 ? [0, 'Todavía no ha pasado ninguna vez.']
        : dT > 2 ? [2, `Lleva ${dT} días sin pasar: la tarea se ha parado. Díselo a Claude.`] : [1, `Última vez: ${cuando(tarea.t)}. ${tarea.que}`];
      body.innerHTML = upd + `<div class="sh">Revisión diaria</div>
        <div class="hl" id="rev"><b style="color:${['var(--mut)', '#1f8a4c', '#d23f31'][rev[0]]}">${['·', '✓', '✗'][rev[0]]}</b><span>Claude mira los fallos de la app una vez al día y los arregla.<small>${esc(rev[1])}</small></span></div>
        <div class="sh">Estado en ${NAME[SITE]}<span style="font-weight:400">${salud && salud.t ? esc(new Date(salud.t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })) : ''}</span></div>
        <div>${hrows}</div>
        <div class="btns" style="margin-top:8px"><button class="sec" id="hrun">Revisar ahora</button><button class="sec" id="hsend">Enviar informe</button><button class="sec" id="hcopy">Copiar diagnóstico</button></div>
        <div class="sh">Avisos automáticos a GitHub</div>
        <div class="note" style="margin-top:0">${ghState}${gh.estadoAt ? ' Parte de estado enviado: ' + esc(new Date(gh.estadoAt).toLocaleString('es-ES')) + '.' : ''}</div>
        <div class="row"><input id="ghrepo" value="${esc(gh.repo || PUENTE.INFORMES)}" placeholder="usuario/repositorio" spellcheck="false"></div>
        <div class="row"><input id="ghtok" type="password" placeholder="${gh.token ? 'Llave guardada (pega otra para cambiarla)' : 'Pega aquí la llave (github_pat_…)'}" autocomplete="off" spellcheck="false"></div>
        <div class="row"><button class="pri" id="ghsave">Guardar y probar</button>${gh.token ? '<button class="sec" id="ghdel">Quitar llave</button>' : ''}</div>
        <p class="note">La llave solo sirve para crear avisos en ese repositorio privado. Los avisos llevan la estructura de la página (botones, etiquetas), nunca el texto de tus chats.</p>
        <div class="sh">Modelo y esfuerzo en Claude</div>
        <label class="tg"><input type="checkbox" id="selector" ${c.selector ? 'checked' : ''}><span><b>Selector rápido:</b> al pulsar el nombre del modelo, ver todos los modelos y esfuerzos y marcar el que quieras.</span></label>
        <div class="sh">Cuando se acaba el uso</div>
        <label class="tg"><input type="radio" name="mode" value="auto" ${c.mode === 'auto' ? 'checked' : ''}><span><b>Automático.</b> Pasa sola a la otra IA con la conversación, tras una cuenta atrás de <input id="cd" type="number" min="1" max="60" value="${esc(c.countdown)}" style="width:52px;border:1px solid var(--line);border-radius:6px;padding:1px 4px;background:var(--bg);color:var(--ink)"> s.</span></label>
        <label class="tg"><input type="radio" name="mode" value="manual" ${c.mode === 'manual' ? 'checked' : ''}><span><b>Manual.</b> Te avisa y cambias tú.</span></label>
        <label class="tg"><input type="checkbox" id="back" ${c.back ? 'checked' : ''}><span>Volver sola a Claude cuando se renueve su uso (en automático)</span></label>
        <div class="sh">Memoria</div>
        <label class="tg"><input type="checkbox" id="ctx" ${c.ctx ? 'checked' : ''}><span>Compartir sola lo que sabe de ti cada IA (memoria e instrucciones)</span></label>
        <label class="tg"><input type="checkbox" id="capture" ${c.capture ? 'checked' : ''}><span>Guardar también lo nuevo que les cuentes en cada chat</span></label>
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
      ['back', 'ctx', 'capture', 'selector'].forEach(id => body.querySelector('#' + id).onchange = e => PUENTE.setCfg({ [id]: e.target.checked }));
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
          else if (PUENTE.cmpVer(r.update.version, VER) > 0) toast(`Hay una versión nueva (${r.update.version}). Se instala sola, no tienes que hacer nada.`, 7000);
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
    chrome.runtime.onMessage.addListener((m, s, contesta) => {
      if (m && m.type === 'togglePanel') togglePanel();
      if (m && m.type === 'ocupado') contesta({ ocupado: ocupado() });
    });
    chrome.storage.onChanged.addListener(async (ch, area) => {
      if (area !== 'local') return;
      await refresh();
      if (ch.chats) paintBadges();
      if (!$('info').hidden && !root.activeElement?.closest('#infoc button')) pintarInfo();
      if (pidiendoPlan && ((ch.planes && (D.planes.gemini || {}).p) || (ch.planOculto && (ch.planOculto.newValue || {}).fin))) { pidiendoPlan = false; if (!$('ias').hidden) pintarIas(); mandarEstado(); }
      if (ch.mem || ch.instr || ch.sabe || ch.cfg || ch.projects) { if (!prepend) prepararNota(); }
      if (!$('panel').hidden && !(ch.chats && Object.keys(ch).length === 1 && tab !== 'chats')) {
        const a = root.activeElement;
        if (!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'))) renderPanel();
      }
    });
  } catch (e) {}

  let lastHref = '';
  const onNav = () => alAbrir().catch(e => apuntarError('abrir página', e));
  async function alAbrir() {
    lastHref = location.href;
    cerrarSel();
    if (SITE === 'claude') await menuCargar();
    if (prepend && prepend.chatId === null && !isHome()) { prepend = null; hideChip(); }
    await checkAwaitLink();
    if (await homeRedirect()) return;
    const got = await processPending();
    if (!(got && SITE === 'gemini' && prepend)) prepararNota();
    tapar(true); setTimeout(() => tapar(true), 1500);
    scheduleCapture(); scheduleLog(); paintBadges(); renderBar();
    clearTimeout(healthT); healthT = setTimeout(() => runHealth(false), 8000); setTimeout(() => mirarPlan().catch(() => {}), 4000);
  }
  let healthT = 0;
  async function versionNotes() {
    const c = D.cfg;
    if (c.lastVer && PUENTE.cmpVer(VER, c.lastVer) > 0) (async () => {   // qué hay de nuevo, sin hacer esperar a la página
      let u = null; try { u = ((await chrome.runtime.sendMessage({ type: 'checkUpdate' })) || {}).update; } catch (e) {}
      toast(`App actualizada a la versión ${VER}.${u && u.version === VER && u.notas ? ' ' + u.notas : ''}`, 9000);
    })();
    if (c.lastVer !== VER) await PUENTE.setCfg({ lastVer: VER });
  }
  const mo = new MutationObserver(muts => {
    try { for (const m of muts) {
      if (m.type === 'characterData') scan(m.target);
      else for (const n of m.addedNodes) scan(n);
    } } catch (e) { apuntarError('mirar cambios', e); }
    tapar(); scheduleCapture(); scheduleLog(); paintBadges();
  });
  // ¿Molestaría recargar ahora? Se pregunta cuando hay una versión nueva ya puesta en el disco (mirarDisco en background.js):
  // con algo a medias, un panel abierto o tú usando la app, se espera
  function ocupado() {
    const ed = findComposer(), z = PIEZAS.zona(), a = document.activeElement, quieto = Date.now() - ultimoGesto;
    if (generating() || composerText(ed) || MODELOS.ocupado || leyendoPlan || prepend || quieto < (document.hasFocus() && !document.hidden ? 4 : 1) * 60000) return 'en uso';
    if (z && z.querySelector('img[src^="blob:"], [data-testid*="thumbnail"], [data-testid*="attachment"], [data-testid*="file-preview"], uploader-file-preview')) return 'archivos';
    if (a && a !== ed && !host.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.value) return 'escribiendo';
    if ([...document.querySelectorAll('[role="dialog"], [role="menu"]')].some(visible) || [...document.querySelectorAll('audio, video')].some(m => !m.paused)) return 'abierto';
    return ['panel', 'ias', 'info', 'banner', 'sel'].some(k => $(k) && !$(k).hidden) ? 'panel' : '';
  }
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
    if (SITE === 'gemini') { let r = null; try { r = await chrome.runtime.sendMessage({ type: 'oculta?' }); } catch (e) {} if (r && r.oculta) return soloPlan(); }
    checkFondo();
    await loadSalud();
    await refresh();
    await waitComposer(20000);
    renderBar();
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    scan(document.body);
    tapar(true);
    await versionNotes();
    onNav();
    setInterval(() => { if (location.href !== lastHref) onNav(); }, 700);
    setInterval(() => { backLoop(); if (D) renderBar(); }, 15000);
    setTimeout(backLoop, 4000);
    addEventListener('resize', renderBar);
  })();
})();
