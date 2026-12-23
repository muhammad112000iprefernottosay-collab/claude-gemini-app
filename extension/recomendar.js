// Qué modelo y esfuerzo recomendar para lo que se está escribiendo. Todo ocurre aquí, en el navegador:
// no se envía nada a ningún sitio ni gasta uso.
//
// 1. El mensaje se parte en frases y cada una se clasifica con un modelo pequeño (pesos.js), entrenado
//    con las frases de pruebas/recomendador. Tipos:
//      d dato o saludo · f fácil · n normal · p duda sobre lo anterior · s «dale, sigue» · q «no funciona»
//      t trabajo · x delicado (salud, dinero, leyes) · g proyecto o investigación
// 2. nivel() junta las frases con lo que ya se estaba haciendo en el chat y da un nivel de 0 a 6.
const RECOMENDAR = (() => {
  const ABREV = { q: 'que', k: 'que', ke: 'que', d: 'de', t: 'te', m: 'me', x: 'por', xq: 'porque', xk: 'porque', pq: 'porque', porq: 'porque', porke: 'porque', tmb: 'tambien', tb: 'tambien', tmbn: 'tambien', dl: 'del', cm: 'como', cn: 'con', dnd: 'donde', kien: 'quien', aunq: 'aunque', asiq: 'asi que', pa: 'para', pal: 'para el', na: 'nada', to: 'todo', toy: 'estoy', ta: 'esta', aki: 'aqui', bn: 'bien', msj: 'mensaje', ns: 'no se', nc: 'no se', nse: 'no se', pto: 'puto', ptos: 'putos', pta: 'puta', ptas: 'putas', jdr: 'joder', cuant: 'cuanto', cuales: 'cual', quienes: 'quien', actus: 'actualizaciones', actu: 'actualizacion', info: 'informacion', compu: 'ordenador', pls: '', plis: '', please: '', porfa: '', porfavor: '', bro: '', brother: '', tio: '', tia: '', hermano: '', hno: '', colega: '', macho: '', chaval: '', oye: '', hey: '', ey: '', claude: '', xd: '', xdd: '', jaja: '', jajaja: '', sabes: '', joder: '', coño: '', cono: '', cojones: '', puto: '', puta: '', putos: '', putas: '', hostia: '' };
  function normal(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/([a-z])\1{2,}/g, '$1').replace(/\d+([.,]\d+)*/g, '#')
      .replace(/https?:\S+/g, ' enlace ').replace(/[^a-z#%+*/=]+/g, ' ')
      .replace(/[a-z]+/g, w => (w in ABREV ? ABREV[w] : w)).replace(/\s+/g, ' ').trim();
  }
  // Rasgos de una frase: palabras, parejas de palabras y trozos de 3 a 5 letras
  function rasgos(n) {
    const s = new Set(), p = n.split(' ').filter(Boolean);
    p.forEach((w, i) => { s.add('w' + w); if (i) s.add('b' + p[i - 1] + ' ' + w); });
    if (p.length) { s.add('i' + p[0]); if (p[1]) s.add('i' + p[0] + ' ' + p[1]); s.add('l' + Math.min(9, Math.ceil(p.length / 2))); }
    for (const w of p) { const x = ' ' + w + ' '; for (let k = 3; k <= 5; k++) for (let i = 0; i + k <= x.length; i++) s.add('c' + x.slice(i, i + k)); }
    return s;
  }
  const M = typeof PESOS !== 'undefined' ? PESOS : null;
  let mapa = null;
  function cargar() {
    const b = atob(M.w), C = M.clases.length; mapa = new Map();
    M.v.split('\n').forEach((k, i) => { const a = new Array(C); for (let c = 0; c < C; c++) { const x = b.charCodeAt(i * C + c); a[c] = (x > 127 ? x - 256 : x) * M.e; } mapa.set(k, a); });
  }
  // Probabilidad de cada tipo para una frase
  function clasifica(frase) {
    if (!mapa) cargar();
    const C = M.clases.length, z = M.b.slice(); let n = 0; const hay = [];
    for (const r of rasgos(normal(frase))) { const a = mapa.get(r); if (a) { n++; hay.push(a); } }
    const k = n ? 1 / Math.sqrt(n) : 0;
    for (const a of hay) for (let c = 0; c < C; c++) z[c] += a[c] * k;
    const mx = Math.max(...z), e = z.map(x => Math.exp(x - mx)), t = e.reduce((x, y) => x + y, 0), out = {};
    M.clases.forEach((c, i) => { out[c] = e[i] / t; });
    return out;
  }
  const mejor = p => Object.keys(p).reduce((a, b) => (p[b] > p[a] ? b : a));

  /* ---------- Señales claras, que mandan sobre el modelo ---------- */
  const FIN = '(me|lo|la|los|las|melo|mela|nos)?';
  const CREAR = '(crea|haz|disena|programa|desarrolla|construye|monta|genera|escribe|crear|hacer|disenar|programar|desarrollar|construir|montar|generar|escribir)' + FIN + '|create|build|make|write|design|develop';
  // Cosas que, si se piden, son un proyecto entero…
  const OBRA = '(videojuegos?|juegos?|minijuego|app|apps|aplicacion|aplicaciones|web|webs|pagina web|paginas web|sitio|sitio web|tienda online|plataforma|red social|software|extension|bot|bots|sistema de|chatbot|simulador|novela|libro|tesis|tfg|tfm|curso completo|plan de negocio|negocio|empresa|startup|game|website|landing page|platform|novel|book)';
  // …salvo que se pida algo corto sobre ellas
  const CORTO = '(resumen|resumir|correo|email|mail|mensaje|frase|frases|titulo|titulos|lista|chiste|poema|tweet|post|descripcion|nombre|nombres|tabla|esquema|caso|receta|parrafo|biografia|bio|pie de foto|caption|summary|list|joke|title|message|paragraph|pregunta|preguntas|ejemplo|resena|review)';
  const ENTRE = '( [a-z#]+){0,';
  const RE_OBRA = new RegExp('\\b((' + CREAR + ')' + ENTRE + '3}|(quiero|quisiera|necesito|me gustaria|tengo pensad[oa]|vamos a)( (tener|un|una|mi|otro|otra|nuevo|nueva)){1,3}|i want an?|i need an?) ' + OBRA + '\\b');
  const RE_CORTO = new RegExp('\\b(' + CREAR + ')' + ENTRE + '2} ' + CORTO + '\\b');
  const QUEJA = /\b((sigue|sigo|siguen|vuelve|vuelven|vuelvo) (a )?(sin|igual|mal|fallando|viendo|saliendo|apareciendo|mostrando|dando|pasando|salir|fallar|aparecer)|(no|ni) (me |se |te )?(funciona|funcionan|va|sirve|arranca|abre|carga|esta funcionando|esta arreglad[oa]|ha arreglado|ha cambiado)|ningun[oa] (de .{0,30})?(funciona|funcionan|va|sirve)|(el mismo|otra vez el|otro) (error|fallo)|(still|not) working|same error)\b/;
  const EXPLICA = /\b(explic(a|ar|as|alo|amelo|arlo|armelo|ame)|aclar(a|ar|alo|amelo)|mas (claro|facil|sencillo|despacio)|(no|ni) (lo |te )?(entiendo|entendi|entendido)|a que( [a-z]+)? te refieres|que quieres decir|que significa eso|no me entero)\b/;
  const DELICADO = /\b(dosis|medicament\w*|medicinas?|pastillas?|ibuprofeno|paracetamol|aspirinas?|antibiotic\w*|jarabe|vacun\w*|sintomas?|enferm\w*|embaraz\w*|dolor(es)?|duelen?|fiebre|tos|sangr\w*|alergi\w*|hospital|urgencias|medicos?|suicid\w*|autolesi\w*|drogas?|alcohol|ansiedad|depresi\w*|depre|triste\w*|llorar|estres|denunci\w*|multas?|abogad\w*|legal(es|mente)?|ilegal|ley|leyes|juicios?|juzgado|contratos?|clausula|despidos?|despedid[oa]|despedir|impuestos?|hacienda|la renta|declar\w*|irpf|iva|autonomos?|paro|nomina|inver\w*|hipotecas?|prestamos?|deudas?|ahorros|acciones|fondos?|cripto\w*|bitcoins?|oro|estafa\w*|robado|hackeado|herencia|desahuci\w*|casero|fianza|divorci\w*|custodia|acos\w*|amenaz\w*|pega|accidente|seguro|dose|medication|pills?|symptoms?|pain|pregnan\w*|fever|lawyers?|sue|lawsuit|tax(es)?|invest\w*|mortgage|depressed|anxiety|landlord|fired)\b/;
  function ajusta(p, frase) {
    const n = normal(frase), w = n.split(' ').length, q = { ...p };
    if (RE_OBRA.test(n) && !RE_CORTO.test(n) && !/\b(haz|hacer|make) que\b/.test(n)) q.g += 3;
    if (QUEJA.test(n) && w <= 24) q.q += 2;
    if (EXPLICA.test(n) && w <= 14 && q.t < 0.8) q.p += 1.5;
    if (DELICADO.test(n)) q.x = q.x * 1.6 + 0.1; else q.x *= 0.3;
    if (/\u0001/.test(frase) && w <= 3) { q.p += q.s; q.s = 0; }
    const t = Object.values(q).reduce((a, b) => a + b, 0);
    for (const k in q) q[k] /= t;
    return q;
  }

  /* ---------- El mensaje entero ---------- */
  function frases(texto) {
    const out = [];
    // \u0001 marca que la frase era una pregunta
    for (let s of String(texto || '').replace(/```[\s\S]*?(```|$)/g, ' ').replace(/https?:\/\/\S+/g, ' enlace ').replace(/\?+/g, ' \u0001?').split(/\.{2,}|…|[.!;](?=\s|$)|\?|\n+|[¿¡]/)) {
      s = s.trim(); if (!normal(s)) continue;
      const w = s.split(/\s+/);
      if (w.length <= 22) { out.push(s); continue; }
      let a = [];
      for (const x of s.split(/,|\s(?=(?:y|e|pero|asi q|asi que|asiq|ademas|además|luego|despues|después|aparte|por cierto|tmb|también|tambien|and|but|then)\s)/i)) { a.push(x.trim()); if (a.join(' ').split(/\s+/).length >= 7) { out.push(a.join(' ')); a = []; } }
      if (a.length) { if (out.length && a.join(' ').split(/\s+/).length < 4) out[out.length - 1] += ' ' + a.join(' '); else out.push(a.join(' ')); }
    }
    return out.slice(0, 40);
  }
  const BASE = { d: 0, f: 1, n: 2, p: 2, s: 2, q: 4, t: 4, x: 4, g: 6 };
  const CARGA = /\b(al maximo|lo mejor (posible|que puedas)|perfect[oa]|sin (ningun )?fallos?|sin errores|a fondo|en profundidad|tomate (el|tu) tiempo|muy importante|hazlo bien|bien hecho|por el amor de dios|de una vez)\b/;
  const RAPIDO = /\b(responde (de forma )?(corta|corto|rapido)|en (una|dos) (linea|lineas|palabra|palabras|frase|frases)|solo dime|sin mas|respuesta corta|en corto|si o no|short answer|quick question)\b/;
  // chat: { nivel: 0-6 } de lo que ya se estaba haciendo. adjunto: el mensaje lleva un archivo tuyo.
  // Devuelve { nivel, tipo, porque }
  function mensaje(texto, { chat = 0, adjunto = false } = {}) {
    const crudo = String(texto || '').trim(), todo = normal(crudo);
    if (!crudo) return null;
    const cod = /```|[{};]\s*\n|<\/?[a-z]+[^>]*>|\bfunction\b|\bdef \w+\(|=>/.test(crudo);
    if (!todo) return { nivel: Math.max(chat >= 4 ? 4 : 2, adjunto ? 2 : 0), tipo: 'p', porque: 'mensaje suelto' };
    const cuenta = /^[\d\s+\-*/x×÷^%().,=]+$/.test(crudo) && /\d/.test(crudo);
    if (cuenta) return { nivel: 1, tipo: 'f', porque: 'una cuenta' };
    if (/^(hola|holi|buenas( tardes| noches)?|buenos dias|que tal( estas)?|(muchas |mil |ok |vale |perfecto )?gracias|hello|hi|thanks|thank you|good (morning|night)|adios|hasta (luego|manana))( (hola|que tal( estas)?|como (estas|va)|gracias))*$/.test(todo)) return { nivel: 0, tipo: 'd', porque: 'un saludo' };
    const L = frases(crudo).map(f => { const p = ajusta(clasifica(f), f), n = normal(f).split(' ').length; return { f, p, k: mejor(p), n }; });
    if (!L.length) return { nivel: 2, tipo: 'n', porque: 'mensaje normal' };
    const palabras = todo.split(' ').length, pesadas = L.filter(x => (x.p.t || 0) + (x.p.g || 0) + (x.p.q || 0) > 0.55);
    // La frase que manda es la que más exige, si está clara
    let tipo = 'd', nivel = -1;
    for (const x of L) {
      let v = 0; for (const c in x.p) v += x.p[c] * BASE[c];
      const claro = x.p[x.k] >= 0.45 ? BASE[x.k] : v;
      const peso = x.n <= 2 && L.length > 2 ? claro * 0.8 : claro;
      if (peso > nivel) { nivel = peso; tipo = x.k; }
    }
    const solo = L.length === 1 || L.every(x => x.k === L[0].k);
    let porque = { d: 'un dato rápido', f: 'algo sencillo', n: 'una consulta normal', p: 'una duda sobre lo que hablamos', s: 'seguimos con lo que estábamos', q: 'algo no ha salido bien', t: 'trabajo que hay que pensar', x: 'un tema delicado', g: 'un proyecto o una investigación' }[tipo];
    // Lo que depende del chat
    if (tipo === 's') nivel = Math.max(2, chat);
    else if (tipo === 'q') nivel = Math.max(4, Math.min(6, chat + 1));
    else if (tipo === 'p') nivel = chat >= 5 ? 3 : 2;
    else if (tipo === 'n' && chat >= 5) { nivel = 3; }
    else if (tipo === 't' && chat >= 5) { nivel = 5; porque = 'un cambio dentro de un proyecto grande'; }
    // Mensajes largos o con varias cosas que hacer: hace falta más
    if (pesadas.length >= 3 || (pesadas.length >= 2 && palabras > 45)) { nivel = Math.max(nivel, 4) + 1; porque = 'varias cosas que arreglar o hacer'; }
    else if (palabras > 110 && nivel >= 2) nivel += 1;
    if (cod && nivel < 4) { nivel = 4; tipo = 't'; porque = 'hay código'; }
    if (nivel >= 3.5 && 'tqgs'.includes(tipo) && CARGA.test(todo)) nivel += 1;
    if (RAPIDO.test(todo) && solo && nivel < 4) nivel = Math.max(0, nivel - 1);
    if (adjunto && nivel < 2) { nivel = 2; porque = 'lleva un archivo'; }
    return { nivel: Math.max(0, Math.min(6, Math.round(nivel))), tipo, porque };
  }
  // De qué va el chat: el nivel de tus últimos mensajes, dando menos peso a los de hace rato
  function chat(textos, extra = 0) {
    let n = 0;
    textos.forEach(t => { const m = mensaje(t, { chat: Math.round(n) }); if (!m) return; n = Math.max(m.nivel, n >= 4 ? n - 0.34 : n - 0.8); });
    return Math.max(extra, Math.round(n));
  }
  return { normal, rasgos, clasifica: f => ajusta(clasifica(f), f), crudo: clasifica, mejor, frases, mensaje, chat, get listo() { return !!M; } };
})();
