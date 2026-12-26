// Dos paneles distintos: «Info» (html), con toda la información de la app: cómo está todo, para qué es cada botón, qué hace
// sola, qué no hace nunca y dónde están tus datos; y «Guía extensión» (guia), con consejos para usarla bien. Aquí solo hay textos y el HTML que los pinta; lo abre content.js, que también cuenta cómo está todo.
// Si se añade o se cambia un botón de la barra, hay que ponerlo aquí (lo vigila pruebas/info.js).
const INFO = (() => {
  // id: el del botón en content.js. cara: cómo se ve en la barra
  const BOTONES = [
    { id: 'claude gemini', cara: '<span class="s"><i style="background:var(--c)"></i>Claude</span><span class="s"><i style="background:var(--g)"></i>Gemini</span>', t: 'Pasas de una IA a la otra.' },
    { id: 'carry', cara: '<span class="ib">⇄</span>', t: 'Se lleva a la otra IA la conversación que tienes abierta. Solo sale dentro de un chat.' },
    { id: 'iasb', cara: '<span class="mode">Guía IAs</span>', t: 'Cómo usar bien Claude y Gemini: cuál abrir para cada cosa, cómo pedir, qué plugins ponerles y, en Planes, qué plan te conviene, qué te da cada IA y qué otras merecen la pena.' },
    { id: 'guiab', cara: '<span class="mode">Guía extensión</span>', t: 'Consejos para usar bien la app y sacarle partido.' },
    { id: 'infob', cara: '<span class="mode">Info</span>', t: 'Este panel: toda la información de la app.' },
    { id: 'menu', cara: '<span class="ib">☰</span>', t: 'Lo que saben de ti, tus chats compartidos, proyectos, instrucciones y ajustes.' },
    { id: 'grip', cara: '<span class="grip">⋮⋮</span>', t: 'Arrástralo para mover la barra. Con doble clic vuelve a su sitio.' }
  ];
  const SOLA = [
    ['Que las dos te conozcan', 'Lo que Claude sabe de ti se lo cuenta a Gemini, y al revés. Va detrás de tus mensajes: aquí no se ve, pero en el móvil sí.'],
    ['Preguntarte cuando se acaba el uso', 'Si se te acaba en una, te pregunta si sigues en la otra con la misma conversación. Si dices que sí, sigues donde lo dejaste. Cuando Claude vuelve a tener uso, te pregunta si regresas. Nunca cambia sola.'],
    ['Ponerse al día', 'Busca versiones nuevas al abrirse y cada 10 minutos, y las instala sola. Si la tienes abierta, espera a que no la estés usando.'],
    ['Vigilarse', 'En cada página comprueba que todo funcione. Si algo falla avisa en tu GitHub privado, y Claude lo mira en su revisión de cada día.']
  ];
  const MENU = [
    ['Memoria', 'Lo que las dos saben de ti y cuál lo guardó. Puedes añadir, corregir y borrar.'],
    ['Chats', 'Los chats que has pasado de una IA a la otra. En las listas llevan la marca C+G.'],
    ['Proyectos', 'Para enlazar un proyecto de Claude con el suyo de Gemini.'],
    ['Instrucciones', 'Cómo quieres que te contesten. Vale para las dos.'],
    ['Ajustes', 'El estado de cada pieza, los avisos automáticos, la revisión diaria y las copias de seguridad.']
  ];
  const TRUCOS = [
    ['Que recuerden algo', 'Selecciona un texto de la página y pulsa «Guardar en la memoria». Lo sabrán las dos.'],
    ['Un proyecto en las dos', 'Abre el proyecto y entra en ☰, Proyectos, Enlazar.'],
    ['Una copia de seguridad', 'En ☰, Ajustes, «Exportar copia» guarda tu memoria y tus ajustes en un archivo.']
  ];
  const DATOS = [
    ['En tu ordenador', 'La memoria, los chats compartidos, los ajustes y lo que marcas en Planes.'],
    ['En tu GitHub privado', 'Los avisos de fallos, cómo está la app y una copia de lo que Claude sabe de ti. Solo si lo tienes conectado.'],
    ['En el GitHub público', 'Solo el código de la app. Nada tuyo.']
  ];
  // Para «Guía extensión»
  const BIEN = [
    ['Empieza en la que mejor lo hace', 'Claude para programar y escribir; Gemini para imágenes y tus cosas de Google. Si dudas, míralo en «Guía IAs».'],
    ['Pasa el chat con ⇄, sin copiar y pegar', 'La otra IA recibe la conversación y sigues donde estabas. Al llegar a Claude, va adjunta con tu siguiente mensaje.'],
    ['Cuando se acabe el uso, di que sí', 'Te llevas a la otra la conversación y el mensaje que estabas escribiendo.'],
    ['Cuenta las cosas una sola vez', 'Selecciona un texto de la página y pulsa «Guardar en la memoria». Lo sabrán las dos.'],
    ['Di cómo quieres que te contesten', 'Escríbelo en ☰, Instrucciones. Por ejemplo: respuestas cortas y sin palabras raras. Vale para las dos.'],
    ['Repasa la memoria de vez en cuando', 'En ☰, Memoria, corrige o borra lo que ya no sea verdad. Si está mal, las dos te contestarán mal.'],
    ['Une tus proyectos', 'Abre el proyecto y entra en ☰, Proyectos, Enlazar. Sus chats irán al mismo proyecto en la otra IA.'],
    ['Para algo privado, chat de incógnito', 'En Gemini se llama chat temporal. Ahí la app no cuenta lo que sabe de ti.'],
    ['Guarda una copia', 'En ☰, Ajustes, «Exportar copia» guarda tu memoria y tus ajustes en un archivo.']
  ];
  const NUNCA = [
    'Enviar mensajes por ti en Claude. Siempre le das tú al Enter.',
    'Meter tus mensajes en los avisos de fallos. Solo dicen cómo es la página: sus botones y etiquetas.',
    'Pagar algo o aceptar una compra por ti.'
  ];
  const FALLA = [
    ['Un punto naranja en ☰', 'Algo no funciona. En ☰, Ajustes, pone qué es.'],
    ['No sale la barra', 'Cierra la app y vuelve a abrirla.']
  ];

  const css = `
    .info .ph{border-bottom:1px solid var(--line);padding-bottom:12px}
    .info .body{padding-top:16px}
    .info .que{margin:0;font-size:15px;line-height:1.5;text-wrap:pretty}
    .info h4{margin:26px 0 8px;font-size:15px;line-height:1.3;font-weight:700}
    .info .hl{font-size:13.5px;line-height:1.45;padding:7px 0}
    .info .bo{display:grid;grid-template-columns:auto minmax(0,1fr);gap:0;margin:0;font-size:13.5px;line-height:1.45}
    .info .bo dt,.info .bo dd{margin:0;padding:9px 0;border-top:1px solid var(--line)}
    .info .bo dt:first-of-type,.info .bo dt:first-of-type+dd{border-top:0}
    .info .bo dt{display:flex;align-items:flex-start;gap:2px;padding-right:18px}
    .info .bo dt span{pointer-events:none;user-select:none}
    .info .bo .s{padding:3px 8px 3px 0;color:var(--ink)}
    .info .bo .ib{width:28px;height:22px;color:var(--ink);font-size:15px}
    .info .bo .ib,.info .bo .grip{justify-content:start;place-items:center start;padding:0}
    .info .bo .grip{line-height:22px;color:var(--ink);cursor:default}
    .info .bo .mode{padding:2px 9px}
    .info .bo .mode{color:var(--ink)}
    .info .co{margin:0;font-size:13.5px;line-height:1.45}
    .info .co dt{font-weight:600}
    .info .co dd{margin:1px 0 12px;color:var(--ink);text-wrap:pretty}
    .info .co dd:last-child{margin-bottom:0}
    .info ul{margin:0;padding:0 0 0 18px;font-size:13.5px;line-height:1.5}
    .info li{margin:0 0 5px;text-wrap:pretty}
    .info .irs{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
    .info .nov{margin:24px 0 0;padding:11px 14px;border-radius:12px;background:var(--soft);font-size:13.5px;line-height:1.5;text-wrap:pretty}
    @media (max-width:440px){.info .bo{grid-template-columns:minmax(0,1fr)}.info .bo dd{border-top:0;padding-top:0}.info .bo dt{padding-bottom:3px}}`;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lista = l => `<dl class="co">${l.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl>`;
  const COLOR = { 1: ['✓', '#1f8a4c'], 0: ['·', 'var(--mut)'], 2: ['✗', '#d23f31'] };
  // o: { estado: [[1 bien | 0 solo informa | 2 algo no va, texto]], notas: qué trae esta versión }
  function html(o = {}) {
    return `<p class="que">Tu Claude y tu Gemini de verdad, con tus cuentas, en una sola ventana. La app les pone la barra de arriba y hace que compartan lo que saben de ti.</p>
      <h4>Cómo está ahora mismo</h4><div>${(o.estado || []).map(([k, t]) => `<div class="hl"><b style="color:${COLOR[k][1]}">${COLOR[k][0]}</b><span>${esc(t)}</span></div>`).join('')}</div>
      <div class="irs"><button class="sec" data-ir="mem">Ver lo que saben de mí</button><button class="sec" data-ir="cfg">Ir a Ajustes</button></div>
      <h4>Los botones de la barra</h4><dl class="bo">${BOTONES.map(b => `<dt>${b.cara}</dt><dd>${esc(b.t)}</dd>`).join('')}</dl>
      <h4>Lo que hay en ☰</h4>${lista(MENU)}
      <h4>Lo que hace sola</h4>${lista(SOLA)}
      <h4>Lo que puedes hacer tú</h4>${lista(TRUCOS)}
      <h4>Lo que no hace nunca</h4><ul>${NUNCA.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <h4>Dónde están tus datos</h4>${lista(DATOS)}
      <h4>Si algo va mal</h4>${lista(FALLA)}
      ${o.notas ? `<p class="nov"><b>Lo nuevo de esta versión.</b> ${esc(o.notas)}</p>` : ''}`;
  }
  function guia() {
    return `<p class="que">Consejos para sacarle partido a la app. Para qué es cada botón y cómo está todo lo tienes en «Info».</p>
      <h4>Para usarla bien</h4>${lista(BIEN)}
      <div class="irs"><button class="sec" data-ir="mem">Repasar la memoria</button><button class="sec" data-ir="instr">Escribir instrucciones</button><button class="sec" data-ir="ias">Abrir la guía de las IAs</button></div>`;
  }
  return { BOTONES, css, html, guia };
})();
