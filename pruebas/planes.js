// Pruebas de extension/planes.js (el panel «Planes»). Uso: node pruebas/planes.js
const fs = require('fs'), path = require('path'), leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const I = new Function(leer('extension/ias.js') + ';return IAS')();
const P = new Function(leer('extension/planes.js') + ';return PLANESIA')(); let mal = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) mal++; };
const texto = h => h.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
const limpio = h => !/undefined|NaN|null|\[object/.test(h);
const planes = (c, g) => ({ ...(c && { claude: { p: c, de: 'pagina' } }), ...(g && { gemini: { p: g, de: 'pagina' } }) });

// Precios: los mismos que en el panel de las IAs (ias.js), y en euros donde toca
for (const [k, i] of [['claude', 0], ['gemini', 1]]) {
  const t = I.TUYAS[i]; ok(Object.keys(P.PRECIO[k]).join() === Object.keys(t.planes).join(), `${t.nombre}: los mismos planes que en ias.js`);
  ok(Object.entries(t.planes).every(([p, e]) => !e || P.PRECIO[k][p].startsWith(e.replace(' o más', ''))  || P.PRECIO[k][p].includes(e.replace(' o más', ''))), `${t.nombre}: los mismos precios que en ias.js`);
}
ok(Math.abs(P.EUROS.claude.max / P.EUROS.claude.pro - 5) < 0.2 && P.PRECIO.claude.max.includes('108 €'), 'Claude: Max cuesta 5 veces Pro, en euros también');
ok(Math.abs(P.EUROS.claude.pro + P.EUROS.gemini.pro - 44) < 0.5, 'lo de «unos 44 €» por los dos Pro cuadra');

// La recomendación
const r = (perfil, c, g) => P.para(perfil, P.tienes(planes(c, g)));
const plan = x => x.plan.map(([k, p]) => k + ':' + p).join(' ');
const m = r({ edad: 'menor', gasto: 'mucho', uso: 'programar' }, 'pro', 'gratis');
ok(plan(m) === 'gemini:gratis' && !m.si18, 'con menos de 18, Gemini gratis aunque quieras gastar mucho');
ok(/18 años/.test(m.lineas.join()) && /cancélalo/.test(m.lineas.join()) && /Claude Pro/.test(m.lineas.join()), 'y dice por qué, y que si pagas Claude lo canceles');
ok(!/cancélalo/.test(r({ edad: 'menor' }, 'gratis', 'gratis').lineas.join()), 'si no pagas nada, no te dice que canceles');
ok(/AdSense/.test(r({ edad: 'menor', uso: 'videos' }).lineas.join()) && !/AdSense/.test(r({ edad: 'menor', uso: 'programar' }).lineas.join()), 'para vídeos, lo de cobrar en YouTube');
ok(plan(r({ edad: 'mayor', gasto: 'nada' })) === 'gemini:gratis claude:gratis', '18 o más y nada de dinero: las dos gratis');
ok(/Ahora pagas Claude Pro/.test(r({ edad: 'mayor', gasto: 'nada' }, 'pro').lineas.join()), 'y si pagas algo, te lo dice');
ok(plan(r({ edad: 'mayor', gasto: 'poco' })) === 'gemini:plus claude:gratis' && /más de lo que quieres gastar/.test(r({ edad: 'mayor', gasto: 'poco' }, 'pro').lineas.join()), 'hasta 5 €: Google AI Plus, y avisa si ya pagas más');
ok(plan(r({ edad: 'mayor', gasto: 'medio', uso: 'programar' })) === 'claude:pro gemini:gratis' && plan(r({ edad: 'mayor', gasto: 'medio', uso: 'videos' })) === 'gemini:pro claude:gratis', 'hasta 25 €: Claude Pro para programar, Google AI Pro para vídeos');
ok(/Ya lo tienes/.test(r({ edad: 'mayor', gasto: 'medio', uso: 'programar' }, 'pro').lineas.join()), 'si ya lo tienes, lo dice');
ok(plan(r({ edad: 'mayor', gasto: 'mucho' })) === 'claude:pro gemini:pro' && /Claude Max/.test(r({ edad: 'mayor', gasto: 'mucho' }).lineas.join()), 'más de 25 €: los dos Pro; Max solo si se te acaba mucho');
ok(r({ gasto: 'medio' }).si18 && !r({ edad: 'mayor', gasto: 'medio' }).si18, 'sin decir la edad, avisa de que es si tienes 18 o más');
const sin = r({}, 'pro'); ok(sin.falta && !sin.plan.length && /Marca abajo/.test(sin.lineas.join()) && !/cancélalo/.test(sin.lineas.join()), 'sin decir cuánto gastar, lo pide y no da nada por hecho (tampoco que canceles)');
ok(/Dime cuánto quieres gastar/.test(texto(P.html(I, {}))), 'y arriba lo dice');
ok(P.tienes({ gemini: { p: 'gratis', de: 'quiza' }, claude: { p: 'pro', de: 'pagina' } }).gemini === undefined, 'lo que solo se supone no cuenta como tu plan');

// El HTML
const casos = [{}, { planes: planes('pro', 'gratis') }, { perfil: { edad: 'menor' } }, { perfil: { edad: 'mayor', gasto: 'mucho', uso: 'programar' }, planes: planes('max', 'ultra') }, { perfil: { gasto: 'x', edad: '"><img onerror=1>' }, planes: { claude: { p: '<b>' } } }];
for (const o of casos) { const h = P.html(I, o); ok(limpio(h) && !/<img|onerror=/.test(h) && h.includes('data-perfil="gasto"'), `sale entero y sin código de fuera con ${JSON.stringify(o).slice(0, 70)}`); }
const h0 = texto(P.html(I, { planes: planes('pro', 'gratis'), perfil: { edad: 'mayor', gasto: 'medio', uso: 'programar' } }));
ok(/Para ti/.test(h0) && /Claude Pro y Gemini gratis/.test(h0) && /Ahora tienes: Claude Pro y Gemini gratis/.test(h0), 'arriba, la recomendación y lo que tienes');
ok(['Claude gratis', 'Claude Pro', 'Claude Max', 'Claude Ultra', 'Gemini gratis', 'Google AI Plus', 'Google AI Pro', 'Google AI Ultra'].every(n => h0.includes(n)) && !/ChatGPT/.test(h0), 'debajo, los planes de las dos y solo de las dos');
ok((h0.match(/El tuyo/g) || []).length === 2, 'marca los tuyos');
ok((h0.match(/Desde 18 años/g) || []).length === 7 && /Desde 14 años en España/.test(h0), 'cada plan dice su edad mínima');
ok(/se queda en tu ordenador/.test(h0) && /confírmalos antes de pagar/.test(h0), 'dice que lo que marcas no sale de tu ordenador, y que confirmes los precios');
const sel = P.html(I, { perfil: { edad: 'menor', gasto: 'poco', uso: 'videos' } });
ok(['menor', 'poco', 'videos'].every(v => sel.includes(`value="${v}" selected`)), 'las respuestas que marcaste salen marcadas');
ok(P.PREGUNTAS.every(([k, , ops]) => ops.some(([v]) => v === P.DE_SERIE[k])), 'las respuestas de serie existen');

// Nada del usuario en el archivo (es público) y lo que marca no va a los informes
ok(!/muhammad|tamultec|github_pat|16 años|tiene \d+ años/i.test(leer('extension/planes.js')), 'nada del usuario en el archivo');
const con = leer('extension/content.js'), bg = leer('extension/background.js');
ok(!/perfilPlan/.test(bg) && !/perfilPlan/.test(con.slice(con.indexOf('async function buildReport'), con.indexOf('async function buildReport') + 4000)), 'lo que marcas no va en los informes');
ok(!/id="planb"/.test(con) && /data-parte="plan"/.test(con) && /id="planc"/.test(con) && /'ias', 'guia', 'info', 'banner'\]/.test(con), 'es una pestaña de «Guía IAs», sin botón propio, y con ella abierta no se actualiza');
const man = leer('extension/manifest.json'); ok(man.indexOf('"planes.js"') > man.indexOf('"ias.js"') && man.indexOf('"planes.js"') < man.indexOf('"content.js"'), 'el manifiesto lo carga después de ias.js y antes de content.js');
console.log('\nFAILS:', mal); process.exit(mal ? 1 : 0);
