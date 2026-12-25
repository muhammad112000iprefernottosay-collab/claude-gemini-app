// Panel «Plugins»: qué se le puede añadir a Claude y a Gemini (conectores, apps conectadas, skills, Gems…),
// cómo se pone cada cosa y qué conviene. Aquí solo hay textos y el HTML que los pinta; lo abre content.js.
// Los datos salen de estas páginas. Cuándo y cómo ponerlos al día: MANTENIMIENTO.md.
//
//   Claude, página Plugins (conectores, skills, plugins) .. support.claude.com/en/articles/17740565
//   Claude, conectores ................................... claude.com/docs/connectors/getting-started
//   Claude, skills ....................................... claude.com/docs/skills/how-to
//   Claude in Chrome ..................................... support.claude.com/en/articles/12012173
//   Gemini, apps conectadas .............................. support.google.com/gemini/answer/13695044
//   Gemini, edades y países de cada app .................. support.google.com/gemini/table/17434654
//   Gemini, Gems ......................................... support.google.com/gemini/answer/15146780
const PLUGINS = (() => {
  const FECHA = '2026-12-25';
  const DE_PAGO = ['pro', 'max', 'ultra'];
  const PARTES = [['que', 'Qué son'], ['claude', 'Claude'], ['gemini', 'Gemini'], ['consejo', 'Qué te recomiendo']];

  // Lo mismo, con el nombre que le pone cada una: [qué es, en Claude, en Gemini]
  const NOMBRES = [
    ['Conectar tus apps', 'Conectores', 'Apps conectadas'],
    ['Una IA a tu medida', 'Skills y Proyectos', 'Gems'],
    ['Paquetes con varias cosas', 'Plugins', 'No tiene'],
    ['Dónde se ponen', 'Menú de la izquierda › Plugins', 'Ajustes y ayuda › Apps conectadas'],
    ['Usarlos en un chat', 'Botón + › Plugins, o escribe /', 'Escribe @ y el nombre de la app']
  ];

  // n: nombre. t: qué hace. como: cómo se pone. en: planes en los que entra (sin «en», en todos)
  const CLAUDE = [
    { n: 'Conectores', t: 'Claude entra en tus apps para leer y hacer cosas en ellas: GitHub, Google Drive, Gmail, Google Calendar, Canva, Notion, Figma, Spotify y cientos más.', como: 'Plugins › busca la app › Conectar, e inicias sesión en ella.' },
    { n: 'Conector propio', t: 'Si una app no sale en la lista pero tiene un servidor MCP, la añades con su dirección.', como: 'Plugins › Añadir › Añadir conector personalizado. En el plan gratis, solo uno.' },
    { n: 'Skills', t: 'Una guía con instrucciones y archivos que Claude usa sola cuando toca: cómo quieres un tipo de texto, los pasos de algo que repites…', como: 'Pídele a Claude que te haga una y pulsa «Guardar» en la tarjeta que sale. Necesita activada la creación de archivos, en Ajustes › Capacidades.' },
    { n: 'Plugins', t: 'Paquetes que traen skills y conectores juntos para un tipo de trabajo.', como: 'Plugins › busca uno, o Añadir › Subir plugin si tienes el archivo.' },
    { n: 'Claude in Chrome', t: 'Una extensión de Chrome con la que Claude usa páginas web por ti: lee, pulsa y rellena.', como: 'Búscala en la Chrome Web Store y entra con tu cuenta de Claude.', en: DE_PAGO },
    { n: 'Claude Code', t: 'Para programar: trabaja con los archivos de tu ordenador y hace programas enteros.', como: 'En la app de escritorio de Claude, pestaña Code, o en la terminal.', en: DE_PAGO }
  ];
  const CLAUDE_PIE = 'Lo que conectas en Claude sirve también en su app del móvil.';

  // edad: la mínima que pide Google para esa app. ojo: dónde no está o en qué idioma
  const GEMINI_SOLAS = 'Búsqueda de Google, Maps, YouTube, Vuelos y Hoteles: Gemini las usa sola, sin conectar nada. Para todas menos la Búsqueda, necesita tener activada la Actividad (el historial de Gemini).';
  const GEMINI = [
    { n: 'Google Workspace', t: 'Gmail, Drive, Docs, Calendar, Keep y Tasks.', edad: 13, ojo: 'Para Gmail, deja encendidas sus «Funciones inteligentes».' },
    { n: 'YouTube Music', t: 'Busca y pone música.', edad: 13 },
    { n: 'Spotify', t: 'Busca y pone música.', edad: 13, ojo: 'Solo en el móvil.' },
    { n: 'Canva', t: 'Hace y busca diseños.', edad: 13, ojo: 'En inglés.' },
    { n: 'GitHub', t: 'Lee tus repositorios.', edad: 18, ojo: 'Solo en la web y en la app de Windows.' },
    { n: 'Google Fotos', t: 'Busca en tus fotos y vídeos.', edad: 18, ojo: 'Solo en algunos países.' },
    { n: 'Dropbox', t: 'Busca en tus archivos.', edad: 18, ojo: 'En inglés.' }
  ];
  const GEMINI_COMO = 'Ajustes y ayuda › Apps conectadas (o Personal Intelligence › Apps conectadas), y enciendes la que quieras. En el chat, escribe @ y elígela.';
  const GEMS = { t: 'Un Gemini a tu medida: le das instrucciones y archivos, y lo guardas para usarlo cuando quieras. Es gratis.', como: 'Solo se crean en la web: menú de la izquierda › Gems › Nuevo Gem. Luego salen también en el móvil.', edad: 13 };
  const GEMINI_PIE = 'Hay muchas más, pero la mayoría solo funcionan en Estados Unidos, en inglés o con 18 años. Ninguna te pide pagar Gemini. Si apagas el historial de Gemini, en la web se quedan sin apps conectadas.';

  // Qué poner según para qué lo quieras: [para qué, en Claude, en Gemini]
  const USOS = [
    ['Programar', 'El conector de GitHub y, con un plan de pago, Claude Code.', 'GitHub, desde los 18 años.'],
    ['Vídeos e imágenes', 'Canva, para miniaturas y portadas.', 'Canva. Y YouTube ya lo mira sola.'],
    ['Correo, documentos y calendario', 'Google Drive, Gmail y Google Calendar.', 'Google Workspace: es de Google y es donde mejor va.'],
    ['Música', 'Spotify.', 'YouTube Music, o Spotify en el móvil.'],
    ['Que te ayude siempre igual en algo', 'Una skill o un Proyecto.', 'Un Gem.']
  ];
  const REGLAS = [
    'Empieza por uno o dos que vayas a usar cada semana. Con muchos encendidos, la IA se lía más y en Claude cada mensaje gasta más uso.',
    'Antes de aceptar, mira qué permisos pide: lo que conectas, la IA lo puede leer y a veces cambiar.',
    'Pon skills y plugins solo de sitios de fiar: llevan instrucciones que la IA sigue.',
    'Lo que dejes de usar, desconéctalo.',
    'Los plugins no pasan de una IA a la otra. La app comparte lo que saben de ti y tus chats, pero cada conector se pone en cada IA.'
  ];

  const css = `
    .plug .body{padding:6px 18px 24px}
    .plug .int{margin:14px 0 4px;font-size:15px;line-height:1.5;text-wrap:pretty}
    .plug h3{display:flex;align-items:center;gap:8px;margin:20px 0 4px;font-size:17px;line-height:1.25;font-weight:700}
    .plug h3 i{width:10px;height:10px;border-radius:50%}
    .plug h4{margin:22px 0 6px;font-size:13px;font-weight:700}
    .plug .tb3{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr) minmax(0,1fr);margin-top:14px;font-size:13.5px;line-height:1.4}
    .plug .tb3>*{padding:9px 10px 9px 0;border-top:1px solid var(--line);text-wrap:pretty}
    .plug .tb3 .ca{border-top:0;padding-top:0;font-size:12px;font-weight:700;color:var(--mut)}
    .plug .tb3 .ca i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}
    .plug .tb3 .q{font-weight:600}
    .plug .it{padding:12px 0;border-top:1px solid var(--line)}
    .plug .it:first-of-type{border-top:0}
    .plug .it .cab{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
    .plug .it b{font-size:14.5px}
    .plug .it .et{font-size:11.5px;font-weight:600;color:var(--mut);border:1px solid var(--line);border-radius:999px;padding:0 7px}
    .plug .it .et.no{color:#b3261e;border-color:#b3261e55}
    .plug .it p{margin:3px 0 0;font-size:13.5px;line-height:1.45;text-wrap:pretty}
    .plug .it .co{color:var(--mut)}
    .plug .nota{margin:14px 0 0;padding:11px 14px;border-radius:12px;background:var(--soft);font-size:13.5px;line-height:1.5;text-wrap:pretty}
    .plug ul{margin:0;padding:0 0 0 18px;font-size:13.5px;line-height:1.5}
    .plug li{margin:0 0 6px;text-wrap:pretty}
    .plug .irs{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
    .plug .fin{margin:18px 0 0;font-size:12.5px;line-height:1.5;color:var(--mut)}
    .plug button:focus-visible{outline:2px solid var(--g);outline-offset:2px;border-radius:4px}
    @media (prefers-color-scheme:dark){.plug .it .et.no{color:#f2b8b5;border-color:#f2b8b555}}
    @media (max-width:440px){.plug .tb3{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.plug .tb3 .q{grid-column:1/-1;padding-bottom:0}.plug .tb3>:not(.q){border-top:0}.plug .tb3 .ca.v{display:none}}`;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PLAN = { gratis: 'gratis', pro: 'Pro', max: 'Max', ultra: 'Ultra', plus: 'Plus' };
  const cab3 = (a, b) => `<span class="ca v"></span><span class="ca"><i style="background:var(--c)"></i>${a}</span><span class="ca"><i style="background:var(--g)"></i>${b}</span>`;
  const tabla = (filas, a = 'Claude', b = 'Gemini') => `<div class="tb3">${cab3(a, b)}${filas.map(([q, c, g]) => `<span class="q">${esc(q)}</span><span>${esc(c)}</span><span>${esc(g)}</span>`).join('')}</div>`;
  const edad = n => `<span class="et">desde ${n} años</span>`;
  const otra = aqui => `<button class="sec" data-ir="parte" data-parte="${aqui === 'claude' ? 'gemini' : 'claude'}">Ver lo de ${aqui === 'claude' ? 'Gemini' : 'Claude'}</button><button class="sec" data-ir="parte" data-parte="consejo">Qué te recomiendo</button>`;
  const fin = () => `<p class="fin">Datos del ${new Date(FECHA + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}. Las dos añaden cosas a menudo: si algo no está donde dice, búscalo en sus ajustes.</p>`;
  // parte: 'que' | 'claude' | 'gemini' | 'consejo'. o: { sitio, planes: { claude: { p }, gemini: { p } } }
  function html(parte, o = {}) {
    const pc = ((o.planes || {}).claude || {}).p || '';
    if (parte === 'claude') return `<h3><i style="background:var(--c)"></i>Claude</h3>
      ${CLAUDE.map(x => { const fuera = x.en && pc && !x.en.includes(pc); return `<div class="it"><div class="cab"><b>${esc(x.n)}</b>${x.en ? `<span class="et${fuera ? ' no' : ''}">${fuera ? 'no entra en tu plan ' + PLAN[pc] : 'planes de pago'}</span>` : ''}</div><p>${esc(x.t)}</p><p class="co">${esc(x.como)}</p></div>`; }).join('')}
      <p class="nota">${esc(CLAUDE_PIE)}</p>
      <div class="irs">${o.sitio === 'claude' ? '<button class="pri" data-ir="https://claude.ai/plugins">Abrir los plugins de Claude</button>' : ''}${otra('claude')}</div>${fin()}`;
    if (parte === 'gemini') return `<h3><i style="background:var(--g)"></i>Gemini</h3>
      <p class="nota">${esc(GEMINI_SOLAS)}</p>
      <h4>Apps conectadas</h4>
      ${GEMINI.map(x => `<div class="it"><div class="cab"><b>${esc(x.n)}</b>${edad(x.edad)}</div><p>${esc(x.t)}${x.ojo ? ' ' + esc(x.ojo) : ''}</p></div>`).join('')}
      <p class="co" style="margin:8px 0 0;font-size:13.5px;line-height:1.45;color:var(--mut)">${esc(GEMINI_COMO)}</p>
      <h4>Gems</h4><div class="it"><div class="cab"><b>Gems</b>${edad(GEMS.edad)}</div><p>${esc(GEMS.t)}</p><p class="co">${esc(GEMS.como)}</p></div>
      <p class="nota">${esc(GEMINI_PIE)}</p>
      <div class="irs">${otra('gemini')}</div>${fin()}`;
    if (parte === 'consejo') return `<p class="int">Qué poner según para qué lo quieras.</p>${tabla(USOS)}
      <h4>Para que te vaya bien</h4><ul>${REGLAS.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${fin()}`;
    return `<p class="int">Un plugin es algo que le añades a una IA para que haga más cosas: que entre en tus apps (tu correo, GitHub, Canva…), que siga una guía tuya cada vez, o que trabaje en tus páginas web. Cada una lo llama de una forma.</p>
      ${tabla(NOMBRES)}
      <div class="irs"><button class="sec" data-ir="parte" data-parte="claude">Lo de Claude</button><button class="sec" data-ir="parte" data-parte="gemini">Lo de Gemini</button><button class="sec" data-ir="parte" data-parte="consejo">Qué te recomiendo</button></div>${fin()}`;
  }
  return { fecha: FECHA, PARTES, CLAUDE, GEMINI, USOS, REGLAS, css, html };
})();
