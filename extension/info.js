// Panel «Qué hace esta app»: para qué sirve cada botón, qué hace sola, qué no hace nunca y cómo está todo ahora
// mismo. Aquí solo hay textos y el HTML que los pinta; lo abre content.js, que también cuenta cómo está todo.
// Si se añade o se cambia un botón de la barra, hay que ponerlo aquí (lo vigila pruebas/info.js).
const INFO = (() => {
  // id: el del botón en content.js. cara: cómo se ve en la barra
  const BOTONES = [
    { id: 'claude gemini', cara: '<span class="s"><i style="background:var(--c)"></i>Claude</span><span class="s"><i style="background:var(--g)"></i>Gemini</span>', t: 'Pasas de una IA a la otra.' },
    { id: 'carry', cara: '<span class="ib">⇄</span>', t: 'Se lleva a la otra IA la conversación que tienes abierta. Solo sale dentro de un chat.' },
    { id: 'iasb', cara: '<span class="mode">IAs</span>', t: 'En qué es buena cada una con el plan que tienes, y qué otras IAs hay, diciendo si te las recomiendo gratis o con un plan.' },
    { id: 'planb', cara: '<span class="mode">Planes</span>', t: 'Qué plan de Claude y de Gemini te conviene según cuánto quieres gastar, tu edad y para qué las usas. Lo que marcas se queda en tu ordenador.' },
    { id: 'plugb', cara: '<span class="mode">Plugins</span>', t: 'Qué le puedes añadir a cada IA (conectar tus apps, skills, Gems…), cómo se pone y qué te recomiendo.' },
    { id: 'infob', cara: '<span class="mode">Info</span>', t: 'Este panel.' },
    { id: 'menu', cara: '<span class="ib">☰</span>', t: 'Lo que saben de ti, tus chats compartidos, proyectos, instrucciones y ajustes.' },
    { id: 'min', cara: '<span class="ib">–</span>', t: 'Esconde la barra. Queda un circulito arriba a la derecha para volver a sacarla.' },
    { id: 'grip', cara: '<span class="grip">⋮⋮</span>', t: 'Arrástralo para mover la barra. Con doble clic vuelve a su sitio.' }
  ];
  const SOLA = [
    ['Que las dos te conozcan', 'Lo que Claude sabe de ti se lo cuenta a Gemini, y al revés. Va detrás de tus mensajes: aquí no se ve, pero en el móvil sí.'],
    ['Preguntarte cuando se acaba el uso', 'Si se te acaba en una, te pregunta si sigues en la otra con la misma conversación. Si dices que sí, sigues donde lo dejaste. Cuando Claude vuelve a tener uso, te pregunta si regresas. Nunca cambia sola.'],
    ['Ponerse al día', 'Busca versiones nuevas al abrirse y cada 10 minutos, y las instala sola. Si la tienes abierta, espera a que no la estés usando.'],
    ['Vigilarse', 'En cada página comprueba que todo funcione. Si algo falla avisa en tu GitHub privado, y Claude lo mira en su revisión de cada día.']
  ];
  const TRUCOS = [
    ['Que recuerden algo', 'Selecciona un texto de la página y pulsa «Guardar en la memoria». Lo sabrán las dos.'],
    ['Un proyecto en las dos', 'Abre el proyecto y entra en ☰, Proyectos, Enlazar.'],
    ['Una copia de seguridad', 'En ☰, Ajustes, «Exportar copia» guardas tu memoria y tus ajustes en un archivo.']
  ];
  const NUNCA = [
    'Enviar mensajes por ti en Claude. Siempre le das tú al Enter.',
    'Meter tus mensajes en los avisos de fallos. Solo dicen cómo es la página: sus botones y etiquetas.',
    'Pagar algo o aceptar una compra por ti.'
  ];
  const FALLA = [
    ['Un punto naranja en ☰', 'Algo no funciona. En ☰, Ajustes, pone qué es.'],
    ['No sale la barra', 'Mira si está el circulito arriba a la derecha y púlsalo. Si no está, cierra la app y vuelve a abrirla.']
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
      <h4>Lo que hace sola</h4>${lista(SOLA)}
      <h4>Lo que puedes hacer tú</h4>${lista(TRUCOS)}
      <h4>Lo que no hace nunca</h4><ul>${NUNCA.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <h4>Si algo va mal</h4>${lista(FALLA)}
      ${o.notas ? `<p class="nov"><b>Lo nuevo de esta versión.</b> ${esc(o.notas)}</p>` : ''}`;
  }
  return { BOTONES, css, html };
})();
