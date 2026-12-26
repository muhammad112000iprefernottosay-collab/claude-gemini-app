// Pestaña «Cómo usarlas» del botón «Guía IAs»: cuál abrir para cada cosa, cómo pedir, cómo gastar menos uso y qué
// comprobar, con las dos IAs que ya tienes. Aquí solo hay textos y el HTML que los pinta; lo abre content.js.
// Lo que trae cada plan sale de ias.js. Lo del uso y lo de editar mensajes, de estas páginas:
//
//   Claude, que el uso dure ............... support.claude.com/en/articles/9797557
//   Gemini, qué gasta más ................. support.google.com/gemini/answer/16275805
//   Gemini, editar mensajes y comprobar ... support.google.com/gemini/answer/13275745
const USAR = (() => {
  // [para qué, cuál, por qué]. pago: solo con un plan de pago de esa IA
  const CUAL = [
    { q: 'Programar o arreglar código', ia: 'claude', t: 'Es lo que mejor hace.' },
    { q: 'Un trabajo o proyecto largo', ia: 'claude', t: 'Hazlo dentro de un Proyecto, con sus archivos.' },
    { q: 'Escribir o corregir un texto', ia: 'claude', t: 'Pégale un texto tuyo para que copie tu estilo.' },
    { q: 'Imágenes y canciones', ia: 'gemini', t: 'Claude no las crea.' },
    { q: 'Vídeos', ia: 'gemini', t: 'Los crea a partir de lo que le escribas.', pago: true },
    { q: 'Estudiar con tus apuntes', ia: 'gemini', t: 'Gemini Notebook contesta solo con lo que le des y te lo pasa a audio.' },
    { q: 'Un vídeo de YouTube, tu Gmail o tu Drive', ia: 'gemini', t: 'Son de Google y los mira directamente.' }
  ];
  const PEDIR = [
    ['Di para qué es y cómo lo quieres', 'Cuenta para quién es, cuánto debe ocupar y qué tono quieres.'],
    ['Dale un ejemplo', 'Un texto, una foto o un enlace de lo que te gusta le sirve más que explicárselo.'],
    ['En algo grande, primero el plan', 'Escribe «dime cómo lo harías antes de empezar». Corregir un plan cuesta menos que rehacerlo todo.'],
    ['Que te pregunte', 'Acaba con «si te falta algún dato, pregúntame» y no se lo inventará.'],
    ['Si no te gusta, di qué cambiar', '«Más corto y sin palabras raras» funciona. «Hazlo mejor», no.']
  ];
  const MAL = 'Hazme un guion para un vídeo.';
  const BIEN = 'Hazme un guion de 40 segundos para un vídeo corto de misterio. Que enganche en la primera frase y termine con un giro. Frases cortas. Si te falta algo, pregúntame.';
  const NOFIAR = [
    'Se equivocan con mucha seguridad. Si es una fecha, un precio o algo importante, pídele la fuente y ábrela.',
    'Para algo que te importe, pregunta lo mismo a las dos. Si no coinciden, compruébalo tú.',
    'No les escribas contraseñas, códigos ni datos del banco.'
  ];
  const DOS = [
    'Pide el plan y el texto en Claude.',
    'Pulsa ⇄ y la conversación pasa a Gemini.',
    'Pide allí las imágenes, sin explicar nada otra vez.'
  ];
  // Lo que cambia con tu plan. c y g: tu plan de cada una, o '' si no se sabe
  function gastar(c, g) {
    const l = [
      ['Un tema, un chat', 'Cada mensaje vuelve a leer todo lo anterior: cuanto más largo es el chat, más gasta. Si cambias de tema, abre otro.'],
      ['Junta las preguntas', 'Tres dudas en un mensaje gastan menos que tres mensajes.'],
      ['Los archivos que repites, a un Proyecto', 'En Claude, lo que ya está en un Proyecto gasta menos cuando se vuelve a usar.'],
      ['En Claude, el modelo justo', c === 'gratis' ? 'Sonnet para casi todo y Haiku para preguntas rápidas.' : `Sonnet para el día a día y Opus para lo difícil${c ? '' : ' (viene en los planes de pago)'}. El esfuerzo, en Medio, y súbelo solo si se queda corto.`]
    ];
    if (g) l.push(['En Gemini, el modelo justo', g === 'gratis' ? 'Con tu plan lo elige él. Gastan mucho Deep Research, las imágenes y la música: déjalos para cuando hagan falta.' : 'Déjalo en Auto y elige tú solo para lo difícil. Lo que más gasta son los vídeos y Deep Research.']);
    else l.push(['En Gemini, cuidado con lo que más gasta', 'Los vídeos, Deep Research, las imágenes y la música.']);
    l.push(['Mira cuánto te queda', 'En Claude, en Ajustes › Uso.']);
    return l;
  }

  const css = `
    .usar .int{margin:14px 0 0;font-size:15px;line-height:1.5;text-wrap:pretty}
    .usar h4{margin:26px 0 6px;font-size:16px;line-height:1.3;font-weight:700}
    .usar .cu{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 14px;padding:10px 0;border-top:1px solid var(--line);font-size:13.5px;line-height:1.45}
    .usar .cu:first-of-type{border-top:0}
    .usar .cu b{font-size:14px}
    .usar .cu .ia2{display:flex;align-items:center;gap:6px;font-weight:600;white-space:nowrap}
    .usar .cu .ia2 i{width:8px;height:8px;border-radius:50%}
    .usar .cu p{grid-column:1/-1;margin:0;color:var(--mut);text-wrap:pretty}
    .usar dl{margin:0;font-size:13.5px;line-height:1.45}
    .usar dt{font-weight:600}
    .usar dd{margin:1px 0 12px;text-wrap:pretty}
    .usar .ej{margin:4px 0 0;padding:12px 14px;border-radius:12px;background:var(--soft);font-size:13.5px;line-height:1.5}
    .usar .ej p{margin:0;text-wrap:pretty}
    .usar .ej p+p{margin-top:10px}
    .usar .ej b{display:block;font-size:12.5px;color:var(--mut)}
    .usar ul,.usar ol{margin:0;padding:0 0 0 20px;font-size:13.5px;line-height:1.5}
    .usar li{margin:0 0 6px;text-wrap:pretty}
    .usar .irs{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}`;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IA = { claude: ['Claude', '--c'], gemini: ['Gemini', '--g'] };
  const VALEN = ['gratis', 'plus', 'pro', 'max', 'ultra'];
  // Solo cuenta el plan que se ha leído o has marcado, no el que se supone
  const plan = (o, k) => { const x = (o.planes || {})[k]; return x && x.de !== 'quiza' && VALEN.includes(x.p) ? x.p : ''; };
  const lista = l => `<dl>${l.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl>`;
  // o: { planes: { claude: { p, de }, gemini: { p, de } } }
  function html(o = {}) {
    const c = plan(o, 'claude'), g = plan(o, 'gemini'), tuyo = { claude: c, gemini: g };
    const pega = x => (!x.pago || (tuyo[x.ia] && tuyo[x.ia] !== 'gratis') ? '' : tuyo[x.ia] ? ' No entra en tu plan gratis.' : ' Solo con un plan de pago.');
    return `<div class="usar"><p class="int">Abre la que mejor hace cada cosa y pídeselo con detalle. Con eso ya notas casi toda la diferencia.</p>
      <h4>Cuál abrir para cada cosa</h4><div>${CUAL.map(x => `<div class="cu"><b>${esc(x.q)}</b><span class="ia2"><i style="background:var(${IA[x.ia][1]})"></i>${IA[x.ia][0]}</span><p>${esc(x.t + pega(x))}</p></div>`).join('')}</div>
      <div class="irs"><button class="sec" data-ir="tuyas">Qué modelo elegir en cada una</button></div>
      <h4>Cómo pedir las cosas</h4>${lista(PEDIR)}
      <div class="ej"><p><b>Se queda corto</b>${esc(MAL)}</p><p><b>Mucho mejor</b>${esc(BIEN)}</p></div>
      <h4>Que el uso te dure más</h4>${lista(gastar(c, g))}
      <h4>Las dos juntas</h4><ol>${DOS.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
      <h4>No te fíes a ciegas</h4><ul>${NOFIAR.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <h4>Para seguir</h4><div class="irs"><button class="sec" data-ir="plug">Qué plugins ponerles</button><button class="sec" data-ir="plan">Qué plan te conviene</button></div></div>`;
  }
  return { CUAL, PEDIR, css, html };
})();
