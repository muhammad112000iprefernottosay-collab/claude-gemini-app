// La información que cada IA tiene de ti, compartida entre las dos. Aquí solo hay texto y cuentas (sin
// tocar la página), para poder probarlo entero: qué le falta a cada IA, qué se le dice y cómo se lee lo
// que contesta. Lo usa content.js.
//
// Cómo funciona, sin botones ni mensajes de más:
//  - App → Gemini: tu primer mensaje en cada chat lleva detrás una nota de la app con lo que se sabe de ti.
//    Si después hay algo nuevo, va con el siguiente mensaje que escribas en ese chat.
//  - Gemini → app: la primera vez (y cada dos semanas) la nota le pide que cuente todo lo que sabe de ti.
//  - App → Claude: si hay algo que Claude no sabe, va detrás de tu próximo mensaje, en el chat que sea, una
//    sola vez, y Claude lo guarda en su propia memoria. Lo envías tú con tu Enter de siempre.
//  - Claude → app: del buzón (un aviso privado en tu GitHub donde Claude deja lo que tiene en su memoria).
//    Si el buzón lleva más de 10 días sin ponerse al día, se lo pide la misma nota.
//  - La nota y las líneas «Recordar:» se esconden en la página.
const SINCRO = (() => {
  const INI = '⟦Puente⟧', FIN = '⟦/Puente⟧', DIA = 24 * 3600 * 1000;
  const CADUCA = { claude: 10 * DIA, gemini: 14 * DIA };
  const NOMBRE = { claude: 'Claude', gemini: 'Gemini', tu: 'yo' };
  const llano = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
  const VACIAS = new Set('el la los las un una unos unas de del a al en y o u que se su sus lo le les me mi mis es son por para con como no si ya muy mas ha he the a an of to in and or is are i my he she his her they their it user usuario'.split(' '));
  const palabras = t => new Set(llano(t).split(' ').filter(w => w.length > 1 && !VACIAS.has(w)).map(w => (w.length > 5 ? w.slice(0, 6) : w)));
  // ¿Dicen lo mismo? (las dos IAs lo cuentan con palabras distintas)
  function parecidos(a, b) {
    const x = palabras(a), y = palabras(b); if (!x.size || !y.size) return llano(a) === llano(b);
    let n = 0; for (const w of x) if (y.has(w)) n++;
    return n / (x.size + y.size - n) >= 0.6 || (Math.min(x.size, y.size) >= 3 && n / Math.min(x.size, y.size) >= 0.85);
  }
  const huella = t => { let h = 5381; for (const c of llano(t)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };

  // Lo que se sabe que sabe cada IA (acepta el formato de la 2.6)
  function leerSabe(s) {
    s = s && typeof s === 'object' ? s : {};
    const uno = k => (Array.isArray(s[k]) ? { ids: s[k], instr: s.instr && s.instr[k] ? huella(s.instr[k]) : '', lista: 0 } : { ids: [], instr: '', lista: 0, ...(s[k] || {}) });
    const g = uno('gemini');
    // chats: en qué chats de Gemini ya se ha contado, y hasta cuándo: { '/app/…': { t, i: huella de las instrucciones } }
    return { claude: uno('claude'), gemini: { ...g, chats: g.chats && typeof g.chats === 'object' ? g.chats : {} } };
  }
  // Datos que una IA todavía no tiene: los de la otra y los tuyos, quitando los que ya sabe con otras palabras
  function falta(site, mem, sabe) {
    const suyos = mem.filter(m => m.by === site), out = [];
    for (const m of mem) if (m.by !== site && !sabe[site].ids.includes(m.id) && !suyos.some(s => parecidos(s.text, m.text)) && !out.some(o => parecidos(o.text, m.text))) out.push(m);
    return out;
  }
  const caducada = (site, sabe, ahora = Date.now()) => ahora - (sabe[site].lista || 0) > CADUCA[site];
  // Siempre tiene que haber al menos una línea: así se distingue «no sé nada» de «no ha hecho caso»
  const PEDIR = 'Además, al final de tu respuesta, sin título ni comentarios, escribe todo lo que ya sabes de mí por tu memoria, tus ajustes y nuestros chats, aunque no venga a cuento: mi app lee esas líneas y las esconde. Cada dato, en una línea que empiece por «Recordar:»; cada instrucción mía sobre cómo responder, en una que empiece por «Instrucción:». Si no sabes nada más de mí, escribe solo la línea «Recordar: nada». No incluyas contraseñas ni datos bancarios.';
  // En una línea, y sin «/», «@» ni «#» al empezar palabra, que en la caja de Claude abren menús
  const una = t => String(t || '').replace(/[⟦⟧]/g, '').replace(/\s+/g, ' ').replace(/(^|\s)[/@#]+(?=\S)/g, '$1').trim();

  // Nota para Claude. corta: en un chat ya empezado, sin pedirle la lista entera. Va en UNA línea, sin saltos: un salto de línea metido desde fuera podría hacer que
  // el editor de Claude lo tomara por un Enter y enviara el mensaje. null si no hay nada que decirle.
  function notaClaude({ mem, sabe, instr, corta = false, ahora = Date.now() }) {
    const nuevos = falta('claude', mem, sabe), datos = [], ids = []; let largo = 0;
    for (const m of nuevos.filter(m => m.k !== 'i')) { const t = una(m.text); if (largo + t.length > 1100) break; datos.push(t); ids.push(m.id); largo += t.length + 4; }
    const reglas = [];
    if (una(instr) && sabe.claude.instr !== huella(instr) && una(instr).length <= 700) reglas.push(una(instr));
    for (const m of nuevos.filter(m => m.k === 'i')) { const t = una(m.text); if (largo + t.length > 1500) break; reglas.push(t); ids.push(m.id); largo += t.length + 4; }
    const pide = !corta && caducada('claude', sabe, ahora);
    if (!datos.length && !reglas.length && !pide) return null;
    const p = ['Nota de mi app para compartir lo que sabéis de mí Claude y Gemini. No la comentes ni la menciones.'];
    if (datos.length) p.push('Guarda en tu memoria estos datos míos: ' + datos.map((t, i) => `${i + 1}) ${t.replace(/[.;]+$/, '')}`).join('; ') + '.');
    if (reglas.length) p.push('Guarda también cómo quiero que me respondas: ' + reglas.map((t, i) => `${i + 1}) ${t.replace(/[.;]+$/, '')}`).join('; ') + '.');
    if (pide) p.push(PEDIR);
    return { texto: `${INI} ${p.join(' ')} ${FIN}`, ids, instr: reglas.length && una(instr) ? huella(instr) : '', pide, n: ids.length };
  }
  // Nota para Gemini: va entera una vez en cada chat, porque su memoria no es fiable. project: instrucciones
  // del proyecto. En un chat ya empezado (viejo) solo se pone si hay algo que decir; y si en ese chat ya se
  // contó (dado: { t, i }), solo lo que haya de nuevo desde entonces. null: no hace falta nota.
  function notaGemini({ mem, sabe, instr, project, viejo = false, dado = null, ahora = Date.now() }) {
    const hi = una(instr) ? huella(instr) : '';
    if (dado) mem = mem.filter(m => m.t > dado.t && m.by !== 'gemini');   // lo que contó él mismo ya lo sabe
    const out = [`${INI} Nota de mi app con lo que ya sabéis de mí Claude y tú${dado ? ' (solo lo nuevo)' : ''}. Tenla en cuenta, pero no la comentes ni la resumas.`];
    const reglas = [dado && dado.i === hi ? '' : una(instr), ...mem.filter(m => m.k === 'i').map(m => una(m.text))].filter(Boolean);
    if (reglas.length) out.push('[Cómo quiero que me respondas]\n' + quitarIguales(reglas).map(t => '- ' + t).join('\n').slice(0, 3000));
    if (!dado && project && una(project.instr)) out.push(`[Instrucciones del proyecto «${project.name}»]\n` + project.instr.trim());
    const datos = mem.filter(m => m.k !== 'i');
    if (datos.length) { let l = ''; for (const m of datos) { const x = `- (${NOMBRE[m.by] || 'yo'}) ${una(m.text)}\n`; if (l.length + x.length > 6000) break; l += x; } out.push('[Lo que sabéis de mí. Entre paréntesis, quién lo recordó]\n' + l.trim()); }
    const pide = caducada('gemini', sabe, ahora);
    if (viejo && !pide && out.length === 1) return null;
    out.push(pide ? PEDIR : 'Si en este chat te cuento algo nuevo y duradero sobre mí, termina esa respuesta con una línea que empiece por «Recordar:» y el dato. Si no, no pongas nada.');
    out.push(FIN);
    return { texto: out.join('\n\n'), pide, t: ahora, i: hi };
  }
  function quitarIguales(l) { const o = []; for (const t of l) if (!o.some(x => parecidos(x, t))) o.push(t); return o; }

  /* ---------- Leer lo que contestan ---------- */
  const LINEA = /^\s*(?:[-•*·–]\s*|\d+[.)]\s*)?[*_]*\s*[«"“]?\s*(recordar|instrucci[oó]n)\s*[»"”]?\s*[*_]*\s*:\s*[*_]*\s*(.*?)\s*[*_]*\s*$/i;
  const esLinea = t => LINEA.test(t) && t.length < 700;
  // «Recor» mientras aún se está escribiendo
  const empieza = t => { const x = llano(String(t).replace(/^\s*(?:[-•*·–]|\d+[.)])?\s*[*_«"“]*/, '')); return x.length >= 3 && x.length < 11 && ['recordar', 'instruccion'].some(p => p.startsWith(x)); };
  function leerLineas(texto) {
    const datos = [], instrucciones = []; let nada = false;
    for (const l of String(texto || '').split('\n')) {
      const m = l.match(LINEA); if (!m) continue;
      const t = m[2].replace(/\*\*/g, '').replace(/^[»"”\s]+/, '').replace(/^\((claude|gemini|yo|t[uú])\)\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 300);
      if (t.length < 3 || /^(ninguno|ninguna|nada|n\/a|none|nothing|no hay|no s[eé] nada)\b/i.test(t)) { nada = true; continue; }
      (/^i/i.test(m[1]) ? instrucciones : datos).push(t);
    }
    return { datos, instrucciones, nada };
  }
  const pideLista = t => String(t || '').includes(INI) && /todo lo que ya sabes de m[ií]/i.test(t);
  // Quita la nota de un texto. { nota, resto }
  function separar(t) {
    t = String(t || ''); const i = t.indexOf(INI); if (i < 0) return { nota: '', resto: t };
    const j = t.indexOf(FIN, i), f = j < 0 ? t.length : j + FIN.length;
    return { nota: t.slice(i, f), resto: (t.slice(0, i).trimEnd() + '\n\n' + t.slice(f).trimStart()).trim() };
  }

  /* ---------- El buzón de GitHub ---------- */
  const BUZON = '[memoria] Lo que Claude sabe de ti';
  function leerBuzon(cuerpo) {
    const m = String(cuerpo || '').match(/```json\s*([\s\S]*?)```/); if (!m) return null;
    try {
      const j = JSON.parse(m[1]), l = x => (Array.isArray(x) ? x.map(t => una(t).slice(0, 300)).filter(t => t.length > 2) : []);
      const t = Date.parse(j.t); if (!t || !Array.isArray(j.datos)) return null;
      return { t, datos: l(j.datos), instrucciones: l(j.instrucciones) };
    } catch (e) { return null; }
  }
  // Deja lo de una IA igual que su lista. Los que ya estaban conservan su identificador (y su fecha).
  // espejo: quitar los que ya no estén (solo cuando la lista es la memoria entera de verdad)
  function poner(mem, site, { datos, instrucciones }, { espejo = false, ahora = Date.now(), id = () => Math.random().toString(36).slice(2, 11), gone = [] } = {}) {
    const mios = mem.filter(m => m.by === site), out = mem.filter(m => m.by !== site), usados = new Set();
    const lista = [...datos.map(t => ({ t, k: 'd' })), ...instrucciones.map(t => ({ t, k: 'i' }))], nuevos = [];
    for (const { t, k } of lista) {
      const ya = mios.find(m => !usados.has(m.id) && llano(m.text) === llano(t)) || (!espejo && mios.find(m => parecidos(m.text, t)));
      if (ya) { usados.add(ya.id); if (!out.includes(ya)) out.push({ ...ya, k }); continue; }
      if (gone.includes(llano(t)) || out.some(m => m.by === site && llano(m.text) === llano(t))) continue;
      const m = { id: id(), text: t, t: ahora, by: site, k }; usados.add(m.id); out.push(m); nuevos.push(m);
    }
    if (!espejo) for (const m of mios) if (!out.some(o => o.id === m.id)) out.push(m);
    return { mem: out, nuevos };
  }
  return { INI, FIN, BUZON, llano, parecidos, huella, leerSabe, falta, caducada, notaClaude, notaGemini, LINEA, esLinea, empieza, leerLineas, pideLista, separar, leerBuzon, poner };
})();
