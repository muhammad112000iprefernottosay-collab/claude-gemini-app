// Pruebas de extension/plugins.js (la guía de plugins). Uso: node pruebas/plugins.js
const fs = require('fs'), path = require('path'), leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const P = new Function(leer('extension/plugins.js') + ';return PLUGINS')(); let mal = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) mal++; };
const texto = h => h.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
const limpio = h => !/undefined|NaN|null|\[object/.test(h);

ok(P.PARTES.map(x => x[0]).join() === 'que,claude,gemini,consejo', 'cuatro partes: qué son, Claude, Gemini y recomendaciones');
const casos = [{}, { sitio: 'claude' }, { sitio: 'gemini' }, { sitio: 'claude', planes: { claude: { p: 'gratis' } } }, { sitio: 'claude', planes: { claude: { p: 'pro' } } }, { sitio: 'gemini', planes: { claude: { p: 'max' }, gemini: { p: 'gratis' } } }];
const vistos = new Set();
for (const [k] of P.PARTES) for (const o of casos) { const h = P.html(k, o); vistos.add(k + h.length); ok(limpio(h) && h.length > 400, `«${k}» con ${JSON.stringify(o)} sale entero, sin huecos`); }
ok(new Set(P.PARTES.map(([k]) => P.html(k, {}))).size === 4, 'cada parte enseña cosas distintas');

// Lo de los planes
const cg = texto(P.html('claude', { sitio: 'claude', planes: { claude: { p: 'gratis' } } })), cp = texto(P.html('claude', { sitio: 'claude', planes: { claude: { p: 'pro' } } })), cn = texto(P.html('claude', {}));
ok((cg.match(/no entra en tu plan gratis/g) || []).length === 2, 'con el plan gratis dice que Claude in Chrome y Claude Code no entran');
ok(!/no entra en tu plan/.test(cp) && (cp.match(/planes de pago/g) || []).length === 2, 'con Pro no pone pegas, solo que son de pago');
ok(!/no entra en tu plan/.test(cn), 'si no se sabe el plan, no se lo inventa');

// Edades: todas las apps de Gemini la dicen, y son las de Google (13 o 18)
ok(P.GEMINI.every(x => x.edad === 13 || x.edad === 18), 'cada app de Gemini lleva su edad mínima');
const g = texto(P.html('gemini', { sitio: 'gemini' }));
ok(P.GEMINI.every(x => g.includes(x.n)) && (g.match(/desde 1[38] años/g) || []).length === P.GEMINI.length + 1, 'y se ven en el panel (también la de los Gems)');
ok(/Ninguna te pide pagar Gemini/.test(g) && /historial/.test(g), 'dice que son gratis y que hace falta el historial');

// Botones: abrir los plugins de Claude solo dentro de Claude (en Gemini, sería salir de la página)
ok(P.html('claude', { sitio: 'claude' }).includes('data-ir="https://claude.ai/plugins"'), 'en Claude, botón para abrir sus plugins');
ok(!P.html('claude', { sitio: 'gemini' }).includes('claude.ai/plugins"'), 'en Gemini no sale ese botón');
ok(['claude', 'gemini'].every(k => P.html(k, { sitio: k }).includes(`data-parte="${k === 'claude' ? 'gemini' : 'claude'}"`) && P.html(k, {}).includes('data-parte="consejo"')), 'desde lo de cada IA se pasa a lo de la otra y a las recomendaciones');
const ir = [...P.html('que', {}).matchAll(/data-parte="(\w+)"/g)].map(m => m[1]);
ok(ir.length === 3 && ir.every(x => P.PARTES.some(([k]) => k === x)), 'los botones de «Qué son» llevan a partes que existen');

// Recomendaciones: una fila por uso con lo de las dos; y las reglas de seguridad
ok(P.USOS.every(x => x.length === 3 && x.every(Boolean)), 'cada uso dice qué poner en Claude y en Gemini');
const c = texto(P.html('consejo', {}));
ok(/permisos/.test(c) && /de fiar/.test(c) && /desconéctalo/.test(c) && /no pasan de una IA a la otra/.test(c), 'avisa de permisos, de dónde sacarlos, de quitar lo que no uses y de que no se comparten');

// Lo que se pinta va escapado y no hay nada del usuario (el repositorio es público)
const todo = P.PARTES.map(([k]) => P.html(k, { sitio: 'claude' })).join('');
ok(!/muhammad|tamultec|github_pat|años? tienes|tu edad/i.test(leer('extension/plugins.js')), 'nada del usuario en el archivo');
ok(!/<script|onerror|onclick=/i.test(todo), 'sin código metido en el HTML');
ok(/^\d{4}-\d{2}-\d{2}$/.test(P.fecha) && Date.parse(P.fecha) <= Date.now(), 'la fecha de los datos es válida');

// Conexión con la barra (content.js)
const con = leer('extension/content.js'), man = leer('extension/manifest.json');
ok(!/id="plugb"/.test(con) && /data-parte="plug"/.test(con) && /id="plug"/.test(con) && /id="plugc"/.test(con), 'es una pestaña de «Guía IAs», sin botón propio');
ok(man.indexOf('"plugins.js"') > 0 && man.indexOf('"plugins.js"') < man.indexOf('"content.js"'), 'el manifiesto lo carga antes que content.js');
console.log('\nFAILS:', mal); process.exit(mal ? 1 : 0);
