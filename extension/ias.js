// Panel «Qué IA usar para qué»: en qué destaca cada IA de la app, y qué otras merecen la pena y por qué.
// Aquí solo hay datos y el HTML que los pinta; lo abre content.js. Los datos salen de las páginas de abajo.
// Cuándo y cómo ponerlos al día: MANTENIMIENTO.md, «El panel de las IAs».
//
//   Claude, para qué es cada modelo ... platform.claude.com/docs/en/about-claude/models/choosing-a-model
//   Claude, cuánto gasta cada uno ..... support.claude.com/en/articles/14782391
//   Fable en el plan Pro .............. support.claude.com/es/articles/15424964
//   Claude, esfuerzo .................. platform.claude.com/docs/en/build-with-claude/effort
//   Gemini, modelos y planes .......... support.google.com/gemini/answer/18648722 y /16275805
//   Notas ............................. artificialanalysis.ai/leaderboards/models (cada modelo al máximo)
//   Imágenes, votaciones a ciegas ..... arena.ai/leaderboard/image/text-to-image
//   ChatGPT gratis .................... chatgpt.com/pricing
const IAS = (() => {
  const FECHA = '2026-12-23';
  const TUYAS = [
    {
      id: 'claude', nombre: 'Claude', color: '--c',
      destaca: 'Programar, proyectos largos y escribir bien.',
      mas: 'No crea fotos ni canciones. Para eso, Gemini.',
      modelos: [
        { fam: 'opus', ver: '5.6', nota: 65, para: 'Proyectos largos: programar, investigar y analizar a fondo.', gasto: 'Gasta bastante' },
        { fam: 'sonnet', ver: '5.6', nota: 59, para: 'El día a día: escribir, dudas, resúmenes y código sencillo.', gasto: 'Gasta normal' },
        { fam: 'haiku', ver: '5.5', nota: 34, para: 'Preguntas rápidas y datos sueltos. Es el más veloz.', gasto: 'Gasta poco' },
        { fam: 'fable', ver: '5.2', nota: 62, para: 'Lo más difícil, si Opus no llega. En el plan Pro se paga aparte, con créditos, y en la nota no supera a Opus 5.6.', gasto: 'Se paga aparte' }
      ],
      pie: 'Los anteriores siguen en el selector. Lo normal es usar el último de cada familia.',
      listas: [{
        titulo: 'Esfuerzo: cuánto piensa antes de contestar',
        filas: [
          ['Bajo', 'Charlar y cosas cortas. El más rápido y el que menos gasta.'],
          ['Medio', 'Lo normal. Empieza por aquí.'],
          ['Alto y Extra alto', 'Si Medio se queda corto: fallos difíciles y proyectos grandes.'],
          ['Máximo', 'Lo último. Gasta muchísimo más y a veces no mejora nada.']
        ]
      }]
    },
    {
      id: 'gemini', nombre: 'Gemini', color: '--g',
      destaca: 'Crear imágenes y canciones, y mirar tus cosas de Google.',
      mas: 'Por ejemplo, tu Gmail, tu Drive o un vídeo de YouTube.',
      modelos: [
        { nombre: 'Auto', para: 'Elige solo entre Helium y otro más ligero.', gasto: 'Cuenta gratis' },
        { nombre: 'Helium', nota: 55, para: 'Rápido y bueno para casi todo.', gasto: 'Elegirlo: plan Plus' },
        { nombre: 'Neon', nota: 59, para: 'Pensar a fondo y trabajos complicados.', gasto: 'Plan Pro' },
        { nombre: 'Carbon', nota: 55, para: 'Código avanzado y proyectos muy largos.', gasto: 'Plan Ultra' }
      ],
      pie: 'Si eliges tú el modelo, empieza pensando poco (Bajo). Para algo serio, súbelo a Alto.',
      listas: [{
        titulo: 'Lo que Claude no tiene',
        filas: [
          ['Imágenes', 'Con Nano Banana 3. También gratis.'],
          ['Canciones', 'Gratis, y te las puedes descargar.'],
          ['Gemini Notebook', 'Antes se llamaba NotebookLM. Le das tus apuntes o un PDF y contesta solo con eso; también te lo convierte en audio.']
        ]
      }]
    }
  ];
  const OTRAS = [
    { nombre: 'ChatGPT', web: 'chatgpt.com', nota: 24, de: 'el gratis', para: 'Seguir cuando se te acabe el uso en las dos',
      porque: 'Gratis puedes escribir sin límite. Y sus imágenes ganan a las de Gemini en votaciones a ciegas.',
      ojo: 'Gratis razona bastante peor que las tuyas, y las imágenes van contadas.' },
    { nombre: 'DeepSeek', web: 'chat.deepseek.com', nota: 38, para: 'Mates, lógica y código sin pagar',
      porque: 'De las gratis de esta lista es la que mejor razona. No tiene plan de pago ni publica ningún límite.',
      ojo: 'Guarda tus chats en China y puede entrenar con ellos. No le cuentes nada personal.' },
    { nombre: 'Perplexity', web: 'perplexity.ai', para: 'Comprobar datos en internet',
      porque: 'Pone la fuente al lado de cada frase y ves enseguida de dónde sale. Las búsquedas normales gratis son casi ilimitadas.',
      ojo: 'Gratis, las búsquedas a fondo son muy pocas.' },
    { nombre: 'Grok', web: 'grok.com', nota: 34, de: 'el de pago', para: 'Saber qué se está diciendo ahora en X',
      porque: 'Está conectada a X (Twitter) y lo lee en directo. Para eso no hay otra igual.',
      ojo: 'Gratis va con límite.' },
    { nombre: 'Gemma 4 12B', web: 'ollama.com', para: 'Cosas privadas, sin internet y sin límites',
      porque: 'Se descarga y funciona en tu ordenador: lo que escribes no sale de él. Se usa con el programa Ollama.',
      ojo: 'Es mucho menos lista que las demás y pide una buena gráfica, mejor de 12 GB.' }
  ];
  const NO_HACE_FALTA = '<b>Para canciones no te hace falta otra.</b> La más conocida, Suno, gratis casi no te deja descargarlas. Gemini sí.';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => String(v || '0').split('.').reduce((a, n, i) => a + (+n || 0) / 100 ** i, 0);
  const mayus = t => t[0].toUpperCase() + t.slice(1);
  const nombre = m => m.nombre || mayus(m.fam) + ' ' + m.ver;
  // Modelos de tu cuenta más nuevos que los de aquí: salen sin ficha, y el parte de estado lo dice
  function faltan(lista) {
    const f = {};
    for (const m of TUYAS[0].modelos) f[m.fam] = Math.max(f[m.fam] || 0, num(m.ver));
    return [...new Set(lista || [])].filter(x => { const m = String(x).match(/^(\w+) (\d+(?:\.\d+)?)$/); return m && !(num(m[2]) <= (f[m[1].toLowerCase()] ?? -1)); });
  }

  const css = `
    .ias{width:min(540px,100%)}
    .ias .ph{padding-bottom:4px}
    .ias .body{padding:6px 18px 24px}
    .ia{padding:16px 0 20px;border-bottom:1px solid var(--line)}
    .ia:last-of-type{border-bottom:0}
    .ia h3{display:flex;align-items:center;gap:8px;margin:0;font-size:18px;line-height:1.25;font-weight:700}
    .ia h3 i{width:10px;height:10px;border-radius:50%;background:var(--ac)}
    .ia .des{margin:6px 0 0;font-size:15px;font-weight:600;text-wrap:pretty}
    .ia .mut{margin:2px 0 0;font-size:13px;color:var(--mut);text-wrap:pretty}
    .ia .mods{margin-top:12px}
    .ia .mod{display:grid;grid-template-columns:118px minmax(0,1fr) 40px;gap:4px 14px;padding:10px 0;border-top:1px solid var(--line);align-items:start}
    .ia .mod b{display:block;font-size:14px;line-height:1.35}
    .ia .mod small{display:block;font-size:12px;line-height:1.4;color:var(--mut)}
    .ia .mod p{margin:0;font-size:13.5px;line-height:1.4;text-wrap:pretty}
    .ia .mod .ya{display:block;margin-top:3px;font-size:12px;font-weight:600;color:var(--act)}
    .ia .no{text-align:right;font-variant-numeric:tabular-nums}
    .ia .no span{display:block;height:4px;border-radius:2px;background:var(--line);margin-top:4px;overflow:hidden}
    .ia .no span i{display:block;height:100%;border-radius:2px;background:var(--ac)}
    .ia .pie{margin:2px 0 0;padding-top:10px;border-top:1px solid var(--line);font-size:13px;color:var(--mut);text-wrap:pretty}
    .ia h4{margin:16px 0 4px;font-size:13px;font-weight:700}
    .ia dl{margin:0;display:grid;grid-template-columns:118px minmax(0,1fr);gap:7px 14px;font-size:13.5px;line-height:1.4}
    .ia dt{font-weight:600}
    .ia dd{margin:0;color:var(--ink);text-wrap:pretty}
    .ot{padding:16px 0;border-bottom:1px solid var(--line)}
    .ot .oc{display:flex;align-items:baseline;gap:10px}
    .ot h3{margin:0;font-size:16px;line-height:1.3;font-weight:700}
    .ot .oc small{color:var(--mut);font-size:12px}
    .ot a{margin-left:auto;font-size:13px;color:var(--ink);text-decoration:underline;text-decoration-color:var(--mut);text-underline-offset:3px;white-space:nowrap}
    .ot a:hover{text-decoration-color:var(--ink)}
    .ot .pa{margin:4px 0 0;font-size:14px;font-weight:600;text-wrap:pretty}
    .ot p{margin:4px 0 0;font-size:13.5px;line-height:1.45;text-wrap:pretty}
    .ot p.mal{color:var(--mut)}
    .ias .fin{margin:16px 0 0;font-size:12.5px;line-height:1.5;color:var(--mut);text-wrap:pretty}
    .ias .fin b{color:var(--ink)}
    .ias .fin+.fin{margin-top:8px}
    .ias a:focus-visible,.ias button:focus-visible{outline:2px solid var(--g);outline-offset:2px;border-radius:4px}
    @media (max-width:440px){.ia .mod{grid-template-columns:minmax(0,1fr) 40px}.ia .mod p{grid-column:1/-1;grid-row:2}.ia dl{grid-template-columns:1fr;gap:0}.ia dd{margin-bottom:8px}}`;

  const barra = n => n == null ? '<div></div>' : `<div class="no" title="Nota: ${n} de 100"><b>${n}</b><span><i style="width:${n}%"></i></span></div>`;
  function tarjeta(a, o) {
    const p = a.id === 'claude' ? o.puesto : null, nuevos = a.id === 'claude' ? faltan(o.modelos) : [];
    const fila = m => {
      const ya = p && m.fam === p.fam && m.ver === p.ver;
      return `<div class="mod"><div><b>${esc(nombre(m))}</b><small>${esc(m.gasto)}</small></div><p>${esc(m.para)}${ya ? '<span class="ya">Es el que tienes puesto</span>' : ''}</p>${barra(m.nota)}</div>`;
    };
    return `<section class="ia" style="--ac:var(${a.color});--act:var(${a.color}t)"><h3><i></i>${a.nombre}</h3><p class="des">${esc(a.destaca)}</p><p class="mut">${esc(a.mas)}</p>
      <div class="mods">${nuevos.map(n => `<div class="mod"><div><b>${esc(n)}</b><small>Nuevo</small></div><p>Acaba de salir en tu cuenta y todavía no tiene ficha.</p><div></div></div>`).join('')}${a.modelos.map(fila).join('')}</div>
      <p class="pie">${esc(a.pie)}</p>
      ${a.listas.map(l => `<h4>${esc(l.titulo)}</h4><dl>${l.filas.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl>`).join('')}</section>`;
  }
  const dia = () => new Date(FECHA + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const fin = () => `<p class="fin"><b>El número es una nota de 0 a 100</b> de Artificial Analysis, una web independiente, con cada modelo pensando al máximo.</p><p class="fin">Datos del ${dia()}. Los planes y los límites cambian a menudo.</p>`;
  // parte: 'tuyas' | 'otras'. o: { sitio, puesto: { fam, ver }, modelos: los de tu cuenta }
  function html(parte, o = {}) {
    if (parte !== 'otras') return [...TUYAS].sort((a, b) => (b.id === o.sitio) - (a.id === o.sitio)).map(a => tarjeta(a, o)).join('') + fin();   // primero la IA en la que estás
    return OTRAS.map(x => `<article class="ot"><div class="oc"><h3>${esc(x.nombre)}</h3>${x.nota != null ? `<small>nota ${x.nota}${x.de ? ', ' + esc(x.de) : ''}</small>` : ''}<a href="https://${esc(x.web)}" target="_blank" rel="noopener">${esc(x.web)}</a></div>
      <p class="pa">${esc(x.para)}</p><p>${esc(x.porque)}</p><p class="mal">${esc(x.ojo)}</p></article>`).join('') + `<p class="fin">${NO_HACE_FALTA}</p>` + fin();
  }
  return { fecha: FECHA, TUYAS, OTRAS, css, html, faltan };
})();
