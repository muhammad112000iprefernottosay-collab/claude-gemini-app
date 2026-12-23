// Pruebas de extension/ias.js (los datos del panel «Qué IA usar para qué»). Uso: node pruebas/ias.js
const fs = require('fs'), path = require('path'), leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const I = new Function(leer('extension/ias.js') + ';return IAS')(); let mal = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) mal++; };
const edad = Math.round((Date.now() - Date.parse(I.fecha + 'T00:00:00Z')) / 864e5);
ok(/^20\d\d-\d\d-\d\d$/.test(I.fecha) && edad >= -1, `fecha de los datos: ${I.fecha} (hace ${edad} días)`);
if (edad > 30) console.log('AVISO los datos tienen más de 30 días: ver «El panel de las IAs» en MANTENIMIENTO.md');
ok(I.TUYAS.map(a => a.id).join() === 'claude,gemini', 'están las dos IAs de la app');
for (const a of I.TUYAS) {
  ok(a.destaca && a.mas && a.pie && a.modelos.length >= 3 && a.modelos.every(m => m.para && m.gasto && (m.nombre || (m.fam && m.ver))), `${a.nombre}: cada modelo dice para qué es y cuánto gasta o qué plan pide`);
  ok(a.modelos.every(m => m.nota == null || (Number.isInteger(m.nota) && m.nota > 0 && m.nota <= 100)), `${a.nombre}: notas de 0 a 100`);
}
ok(['opus', 'sonnet', 'haiku', 'fable'].every(f => I.TUYAS[0].modelos.filter(m => m.fam === f).length === 1), 'una ficha por familia de Claude');
const fable = I.TUYAS[0].modelos.find(m => m.fam === 'fable'), opus = I.TUYAS[0].modelos.find(m => m.fam === 'opus');
ok(!/no supera a/.test(fable.para) || (fable.nota <= opus.nota && fable.para.includes('Opus ' + opus.ver)), 'lo que se dice de Fable cuadra con las notas');
ok(I.OTRAS.length >= 4 && I.OTRAS.every(x => x.nombre && x.para && x.porque && x.ojo && /^[\w.-]+\.\w+$/.test(x.web)), 'las otras: para qué, por qué, lo malo y dirección');
const gratis = I.OTRAS.filter(x => x.nota != null && x.de !== 'el de pago');
ok(!/la que mejor razona/.test((I.OTRAS.find(x => x.nombre === 'DeepSeek') || {}).porque || '') || gratis.every(x => x.nombre === 'DeepSeek' || x.nota < I.OTRAS.find(y => y.nombre === 'DeepSeek').nota), '«la que mejor razona» cuadra con las notas');
const h = I.html('tuyas', { puesto: { fam: 'opus', ver: '5.6' }, modelos: ['Opus 5.6', 'Opus 5.7'] }), g = I.html('otras');
ok((h.match(/Es el que tienes puesto/g) || []).length === 1 && /Opus 5\.7<\/b><small>Nuevo/.test(h), 'marca el modelo puesto y enseña los que aún no tienen ficha');
ok(!/undefined|NaN|null/.test(h + g), 'sin huecos');
ok(I.faltan(['Opus 5.6', 'Fable', 'Opus 3', 'Haiku 5.5']).length === 0 && I.faltan(['Sonnet 6', 'Mythos 5']).join() === 'Sonnet 6,Mythos 5', 'sabe qué modelos no tienen ficha');
ok(!/<script|onerror|javascript:/i.test(I.html('tuyas', { modelos: ['Opus 9<img src=x onerror=1>'] })), 'nada de fuera se cuela como código');
console.log('\nFAILS:', mal); process.exit(mal ? 1 : 0);
