// Panel «Qué IA usar para qué»: en qué destaca cada IA de la app con el plan que tienes, qué planes compensan
// y qué otras IAs merecen la pena. Aquí solo hay datos y el HTML que los pinta; lo abre content.js, que también
// averigua tu plan. Los datos salen de las páginas de abajo. Cuándo y cómo ponerlos al día: MANTENIMIENTO.md.
//
//   Claude, qué trae cada plan ........ claude.com/pricing
//   Claude, para qué es cada modelo ... platform.claude.com/docs/en/about-claude/models/choosing-a-model
//   Claude, cuánto gasta cada uno ..... support.claude.com/en/articles/14782391
//   Fable en cada plan ................ support.claude.com/es/articles/15424964
//   Claude, créditos de uso ........... support.claude.com/en/articles/12429409
//   Claude, esfuerzo .................. platform.claude.com/docs/en/build-with-claude/effort
//   Gemini, qué trae cada plan ........ gemini.google/es/subscriptions (precios de España)
//   Gemini, límites y modelos ......... support.google.com/gemini/answer/16275805 y /18648722
//   Notas ............................. artificialanalysis.ai/leaderboards/models (cada modelo al máximo)
//   Imágenes, votaciones a ciegas ..... arena.ai/leaderboard/image/text-to-image
//   ChatGPT ........................... chatgpt.com/pricing
const IAS = (() => {
  const FECHA = '2026-12-23';
  const PLAN = { gratis: 'Gratis', plus: 'Plus', pro: 'Pro', max: 'Max', ultra: 'Ultra' };
  const DE_PAGO = ['plus', 'pro', 'max', 'ultra'];
  // da: lo que trae cada plan. en: en qué planes se puede usar ese modelo (sin «en», en todos).
  // supuesto: el plan que se enseña mientras no se sepa el tuyo. Sin él, el panel te lo pregunta.
  const TUYAS = [
    {
      id: 'claude', nombre: 'Claude', color: '--c', supuesto: 'pro', planes: { gratis: '', pro: '20 $', max: '100 $', ultra: '200 $' },
      destaca: 'Programar, proyectos largos y escribir bien.',
      mas: 'No crea fotos ni canciones. Para eso, Gemini.',
      hoy: { hasta: '2027-01-04T00:00:00Z', en: ['pro', 'max', 'ultra'], t: 'Hasta la noche del 3 de enero tienes el doble de uso, cada 5 horas y por semana.' },
      da: {
        gratis: [['Modelos', 'Sonnet y Haiku. Opus solo viene en los planes de pago.'], ['Uso', 'Poco: hay un tope cada 5 horas y otro por semana.'], ['Proyectos', 'Hasta 5.']],
        pro: [
          ['Opus 5.6', 'El más fuerte de los que entran en tu plan. El gratis no lo tiene.'],
          ['Más uso', 'Al menos 5 veces el del gratis cada 5 horas, con otro tope por semana.'],
          ['Investigación', 'Busca a fondo en internet y te hace un informe con las fuentes.'],
          ['Encargos', 'Le dejas una tarea larga, o una que se repita, y la hace sin que estés delante.'],
          ['Claude Code', 'Hace y arregla programas enteros.'],
          ['En tus programas', 'Trabaja dentro de Word, Excel, PowerPoint, Outlook y Chrome.']
        ],
        max: [
          ['Más uso', '5 veces el de Pro, cada 5 horas y por semana.'],
          ['Fable', 'Entra en tu plan, hasta la mitad de tu uso semanal.'],
          ['Preferencia', 'Pasas delante cuando hay mucha gente.'],
          ['Lo de Pro', 'Opus, Investigación, encargos, Claude Code, Word, Excel y Chrome.']
        ],
        ultra: [
          ['Más uso', '10 veces el de Pro por semana, y sin el tope de 5 horas si verificas tu cuenta.'],
          ['Fable', 'Entra en tu plan, hasta la mitad de tu uso semanal.'],
          ['Lo de Max', 'Preferencia, Opus, Investigación, encargos, Claude Code, Word, Excel y Chrome.']
        ]
      },
      modelos: [
        { fam: 'opus', ver: '5.6', nota: 65, en: DE_PAGO, para: 'Proyectos largos: programar, investigar y analizar a fondo.', gasto: 'Gasta bastante' },
        { fam: 'sonnet', ver: '5.6', nota: 59, para: 'El día a día: escribir, dudas, resúmenes y código sencillo.', gasto: 'Gasta normal' },
        { fam: 'haiku', ver: '5.5', nota: 34, para: 'Preguntas rápidas y datos sueltos. Es el más veloz.', gasto: 'Gasta poco' },
        { fam: 'fable', ver: '5.2', nota: 62, en: DE_PAGO, para: 'Lo más difícil, si Opus no llega. En la nota no supera a Opus 5.6.', gasto: { pro: 'Se paga aparte, con créditos', max: 'Gasta muchísimo', ultra: 'Gasta muchísimo' } }
      ],
      pie: 'Los anteriores siguen en el menú de Claude. Lo normal es usar el último de cada familia.',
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
      id: 'gemini', nombre: 'Gemini', color: '--g', planes: { gratis: '', plus: '4,99 €', pro: '21,99 €', ultra: '99,99 € o más' },
      destaca: { gratis: 'Crear imágenes y canciones, y mirar tus cosas de Google.', otro: 'Crear imágenes, vídeos y canciones, y mirar tus cosas de Google.' },
      mas: 'Por ejemplo, tu Gmail, tu Drive o un vídeo de YouTube.',
      da: {
        gratis: [
          ['Imágenes y canciones', 'Las crea y te las puedes descargar. Claude no puede.'],
          ['Deep Research', 'Investiga un tema a fondo y te hace un informe.'],
          ['Gemini Notebook', 'Antes NotebookLM. Le das tus apuntes o un PDF y contesta solo con eso; también te lo convierte en audio.'],
          ['Lo que no', 'Elegir modelo ni crear vídeos.']
        ],
        plus: [
          ['Helium', 'Puedes elegirlo tú. Con el gratis no se puede.'],
          ['Más uso', 'El doble que gratis. Al llegar al tope no te corta: sigue con un modelo más ligero.'],
          ['Vídeos', 'Los crea a partir de lo que le escribas.'],
          ['Imágenes y canciones', 'Las crea y te las puedes descargar. Claude no puede.'],
          ['Gemini Notebook', 'Antes NotebookLM. Contesta solo con tus apuntes o tus PDF, y te los convierte en audio.'],
          ['Además', '400 GB de espacio para Drive, Gmail y Fotos.']
        ],
        pro: [
          ['Neon', 'Su modelo para pensar a fondo. Con el gratis no se puede elegir.'],
          ['Más uso', '4 veces el del gratis. Al llegar al tope no te corta: sigue con un modelo más ligero.'],
          ['Textos enormes', 'Puede leerse varios libros de una vez.'],
          ['Vídeos', 'Los crea a partir de lo que le escribas.'],
          ['Imágenes y canciones', 'Las crea y te las puedes descargar. Claude no puede.'],
          ['Gemini Notebook', 'Antes NotebookLM. Contesta solo con tus apuntes o tus PDF, y tienes 5 veces más cuadernos y audios que gratis.'],
          ['En tus programas', 'Te ayuda dentro de Gmail, Documentos y Hojas de cálculo.'],
          ['Además', '5 TB de espacio y YouTube Premium Lite.']
        ],
        ultra: [
          ['Carbon', 'Su modelo para código avanzado y proyectos muy largos.'],
          ['Más uso', 'Entre 5 y 20 veces el de Pro, según lo que pagues.'],
          ['Lo de Pro', 'Neon, textos enormes, vídeos, imágenes, canciones, Notebook, Gmail y Documentos.'],
          ['Además', '20 TB de espacio o más, y YouTube Premium.']
        ]
      },
      modelos: [
        { nombre: 'Auto', para: 'Elige él entre Helium y otro más ligero, y gasta lo justo.', gasto: 'Gasta poco' },
        { nombre: 'Helium', nota: 55, en: DE_PAGO, para: 'Rápido y bueno para casi todo.', gasto: 'Gasta normal' },
        { nombre: 'Neon', nota: 59, en: ['pro', 'ultra'], para: 'Pensar a fondo y trabajos complicados.', gasto: 'Gasta bastante' },
        { nombre: 'Carbon', nota: 55, en: ['ultra'], para: 'Código avanzado y proyectos muy largos.', gasto: 'Gasta mucho' }
      ],
      pie: { gratis: 'Con el plan gratis solo sale Auto.', otro: 'Si eliges tú el modelo, empieza pensando poco (Bajo). Para algo serio, súbelo a Alto.' },
      listas: []
    }
  ];
  // Planes que compensan, en el orden en que los cogería yo. Los que ya tienes (o mejores) no salen
  const PLANES = [
    { ia: 'gemini', plan: 'pro', nombre: 'Google AI Pro', precio: '21,99 € al mes', web: 'gemini.google/es/subscriptions', para: 'Seguir con una IA fuerte cuando se te acaba Claude',
      porque: 'Es la IA a la que te pasa esta app. Con este plan eliges Neon, que saca la misma nota que Sonnet 5.6, y tienes 4 veces más uso que gratis.',
      ojo: 'Para programar cosas grandes sigue siendo mejor Opus.' },
    { ia: 'claude', plan: 'max', nombre: 'Claude Max', precio: '100 $ al mes más IVA, unos 108 €', web: 'claude.com/pricing', para: 'Si Claude se te acaba varios días por semana',
      porque: '5 veces más uso que Pro, cada 5 horas y por semana. Y Fable entra en el plan.',
      ojo: '¿Solo te quedas corto algún día suelto? Sale mejor comprar créditos de uso: en Claude, Ajustes → Uso. Pagas lo que gastes y puedes poner un tope al mes.' },
    { ia: 'gemini', plan: 'plus', nombre: 'Google AI Plus', precio: '4,99 € al mes', web: 'gemini.google/es/subscriptions', para: 'Mejorar Gemini gastando poco',
      porque: 'El doble de uso que gratis, eliges Helium y puedes crear vídeos. Trae 400 GB de espacio.',
      ojo: 'No trae Neon, el que piensa más a fondo.' },
    { nombre: 'ChatGPT Plus', precio: '23 € al mes', web: 'chatgpt.com/pricing', para: 'Si haces muchas imágenes',
      porque: 'Las suyas ganan a las de Gemini en votaciones a ciegas, y tendrías una tercera IA de las buenas.',
      ojo: 'Pruébala antes gratis: ya puedes escribirle sin límite y hacer algunas imágenes.' }
  ];
  const NO_COMPENSAN = '<b>No te compensan:</b> Claude Ultra (200 $) y Google AI Ultra (desde 99,99 €). Son para quien trabaja con esto todo el día.';
  const ORDEN = ['gratis', 'plus', 'pro', 'max', 'ultra'], menos = (a, b) => ORDEN.indexOf(a || 'gratis') < ORDEN.indexOf(b);
  function consejo(c, g) {
    if (menos(g, 'pro')) return `Si solo vas a pagar una cosa más, que sea <b>Google AI Pro</b>. Cuesta unas cinco veces menos que Claude Max y es la IA a la que pasa esta app cuando se acaba Claude.${g ? '' : ' Si ya lo tienes, márcalo en «Las que tienes».'}`;
    if (menos(c, 'max')) return 'Con lo que tienes ya vas muy bien. Lo siguiente sería <b>Claude Max</b>, y solo si Claude se te acaba varios días por semana.';
    return 'Ya tienes los planes que más compensan. No te hace falta pagar nada más.';
  }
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
    .ia .cab{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .ia .pl{display:flex;align-items:center;gap:7px;font-size:13px;color:var(--mut);white-space:nowrap}
    .ia .pl select{flex:none;width:auto;padding:4px 7px;font-size:13px;font-weight:600;border-radius:8px;cursor:pointer}
    .ia .hoy{margin:12px 0 0;padding:9px 12px;border-radius:10px;background:var(--soft);font-size:13px;line-height:1.45;text-wrap:pretty}
    .ia .elige{margin:14px 0 4px;padding:12px 14px 14px;border-radius:12px;background:var(--soft)}
    .ia .elige p{margin:0 0 10px;font-size:13.5px;line-height:1.45;text-wrap:pretty}
    .ia .elige .btns .sec{padding:7px 12px;font-size:13px;font-weight:600}
    .ia .elige .sec small{font-weight:400;color:var(--mut);margin-left:5px}
    .ia .des{margin:6px 0 0;font-size:15px;font-weight:600;text-wrap:pretty}
    .ia .mut{margin:2px 0 0;font-size:13px;color:var(--mut);text-wrap:pretty}
    .ia .mods{margin-top:4px}
    .ia .mod{display:grid;grid-template-columns:118px minmax(0,1fr) 40px;gap:4px 14px;padding:10px 0;border-top:1px solid var(--line);align-items:start}
    .ia .mod b{display:block;font-size:14px;line-height:1.35}
    .ia .mod small{display:block;font-size:12px;line-height:1.4;color:var(--mut)}
    .ia .mod p{margin:0;font-size:13.5px;line-height:1.4;text-wrap:pretty}
    .ia .mod .ya{display:block;margin-top:3px;font-size:12px;font-weight:600;color:var(--act)}
    .ia .no{text-align:right;font-variant-numeric:tabular-nums}
    .ia .no span{display:block;height:4px;border-radius:2px;background:var(--line);margin-top:4px;overflow:hidden}
    .ia .no span i{display:block;height:100%;border-radius:2px;background:var(--ac)}
    .ia .pie{margin:2px 0 0;padding-top:10px;border-top:1px solid var(--line);font-size:13px;color:var(--mut);text-wrap:pretty}
    .ia h4{margin:18px 0 6px;font-size:13px;font-weight:700}
    .ia dl{margin:0;display:grid;grid-template-columns:118px minmax(0,1fr);gap:7px 14px;font-size:13.5px;line-height:1.4}
    .ia dt{font-weight:600}
    .ia dd{margin:0;color:var(--ink);text-wrap:pretty}
    .ot{padding:16px 0;border-bottom:1px solid var(--line)}
    .ot .oc{display:flex;align-items:baseline;gap:10px}
    .ot h3{margin:0;font-size:16px;line-height:1.3;font-weight:700}
    .ot .oc small{color:var(--mut);font-size:12px}
    .ot a{margin-left:auto;font-size:13px;color:var(--ink);text-decoration:underline;text-decoration-color:var(--mut);text-underline-offset:3px;white-space:nowrap}
    .ot a:hover{text-decoration-color:var(--ink)}
    .ot .pr{font-size:13px;font-weight:600;color:var(--mut)}
    .con{margin:14px 0 2px;padding:12px 14px;border-radius:12px;background:var(--soft);font-size:14px;line-height:1.5;text-wrap:pretty}
    .ot .pa{margin:4px 0 0;font-size:14px;font-weight:600;text-wrap:pretty}
    .ot p{margin:4px 0 0;font-size:13.5px;line-height:1.45;text-wrap:pretty}
    .ot p.mal{color:var(--mut)}
    .ias .fin{margin:16px 0 0;font-size:12.5px;line-height:1.5;color:var(--mut);text-wrap:pretty}
    .ias .fin b{color:var(--ink)}
    .ias .fin+.fin{margin-top:8px}
    .ias a:focus-visible,.ias button:focus-visible{outline:2px solid var(--g);outline-offset:2px;border-radius:4px}
    @media (max-width:440px){.ia .mod{grid-template-columns:minmax(0,1fr) 40px}.ia .mod p{grid-column:1/-1;grid-row:2}.ia dl{grid-template-columns:1fr;gap:0}.ia dd{margin-bottom:8px}}`;

  const barra = n => n == null ? '<div></div>' : `<div class="no" title="Nota: ${n} de 100"><b>${n}</b><span><i style="width:${n}%"></i></span></div>`;
  const dl = filas => `<dl>${filas.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl>`;
  const segun = (x, p) => (x && typeof x === 'object' ? x[p] ?? x.otro : x);
  const planDe = (o, id) => { const x = (o.planes || {})[id], a = TUYAS.find(y => y.id === id); return x && x.de !== 'quiza' && x.p in a.da ? x.p : ''; };   // si solo se supone, mejor preguntarlo
  function tarjeta(a, o) {
    const suyo = planDe(o, a.id), plan = suyo || a.supuesto || '', p = a.id === 'claude' ? o.puesto : null, nuevos = a.id === 'claude' ? faltan(o.modelos) : [];
    const fila = m => {
      const ya = p && m.fam === p.fam && m.ver === p.ver;
      return `<div class="mod"><div><b>${esc(nombre(m))}</b><small>${esc(segun(m.gasto, plan))}</small></div><p>${esc(m.para)}${ya ? '<span class="ya">Es el que tienes puesto</span>' : ''}</p>${barra(m.nota)}</div>`;
    };
    const hay = a.modelos.filter(m => !m.en || m.en.includes(plan)), no = a.modelos.filter(m => !hay.includes(m)), h = a.hoy;
    const cab = `<div class="cab"><h3><i></i>${a.nombre}</h3>${plan ? `<label class="pl">Tu plan <select data-plan="${a.id}" aria-label="Tu plan de ${a.nombre}">${Object.keys(a.planes).map(k => `<option value="${k}"${k === plan ? ' selected' : ''}>${PLAN[k]}</option>`).join('')}</select></label>` : ''}</div>
      <p class="des">${esc(segun(a.destaca, plan || 'gratis'))}</p><p class="mut">${esc(a.mas)}</p>`;
    if (!plan && o.leyendo) return `<section class="ia" style="--ac:var(${a.color});--act:var(${a.color}t)">${cab}<p class="hoy" role="status">Estoy leyendo tu plan de ${a.nombre}. Sale aquí solo en unos segundos.</p></section>`;
    if (!plan) return `<section class="ia" style="--ac:var(${a.color});--act:var(${a.color}t)">${cab}
      <div class="elige"><p>${o.sitio === a.id ? `No he conseguido leer tu plan de ${a.nombre}. Márcalo y te enseño lo que te da.` : `Aún no he podido leer tu plan de ${a.nombre}. Lo leo la próxima vez que lo uses. Si quieres verlo ya, márcalo:`}</p><div class="btns">${Object.entries(a.planes).map(([k, e]) => `<button class="sec" data-elige="${a.id}|${k}">${PLAN[k]}${e ? `<small>${esc(e)}</small>` : ''}</button>`).join('')}</div></div></section>`;
    return `<section class="ia" style="--ac:var(${a.color});--act:var(${a.color}t)">${cab}
      ${h && h.en.includes(plan) && Date.now() < Date.parse(h.hasta) ? `<p class="hoy">${esc(h.t)}</p>` : ''}
      <h4>Lo que te da tu plan${plan === 'gratis' ? ' gratis' : ' ' + PLAN[plan]}</h4>${dl(a.da[plan])}
      <h4>Qué modelo usar</h4><div class="mods">${nuevos.map(n => `<div class="mod"><div><b>${esc(n)}</b><small>Nuevo</small></div><p>Acaba de salir en tu cuenta y todavía no tiene ficha.</p><div></div></div>`).join('')}${hay.map(fila).join('')}</div>
      <p class="pie">${esc(segun(a.pie, plan))}${no.length ? ` Fuera de tu plan: ${no.map(m => esc(nombre(m))).join(', ')}.` : ''}</p>
      ${a.listas.map(l => `<h4>${esc(l.titulo)}</h4>${dl(l.filas)}`).join('')}</section>`;
  }
  const dia = () => new Date(FECHA + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const fin = () => `<p class="fin"><b>El número es una nota de 0 a 100</b> de Artificial Analysis, una web independiente, con cada modelo pensando al máximo.</p><p class="fin">Datos del ${dia()}. Los planes y los límites cambian a menudo.</p>`;
  const enlace = w => `<a href="https://${esc(w)}" target="_blank" rel="noopener">${esc(w.split('/')[0])}</a>`;
  // parte: 'tuyas' | 'planes' | 'otras'
  // o: { sitio, puesto: { fam, ver }, modelos: los de tu cuenta, planes: { claude: { p, de }, gemini: { p, de } } }
  function html(parte, o = {}) {
    if (parte === 'planes') {
      const suyo = { claude: planDe(o, 'claude') || TUYAS[0].supuesto, gemini: planDe(o, 'gemini') };
      return `<p class="con">${consejo(suyo.claude, suyo.gemini)}</p>` + PLANES.filter(x => !x.ia || menos(suyo[x.ia], x.plan)).map(x => `<article class="ot"><div class="oc"><h3>${esc(x.nombre)}</h3>${enlace(x.web)}</div>
        <p class="pr">${esc(x.precio)}</p><p class="pa">${esc(x.para)}</p><p>${esc(x.porque)}</p><p class="mal">${esc(x.ojo)}</p></article>`).join('') + `<p class="fin">${NO_COMPENSAN}</p><p class="fin">Precios de España, mirados el ${dia()}. Cambian a menudo: confírmalos antes de pagar.</p>`;
    }
    if (parte === 'otras') return OTRAS.map(x => `<article class="ot"><div class="oc"><h3>${esc(x.nombre)}</h3>${x.nota != null ? `<small>nota ${x.nota}${x.de ? ', ' + esc(x.de) : ''}</small>` : ''}${enlace(x.web)}</div>
      <p class="pa">${esc(x.para)}</p><p>${esc(x.porque)}</p><p class="mal">${esc(x.ojo)}</p></article>`).join('') + `<p class="fin">${NO_HACE_FALTA}</p>` + fin();
    return [...TUYAS].sort((a, b) => (b.id === o.sitio) - (a.id === o.sitio)).map(a => tarjeta(a, o)).join('') + fin();   // primero la IA en la que estás
  }
  return { fecha: FECHA, TUYAS, PLANES, OTRAS, css, html, faltan, consejo };
})();
