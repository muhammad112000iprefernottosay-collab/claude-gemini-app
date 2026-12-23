// Nota de la recomendación con frases que no se han usado para entrenar.
// Uso:  node pruebas/recomendador/medir.js [examen.txt] [--ver]
const fs = require('fs'), path = require('path');
const E = path.join(__dirname, '..', '..', 'extension');
const R = new Function(fs.readFileSync(path.join(E, 'pesos.js'), 'utf8') + fs.readFileSync(path.join(E, 'recomendar.js'), 'utf8') + ';return RECOMENDAR')();
const f = process.argv.slice(2).find(x => !x.startsWith('--')) || path.join(__dirname, 'examen.txt'), ver = process.argv.includes('--ver');
const BUENO = { d: 0, f: 1, n: 2, p: 3, s: 5, q: 6, t: 4, x: 4, g: 6 };   // con s, q y p dentro de un proyecto (chat = 5)
let n = 0, tipo = 0, nivel = 0, cerca = 0; const mal = [];
for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
  const [k, t] = l.split('\t'); if (!t || l.startsWith('#')) continue;
  const m = R.mensaje(t, { chat: 'sqp'.includes(k) ? 5 : 0 }); n++;
  if (m.tipo === k) tipo++;
  const d = Math.abs(m.nivel - BUENO[k]); if (d === 0) nivel++; if (d <= 1) cerca++; else mal.push([k, m.tipo, m.nivel, t]);
}
console.log(`${path.basename(f)}: ${n} frases · tipo exacto ${(100 * tipo / n).toFixed(0)} % · modelo y esfuerzo exactos ${(100 * nivel / n).toFixed(0)} % · exactos o a un paso ${(100 * cerca / n).toFixed(0)} %`);
if (ver) mal.forEach(x => console.log('  ', ...x));
process.exit(cerca / n < 0.9 ? 1 : 0);
