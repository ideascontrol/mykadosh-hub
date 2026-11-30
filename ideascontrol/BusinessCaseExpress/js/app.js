/* =====================================================================
   Business Case Express · Inversión en Control Biométrico — APLICACIÓN
   Flujo: Presentación → 1 Conoce tu empresa → 2 Costos y oportunidades → 3 Inversión →
   4 Escenarios → 5 Business Case (resultados) → Business Case de una página (PDF).
   Simulación y datos propios usan el mismo motor (BCE.motor.calcular).
   Los datos viven solo en memoria: no se guardan en el navegador ni en servidores.
   ===================================================================== */
window.BCE = window.BCE || {};
BCE.app = (function () {
  'use strict';
  const M = BCE.motor, C = window.BCE_CFG, raiz = document.getElementById('app');
  const COL = { pri: '#0E76BC', teal: '#159090', oro: '#C9A227', osc: '#0B2945', tinta: '#1D2B36', gris: '#5B6770', suave: '#8A96A0', linea: '#E3E8EC', ok: '#1F7A4D', err: '#B42318' };
  const PASOS = [[1, 'Conoce tu empresa'], [2, 'Costos y oportunidades'], [3, 'Estima la inversión'], [4, 'Explora los escenarios'], [5, 'Tu Business Case']];

  /* ---------- Estado (solo memoria) ---------- */
  let S;
  const vacioDatos = () => ({ empresa: {}, costos: {}, inversion: {}, recurrentes: {}, supuestos: Object.assign({}, M.SUPUESTOS) });
  function nuevaSesion() { S = { id: uid(), modo: null, d: vacioDatos(), max: 1, ilustrativos: false, empresaInforme: '', avisado: {} }; }
  function uid() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  const clon = (o) => JSON.parse(JSON.stringify(o));
  const sim = () => S.modo === 'SIMULACION';

  /* ---------- Formatos: cantidades sin decimales, porcentajes con 2 ---------- */
  const nf = (d) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: d, minimumFractionDigits: d });
  const num = (v) => (v == null ? '—' : nf(0).format(v));
  const pct = (v) => (v == null ? '—' : nf(2).format(v) + ' %');            // v ya en porcentaje
  const mon = (v) => (v == null ? '—' : (v < 0 ? '−$' : '$') + nf(0).format(Math.abs(Math.round(v))));
  const monM = (v) => (v < 0 ? '−$' : '$') + nf(0).format(Math.abs(v) / 1e6) + ' M';
  const meses = (m) => (m == null ? null : m === 0 ? 'Inmediata' : nf(1).format(m) + (Math.abs(m - 1) < .05 ? ' mes' : ' meses'));   // meses con 1 decimal
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function leerNum(t) {
    let x = String(t == null ? '' : t).replace(/[$%\s]/g, '');
    if (!x) return null;
    if (x.indexOf(',') >= 0) x = x.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, '');
    return /^-?\d+(\.\d+)?$/.test(x) ? parseFloat(x) : NaN;
  }
  const fmtIn = (v) => (v == null || v === '' || isNaN(v) ? '' : nf(v % 1 ? 2 : 0).format(v));

  /* ---------- Gráficas ---------- */
  let graficas = [];
  function grafica(el, opt) { if (!el || !window.echarts) return; const g = echarts.init(el, null, { renderer: 'svg' }); g.setOption(Object.assign({ textStyle: { fontFamily: 'Montserrat, Arial, sans-serif', color: COL.tinta }, animationDuration: 400 }, opt)); graficas.push(g); return g; }
  function limpiarGraficas() { graficas.forEach((g) => { try { g.dispose(); } catch (e) { /* cerrada */ } }); graficas = []; }
  window.addEventListener('resize', () => graficas.forEach((g) => g.resize()));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => graficas.forEach((g) => g.resize()));
  window.addEventListener('beforeprint', () => graficas.forEach((g) => g.resize()));

  /* ---------- Navegación ---------- */
  function ir(h) { if (location.hash === '#' + h) render(); else location.hash = h; }
  window.addEventListener('hashchange', render);
  function render() {
    limpiarGraficas();
    const h = (location.hash || '#inicio').slice(1).split('/');
    let vista = h[0] || 'inicio', paso = +h[1] || 1;
    if ((vista === 'paso' || vista === 'informe') && !S.modo) vista = 'inicio';
    if (vista === 'paso' && paso > S.max) paso = S.max;
    if (vista === 'informe' && S.max < 5) { vista = 'paso'; paso = S.max; }
    S.vista = vista; S.paso = paso;
    document.body.dataset.vista = vista;
    raiz.innerHTML = cabecera() + '<main class="au-main" id="auMain" tabindex="-1">' + (sim() && vista !== 'inicio' ? bandaSim() : '') +
      (vista === 'paso' ? (paso === 5 ? vResultados() : vPaso(paso)) : vista === 'informe' ? vInforme() : vInicio()) + '</main>' + pie();
    enlazar();
    window.scrollTo(0, 0);
  }

  function cabecera() {
    const act = S.vista === 'informe' ? 5 : S.vista === 'paso' ? S.paso : 0;
    return '<header class="au-cab"><div class="au-cab__in"><a class="au-marca" href="#inicio" aria-label="Inicio"><img src="/ideascontrol/assets/ideascontrol.webp" alt="Ideas Control"><span><b>Business Case Express</b><small>Inversión en Control Biométrico</small></span></a>' +
      '<div class="au-cab__acc">' + (S.modo ? '<button type="button" class="au-btn au-btn--sec au-btn--sm" data-acc="finalizar">Finalizar y limpiar mi análisis</button>' : '') +
      '<button type="button" class="au-btn au-btn--pri au-btn--sm" data-cta="contacto" data-origen="encabezado">Conversar con Ideas Control</button></div></div>' +
      (act ? '<ol class="au-etapas" aria-label="Pasos">' + PASOS.map(([n, t]) => {
        const cls = n < act ? 'hecha' : n === act ? 'actual' : '', ok = n !== act && n <= S.max;
        return '<li class="' + cls + '">' + (ok ? '<button type="button" data-paso="' + n + '" title="Ir a ' + t + '">' : '<span class="et"' + (n === act ? ' aria-current="step"' : '') + '>') + '<span class="n">' + n + '</span>' + t + (ok ? '</button>' : '</span>') + '</li>';
      }).join('') + '</ol>' : '') + '</header>';
  }
  const pie = () => '<footer class="au-pie"><p>Ideas Control Equipos y Soluciones S.A.S. · Herramienta gratuita, sin registro · Resultados estimados con tus datos y supuestos · <a href="' + C.POLITICA_URL + '" target="_blank" rel="noopener">Política de Tratamiento de Datos Personales</a></p><p class="au-muted">Versión ' + esc(C.version) + ' · No es una cotización ni garantiza ahorros, retornos o periodos de recuperación.</p></footer>';
  const bandaSim = () => '<div class="au-sim" role="note"><b>SIMULACIÓN — DATOS FICTICIOS — NO CORRESPONDEN A UNA EMPRESA REAL</b><span>Los valores no son benchmarks de mercado ni precios de Ideas Control. Puedes modificarlos en cada paso.</span></div>';

  /* ======================= Presentación ======================= */
  function vInicio() {
    const ben = [['Evalúa', 'tu situación actual y el esfuerzo que hoy exige controlar la asistencia'], ['Identifica', 'costos y oportunidades de automatización'], ['Estima', 'la inversión en tecnología biométrica'], ['Explora', 'el retorno potencial en tres escenarios']];
    return '<section class="au-hero"><p class="au-kicker">Business Case Express · Inversión en Control Biométrico</p><h1>¿Tiene sentido invertir en control biométrico para tu empresa?</h1>' +
      '<p class="au-entrada">Evalúa tu situación actual, identifica oportunidades, estima la inversión y explora el retorno potencial de automatizar el control de asistencia.</p>' +
      '<p class="bce-promesa">Evalúa la inversión. Descubre las oportunidades. Explora el retorno.</p>' +
      '<div class="bce-acc"><button type="button" class="au-btn au-btn--pri au-btn--lg bce-oro" data-ir="propio">Construir mi Business Case →</button><button type="button" class="au-btn au-btn--lg bce-claro" data-ir="simulacion">Explorar una simulación</button></div>' +
      '<ul class="bce-sellos"><li>Gratis</li><li>Sin registro</li><li>5 a 8 minutos</li><li>Sin datos de trabajadores</li></ul></section>' +
      '<section class="au-sec"><h2>Qué te llevas</h2><div class="au-formulas">' + ben.map((b) => '<div><b>' + b[0] + '</b><p>' + b[1] + '.</p></div>').join('') + '</div></section>' +
      '<section class="au-sec"><h2>Cómo funciona</h2><ol class="bce-proceso">' + PASOS.map(([n, t]) => '<li><span>' + n + '</span><b>' + t + '</b><small>' + ['Trabajadores, sedes, sistema actual y tiempo dedicado.', 'Costo del tiempo y de las herramientas actuales.', 'Equipos, instalación, implementación y costos mensuales.', 'Supuestos conservador, esperado y de mayor potencial.', 'Recuperación, ROI y un resumen de una página para imprimir.'][n - 1] + '</small></li>').join('') + '</ol></section>' +
      '<section class="au-sec au-confianza"><h2>Resultados estimados, sin promesas</h2><p class="au-muted">Los resultados dependen de los datos y supuestos que ingreses. No garantizamos ahorros, retornos ni periodos de recuperación, y mostramos también los resultados desfavorables. El tiempo liberado se presenta como capacidad recuperada, no como reducción de nómina. Tus datos se procesan en tu navegador y se borran al finalizar.</p>' +
      '<ul><li>Fórmulas visibles</li><li>Supuestos editables</li><li>Capacidad separada del ahorro</li><li>Sin datos personales ni biométricos</li><li>Sin cotización ni presión comercial</li><li>Resumen imprimible en PDF</li></ul></section>';
  }

  /* ======================= Pasos 1 a 4 ======================= */
  // [grupo, clave, etiqueta, tipo (ent|dec|mon|pct|sel), ayuda, obligatorio]
  const CAMPOS = {
    1: [['empresa', 'trabajadores', 'Número de trabajadores', 'ent', 'Personas cuya asistencia se controla.', true],
      ['empresa', 'sedes', 'Número de sedes', 'ent', 'Opcional. Si lo dejas vacío usamos 1.'],
      ['empresa', 'sistema', 'Sistema actual de control de asistencia', 'sel', 'Cómo se registra hoy la asistencia.', true],
      ['empresa', 'personas', 'Personas que gestionan la asistencia', 'dec', 'Puede tener decimales: 0,5 si alguien dedica medio tiempo.', true],
      ['empresa', 'horas', 'Horas al mes dedicadas a gestionar la asistencia', 'dec', 'Total de todas las personas: revisar registros, consolidar, corregir novedades, preparar reportes para nómina.', true]],
    2: [['costos', 'costoHora', 'Costo promedio por hora del personal que gestiona la asistencia', 'mon', 'Salario mensual (con prestaciones, si quieres el costo completo) ÷ horas que trabaja esa persona en el mes.', true],
      ['costos', 'herramienta', 'Costo mensual actual de software o herramientas', 'mon', 'Opcional. Licencias, plataformas o mantenimiento del sistema que usas hoy.'],
      ['costos', 'adicionales', 'Otros costos mensuales del proceso', 'mon', 'Opcional. Por ejemplo papelería, formatos o servicios externos relacionados con el control de asistencia.']],
    3: [['inversion', 'dispositivos', 'Cantidad de dispositivos biométricos', 'ent', 'Equipos de marcación que necesitarías.'],
      ['inversion', 'costoUnitario', 'Costo estimado por dispositivo', 'mon', ''],
      ['inversion', 'instalacion', 'Instalación', 'mon', 'Valor total, pago único.'],
      ['inversion', 'configuracion', 'Configuración', 'mon', 'Parametrización de turnos, reglas y usuarios. Pago único.'],
      ['inversion', 'implementacion', 'Implementación', 'mon', 'Acompañamiento, capacitación y puesta en marcha. Pago único.'],
      ['inversion', 'otros', 'Otros costos iniciales', 'mon', 'Opcional. Adecuaciones, cableado, etc.'],
      ['recurrentes', 'software', 'Costo mensual de software o servicio', 'mon', 'Plataforma de tiempo y asistencia de la nueva solución.'],
      ['recurrentes', 'mantenimiento', 'Mantenimiento mensual', 'mon', 'Opcional.'],
      ['recurrentes', 'otros', 'Otros costos mensuales', 'mon', 'Opcional.']]
  };
  const TIT = { 1: 'Conoce tu empresa', 2: 'Identifica los costos y oportunidades', 3: 'Estima la inversión', 4: 'Explora los escenarios' };
  const SUB = { 1: 'La dimensión básica de tu operación. No pedimos datos personales de trabajadores.', 2: 'Cuantifica el esfuerzo que hoy exige controlar la asistencia.', 3: 'Ingresa tus valores o parte de valores ilustrativos y modifícalos.', 4: 'Ajusta los supuestos y compara tres escenarios. Los resultados se actualizan al instante.' };

  function campo(g, k, lbl, tipo, ayuda, req) {
    const v = S.d[g][k], id = 'f_' + g + '_' + k;
    let ctrl;
    if (tipo === 'sel') ctrl = '<select id="' + id + '" data-g="' + g + '" data-k="' + k + '"><option value="">Elige una opción</option>' + M.SISTEMAS.map((x) => '<option' + (v === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>';
    else ctrl = '<div class="au-in">' + (tipo === 'mon' ? '<em>$</em>' : '') + '<input type="text" inputmode="decimal" id="' + id + '" data-g="' + g + '" data-k="' + k + '" data-t="' + tipo + '" value="' + esc(tipo === 'pct' ? (v == null ? '' : nf(0).format(v * 100)) : fmtIn(v)) + '" autocomplete="off"' + (k === 'sedes' ? ' placeholder="1"' : '') + '>' + (tipo === 'pct' ? '<em class="suf">%</em>' : '') + '</div>';
    return '<div class="au-campo"><label for="' + id + '">' + lbl + (req ? ' <span class="req">*</span>' : '') + '</label>' + ctrl + (ayuda ? '<small>' + esc(ayuda) + '</small>' : '') + '<p class="au-err" id="e_' + g + '_' + k + '"></p></div>';
  }
  function vPaso(p) {
    let cuerpo;
    if (p === 1) cuerpo = '<div class="au-campos">' + CAMPOS[1].map((c) => campo.apply(null, c)).join('') + '</div>';
    if (p === 2) cuerpo = '<div class="bce-dato">Horas mensuales de gestión (paso 1): <b>' + num(S.d.empresa.horas) + ' h</b> · no las volvemos a pedir.</div><div class="au-campos">' + CAMPOS[2].map((c) => campo.apply(null, c)).join('') + '</div><div class="bce-vivo" id="vivo"></div>';
    if (p === 3) cuerpo = '<div class="bce-ilus"><button type="button" class="au-btn au-btn--sec au-btn--sm" id="usarIlus">Usar valores ilustrativos</button><span>' + (S.ilustrativos ? '<b>Estás usando valores ilustrativos FICTICIOS:</b> no son precios de Ideas Control ni del mercado. Reemplázalos por tus cotizaciones.' : 'Si aún no tienes cotizaciones, parte de valores ilustrativos ficticios y ajústalos.') + '</span></div>' +
      '<h3 class="bce-h3">Inversión inicial (pagos únicos)</h3><div class="au-campos">' + CAMPOS[3].slice(0, 6).map((c) => campo.apply(null, c)).join('') + '</div>' +
      '<h3 class="bce-h3">Costos recurrentes de la solución (mensuales)</h3><div class="au-campos">' + CAMPOS[3].slice(6).map((c) => campo.apply(null, c)).join('') + '</div><div class="bce-vivo" id="vivo"></div>';
    if (p === 4) cuerpo = vEscenariosForm();
    return '<section class="au-panel au-wizard' + (p === 4 ? ' bce-ancho' : '') + '"><div class="au-wiz-cab"><p class="au-kicker">Paso ' + p + ' de 5</p><h1>' + TIT[p] + '</h1>' +
      '<div class="au-prog" role="progressbar" aria-valuemin="1" aria-valuemax="5" aria-valuenow="' + p + '" aria-label="Paso ' + p + ' de 5"><i style="width:' + (p / 5 * 100) + '%"></i></div><p class="au-muted">' + SUB[p] + '</p></div>' +
      '<form id="fPaso" novalidate>' + cuerpo + '<div class="au-alerta err" id="fAlerta" role="alert" hidden></div>' +
      '<div class="au-wiz-pie">' + (p > 1 ? '<button type="button" class="au-btn au-btn--sec" data-paso="' + (p - 1) + '">← Atrás</button>' : '<button type="button" class="au-btn au-btn--sec" data-ir="inicio">← Inicio</button>') +
      '<button type="submit" class="au-btn au-btn--pri">' + (p < 4 ? 'Siguiente →' : 'Ver mi Business Case →') + '</button></div></form></section>';
  }
  function vEscenariosForm() {
    const s = S.d.supuestos, porDef = ['conservador', 'esperado', 'potencial'].every((k) => s[k] === M.SUPUESTOS[k]);
    const inp = (k) => '<div class="au-in au-in--pct0"><input type="text" inputmode="numeric" id="f_supuestos_' + k + '" data-g="supuestos" data-k="' + k + '" data-t="pct" value="' + nf(0).format(s[k] * 100) + '"><em class="suf">%</em></div><p class="au-err" id="e_supuestos_' + k + '"></p>';
    return '<div class="bce-esc">' + M.ESCENARIOS.map(([id, nom, desc]) => '<label class="bce-esc__c' + (s.escenario === id ? ' on' : '') + '"><span class="bce-esc__t"><input type="radio" name="escenario" value="' + id + '"' + (s.escenario === id ? ' checked' : '') + '> ' + nom + '</span><small>' + desc + '</small>' +
      '<span class="bce-esc__l">% de tiempo administrativo potencialmente recuperable</span>' + inp(id) + '</label>').join('') + '</div>' +
      (porDef || sim() ? '<p class="bce-sup">SUPUESTOS DE SIMULACIÓN · Porcentajes ilustrativos, no son benchmarks de mercado. Cámbialos según tu realidad.</p>' : '') +
      '<div class="au-campos"><div class="au-campo"><label for="f_supuestos_conversion">¿Qué parte del tiempo recuperado se convertiría en ahorro de dinero?</label>' + inp('conversion') +
      '<small>Recuperar tiempo no reduce la nómina por sí solo. Súbelo solo si el tiempo liberado evitaría un gasto (por ejemplo, horas extra o una contratación). Con 0 % el beneficio se muestra como capacidad recuperada.</small></div>' +
      (S.d.costos.herramienta > 0 ? '<div class="au-campo"><label class="bce-check"><input type="checkbox" id="f_reemplaza"' + (s.reemplaza ? ' checked' : '') + '> La nueva solución reemplazaría la herramienta actual (' + mon(S.d.costos.herramienta) + ' al mes)</label><small>Si la marcas, ese costo mensual se cuenta como ahorro de caja.</small></div>' : '') + '</div>' +
      '<div class="bce-vivo" id="vivo"></div>';
  }

  /* Vista previa en vivo de cada paso (usa el mismo motor) */
  function vivo() {
    const el = document.getElementById('vivo'); if (!el) return;
    const r = M.calcular(M.normalizar(S.d, S.modo));
    if (S.paso === 2) el.innerHTML = '<div><span>Costo mensual de gestión</span><b>' + mon(r.costoTiempo) + '</b><small>' + num(r.datos.empresa.horas) + ' h × ' + mon(r.datos.costos.costoHora) + '</small></div><div><span>Costo actual total estimado</span><b>' + mon(r.costoActual) + '</b><small>gestión + herramientas + otros</small></div>';
    if (S.paso === 3) el.innerHTML = '<div><span>Inversión inicial</span><b>' + mon(r.inversion) + '</b><small>' + num(r.datos.inversion.dispositivos) + ' dispositivo(s) × ' + mon(r.datos.inversion.costoUnitario) + ' + instalación + configuración + implementación + otros</small></div><div><span>Costo recurrente mensual</span><b>' + mon(r.recurrente) + '</b><small>software + mantenimiento + otros</small></div>';
    if (S.paso === 4) el.innerHTML = '<div class="au-tabla bce-full"><table><thead><tr><th>Escenario</th><th class="n">Capacidad recuperada</th><th class="n">Ahorro de caja</th><th class="n">Beneficio neto</th><th class="n">Recuperación</th><th class="n">ROI 12 m</th></tr></thead><tbody>' +
      r.escenarios.map((e) => '<tr' + (e.id === r.sel.id ? ' class="sel"' : '') + '><td><b>' + e.nombre + '</b><span class="sec">' + pct(e.pct * 100) + ' de tiempo recuperable</span></td><td class="n">' + mon(e.capacidad) + '</td><td class="n">' + mon(e.caja) + '</td><td class="n ' + (e.financiero.neto > 0 ? 'pos' : 'neg') + '">' + mon(e.financiero.neto) + '</td><td class="n">' + (meses(e.financiero.recuperacion) || 'No se estima') + '</td><td class="n">' + (e.financiero.roi12 == null ? 'No aplica' : pct(e.financiero.roi12)) + '</td></tr>').join('') + '</tbody></table></div>';
  }

  /* ======================= Paso 5 · Business Case ======================= */
  let R = null;
  const calcular = () => (R = M.calcular(M.normalizar(S.d, S.modo)));
  const kpi = (lbl, val, sub, cls) => '<div class="au-kpi ' + (cls || '') + '"><span>' + lbl + '</span><b>' + val + '</b><small>' + sub + '</small></div>';
  const tarjeta = (tit, sub, cuerpo, cls) => '<section class="au-card ' + (cls || '') + '"><header><h3>' + tit + '</h3>' + (sub ? '<span>' + sub + '</span>' : '') + '</header>' + cuerpo + '</section>';
  const lista = (pares) => '<dl class="bce-dl">' + pares.map((p) => '<dt>' + p[0] + '</dt><dd>' + p[1] + '</dd>').join('') + '</dl>';
  const MSG_SIN_RECUP = 'Con los supuestos actuales no se estima un período de recuperación. Puedes modificar los escenarios o revisar las oportunidades identificadas.';

  function vResultados() {
    const r = calcular(), f = r.sel.financiero, D = r.datos;
    return '<div class="au-res-cab"><div><p class="au-kicker">' + (sim() ? 'Simulación' : 'Datos de mi empresa') + ' · escenario ' + r.sel.nombre.toLowerCase() + '</p><h1>Tu Business Case</h1><p class="au-muted">Resultados estimados con tus datos y supuestos. No es una cotización.</p></div>' +
      '<div class="au-res-acc"><button type="button" class="au-btn au-btn--sec au-btn--sm" data-paso="1">✎ Modificar datos</button><button type="button" class="au-btn au-btn--sec au-btn--sm" data-paso="4">Explorar escenarios</button><button type="button" class="au-btn au-btn--pri au-btn--sm" data-ir="informe">Business Case de una página</button></div></div>' +
      '<section class="bce-concl ' + r.conclusion.tipo + '"><b>' + r.conclusion.titulo + '</b><p>' + r.conclusion.texto + '</p></section>' +
      '<div class="au-kpis">' + kpi('Inversión inicial estimada', mon(r.inversion), r.inversion ? 'pagos únicos' : 'no se ingresó inversión', 'osc') +
      kpi('Beneficio mensual neto', mon(f.neto), 'ahorro de caja ' + mon(r.sel.caja) + ' − costo recurrente ' + mon(r.recurrente), f.neto > 0 ? 'pri' : 'neg') +
      kpi('Período de recuperación', f.recuperacion == null ? 'No se estima' : meses(f.recuperacion), f.recuperacion == null ? 'el beneficio neto no es positivo' : f.recuperacion === 0 ? 'no hay inversión inicial' : 'inversión ÷ beneficio neto', f.recuperacion == null ? 'neg' : '') +
      kpi('ROI a 12 meses', f.roi12 == null ? 'No aplica' : pct(f.roi12), f.roi12 == null ? 'sin inversión inicial' : 'ROI a 24 meses: ' + pct(f.roi24), f.roi12 != null && f.roi12 < 0 ? 'neg' : '') + '</div>' +
      (f.recuperacion == null ? '<div class="au-alerta warn">' + MSG_SIN_RECUP + '</div>' : '') +
      (sim() ? panelSim() : '') +
      '<div class="au-grid2">' +
      tarjeta('Situación actual', 'Datos que ingresaste', lista([['Trabajadores', num(D.empresa.trabajadores)], ['Sedes', num(D.empresa.sedes)], ['Método de control actual', esc(D.empresa.sistema)], ['Personas que gestionan la asistencia', nf(D.empresa.personas % 1 ? 2 : 0).format(D.empresa.personas)], ['Horas mensuales de gestión', num(D.empresa.horas) + ' h'], ['Costo mensual estimado del proceso', '<b>' + mon(r.costoActual) + '</b>']])) +
      tarjeta('Oportunidad identificada', 'Escenario ' + r.sel.nombre.toLowerCase(), lista([['Horas potencialmente recuperables', num(r.sel.horasRec) + ' h/mes (' + pct(r.sel.pct * 100) + ')'], ['Valor potencial de capacidad administrativa recuperada', '<b>' + mon(r.sel.capacidad) + '</b>/mes'], ['Ahorro de caja potencial', mon(r.sel.caja) + '/mes'], ['Costos actuales identificados', mon(r.costoActual) + '/mes']]) +
        '<p class="bce-nota"><b>Capacidad no es ahorro.</b> El tiempo liberado tiene un valor económico, pero no reduce la nómina por sí solo. Solo cuenta como ahorro la parte que definiste (' + pct(D.supuestos.conversion * 100) + ')' + (r.reemplazo ? ' más la herramienta que se reemplazaría' : '') + '.</p>') + '</div>' +
      '<div class="au-grid2">' + tarjeta('Inversión estimada', '', '<div class="au-tabla"><table><tbody>' +
        [['Dispositivos (' + num(D.inversion.dispositivos) + ' × ' + mon(D.inversion.costoUnitario) + ')', r.dispositivos], ['Instalación', D.inversion.instalacion], ['Configuración', D.inversion.configuracion], ['Implementación', D.inversion.implementacion], ['Otros costos iniciales', D.inversion.otros]].map((x) => '<tr><td>' + x[0] + '</td><td class="n">' + mon(x[1]) + '</td></tr>').join('') +
        '<tr class="tot"><td>Inversión inicial</td><td class="n">' + mon(r.inversion) + '</td></tr><tr><td>Costos recurrentes (software ' + mon(D.recurrentes.software) + ' + mantenimiento ' + mon(D.recurrentes.mantenimiento) + ' + otros ' + mon(D.recurrentes.otros) + ')</td><td class="n">' + mon(r.recurrente) + '/mes</td></tr></tbody></table></div>' + (S.ilustrativos ? '<p class="bce-nota">Incluye valores ilustrativos ficticios: no son precios de Ideas Control.</p>' : '')) +
      tarjeta('Escenarios', 'Supuestos editables en el paso 4', tablaEscenarios(r)) + '</div>' +
      tarjeta('Evolución del beneficio acumulado', 'Escenario ' + r.sel.nombre.toLowerCase() + ' · 24 meses', '<div class="au-graf" id="gEvo"></div><p class="bce-nota">Línea continua: beneficio neto de caja acumulado menos la inversión. Línea punteada: lo mismo si se valorara toda la capacidad recuperada (no es caja). El punto marca la recuperación estimada.</p>') +
      '<div class="au-grid2">' + tarjeta('Beneficios operativos no monetizados', 'Potenciales, no garantizados', '<ul class="au-checks">' + M.BENEFICIOS_OPERATIVOS.map((b) => '<li class="info">' + b + '</li>').join('') + '</ul>') +
      tarjeta('Recomendaciones', 'Según tus datos', '<ul class="au-hall">' + r.recomendaciones.map((x) => '<li>' + esc(x.texto) + '</li>').join('') + '</ul>') + '</div>' +
      tarjeta('Supuestos, fórmulas y limitaciones', '', supuestosHtml(r)) +
      '<section class="au-cta"><div><h3>¿Quieres explorar cómo podría implementarse esta solución en tu empresa?</h3><p>Podemos conversar sobre tu operación, las alternativas disponibles y el alcance que podría tener una solución de control biométrico.</p></div>' +
      '<div class="au-cta__b"><button type="button" class="au-btn au-btn--pri" data-cta="businesscase" data-origen="resultados">Conversemos sobre mi Business Case</button><button type="button" class="au-btn au-btn--sec" data-cta="alternativas" data-origen="resultados">Conocer alternativas</button><button type="button" class="au-btn au-btn--sec" data-cta="especialista" data-origen="resultados">Revisar mi caso con un especialista</button></div></section>';
  }
  function tablaEscenarios(r) {
    return '<div class="au-tabla"><table><thead><tr><th>Escenario</th><th class="n">Beneficio</th><th class="n">Neto</th><th class="n">Recuperación</th><th class="n">ROI 12 m</th></tr></thead><tbody>' +
      r.escenarios.map((e) => '<tr' + (e.id === r.sel.id ? ' class="sel"' : '') + '><td><b>' + e.nombre + '</b><span class="sec">' + pct(e.pct * 100) + ' de tiempo recuperable</span></td><td class="n">' + mon(e.caja) + '</td><td class="n ' + (e.financiero.neto > 0 ? 'pos' : 'neg') + '">' + mon(e.financiero.neto) + '</td><td class="n">' + (meses(e.financiero.recuperacion) || 'No se estima') + '</td><td class="n">' + (e.financiero.roi12 == null ? 'No aplica' : pct(e.financiero.roi12)) + '</td></tr>').join('') + '</tbody></table></div>';
  }
  function supuestosHtml(r) {
    const D = r.datos;
    return '<div class="bce-sup3"><div><h4>Datos ingresados ' + (sim() ? '(ficticios)' : 'por ti') + '</h4><p>Trabajadores, sedes, sistema actual, personas y horas de gestión, costo por hora, herramientas actuales, otros costos, inversión y costos recurrentes' + (S.ilustrativos ? ' (con valores ilustrativos ficticios)' : '') + '.</p></div>' +
      '<div><h4>Supuestos editables</h4><p>Tiempo recuperable: conservador ' + pct(D.supuestos.conservador * 100) + ', esperado ' + pct(D.supuestos.esperado * 100) + ', mayor potencial ' + pct(D.supuestos.potencial * 100) + '. Conversión a ahorro: ' + pct(D.supuestos.conversion * 100) + '. Herramienta actual reemplazada: ' + (D.supuestos.reemplaza && D.costos.herramienta ? 'sí' : 'no') + '.</p></div>' +
      '<div><h4>Fórmulas</h4><p>Costo de gestión = horas × costo por hora · Capacidad recuperada = costo de gestión × % recuperable · Ahorro de caja = capacidad × % de conversión (+ herramienta reemplazada) · Beneficio neto = ahorro − costo recurrente · Recuperación = inversión ÷ beneficio neto · ROI 12 m = (beneficio neto × 12 − inversión) ÷ inversión.</p></div>' +
      '<div><h4>Limitaciones</h4><p>Estimación simplificada: no incluye impuestos, depreciación, financiación ni valor del dinero en el tiempo. Los beneficios operativos no se monetizan. No es una cotización ni garantiza ahorros, retornos o periodos de recuperación.</p></div></div>';
  }
  function panelSim() {
    const v = (g, k, f) => f(S.d[g][k]);
    const rng = (id, lbl, g, k, min, max, step, fmt, escala) => '<label>' + lbl + ' <output id="o_' + id + '">' + fmt(S.d[g][k]) + '</output><input type="range" id="' + id + '" data-g="' + g + '" data-k="' + k + '" data-escala="' + (escala || 1) + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + (S.d[g][k] * (escala || 1)) + '"></label>';
    return '<section class="au-simvars"><h3>Variables principales de la simulación</h3><p class="au-muted">Muévelas y observa cómo cambian la recuperación y el ROI. Para cambiar el resto, usa los pasos 1 a 4.</p><div class="bce-simg">' +
      rng('vHoras', 'Horas de gestión al mes', 'empresa', 'horas', 10, 400, 10, (x) => num(x) + ' h') +
      rng('vCosto', 'Costo por hora', 'costos', 'costoHora', 8000, 60000, 1000, mon) +
      rng('vDisp', 'Dispositivos', 'inversion', 'dispositivos', 0, 15, 1, num) +
      rng('vEsp', 'Tiempo recuperable (escenario ' + R.sel.nombre.toLowerCase() + ')', 'supuestos', S.d.supuestos.escenario, 0, 100, 5, (x) => pct(x * 100), 100) +
      rng('vConv', 'Conversión a ahorro', 'supuestos', 'conversion', 0, 100, 5, (x) => pct(x * 100), 100) +
      '</div><button type="button" class="au-link" id="simReset">Restablecer la simulación</button></section>';
  }
  function graficasResultados() {
    const s = R.serie, f = R.sel.financiero, x = s.map((p) => String(p.mes));
    const rec = f.recuperacion != null && f.recuperacion <= 24 ? f.recuperacion : null;
    grafica(document.getElementById('gEvo'), {
      grid: { left: 8, right: 20, top: 30, bottom: 26, containLabel: true },
      legend: { top: 0, right: 0, textStyle: { color: COL.gris, fontSize: 11 }, data: ['Beneficio de caja acumulado', 'Valorando toda la capacidad (no es caja)'] },
      tooltip: { trigger: 'axis', backgroundColor: '#fff', borderColor: COL.linea, textStyle: { color: COL.tinta, fontSize: 12 }, formatter: (p) => 'Mes ' + p[0].axisValue + '<br>' + p.map((q) => q.marker + q.seriesName + ': <b>' + mon(q.value) + '</b>').join('<br>') },
      xAxis: { type: 'category', data: x, name: 'meses', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: COL.suave, fontSize: 11 }, axisTick: { show: false }, axisLine: { lineStyle: { color: COL.linea } }, axisLabel: { color: COL.gris, fontSize: 10, interval: 2 } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: '#EEF2F5' } }, axisLabel: { color: COL.suave, fontSize: 10, formatter: monM } },
      series: [
        { name: 'Beneficio de caja acumulado', type: 'line', data: s.map((p) => Math.round(p.acumulado)), symbol: 'none', lineStyle: { width: 2.5, color: COL.pri }, itemStyle: { color: COL.pri },
          markLine: { symbol: 'none', silent: true, data: [{ yAxis: 0 }], lineStyle: { color: COL.suave, type: 'solid', width: 1 }, label: { show: false } },
          markPoint: rec != null ? { symbol: 'circle', symbolSize: 12, itemStyle: { color: COL.oro, borderColor: '#fff', borderWidth: 2 }, data: [{ coord: [String(Math.ceil(rec - 1e-9)), Math.round(s[Math.ceil(rec - 1e-9)].acumulado)] }], label: { show: true, position: 'top', formatter: 'recuperación', color: COL.tinta, fontSize: 11 } } : undefined },
        { name: 'Valorando toda la capacidad (no es caja)', type: 'line', data: s.map((p) => Math.round(p.economico)), symbol: 'none', lineStyle: { width: 1.5, type: 'dashed', color: COL.teal }, itemStyle: { color: COL.teal } }
      ]
    });
  }

  /* ======================= Business Case de una página ======================= */
  function vInforme() {
    const r = calcular(), D = r.datos, f = r.sel.financiero;
    const sec = (n, t, c) => '<section class="inf-sec"><h2><span>' + n + '</span>' + t + '</h2>' + c + '</section>';
    return '<div class="inf-barra no-print"><label>Nombre de la empresa (opcional) <input type="text" id="iEmpresa" maxlength="80" value="' + esc(S.empresaInforme) + '" placeholder="Tu empresa"></label>' +
      '<button type="button" class="au-btn au-btn--pri" id="iPdf">Imprimir o guardar PDF</button><button type="button" class="au-btn au-btn--sec" data-paso="5">← Volver a resultados</button><button type="button" class="au-btn au-btn--sec" data-paso="1">Modificar datos</button><button type="button" class="au-btn au-btn--sec" data-paso="4">Explorar escenarios</button></div>' +
      '<article class="inf bce-inf" id="informe"><header class="inf-portada">' + (sim() ? '<p class="inf-sim">SIMULACIÓN — DATOS FICTICIOS — NO CORRESPONDEN A UNA EMPRESA REAL</p>' : '') +
      '<img src="/ideascontrol/assets/ideascontrol.webp" alt="Ideas Control"><p class="au-kicker">Business Case</p><h1>Inversión en control biométrico</h1>' +
      '<p class="inf-emp">' + esc(S.empresaInforme || (sim() ? 'Empresa ficticia de simulación' : 'Mi empresa')) + '</p><p>Fecha del análisis: <b>' + new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) + '</b> · ' + num(D.empresa.trabajadores) + ' trabajadores · ' + num(D.empresa.sedes) + ' sede(s) · Escenario ' + r.sel.nombre.toLowerCase() + '</p></header>' +
      sec(1, 'Situación actual', '<p>Control de asistencia: <b>' + esc(D.empresa.sistema) + '</b>. ' + nf(D.empresa.personas % 1 ? 2 : 0).format(D.empresa.personas) + ' persona(s) dedican ' + num(D.empresa.horas) + ' h al mes a gestionarla, con un costo estimado del proceso de <b>' + mon(r.costoActual) + '</b> al mes (tiempo ' + mon(r.costoTiempo) + ', herramientas ' + mon(D.costos.herramienta) + ', otros ' + mon(D.costos.adicionales) + ').</p>') +
      sec(2, 'Oportunidad identificada', '<p>' + num(r.sel.horasRec) + ' h/mes potencialmente recuperables (' + pct(r.sel.pct * 100) + '): valor potencial de capacidad administrativa recuperada de <b>' + mon(r.sel.capacidad) + '</b> al mes. Ahorro de caja potencial considerado: ' + mon(r.sel.caja) + ' al mes.</p>') +
      sec(3, 'Inversión estimada', '<p>Equipos ' + mon(r.dispositivos) + ' (' + num(D.inversion.dispositivos) + ' dispositivo(s)) · instalación ' + mon(D.inversion.instalacion) + ' · configuración ' + mon(D.inversion.configuracion) + ' · implementación ' + mon(D.inversion.implementacion) + ' · otros ' + mon(D.inversion.otros) + '. <b>Inversión inicial: ' + mon(r.inversion) + '</b>. Costos recurrentes: ' + mon(r.recurrente) + ' al mes.' + (S.ilustrativos ? ' Incluye valores ilustrativos ficticios.' : '') + '</p>') +
      sec(4, 'Evaluación financiera', '<div class="inf-kpis">' + [['Inversión inicial', mon(r.inversion)], ['Beneficio estimado', mon(r.sel.caja) + '/mes'], ['Beneficio neto', mon(f.neto) + '/mes'], ['Recuperación', f.recuperacion == null ? 'No se estima' : meses(f.recuperacion)], ['ROI 12 meses', f.roi12 == null ? 'No aplica' : pct(f.roi12)], ['ROI 24 meses', f.roi24 == null ? 'No aplica' : pct(f.roi24)], ['Acumulado 12 meses', mon(f.acum12)], ['Acumulado 24 meses', mon(f.acum24)]].map((k) => '<div><span>' + k[0] + '</span><b>' + k[1] + '</b></div>').join('') + '</div>' + (f.recuperacion == null ? '<p class="inf-nota">' + MSG_SIN_RECUP + '</p>' : '')) +
      sec(5, 'Escenarios', tablaEscenarios(r)) +
      sec(6, 'Beneficios operativos', '<p>' + M.BENEFICIOS_OPERATIVOS.join(' · ') + '. Son potenciales y no se monetizan en este análisis.</p>') +
      sec(7, 'Conclusión', '<p><b>' + r.conclusion.titulo + '.</b> ' + r.conclusion.texto + '</p>') +
      sec(8, 'Supuestos y limitaciones', supuestosHtml(r)) +
      '<footer class="inf-pie">Ideas Control Equipos y Soluciones S.A.S. · Business Case Express · Resultados estimados con los datos y supuestos del usuario; no es una cotización ni garantiza ahorros, retornos ni periodos de recuperación.</footer></article>';
  }

  /* ======================= Eventos ======================= */
  function enlazar() {
    raiz.querySelectorAll('[data-ir]').forEach((b) => { b.onclick = () => {
      const d = b.dataset.ir;
      if (d === 'propio') { if (S.modo !== 'EMPRESA') { S.modo = 'EMPRESA'; S.d = vacioDatos(); S.max = 1; S.ilustrativos = false; } return ir('paso/' + Math.min(S.max, 4)); }
      if (d === 'simulacion') { S.modo = 'SIMULACION'; S.d = clon(M.SIMULACION); S.max = 5; S.ilustrativos = false; return ir('paso/5'); }
      ir(d);
    }; });
    raiz.querySelectorAll('[data-paso]').forEach((b) => { b.onclick = () => ir('paso/' + b.dataset.paso); });
    raiz.querySelectorAll('[data-cta]').forEach((b) => { b.onclick = () => BCE.lead.abrir({ cta: b.dataset.cta, origen: b.dataset.origen, modalidad: modalidad() }); });
    raiz.querySelectorAll('[data-acc="finalizar"]').forEach((b) => { b.onclick = finalizar; });
    if (S.vista === 'paso' && S.paso < 5) enlazarPaso();
    if (S.vista === 'paso' && S.paso === 5) enlazarResultados();
    if (S.vista === 'informe') enlazarInforme();
  }
  function enlazarPaso() {
    const f = document.getElementById('fPaso'), p = S.paso;
    f.querySelectorAll('[data-k]').forEach((el) => {
      const g = el.dataset.g, k = el.dataset.k, t = el.dataset.t;
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
        if (el.tagName === 'SELECT') S.d[g][k] = el.value;
        else { const x = leerNum(el.value); S.d[g][k] = t === 'pct' ? (x == null || isNaN(x) ? x : x / 100) : x; }
        const e = document.getElementById('e_' + g + '_' + k); if (e) e.textContent = '';
        S.avisado[p] = false; vivo();
      });
      if (t && t !== 'pct') el.addEventListener('blur', () => { const x = S.d[g][k]; if (x != null && !isNaN(x)) el.value = fmtIn(x); });
    });
    f.querySelectorAll('input[name=escenario]').forEach((r) => { r.onchange = () => { S.d.supuestos.escenario = r.value; f.querySelectorAll('.bce-esc__c').forEach((c) => c.classList.toggle('on', c.contains(r))); vivo(); }; });
    const re = document.getElementById('f_reemplaza'); if (re) re.onchange = () => { S.d.supuestos.reemplaza = re.checked; vivo(); };
    const il = document.getElementById('usarIlus'); if (il) il.onclick = () => { Object.assign(S.d.inversion, M.ILUSTRATIVOS.inversion); Object.assign(S.d.recurrentes, M.ILUSTRATIVOS.recurrentes); S.ilustrativos = true; render(); };
    vivo();
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const al = document.getElementById('fAlerta');
      const e = M.validar(S.d, p);
      Object.keys(e).forEach((k) => { const g = p === 1 ? 'empresa' : p === 2 ? 'costos' : p === 4 ? 'supuestos' : (['software', 'mantenimiento', 'otrosRec'].indexOf(k) >= 0 ? 'recurrentes' : 'inversion'); const el = document.getElementById('e_' + g + '_' + (k === 'otrosRec' ? 'otros' : k)); if (el) el.textContent = e[k]; });
      if (Object.keys(e).length) { al.className = 'au-alerta err'; al.textContent = 'Revisa los datos marcados.'; al.hidden = false; const pri = f.querySelector('.au-err:not(:empty)'); if (pri) { const c = pri.closest('.au-campo, .bce-esc__c'); const i = c && c.querySelector('input, select'); if (i) i.focus(); } return; }
      // Advertencia (no bloquea): paso 3 sin ninguna inversión
      if (p === 3 && !S.avisado[3] && M.calcular(M.normalizar(S.d)).inversion === 0) { S.avisado[3] = true; al.className = 'au-alerta warn'; al.textContent = 'No ingresaste ningún valor de inversión. Puedes continuar (el ROI no se calculará) o usar valores ilustrativos. Pulsa «Siguiente» de nuevo para continuar.'; al.hidden = false; return; }
      S.max = Math.max(S.max, p + 1);
      ir('paso/' + (p + 1));
    });
  }
  function enlazarResultados() {
    graficasResultados();
    raiz.querySelectorAll('.au-simvars input[type=range]').forEach((r) => {
      const es = +r.dataset.escala, g = r.dataset.g, k = r.dataset.k, o = document.getElementById('o_' + r.id);
      const fmt = r.id === 'vHoras' ? (x) => num(x) + ' h' : r.id === 'vCosto' ? mon : r.id === 'vDisp' ? num : (x) => pct(x * 100);
      r.oninput = () => { o.textContent = fmt(+r.value / es); };
      r.onchange = () => { S.d[g][k] = +r.value / es; render(); };
    });
    const rs = document.getElementById('simReset'); if (rs) rs.onclick = () => { S.d = clon(M.SIMULACION); render(); };
  }
  function enlazarInforme() {
    const ie = document.getElementById('iEmpresa'); if (ie) ie.oninput = () => { S.empresaInforme = ie.value.replace(/[<>]/g, ''); const e = raiz.querySelector('.inf-emp'); if (e) e.textContent = S.empresaInforme || (sim() ? 'Empresa ficticia de simulación' : 'Mi empresa'); };
    document.getElementById('iPdf').onclick = () => window.print();
  }

  /* ---------- Finalizar y limpiar ---------- */
  function finalizar() {
    const m = document.createElement('div');
    m.className = 'au-modal'; m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="au-modal__caja au-modal__caja--sm"><h2>Finalizar y limpiar mi análisis</h2><p>Se borrarán de esta ventana los datos y resultados de tu Business Case. Los datos de contacto que hayas enviado a Ideas Control no se ven afectados. ¿Deseas continuar?</p><div class="au-wiz-pie"><button type="button" class="au-btn au-btn--sec" data-no>Cancelar</button><button type="button" class="au-btn au-btn--pri" data-si>Finalizar y limpiar</button></div></div>';
    document.body.appendChild(m);
    m.querySelector('[data-no]').onclick = () => m.remove();
    m.querySelector('[data-si]').onclick = () => { m.remove(); limpiarGraficas(); R = null; nuevaSesion(); ir('inicio'); aviso('Análisis finalizado: se eliminaron los datos y resultados de esta sesión.'); };
    m.querySelector('[data-si]').focus();
  }
  function aviso(t) { const a = document.createElement('div'); a.className = 'au-aviso'; a.setAttribute('role', 'status'); a.textContent = t; document.body.appendChild(a); setTimeout(() => a.classList.add('on'), 10); setTimeout(() => { a.classList.remove('on'); setTimeout(() => a.remove(), 300); }, 4200); }

  /* ---------- Contexto para el formulario comercial ---------- */
  const modalidad = () => (S.modo === 'SIMULACION' ? 'Simulación' : S.modo === 'EMPRESA' ? 'Datos propios' : 'Presentación');
  function contextoNegocio() {
    if (!S.modo || S.max < 5) return S.modo ? 'Trabajadores: ' + (S.d.empresa.trabajadores || '—') + ' · análisis sin terminar' : '';
    const r = R || calcular(), f = r.sel.financiero;
    return 'Trabajadores: ' + num(r.datos.empresa.trabajadores) + ' · Escenario: ' + r.sel.nombre + ' · Resultado: inversión ' + mon(r.inversion) + ', beneficio neto ' + mon(f.neto) + '/mes, recuperación ' + (meses(f.recuperacion) || 'no se estima') + ', ROI 12 m ' + (f.roi12 == null ? 'no aplica' : pct(f.roi12)) + ' · Conclusión: ' + r.conclusion.tipo;
  }
  function sesion() { return { id: S.id, modalidad: modalidad() }; }

  nuevaSesion();
  render();
  return { sesion, contextoNegocio, registrarLead: () => {}, _estado: () => S, _r: () => R };
})();
