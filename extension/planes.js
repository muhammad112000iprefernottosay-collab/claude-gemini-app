// Panel «Planes»: qué plan de Claude y de Gemini te conviene, solo de las dos IAs de la app. La recomendación sale de
// lo que tienes ahora (lo lee la app) y de tres cosas que marcas en el propio panel: cuánto quieres gastar, tu edad y
// para qué las usas. Eso se guarda solo en tu ordenador: nunca va a los informes ni a este archivo, que es público.
// Los precios y lo que trae cada plan salen de ias.js (IAS.TUYAS), para no tenerlos dos veces. Las edades, de:
//
//   Claude, edad mínima ................... support.claude.com/en/articles/13117299
//   Planes de Google AI, edad ............. support.google.com/gemini/answer/14517446 (18 en el Espacio Económico Europeo)
//   Cuenta de Google, edad en España ...... support.google.com/accounts/answer/1350409 (14)
//   AdSense, edad ......................... support.google.com/accounts/answer/1350409 (18)
const PLANESIA = (() => {
  const FECHA = '2026-12-25';
  const PRECIO = {
    claude: { gratis: 'Gratis', pro: '20 $ al mes más IVA, unos 22 €', max: '100 $ al mes más IVA, unos 108 €', ultra: '200 $ al mes más IVA' },
    gemini: { gratis: 'Gratis', plus: '4,99 € al mes', pro: '21,99 € al mes', ultra: 'Desde 99,99 € al mes' }
  };
  const NOMBRE = { claude: { gratis: 'Claude gratis', pro: 'Claude Pro', max: 'Claude Max', ultra: 'Claude Ultra' }, gemini: { gratis: 'Gemini gratis', plus: 'Google AI Plus', pro: 'Google AI Pro', ultra: 'Google AI Ultra' } };
  const EUROS = { claude: { gratis: 0, pro: 22, max: 108, ultra: 216 }, gemini: { gratis: 0, plus: 4.99, pro: 21.99, ultra: 99.99 } };
  // Edad mínima en España
  const EDAD = { claude: () => 18, gemini: p => (p === 'gratis' ? 14 : 18) };
  const PREGUNTAS = [
    ['gasto', '¿Cuánto quieres gastar al mes en IA?', [['', 'Sin decir'], ['nada', 'Nada'], ['poco', 'Hasta 5 €'], ['medio', 'Hasta 25 €'], ['mucho', 'Más de 25 €']]],
    ['edad', 'Tu edad', [['', 'Sin decir'], ['menor', 'Menos de 18'], ['mayor', '18 o más']]],
    ['uso', '¿Para qué las usas más?', [['todo', 'De todo'], ['programar', 'Programar'], ['videos', 'Vídeos e imágenes'], ['estudiar', 'Estudiar y escribir']]]
  ];
  const DE_SERIE = { gasto: '', edad: '', uso: 'todo' };
  const NO_COMPENSAN = 'Claude Ultra y Google AI Ultra no te compensan: son para quien trabaja con esto todo el día.';

  // Qué te recomiendo. perfil: { gasto, edad, uso }. tiene: { claude: 'pro', gemini: 'gratis' } (lo que se sepa)
  // Devuelve { plan: [[ia, plan]], lineas: [texto], si18: si depende de tener 18 años, falta: si no has dicho cuánto gastar }
  function para(perfil = {}, tiene = {}) {
    const p = { ...DE_SERIE, ...perfil }, out = { plan: [], lineas: [], si18: p.edad !== 'menor' && p.edad !== 'mayor' };
    const paga = ['claude', 'gemini'].filter(k => tiene[k] && tiene[k] !== 'gratis');
    const yaLo = (k, pl) => (tiene[k] === pl ? ' Ya lo tienes.' : '');
    if (p.edad === 'menor') {
      out.plan = [['gemini', 'gratis']];
      out.lineas.push('En España, los planes de pago de Google piden 18 años, y Claude pide 18 años para usarlo, también gratis.');
      out.lineas.push('Gemini gratis se puede usar desde los 14 años y trae imágenes, canciones, Deep Research y Gemini Notebook. Hasta los 18, no te hace falta pagar nada.');
      if (tiene.claude && tiene.claude !== 'gratis') out.lineas.push(`Si pagas ${NOMBRE.claude[tiene.claude]}, cancélalo en Claude, en Ajustes › Facturación.`);
      if (p.uso === 'videos') out.lineas.push('Para cobrar por tus vídeos en YouTube hace falta AdSense, que pide 18 años: antes, tiene que ser la cuenta de un adulto.');
      return out;
    }
    const g = p.gasto;
    if (!g) {
      out.falta = true; out.si18 = false;
      out.lineas.push('Marca abajo cuánto quieres gastar al mes y tu edad, y te digo qué plan te conviene.');
      out.lineas.push('Mientras, lo que más compensa sin pagar es Gemini gratis: imágenes, canciones, Deep Research y Gemini Notebook.');
    } else if (g === 'nada') {
      out.plan = [['gemini', 'gratis'], ['claude', 'gratis']];
      out.lineas.push('Gemini gratis para imágenes, canciones, investigar y tus apuntes. Claude gratis para escribir y programar, con poco uso.');
      if (paga.length) out.lineas.push(`Ahora pagas ${paga.map(k => NOMBRE[k][tiene[k]]).join(' y ')}: si no quieres gastar nada, cancélalo en sus ajustes.`);
    } else if (g === 'poco') {
      out.plan = [['gemini', 'plus'], ['claude', 'gratis']];
      out.lineas.push(`Google AI Plus (${PRECIO.gemini.plus}): el doble de uso en Gemini, eliges Helium, crea vídeos y trae 400 GB de espacio.${yaLo('gemini', 'plus')}`);
      if (p.uso === 'programar') out.lineas.push('Para programar, Claude gratis se queda corto, pero con este dinero no llega a Claude Pro.');
      const caro = paga.filter(k => EUROS[k][tiene[k]] > 5);
      if (caro.length) out.lineas.push(`Ahora pagas ${caro.map(k => NOMBRE[k][tiene[k]]).join(' y ')}, más de lo que quieres gastar.`);
    } else if (g === 'medio') {
      const k = p.uso === 'programar' ? 'claude' : 'gemini';
      out.plan = [[k, 'pro'], [k === 'claude' ? 'gemini' : 'claude', 'gratis']];
      out.lineas.push(k === 'claude'
        ? `Claude Pro (${PRECIO.claude.pro}): Opus para programar, más uso y Claude Code.${yaLo('claude', 'pro')} Gemini, gratis.`
        : `Google AI Pro (${PRECIO.gemini.pro}): Neon para pensar a fondo, 4 veces más uso, vídeos y 5 TB de espacio.${yaLo('gemini', 'pro')} Claude, gratis.`);
      if (paga.length === 2) out.lineas.push('Ahora pagas los dos: con este dinero solo llega para uno.');
    } else {
      out.plan = [['claude', 'pro'], ['gemini', 'pro']];
      out.lineas.push(`Claude Pro y Google AI Pro, unos 44 € al mes. Claude para programar y escribir; Gemini para imágenes, vídeos y cuando Claude se te acabe, que es a la que te pasa esta app.${tiene.claude === 'pro' && tiene.gemini === 'pro' ? ' Ya los tienes.' : ''}`);
      out.lineas.push(`Claude Max (${PRECIO.claude.max}) solo si Claude se te acaba varios días por semana. Si es algún día suelto, mejor créditos de uso: en Claude, Ajustes › Uso.`);
    }
    return out;
  }

  const css = `
    .plan .body{padding:6px 18px 24px}
    .plan .rec{margin:14px 0 4px;padding:14px 16px 16px;border-radius:14px;background:var(--soft)}
    .plan .rec h3{margin:0 0 8px;font-size:13px;font-weight:700;color:var(--mut)}
    .plan .rec .yo{margin:0 0 8px;font-size:17px;line-height:1.3;font-weight:700;text-wrap:pretty}
    .plan .rec p{margin:6px 0 0;font-size:14px;line-height:1.5;text-wrap:pretty}
    .plan .rec .si{font-size:13px;color:var(--mut)}
    .plan .pre{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;align-items:center;margin:14px 0 0;font-size:13.5px}
    .plan .pre select{width:auto;max-width:170px;padding:4px 7px;font-size:13px;font-weight:600;border-radius:8px;cursor:pointer}
    .plan .nota{margin:8px 0 0;font-size:12px;line-height:1.45;color:var(--mut)}
    .plan h4{display:flex;align-items:center;gap:8px;margin:24px 0 4px;font-size:16px;font-weight:700}
    .plan h4 i{width:10px;height:10px;border-radius:50%}
    .plan .pl{padding:11px 0;border-top:1px solid var(--line)}
    .plan .pl:first-of-type{border-top:0}
    .plan .pl .cab{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
    .plan .pl b{font-size:14.5px}
    .plan .pl .pr{font-size:13px;font-weight:600;color:var(--mut)}
    .plan .pl .et{font-size:11.5px;font-weight:600;border:1px solid var(--line);border-radius:999px;padding:0 7px;color:var(--mut)}
    .plan .pl .et.tu{color:var(--ink);border-color:var(--ink)}
    .plan .pl p{margin:3px 0 0;font-size:13.5px;line-height:1.45;text-wrap:pretty}
    .plan .pl .da b{font-size:13.5px}
    .plan .pl .ed{font-size:12.5px;color:var(--mut)}
    .plan .fin{margin:18px 0 0;font-size:12.5px;line-height:1.5;color:var(--mut);text-wrap:pretty}
    .plan select:focus-visible{outline:2px solid var(--g);outline-offset:2px}
    @media (max-width:440px){.plan .pre{grid-template-columns:minmax(0,1fr)}.plan .pre select{max-width:none;width:100%}}`;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dia = f => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  // Lo que se sabe de tus planes: solo lo leído o marcado por ti, nunca lo que se supone
  const tienes = planes => Object.fromEntries(['claude', 'gemini'].map(k => { const x = (planes || {})[k]; return [k, x && x.de !== 'quiza' && PRECIO[k][x.p] ? x.p : '']; }).filter(([, v]) => v));
  // ias: IAS (de ias.js). o: { planes, perfil }
  function html(ias, o = {}) {
    const perfil = { ...DE_SERIE, ...(o.perfil || {}) }, tiene = tienes(o.planes), r = para(perfil, tiene);
    const tuyo = Object.entries(tiene).map(([k, p]) => NOMBRE[k][p]);
    const rec = `<section class="rec" aria-live="polite"><h3>Para ti</h3>
      <p class="yo">${r.falta ? 'Dime cuánto quieres gastar' : (r.si18 ? 'Si tienes 18 años o más: ' : '') + r.plan.map(([k, p]) => esc(NOMBRE[k][p])).join(' y ')}</p>
      ${r.lineas.map(t => `<p>${esc(t)}</p>`).join('')}
      ${r.si18 ? '<p class="si">Si tienes menos de 18, márcalo abajo: la recomendación cambia.</p>' : ''}
      <div class="pre">${PREGUNTAS.map(([k, t, ops]) => `<label for="pp-${k}">${esc(t)}</label><select id="pp-${k}" data-perfil="${k}">${ops.map(([v, n]) => `<option value="${v}"${perfil[k] === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`).join('')}</div>
      <p class="nota">Ahora tienes: ${tuyo.length ? esc(tuyo.join(' y ')) : 'aún no lo he leído'}. Lo que marcas aquí se queda en tu ordenador.</p></section>`;
    const lista = id => {
      const a = ias.TUYAS.find(x => x.id === id);
      return `<h4><i style="background:var(${a.color})"></i>${a.nombre}</h4>` + Object.keys(PRECIO[id]).map(p => `<div class="pl"><div class="cab"><b>${esc(NOMBRE[id][p])}</b><span class="pr">${esc(PRECIO[id][p])}</span>${tiene[id] === p ? '<span class="et tu">El tuyo</span>' : ''}</div>
        ${(a.da[p] || []).filter(([t]) => !/^Lo (que no|de )/.test(t)).slice(0, 3).map(([t, d]) => `<p class="da"><b>${esc(t)}.</b> ${esc(d)}</p>`).join('')}
        <p class="ed">${id === 'claude' ? 'Desde 18 años, como todo Claude.' : `Desde ${EDAD.gemini(p)} años en España.`}</p></div>`).join('');
    };
    return rec + lista('claude') + lista('gemini') + `<p class="fin">${esc(NO_COMPENSAN)}</p><p class="fin">Precios de España, mirados el ${dia(ias.fecha)}. Cambian a menudo: confírmalos antes de pagar.</p>`;
  }
  return { fecha: FECHA, PRECIO, NOMBRE, EUROS, EDAD, PREGUNTAS, DE_SERIE, para, tienes, css, html };
})();
