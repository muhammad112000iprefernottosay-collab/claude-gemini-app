// Réplica fiel de la página de Claude para las pruebas. Usa React y el editor TipTap/ProseMirror de
// verdad (los mismos que Claude) y copia la estructura que se ve en los informes de la app: cajas
// `display: contents`, borradores guardados en el navegador, mensajes con data-testid, etc.
// Las opciones se ponen en localStorage.fiel (JSON) antes de abrir la página:
//   ficha:    cómo se dibuja un archivo   texto|partido|guion|invisible|atributo|sombra|sombracerrada|hover|mudo|puntero|remonta
//   borrador: dónde se guarda el borrador ls|idb|idbarchivo|cadena|oculto
//   envio:    de dónde sale el texto      editor|estado
//   burbuja:  párrafos de tu mensaje      varios|uno
//   respuesta: cómo salen las líneas      parrafos|lineas|lista
//   quitacss: true -> la página borra los <style> ajenos del <head>
//   menu:     menú del modelo             entero|partes  (partes: primero solo la fila puesta y, «retraso» ms después, el resto)
//   fable:    qué pasa con Fable 5.2      normal|apagado|pregunta  (pregunta: Claude abre una ventana antes de ponerlo)
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { Editor, Extension } from '@tiptap/core';
import { Document } from '@tiptap/extension-document';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Text } from '@tiptap/extension-text';
import { HardBreak } from '@tiptap/extension-hard-break';
import { Placeholder } from '@tiptap/placeholder';
import { UndoRedo } from '@tiptap/undo-redo';

const OPC = { ficha: 'texto', borrador: 'ls', envio: 'editor', burbuja: 'varios', respuesta: 'parrafos', quitacss: false, menu: 'partes', retraso: 90, fable: 'normal', separador: '\n\n', ...JSON.parse(localStorage.getItem('fiel') || '{}') };
window.__opc = OPC;
const ruta = () => location.pathname.replace(/\/+$/, '') || '/';
const idChat = () => (ruta().match(/^\/chat\/([\w-]+)/) || [])[1] || null;
const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------- Almacén (como zustand) ---------- */
function almacen(ini) { let s = ini; const l = new Set(); return { get: () => s, set: x => { s = { ...s, ...(typeof x === 'function' ? x(s) : x) }; l.forEach(f => f()); }, sub: f => { l.add(f); return () => l.delete(f); } }; }
const E = almacen({ ruta: ruta(), adj: [], texto: '', conv: [], gen: false, toast: '', voz: '', cargado: false, menu: false, sub: false });
const usa = f => useSyncExternalStore(E.sub, () => f(E.get()));
window.__E = E;

/* ---------- Borradores ---------- */
const clave = () => idChat() || 'new';
const abreDB = () => new Promise((ok, mal) => { const r = indexedDB.open('keyval-store', 1); r.onupgradeneeded = () => r.result.createObjectStore('keyval'); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
const db = abreDB();
async function idbGet(k) { const d = await db; return new Promise(ok => { const r = d.transaction('keyval').objectStore('keyval').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(undefined); }); }
async function idbSet(k, v) { const d = await db; return new Promise(ok => { const t = d.transaction('keyval', 'readwrite'); v === undefined ? t.objectStore('keyval').delete(k) : t.objectStore('keyval').put(v, k); t.oncomplete = ok; }); }
async function leerBorrador() {
  const k = clave(), B = OPC.borrador;
  try {
    if (B === 'ls') { const v = JSON.parse(localStorage.getItem('LSS-' + k + ':attachment') || 'null'); return v ? v.value : []; }
    if (B === 'oculto') return JSON.parse(decodeURIComponent(escape(atob(localStorage.getItem('srv-' + k) || btoa('[]')))));
    if (B === 'idb') { const v = await idbGet('draft:' + k); return v ? v.attachments : []; }
    if (B === 'cadena') { const v = await idbGet('drafts'); return v ? (JSON.parse(v).state.drafts[k] || {}).attachments || [] : []; }
    if (B === 'idbarchivo') { const v = await idbGet('draft:' + k); return v ? v.orden.map(i => { if (!v.porId[i]) throw new Error('borrador roto: falta ' + i); return { id: i, file_name: v.porId[i].archivo.name, archivo: v.porId[i].archivo, lineas: v.porId[i].lineas, extracted_content: v.porId[i].texto }; }) : []; }
  } catch (e) { window.__roto = String(e); throw e; }
  return [];
}
async function guardarBorrador(k, adj) {
  const B = OPC.borrador;
  if (B === 'ls') return adj.length ? localStorage.setItem('LSS-' + k + ':attachment', JSON.stringify({ value: adj, tabId: 't1', timestamp: Date.now() })) : localStorage.removeItem('LSS-' + k + ':attachment');
  if (B === 'oculto') return localStorage.setItem('srv-' + k, btoa(unescape(encodeURIComponent(JSON.stringify(adj)))));
  if (B === 'idb') return idbSet('draft:' + k, adj.length ? { attachments: adj, updatedAt: Date.now() } : undefined);
  if (B === 'cadena') { const v = JSON.parse(await idbGet('drafts') || '{"state":{"drafts":{}},"version":3}'); v.state.drafts[k] = { attachments: adj }; return idbSet('drafts', JSON.stringify(v)); }
  if (B === 'idbarchivo') return idbSet('draft:' + k, adj.length ? { orden: adj.map(a => a.id), porId: Object.fromEntries(adj.map(a => [a.id, { archivo: a.archivo || new File([a.extracted_content || ''], a.file_name), lineas: a.lineas, texto: a.extracted_content }])) } : undefined);
}
window.__guardar = guardarBorrador;

/* ---------- Acciones ---------- */
let toastT = 0;
const toast = t => { E.set({ toast: t }); clearTimeout(toastT); toastT = setTimeout(() => E.set({ toast: '' }), 5000); };
async function meter(files) {
  const nuevos = [];
  for (const f of files) nuevos.push({ id: uid(), file_name: f.name, file_size: f.size, file_type: f.type, extracted_content: /^image/.test(f.type) ? '' : await f.text(), lineas: 0, archivo: f });
  nuevos.forEach(a => { a.lineas = a.extracted_content.split('\n').length; });
  if (E.get().adj.length + nuevos.length > 20) return toast('Puedes añadir como máximo 20 archivos adjuntos a un mensaje. Selecciona menos archivos adjuntos.');
  await new Promise(r => setTimeout(r, 120));
  E.set(s => ({ adj: s.adj.concat(nuevos), voz: nuevos.map(a => a.file_name).join(', ') + ' añadido' }));
  guardarBorrador(clave(), E.get().adj);
}
const quitar = id => { E.set(s => ({ adj: s.adj.filter(a => a.id !== id) })); guardarBorrador(clave(), E.get().adj); };
const conv = id => JSON.parse(localStorage.getItem('fconv:' + id) || 'null') || (id === 'abc' ? [{ r: 'u', t: 'Hola, me llamo Marcos y me gusta correr. ¿Me haces un plan para el sábado?' }, { r: 'a', t: '¡Claro, Marcos! 5 km suaves y estiramientos.' }] : []);
const guardaConv = (id, c) => localStorage.setItem('fconv:' + id, JSON.stringify(c));
function ir(p) { history.pushState({}, '', p); abrirRuta(); }
async function abrirRuta() {
  const id = idChat();
  E.set({ ruta: ruta(), conv: id ? conv(id) : [], adj: [], cargado: false });
  await new Promise(r => setTimeout(r, 60));
  const adj = await leerBorrador().catch(() => null);
  if (adj === null) return E.set({ rota: true });
  E.set({ adj, cargado: true });
}
addEventListener('popstate', abrirRuta);

function respuestaPara(t) {
  const pide = /todo lo que (ya )?(sabes|sabías) de mí/i.test(t), guarda = /guarda en tu memoria/i.test(t);
  if (!pide && !guarda) return window.__respuesta || 'Respuesta de Claude de prueba.';
  const l = (window.__sabe || ['Recordar: Se llama Marcos', 'Recordar: Tiene una app con Claude y Gemini', 'Instrucción: Explícale las cosas de forma sencilla']);
  return 'Aquí tienes lo que pedías, sin más.' + (pide ? '\n\n' + l.join('\n') : '');
}
async function enviar(texto, limpiar) {
  if (E.get().gen) return;
  const t = texto.trim(), adj = E.get().adj;
  if (!t && !adj.length) return;
  const env = JSON.parse(localStorage.getItem('claudeSent') || '[]');
  env.push({ t, att: adj.map(a => a.file_name), m: MODELO().texto }); localStorage.setItem('claudeSent', JSON.stringify(env));
  let id = idChat();
  limpiar();
  guardarBorrador(clave(), []);
  if (!id) { id = 'f' + (env.length) + uid(); guardaConv(id, []); history.pushState({}, '', '/chat/' + id); }
  let c = conv(id).concat({ r: 'u', t, f: adj.map(a => a.file_name) });
  guardaConv(id, c); E.set({ ruta: ruta(), conv: c, adj: [], gen: true });
  const r = respuestaPara(t);
  await new Promise(x => setTimeout(x, 250));
  for (let i = 0; i <= r.length; i += 9) { E.set({ conv: c.concat({ r: 'a', t: r.slice(0, i) }) }); await new Promise(x => setTimeout(x, 12)); }
  c = c.concat({ r: 'a', t: r }); guardaConv(id, c); E.set({ conv: idChat() === id ? c : E.get().conv, gen: false });
}

/* ---------- Modelo ---------- */
// Como en el parte real del 23-12-2026: arriba la fila puesta y los últimos; el resto en «Más modelos»
const MODS = ['Fable 5.2', 'Opus 5.6', 'Sonnet 5.6', 'Haiku 5.5'], MAS = ['Fable 5.1', 'Fable 5', 'Opus 5.5', 'Opus 5', 'Opus 4.8', 'Opus 4.7', 'Opus 4.6', 'Opus 3', 'Sonnet 5.5', 'Sonnet 5'], NIV = ['Bajo', 'Medio', 'Alto', 'Extra alto', 'Máximo'];
const idMod = x => x === 'Opus 3' ? 'claude-3-opus-20240229' : 'claude-' + x.toLowerCase().replace(/[ .]/g, '-');
const leeMod = () => JSON.parse(localStorage.getItem('fmod') || '{"m":"Opus 5.6","e":"Alto"}');
const MODELO = () => { const x = leeMod(); return { ...x, texto: x.m + ' ' + x.e }; };
window.etiqueta = () => MODELO().texto;
const ponMod = x => { localStorage.setItem('fmod', JSON.stringify({ ...leeMod(), ...x })); E.set({ menu: false, sub: false, mv: Math.random() }); };

/* ---------- Fichas de archivo ---------- */
class FichaSombra extends HTMLElement {
  connectedCallback() {
    const r = this.attachShadow({ mode: this.getAttribute('modo') });
    r.innerHTML = `<div style="border:1px solid #ccc;border-radius:12px;padding:8px;width:170px;background:#f3f3f3"><b></b><small style="display:block"></small><span>TXT</span><button aria-label="Quitar">x</button></div>`;
    r.querySelector('b').textContent = this.getAttribute('n'); r.querySelector('small').textContent = this.getAttribute('l') + ' líneas';
    r.querySelector('button').onclick = () => this.dispatchEvent(new CustomEvent('quitar', { bubbles: true, composed: true }));
  }
}
customElements.define('ficha-sombra', FichaSombra);
const caja = { border: '1px solid #ccc', borderRadius: 12, padding: 8, width: 170, flex: 'none', background: '#f3f3f3' };
function Ficha({ a, fija }) {
  const [enc, setEnc] = useState(false), ref = useRef();
  const n = a.file_name.replace(/\.txt$/, ''), F = OPC.ficha;
  useEffect(() => { const e = ref.current; if (!e) return; const q = () => quitar(a.id); e.addEventListener('quitar', q); return () => e.removeEventListener('quitar', q); }, []);
  if (F === 'sombra' || F === 'sombracerrada') return <ficha-sombra ref={ref} modo={F === 'sombra' ? 'open' : 'closed'} n={n} l={a.lineas || 7} />;
  const nombre = F === 'partido' ? <><span>{n.slice(0, 9)}</span><span>{n.slice(9)}</span></> : F === 'guion' ? n.replace(/-/g, '\u2011') : F === 'invisible' ? n.replace(/-/g, '-\u200b') : F === 'atributo' ? <span className="nom" data-nombre={n} /> : n;
  const quita = fija ? null : F === 'hover' && !enc ? null : <button type="button" aria-label={F === 'mudo' ? undefined : 'Quitar ' + (F === 'guion' ? 'archivo' : '')} onClick={F === 'puntero' ? undefined : () => quitar(a.id)} onPointerDown={F === 'puntero' ? () => quitar(a.id) : undefined}><svg width="10" height="10"><path d="M0 0L10 10" stroke="#000" /></svg></button>;
  return <div style={{ display: 'contents' }}><div className="ficha" style={caja} onPointerEnter={() => setEnc(true)} onPointerLeave={() => setEnc(false)}>
    <button type="button" className="abre"><div className="truncate">{nombre}</div><div className="text-xs">{a.lineas || 7} líneas</div><div className="tipo">TXT</div></button>{quita}</div></div>;
}
function Bandeja() {
  const adj = usa(s => s.adj);
  return <div className="_lvj02">{adj.length > 0 && <div style={{ display: 'contents' }}><div className="bandeja" role="list" style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: 12 }}>{adj.map((a, i) => <Ficha key={OPC.ficha === 'remonta' ? uid() : a.id} a={a} />)}</div></div>}</div>;
}

/* ---------- Caja de escribir ---------- */
function Caja({ inicio }) {
  const donde = useRef(), ed = useRef(), arch = useRef();
  const [texto, setTexto] = useState(''), gen = usa(s => s.gen);
  usa(s => s.mv);
  const ult = useRef(''); ult.current = texto;
  const accion = useRef();
  accion.current = () => enviar(OPC.envio === 'estado' ? texto : ed.current.getText({ blockSeparator: OPC.separador }), () => ed.current.commands.clearContent(true));
  useEffect(() => {
    const e = ed.current = new Editor({
      element: donde.current, autofocus: 'end', content: '',
      extensions: [Document, Paragraph, Text, HardBreak, UndoRedo, Placeholder.configure({ placeholder: inicio ? 'Escribe / para ver las Skills' : 'Responder' }),
        Extension.create({ name: 'envio', addKeyboardShortcuts() { return { Enter: () => { if (matchMedia('(pointer: coarse)').matches) return false; accion.current(); return true; } }; } })],
      editorProps: {
        attributes: { id: 'box', role: 'textbox', 'data-testid': 'chat-input', 'aria-label': 'Escriba su consulta para Claude' },
        handlePaste: (v, ev) => {
          const d = ev.clipboardData; if (!d) return false;
          if (d.files && d.files.length) { meter([...d.files]); return true; }
          const t = d.getData('text/plain');
          if (t.length >= 4000) { meter([new File([t], 'PASTED.txt', { type: 'text/plain' })]); return true; }
          return false;
        }
      },
      onUpdate: ({ editor }) => setTexto(editor.getText({ blockSeparator: OPC.separador }))
    });
    window.__editor = e;
    return () => e.destroy();
  }, []);
  const m = MODELO();
  return <form className="_lvj0vh" onSubmit={e => e.preventDefault()}><fieldset className="_of10s" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
    <div className="_of10g" role="presentation" style={{ border: '1px solid #bbb', borderRadius: 20, background: '#fff' }}>
      <Bandeja />
      <div className="_of10w" style={{ position: 'relative', padding: 12 }}>
        <div className="_of10v font-normal"><div className="_f9l01"><div className="_f9l0v docked-editor" role="presentation"><div><div ref={donde} style={{ display: 'contents' }} /><div /><div><div /></div></div></div></div></div>
        <span className="_of10i font-normal" aria-hidden="true" style={{ position: 'absolute', visibility: 'hidden', pointerEvents: 'none', left: 0, top: 0, maxWidth: 200, overflow: 'hidden', height: 1 }}>{texto}</span>
      </div>
      <div style={{ display: 'contents' }}><div style={{ display: 'flex', justifyContent: 'space-between', padding: 8 }}>
        <div><input ref={arch} type="file" multiple style={{ display: 'none' }} onChange={e => { const f = [...e.target.files]; e.target.value = ''; meter(f); }} /><button type="button" aria-label="Añadir archivos, conectores y más" onClick={() => arch.current.click()}>+</button></div>
        <div style={{ display: 'flex', gap: 6 }}><button type="button" aria-label="Usar el modo de voz">♫</button>{gen ? <button type="button" aria-label="Detener respuesta">■</button> : <button type="button" aria-label="Enviar mensaje" onClick={() => accion.current()}>↑</button>}</div>
      </div></div>
    </div>
    <div className="_of106" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: 6 }}><div /><a className="_lvj0ye" href="https://support.claude.com/es/">Claude es IA</a><div>
      <button id="base-ui-_r_x_" className="shell-button select-none" type="button" data-testid="model-selector-dropdown" aria-expanded={E.get().menu} aria-haspopup="menu" onClick={() => E.set(s => ({ menu: !s.menu, sub: false }))}><span className="flex flex-wrap items-baseline"><span className="truncate">{m.m}</span> <span className="shrink-0 whitespace-pre text-secondary">{m.e}</span></span></button>
      <button className="shell-button select-none" type="button" aria-expanded="false" aria-haspopup="menu"><span>Automático</span></button></div></div>
  </fieldset></form>;
}
const CAJA = { background: '#fff', border: '1px solid #999', padding: 6, width: 210 };
function Fila({ x, m }) {
  const apagada = x === 'Fable 5.2' && OPC.fable === 'apagado';
  const pon = () => apagada ? null : x === 'Fable 5.2' && OPC.fable === 'pregunta' ? E.set({ menu: false, sub: false, pregunta: x }) : ponMod({ m: x, e: 'Medio' });
  return <div role="menuitemradio" className="cds-reset cds-list-row cds-menu-row" data-model-id={idMod(x)} aria-checked={m.m === x} aria-disabled={apagada || undefined} data-disabled={apagada ? '' : undefined} tabIndex={-1} onClick={pon}>
    <span className="flex flex-1 flex-col min-w-0"><span className="truncate"><span className="flex min-w-0 items-center"><span className="truncate">{x}</span></span></span><span className="text-xs">Para tareas</span></span></div>;
}
function MenuModelo() {
  const ab = usa(s => s.menu), sub = usa(s => s.sub), [todo, setTodo] = useState(false); usa(s => s.mv);
  useEffect(() => { if (!ab) return setTodo(false); const t = OPC.menu === 'partes' ? setTimeout(() => setTodo(true), OPC.retraso) : setTodo(true); const k = e => { if (e.key === 'Escape') E.set({ menu: false, sub: false }); }; document.addEventListener('keydown', k); return () => { clearTimeout(t); document.removeEventListener('keydown', k); }; }, [ab]);
  if (!ab) return null;
  const m = leeMod(), otras = MODS.filter(x => x !== m.m);
  return createPortal(<div id="_r_ih_"><div className="cds-root pointer-events-auto"><div role="presentation" /><div className="cds-popup-room-beside" role="presentation" style={{ position: 'fixed', right: 20, bottom: 70 }}><span />
    <div role="menu" className="grow cds-reset" data-open="" data-cds-list="" style={CAJA}><div className="cds-menu-scroller overflow-y-auto"><div role="group"><Fila x={m.m} m={m} />{todo && <>
      {OPC.fable !== 'normal' && <button type="button">Fable se paga con créditos de uso</button>}
      {otras.map(x => <Fila key={x} x={x} m={m} />)}</>}</div>
      {todo && <><div role="menuitem" aria-haspopup="menu" aria-expanded={sub === 'e'} tabIndex={-1} onPointerEnter={() => E.set({ sub: 'e' })} onMouseEnter={() => E.set({ sub: 'e' })}>Esfuerzo <span>{m.e}</span></div>
      <div role="menuitem" aria-haspopup="menu" aria-expanded={sub === 'm'} tabIndex={-1} onPointerEnter={() => E.set({ sub: 'm' })} onMouseEnter={() => E.set({ sub: 'm' })}>Más modelos</div></>}</div></div></div></div>
    {sub && <div role="menu" style={{ ...CAJA, position: 'fixed', right: 260, bottom: 70 }}>{sub === 'e' ? NIV.map(x => <div key={x} role="menuitemradio" aria-checked={m.e === x} tabIndex={-1} onClick={() => ponMod({ e: x })}>{x}</div>) : MAS.map(x => <Fila key={x} x={x} m={m} />)}</div>}
  </div>, document.getElementById('portal-root'));
}
// La ventana que abre Claude cuando un modelo se paga aparte
function Pregunta() {
  const x = usa(s => s.pregunta); if (!x) return null;
  return createPortal(<div role="dialog" aria-label="Créditos de uso" style={{ position: 'fixed', left: 400, top: 200, background: '#fff', border: '1px solid #999', padding: 20 }}><h2>{x} se paga con créditos de uso</h2>
    <button type="button" id="creditos" onClick={() => { window.__pagado = true; E.set({ pregunta: null }); ponMod({ m: x, e: 'Medio' }); }}>Usar créditos</button><button type="button" id="cancelar" onClick={() => E.set({ pregunta: null })}>Cancelar</button></div>, document.getElementById('portal-root'));
}

/* ---------- Mensajes ---------- */
function Mio({ x }) {
  const ps = OPC.burbuja === 'uno' ? [x.t] : x.t.split(/\n{2,}/);
  return <div className="shell-turn" data-testid="transcript-row"><article className="group group/message-row" role="article"><h3 className="sr-only">Tú</h3>
    {x.f && x.f.length > 0 && <div style={{ display: 'contents' }}><div className="adjuntos" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>{x.f.map((n, i) => <Ficha key={i} fija a={{ id: 'e' + i, file_name: n.replace('PUENTE1', 'puente-contexto.txt').replace('PUENTE2', 'puente-desde-gemini.txt'), lineas: 7 }} />)}</div></div>}
    <div className="group/message-row flex w-full min-w-0"><div className="cds-message-bubble group/bubble" style={{ background: '#eee', borderRadius: 14, padding: '8px 14px', marginLeft: 'auto', maxWidth: '75%' }}><div className="ground-next cds-message-foldable"><div className="cds-user-message-body"><div className="_zpz02" data-testid="user-message">{ps.map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>)}</div></div></div></div>
      <div className="flex items-center select-none" data-testid="user-message-actions"><button type="button">⋯</button></div></div></article></div>;
}
function Suyo({ x }) {
  const bl = x.t.split(/\n{2,}/);
  return <div className="shell-turn" data-testid="transcript-row"><article className="group" role="article"><div className="group/message-row relative flex w-full" data-testid="assistant-message"><h3 className="sr-only select-none">Claude</h3><div className="flex min-w-0 flex-col gap-5"><div><div className="_46504">{bl.map((b, i) => {
    const l = b.split('\n');
    if (l.length > 1 && OPC.respuesta === 'lista') return <ul key={i}>{l.map((y, j) => <li key={j}>{y}</li>)}</ul>;
    if (l.length > 1 && OPC.respuesta === 'parrafos') return <React.Fragment key={i}>{l.map((y, j) => <p key={j} className="wrap-break-word">{y}</p>)}</React.Fragment>;
    return <p key={i} className="wrap-break-word">{l.map((y, j) => <React.Fragment key={j}>{j > 0 && <br />}{y}</React.Fragment>)}</p>;
  })}</div></div></div><div className="cds-message-actions-outset"><div className="flex items-center" data-testid="message-actions"><button type="button">Copiar</button></div></div></div></article></div>;
}

/* ---------- Página ---------- */
function App() {
  const s = usa(x => x), id = (s.ruta.match(/^\/chat\/([\w-]+)/) || [])[1];
  if (s.rota) return <div id="rota">La página se ha roto: borrador incoherente</div>;
  const N = (p, t) => <div className="_lvj00 sb-row group"><a href={p} onClick={e => { e.preventDefault(); ir(p); }}><span>{t}</span></a></div>;
  return <><div className="_lvj0n" style={{ display: 'flex', height: '100vh' }}>
    <aside className="_lvj0s dframe-root" style={{ width: 240, flex: 'none', background: '#f5f4ef', padding: 10 }}><div className="dframe-sidebar" data-testid="sidebar"><nav>{N('/new', 'Nuevo chat')}{N('/chat/abc', 'Plan running')}{N('/chat/viejo', 'puente-contexto y otras cosas')}{N('/project/p1', 'Proyecto Viaje')}</nav></div></aside>
    <div className="_lvj0x" style={{ flex: 1, minWidth: 0 }}><div className="_lvj0i" style={{ height: '100%' }}><div id="page" style={{ display: 'none' }} /><div className="_r690x" />
      {id
        ? <main id="main-content" className="_lvj0e _lvj0m" data-testid="chat-column" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}><header role="toolbar" data-testid="chat-header"><h2 role="presentation"><button type="button"><span>Chat</span></button></h2></header>
          <div className="_lvj0g" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}><div role="feed" data-testid="transcript-list" style={{ flex: 1, overflow: 'auto', padding: 20 }}><div><div className="shell-turn" /><div className="shell-turn" />{s.conv.map((x, i) => x.r === 'u' ? <Mio key={i} x={x} /> : <Suyo key={i} x={x} />)}</div></div>
            <div id="dock" className="_lvj0q" style={{ padding: 20 }}><Caja key={id} /></div></div></main>
        : <main className="_lvj00i _lvj0m" style={{ height: '100%', display: 'grid', placeContent: 'center' }}><header role="toolbar"><a role="button" href="/new?incognito=true">◌</a></header><div className="_lvj0aw"><div className="_lvj0na" style={{ width: 680 }}><div data-testid="greeting"><span className="select-none">Buenas noches</span></div><div style={{ display: 'contents' }}><div style={{ display: 'contents' }}><Caja key="new" inicio /></div></div></div></div></main>}
    </div></div></div><MenuModelo /><Pregunta />
    {createPortal(<><span className="sr-only" role="status" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}><span>{s.voz}</span></span>{s.toast && <div className="cds-toast-viewport" role="region"><div className="cds-toast" role="dialog" style={{ position: 'fixed', top: 10, right: 10, background: '#fff', border: '1px solid #999' }}><h2 className="cds-toast-title"><span>{s.toast}</span></h2></div></div>}</>, document.getElementById('avisos'))}</>;
}
if (OPC.quitacss) new MutationObserver(ms => { for (const x of ms) for (const n of x.addedNodes) if (n.tagName === 'STYLE' && !n.id) n.remove(); }).observe(document.head, { childList: true });
createRoot(document.getElementById('root')).render(<App />);
abrirRuta();
