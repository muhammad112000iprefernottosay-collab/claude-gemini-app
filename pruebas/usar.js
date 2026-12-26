// Pruebas de extension/usar.js (la pestaña «Cómo usarlas»). Uso: node pruebas/usar.js
const fs = require('fs'), path = require('path'), leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const U = new Function(leer('extension/usar.js') + ';return USAR')(), I = new Function(leer('extension/ias.js') + ';return IAS')(); let mal = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) mal++; };
const texto = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const con_ = (c, g, de = 'pagina') => U.html({ planes: { ...(c && { claude: { p: c, de } }), ...(g && { gemini: { p: g, de } }) } });
for (const c of ['', 'gratis', 'pro', 'max', 'ultra']) for (const g of ['', 'gratis', 'plus', 'pro', 'ultra']) { const h = con_(c, g); if (/undefined|NaN|null|\[object/.test(h) || h.length < 2000) ok(false, `sale entero con ${c}/${g}`); }
ok(U.CUAL.every(x => x.q && x.t && ['claude', 'gemini'].includes(x.ia)) && new Set(U.CUAL.map(x => x.ia)).size === 2, 'cada cosa dice cuál de las dos abrir');
const pg = texto(con_('pro', 'gratis')), gp = texto(con_('gratis', 'pro')), nada = texto(U.html());
ok(/No entra en tu plan gratis/.test(pg) && !/No entra|Solo con un plan/.test(gp) && /Solo con un plan de pago/.test(nada), 'los vídeos de Gemini: dice si entran en tu plan');
ok(/Opus para lo difícil/.test(pg) && !/Opus/.test(gp) && /viene en los planes de pago/.test(nada), 'Opus solo se aconseja si entra en tu plan');
ok(/lo elige él/.test(pg) && /Déjalo en Auto/.test(gp), 'en Gemini, elegir modelo solo si se puede');
ok(texto(con_('gratis', 'gratis', 'quiza')) === nada, 'un plan que solo se supone no cuenta');
// Lo que dice cuadra con ias.js
const [cl, ge] = I.TUYAS, t = a => a.da.gratis.map(f => f.join(' ')).join(' ');
ok(cl.modelos.find(m => m.fam === 'opus').en && ['sonnet', 'haiku'].every(f => !cl.modelos.find(m => m.fam === f).en), 'Opus es de pago, y Sonnet y Haiku no (ias.js)');
ok(/ni crear vídeos/.test(t(ge)) && /Elegir modelo/.test(t(ge)) && /No crea fotos ni canciones/.test(cl.mas), 'lo de los vídeos, el modelo y las imágenes también cuadra');
const con = leer('extension/content.js'), ir = [...U.html().matchAll(/data-ir="(\w+)"/g)].map(m => m[1]);
ok(ir.length === 3 && ir.every(k => con.includes(`data-parte="${k}"`)), 'los botones llevan a pestañas que existen');
ok(!/<img|onerror/.test(con_('"><img onerror=1>', '<b>')), 'nada de fuera se cuela como código');
ok(!/muhammad|tamultec|\d+ años/i.test(leer('extension/usar.js')), 'nada del usuario en el archivo');
const man = leer('extension/manifest.json'); ok(man.indexOf('"usar.js"') > 0 && man.indexOf('"usar.js"') < man.indexOf('"content.js"'), 'el manifiesto lo carga antes que content.js');
console.log('\nFAILS:', mal); process.exit(mal ? 1 : 0);
