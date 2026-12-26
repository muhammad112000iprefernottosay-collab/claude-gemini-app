// Pruebas de extension/info.js (el panel «Cómo usar bien la extensión»). Uso: node pruebas/info.js
const fs = require('fs'), path = require('path'), leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const I = new Function(leer('extension/info.js') + ';return INFO')(); let mal = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) mal++; };
const con = leer('extension/content.js'), barra = con.slice(con.indexOf('<div class="bar" id="bar"'), con.indexOf('<div class="chip"'));
const hay = [...barra.matchAll(/<(?:button|span class="grip")[^>]*?(?:data-site="(\w+)"|id="(\w+)")/g)].map(m => m[1] || m[2]).filter(x => !/^(dot|wdot)$/.test(x));
const dice = I.BOTONES.flatMap(b => b.id.split(' '));
ok(hay.length >= 7 && hay.every(x => dice.includes(x)), 'todos los botones de la barra están explicados ' + hay.filter(x => !dice.includes(x)));
ok(dice.every(x => hay.includes(x)), 'y no se explica ninguno que no exista ' + dice.filter(x => !hay.includes(x)));
for (const b of I.BOTONES) { const t = b.cara.replace(/<[^>]+>/g, ' ').trim().split(/\s+/)[0]; ok(barra.includes(t), `el dibujo de «${t}» es el de la barra`); }
const h = I.html({ estado: [[1, 'Bien <b>x</b>'], [0, 'Pendiente'], [2, 'Mal']], notas: 'Novedad' });
ok(/✓/.test(h) && /✗/.test(h) && h.includes('Bien &lt;b&gt;') && h.includes('Novedad') && !/undefined|NaN|null/.test(h), 'enseña cómo está todo, sin huecos ni código de fuera');
ok(!/Lo nuevo/.test(I.html({})) && !/undefined/.test(I.html({})), 'sin novedades no deja el hueco');
ok(h.indexOf('Para sacarle partido') > 0 && h.indexOf('Para sacarle partido') < h.indexOf('Los botones de la barra'), 'lo primero, cómo sacarle partido');
const textos = h.replace(/<[^>]+>/g, ' ');
for (const t of ['Guardar en la memoria', 'Exportar copia', 'Enlazar']) ok(textos.includes(t) && con.includes('>' + t + '<'), `«${t}» se llama así en la app`);
console.log('\nFAILS:', mal); process.exit(mal ? 1 : 0);
