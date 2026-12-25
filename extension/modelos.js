// Modelo y esfuerzo en Claude: solo se lee cuál está puesto. La app no los cambia ni toca el menú de Claude.
const MODELOS = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const normal = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

  /* ---------- Leer el modelo puesto ---------- */
  const FAM = ['haiku', 'sonnet', 'opus', 'fable', 'mythos'];
  const NIVEL = ['bajo', 'medio', 'alto', 'extra', 'max'];
  const NIVEL_NOMBRE = { bajo: 'Bajo', medio: 'Medio', alto: 'Alto', extra: 'Extra alto', max: 'Máximo' };
  function nivelDe(t) {
    const n = normal(t).replace(/^(effort|esfuerzo)\s*:?\s*/, '');
    if (/^(extra|xhigh|muy alto|x-high)/.test(n)) return 'extra';
    if (/^(max|maximo|maxima)\b/.test(n)) return 'max';
    if (/^(low|bajo|baja)\b/.test(n)) return 'bajo';
    if (/^(medium|medio|media)\b/.test(n)) return 'medio';
    if (/^(high|alto|alta)\b/.test(n)) return 'alto';
    return null;
  }
  function modeloDe(t) {
    const m = String(t || '').match(/^\s*(?:claude\s+)?(haiku|sonnet|opus|fable|mythos)\s*(\d+(?:\.\d+)?)?/i);
    return m ? { fam: m[1].toLowerCase(), ver: m[2] || '', nombre: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + (m[2] ? ' ' + m[2] : ''), resto: String(t).slice(m[0].length) } : null;
  }
  const boton = () => PIEZAS.one('model');
  function leer() {
    const b = boton(); if (!b) return null;
    const t = (b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim() || b.getAttribute('aria-label') || '';
    const i = t.search(/haiku|sonnet|opus|fable|mythos/i);
    const m = i >= 0 ? modeloDe(t.slice(i)) : null;
    if (!m) return null;
    return { fam: m.fam, ver: m.ver, nombre: m.nombre, niv: nivelDe(m.resto.replace(/^[\s·•,:-]+/, '')) };
  }
  const clave = x => x ? `${x.fam} ${x.ver} ${x.niv || '-'}` : '';
  const texto = x => x ? x.nombre + (x.niv ? ' · ' + NIVEL_NOMBRE[x.niv] : '') : '';

  return { leer, modeloDe, clave, texto, FAM, NIVEL, NIVEL_NOMBRE };
})();
