// Pruebas de extension/ias.js (los datos del panel «Qué IA usar para qué»). Uso: node pruebas/ias.js
const fs = require('fs'), path = require('path'), leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const I = new Function(leer('extension/ias.js') + ';return IAS')(); let mal = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) mal++; };
const edad = Math.round((Date.now() - Date.parse(I.fecha + 'T00:00:00Z')) / 864e5);
ok(/^20\d\d-\d\d-\d\d$/.test(I.fecha) && edad >= -1, `fecha de los datos: ${I.fecha} (hace ${edad} días)`);
if (edad > 30) console.log('AVISO los datos tienen más de 30 días: ver «El panel de las IAs» en MANTENIMIENTO.md');
ok(I.TUYAS.map(a => a.id).join() === 'claude,gemini', 'están las dos IAs de la app');
const texto = h => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
for (const a of I.TUYAS) {
  const ps = Object.keys(a.planes);
  ok(a.destaca && a.mas && a.pie && a.modelos.length >= 3 && a.modelos.every(m => m.para && m.gasto && (m.nombre || (m.fam && m.ver))), `${a.nombre}: cada modelo dice para qué es y cuánto gasta`);
  ok(a.modelos.every(m => m.nota == null || (Number.isInteger(m.nota) && m.nota > 0 && m.nota <= 100)), `${a.nombre}: notas de 0 a 100`);
  ok(ps.length === 4 && ps.every(p => (a.da[p] || []).length >= 3 && a.da[p].every(f => f.length === 2 && f[0] && f[1])) && Object.keys(a.da).every(p => ps.includes(p)), `${a.nombre}: cada plan dice lo que trae`);
  ok(a.modelos.every(m => (m.en || ps).filter(p => ps.includes(p)).every(p => typeof m.gasto === 'string' || m.gasto[p])), `${a.nombre}: el gasto está puesto en todos los planes donde sale el modelo`);
  for (const p of ps) {
    const h = I.html('tuyas', { sitio: a.id, planes: { [a.id]: { p, de: 'tu' } } }), t = texto(h.slice(0, h.indexOf('</section>')));
    const dentro = a.modelos.filter(m => !m.en || m.en.includes(p)).map(m => m.nombre || m.fam[0].toUpperCase() + m.fam.slice(1) + ' ' + m.ver);
    ok(t.includes('Lo que te da tu plan ' + (p === 'gratis' ? 'gratis' : { plus: 'Plus', pro: 'Pro', max: 'Max', ultra: 'Ultra' }[p])) && dentro.every(n => t.includes(n)) && !/undefined|\[object|NaN|null/.test(h) && h.includes(`<option value="${p}" selected>`), `${a.nombre} con plan ${p}: habla de ese plan`);
  }
}
const g0 = I.html('tuyas', { sitio: 'gemini' }), gp = I.html('tuyas', { sitio: 'gemini', planes: { gemini: { p: 'pro' } } }), corta = h => texto(h.slice(0, h.indexOf('</section>')));
ok(/No he conseguido leer tu plan de Gemini/.test(g0) && /Lo leo la próxima vez que lo uses/.test(I.html('tuyas', { sitio: 'claude' })) && (g0.match(/data-elige="gemini\|/g) || []).length === 4 && !/Neon/.test(corta(g0)), 'si no se sabe tu plan de Gemini, lo pregunta y no se inventa nada');
ok(/Neon 59/.test(corta(gp).replace(/ Gasta bastante Pensar a fondo y trabajos complicados\./, '')) && /Fuera de tu plan: Carbon/.test(corta(gp)) && !/leer tu plan|leído tu plan/.test(gp), 'con Pro: Neon sí, y Carbon fuera del plan');
ok(['opus', 'sonnet', 'haiku', 'fable'].every(f => I.TUYAS[0].modelos.filter(m => m.fam === f).length === 1), 'una ficha por familia de Claude');
const nota = n => { const [f, v] = n.toLowerCase().split(' '); const m = I.TUYAS.flatMap(a => a.modelos).find(x => (x.nombre || '').toLowerCase() === f || (x.fam === f && x.ver === v)); return m && m.nota; };
const fable = I.TUYAS[0].modelos.find(m => m.fam === 'fable'), opus = I.TUYAS[0].modelos.find(m => m.fam === 'opus');
ok(!/no supera a/.test(fable.para) || (fable.nota <= opus.nota && fable.para.includes('Opus ' + opus.ver)), 'lo que se dice de Fable cuadra con las notas');
for (const x of I.PLANES) { const m = x.porque.match(/(\w+), que saca la misma nota que (\w+ [\d.]+)/); if (m) ok(nota(m[1]) === nota(m[2]) && nota(m[1]) > 0, `${x.nombre}: ${m[1]} y ${m[2]} tienen de verdad la misma nota`); }
// Planes que compensan
const euros = t => +(t.match(/([\d]+(?:,\d+)?) €/) || [])[1]?.replace(',', '.');
ok(I.PLANES.length >= 3 && I.PLANES.every(x => x.nombre && euros(x.precio) > 0 && x.para && x.porque && x.ojo && /^[\w.-]+\.\w+\/[\w/]*$/.test(x.web)), 'cada plan: precio en euros, para qué, por qué, lo malo y dirección');
for (const x of I.PLANES.filter(y => y.ia === 'gemini')) ok(x.precio.startsWith(I.TUYAS[1].planes[x.plan]), `${x.nombre}: el mismo precio en las dos partes`);
const pr = n => euros(I.PLANES.find(x => x.nombre === n).precio); ok(Math.round(pr('Claude Max') / pr('Google AI Pro')) === 5, 'lo de «cinco veces menos» cuadra con los precios');
const pl = (c, g) => { const h = I.html('planes', { planes: { ...(c && { claude: { p: c } }), ...(g && { gemini: { p: g } }) } }); return [...h.matchAll(/<h3>([^<]+)/g)].map(m => m[1]).join(); };
ok(pl('pro', '') === 'Google AI Pro,Claude Max,Google AI Plus,ChatGPT Plus' && pl('pro', 'pro') === 'Claude Max,ChatGPT Plus' && pl('max', 'plus') === 'Google AI Pro,ChatGPT Plus' && pl('ultra', 'ultra') === 'ChatGPT Plus', 'no te recomienda lo que ya tienes');
ok(/Estoy leyendo tu plan de Gemini/.test(I.html('tuyas', { leyendo: true })) && !/data-elige/.test(I.html('tuyas', { leyendo: true })) && !/Estoy leyendo/.test(I.html('tuyas', { leyendo: true, planes: { gemini: { p: 'pro', de: 'pagina' } } })), 'mientras se lee el plan lo dice y no pregunta');
ok(/Aún no he podido leer tu plan de Gemini/.test(I.html('tuyas', { planes: { gemini: { p: 'gratis', de: 'quiza' } } })), 'si el plan solo se supone, lo pregunta');
ok(/Google AI Pro/.test(I.consejo('pro', '')) && /márcalo/.test(I.consejo('pro', '')) && !/márcalo/.test(I.consejo('pro', 'plus')) && /Claude Max/.test(I.consejo('pro', 'pro')) && /No te hace falta/.test(I.consejo('max', 'pro')), 'el consejo cambia según lo que tengas');
ok(I.OTRAS.length >= 4 && I.OTRAS.every(x => x.nombre && x.para && x.porque && x.ojo && /^[\w.-]+\.\w+$/.test(x.web)), 'las otras: para qué, por qué, lo malo y dirección');
const gratis = I.OTRAS.filter(x => x.nota != null && x.de !== 'el de pago');
ok(!/la que mejor razona/.test((I.OTRAS.find(x => x.nombre === 'DeepSeek') || {}).porque || '') || gratis.every(x => x.nombre === 'DeepSeek' || x.nota < I.OTRAS.find(y => y.nombre === 'DeepSeek').nota), '«la que mejor razona» cuadra con las notas');
const h = I.html('tuyas', { puesto: { fam: 'opus', ver: '5.6' }, modelos: ['Opus 5.6', 'Opus 5.7'] }), g = I.html('otras') + I.html('planes');
ok((h.match(/Es el que tienes puesto/g) || []).length === 1 && /Opus 5\.7<\/b><small>Nuevo/.test(h), 'marca el modelo puesto y enseña los que aún no tienen ficha');
ok(!/undefined|NaN|null|\[object/.test(h + g), 'sin huecos');
ok(I.faltan(['Opus 5.6', 'Fable', 'Opus 3', 'Haiku 5.5']).length === 0 && I.faltan(['Sonnet 6', 'Mythos 5']).join() === 'Sonnet 6,Mythos 5', 'sabe qué modelos no tienen ficha');
ok(!/<script|onerror|javascript:/i.test(I.html('tuyas', { modelos: ['Opus 9<img src=x onerror=1>'], planes: { gemini: { p: '"><img onerror=1>' } } })), 'nada de fuera se cuela como código');
// El aviso del doble de uso se quita solo cuando se acaba
const D = Date.now, hoy = I.TUYAS[0].hoy; if (hoy) { Date.now = () => Date.parse(hoy.hasta) - 1; const a = I.html('tuyas').includes(hoy.t); Date.now = () => Date.parse(hoy.hasta) + 1; const b = I.html('tuyas').includes(hoy.t); Date.now = D; ok(a && !b, 'el aviso de «hasta el…» desaparece solo'); }
console.log('\nFAILS:', mal); process.exit(mal ? 1 : 0);
