/* =====================================================================
   Calculadora de Impacto del Ausentismo — APLICACIÓN
   Flujo (Especificación §4): 1 Presentación · 2 Simulación · 3 Decisión · 4 Registro ·
   5 Condiciones · 6 Descarga de estructura · 7 Ingreso · 8 Configuración · 9 Validación ·
   10 Procesamiento · 11 Resultados · 12 Exportación · 13 Opciones finales · 14 Finalizar.
   Las tres modalidades convierten sus datos al formato normalizado y usan AUS.motor.calcular().
   Los datos de la sesión viven solo en memoria: no se guardan en el navegador ni en servidores.
   ===================================================================== */
window.AUS = window.AUS || {};
AUS.app = (function () {
  'use strict';
  const M = AUS.motor, IMP = AUS.importar, C = window.AUS_CFG, SIM = window.AUS_SIM;
  const raiz = document.getElementById('app');
  const COL = { pri: '#0E76BC', teal: '#159090', oro: '#C9A227', osc: '#0B2945', tinta: '#1D2B36', gris: '#5B6770', suave: '#8A96A0', linea: '#E3E8EC' };
  const MODOS = { RAPIDO: 'Diagnóstico rápido', SIMULACION: 'Simulador', CLIENTE: 'Análisis completo' };

  /* ---------- Estado de la sesión (solo memoria) ---------- */
  let S;
  function nuevaSesion() {
    S = { id: uid(), modalidad: null, datos: null, filtro: {}, pcts: M.PARAMETROS.escenarios.slice(), tab: 'resumen',
      rapido: { paso: 1, v: { periodo: mesAnterior(), meses: 1, diasMes: 22, horas: M.PARAMETROS.jornada, pago: 100 } },
      completo: { paso: 1, registrado: false, validacion: null, archivos: null },
      sim: { intensidad: 1, salario: 1, pago: 1 }, empresaInforme: '', leads: [] };
  }
  function uid() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function mesAnterior() { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }

  /* ---------- Formatos ---------- */
  const nf = (d) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: d, minimumFractionDigits: d });
  // Regla de presentación: cantidades sin decimales y porcentajes con 2 decimales (el segundo argumento se ignora a propósito)
  const num = (v) => (v == null ? '—' : nf(0).format(v));
  const pct = (v) => (v == null ? '—' : nf(2).format(v * 100) + ' %');
  const mon = (v) => (v == null ? 'No aplica' : '$' + nf(0).format(Math.round(v)));
  const monM = (v) => '$' + nf(0).format((v || 0) / 1e6) + ' M';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const per = M.etiquetaPeriodo;
  // Entrada numérica es-CO: acepta 1.234.567 · 3,5 · 3.5
  function leerNum(t) {
    let x = String(t == null ? '' : t).replace(/[$%\s]/g, '');
    if (!x) return null;
    if (x.indexOf(',') >= 0) x = x.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, '');
    return /^-?\d+(\.\d+)?$/.test(x) ? parseFloat(x) : NaN;
  }
  const fmtIn = (v, d) => (v == null || v === '' || isNaN(v) ? '' : nf(v % 1 ? (d == null ? 2 : d) : 0).format(v));

  /* ---------- Gráficas (ECharts, SVG) ---------- */
  let graficas = [];
  function grafica(el, opt) {
    if (!el || !window.echarts) return;
    const g = echarts.init(el, null, { renderer: 'svg' });
    g.setOption(Object.assign({ textStyle: { fontFamily: 'Montserrat, Arial, sans-serif', color: COL.tinta }, animationDuration: 400 }, opt));
    graficas.push(g);
    return g;
  }
  function limpiarGraficas() { graficas.forEach((g) => { try { g.dispose(); } catch (e) { /* ya cerrada */ } }); graficas = []; }
  window.addEventListener('resize', () => graficas.forEach((g) => g.resize()));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => graficas.forEach((g) => g.resize()));
  window.addEventListener('beforeprint', () => graficas.forEach((g) => g.resize()));
  const ejeCat = (data, extra) => Object.assign({ type: 'category', data, axisTick: { show: false }, axisLine: { lineStyle: { color: COL.linea } }, axisLabel: { color: COL.gris, fontSize: 11 } }, extra || {});
  const ejeVal = (fmt, extra) => Object.assign({ type: 'value', splitLine: { lineStyle: { color: '#EEF2F5' } }, axisLabel: { color: COL.suave, fontSize: 10, formatter: fmt } }, extra || {});
  const tip = (fmt) => ({ trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#fff', borderColor: COL.linea, textStyle: { color: COL.tinta, fontSize: 12 }, formatter: fmt });

  /* ---------- Navegación ---------- */
  function ir(h) { if (location.hash === '#' + h) render(); else location.hash = h; }
  window.addEventListener('hashchange', render);

  function render() {
    limpiarGraficas();
    const h = (location.hash || '#inicio').slice(1).split('/');
    let vista = h[0] || 'inicio';
    if (vista === 'resultados' && !S.datos) vista = 'inicio';
    if (vista === 'resultados' && h[1]) S.tab = h[1];
    document.body.dataset.vista = vista;
    raiz.innerHTML = cabecera(vista) + '<main class="au-main" id="auMain" tabindex="-1">' +
      (vista === 'rapido' ? vRapido() : vista === 'simulador' ? '' : vista === 'completo' ? vCompleto() : vista === 'resultados' ? vResultados() : vInicio()) +
      '</main>' + pie();
    if (vista === 'simulador') { iniciarSimulacion(); return; }
    enlazar(vista);
    window.scrollTo(0, 0);
  }

  /* Etapas visibles según la modalidad (Especificación §4). Se puede volver a cualquier etapa ya alcanzada. */
  function etapas() {
    const sim = S.modalidad === MODOS.SIMULACION;
    return sim ? [['inicio', 'Presentación'], ['resultados', 'Simulación'], ['informe', 'Informe']]
      : [['inicio', 'Presentación'], ['datos', 'Datos'], ['validacion', 'Validación'], ['resultados', 'Resultados'], ['informe', 'Informe']];
  }
  function etapaActual(vista) {
    if (vista === 'inicio') return 'inicio';
    if (vista === 'resultados') return S.tab === 'informe' ? 'informe' : 'resultados';
    if (vista === 'rapido') return S.rapido.paso >= 4 ? 'validacion' : 'datos';
    if (vista === 'completo') return S.completo.paso >= 3 ? 'validacion' : 'datos';
    return 'datos';
  }
  function etapaDisponible(id) {
    if (id === 'inicio') return true;
    if (id === 'resultados' || id === 'informe') return !!S.datos && (!S.modalidad || S.datos.fuente === ({ [MODOS.RAPIDO]: 'RAPIDO', [MODOS.SIMULACION]: 'SIMULACION', [MODOS.CLIENTE]: 'CLIENTE' })[S.modalidad]);
    if (S.modalidad === MODOS.RAPIDO) return id === 'datos' || (id === 'validacion' && (S.rapido.validado || S.rapido.paso >= 4));
    if (S.modalidad === MODOS.CLIENTE) return C.REGISTRO_ANALISIS_COMPLETO && !S.completo.registrado ? id === 'datos' : true;
    return false;
  }
  function irEtapa(id) {
    if (!etapaDisponible(id)) return;
    if (id === 'inicio') return ir('inicio');
    if (id === 'resultados') return ir('resultados/resumen');
    if (id === 'informe') return ir('resultados/informe');
    if (S.modalidad === MODOS.RAPIDO) {
      S.rapido.paso = 1;
      if (id === 'validacion') { S.rapido.paso = 4; for (let p = 1; p <= 3; p++) if (Object.keys(validarRapido(p).e).length) { S.rapido.paso = p; break; } }
      return ir('rapido');
    }
    if (S.modalidad === MODOS.CLIENTE) { S.completo.paso = id === 'validacion' ? 3 : (S.completo.registrado || !C.REGISTRO_ANALISIS_COMPLETO ? 2 : 1); return ir('completo'); }
  }
  function cabecera(vista) {
    const et = etapas(), actId = etapaActual(vista), act = Math.max(0, et.findIndex((e) => e[0] === actId));
    return '<header class="au-cab"><div class="au-cab__in"><a class="au-marca" href="#inicio" aria-label="Inicio"><img src="/ideascontrol/assets/ideascontrol.webp" alt="Ideas Control"><span><b>Calculadora de Impacto del Ausentismo</b><small>Del dato a la decisión</small></span></a>' +
      '<div class="au-cab__acc">' + (S.datos || S.modalidad ? '<button type="button" class="au-btn au-btn--sec au-btn--sm" data-acc="finalizar">Finalizar y limpiar sesión</button>' : '') +
      '<button type="button" class="au-btn au-btn--pri au-btn--sm" data-cta="contacto" data-origen="encabezado">Contactar a Ideas Control</button></div></div>' +
      (vista !== 'inicio' ? '<ol class="au-etapas" aria-label="Etapas">' + et.map((e, i) => {
        const cls = i < act ? 'hecha' : i === act ? 'actual' : '', ok = i !== act && etapaDisponible(e[0]);
        return '<li class="' + cls + '">' + (ok ? '<button type="button" data-etapa="' + e[0] + '" title="Ir a ' + e[1] + '">' : '<span class="et"' + (i === act ? ' aria-current="step"' : '') + '>') +
          '<span class="n">' + (i + 1) + '</span>' + e[1] + (ok ? '</button>' : '</span>') + '</li>';
      }).join('') + '</ol>' : '') +
      '</header>';
  }
  function pie() {
    return '<footer class="au-pie"><p>Ideas Control Equipos y Soluciones S.A.S. · Datos agregados: sin nombres, cédulas ni diagnósticos individuales · <a href="' + C.POLITICA_URL + '" target="_blank" rel="noopener">Política de Tratamiento de Datos Personales</a></p>' +
      '<p class="au-muted">Modelo de cálculo: Modelo Excel Auditado · Versión ' + esc(C.version) + ' · Prototipo apto para pruebas; no certificado para producción.</p></footer>';
  }

  /* ======================= 1 · PRESENTACIÓN Y 3 · DECISIÓN ======================= */
  function vInicio() {
    const valor = [['Cuantifica', 'Días, casos, tasa y costo estimado'], ['Identifica', 'Áreas, turnos, sedes y categorías'], ['Prioriza', 'Escenarios y plan de acción'], ['Activa', 'Diagnóstico, acompañamiento y soluciones IC']];
    const modos = [
      ['rapido', 'Diagnóstico rápido', 'Gratis · 2 minutos', 'Ingresa los datos básicos del periodo y obtén al instante días, casos, tasa, costo estimado, escenarios y recomendaciones. Sin archivos.', 'Empezar diagnóstico'],
      ['simulador', 'Simulador', 'Datos ficticios', 'Explora la herramienta completa con una empresa ficticia: 12 meses, 4 áreas, 2 sedes, 3 turnos y 5 categorías de ausencia.', 'Explorar la simulación'],
      ['completo', 'Análisis completo', 'Plantilla Excel / CSV', 'Carga datos agregados por periodo, área, sede, turno y categoría para el análisis detallado y el informe ejecutivo.', 'Iniciar análisis completo']
    ];
    const conf = ['Validación de estructura', 'Alertas de calidad', 'Cálculos transparentes', 'Supuestos identificados', 'Escenarios no garantizados', 'Exportación y limpieza de sesión'];
    return '<section class="au-hero"><p class="au-kicker">Herramienta de Ideas Control</p><h1>Calculadora de Impacto del Ausentismo</h1>' +
      '<p class="au-entrada">Del dato a la decisión: cuantifica el impacto del ausentismo laboral, identifica dónde se concentra y prioriza acciones.</p>' +
      '<div class="au-valor">' + valor.map((v, i) => '<div><span class="n">' + (i + 1) + '</span><b>' + v[0] + '</b><small>' + v[1] + '</small></div>').join('') + '</div></section>' +
      '<section class="au-sec"><h2>¿Cómo quieres empezar?</h2><div class="au-modos">' + modos.map((m) =>
        '<article class="au-modo au-modo--' + m[0] + '"><span class="au-pill">' + m[2] + '</span><h3>' + m[1] + '</h3><p>' + m[3] + '</p><button type="button" class="au-btn ' + (m[0] === 'rapido' ? 'au-btn--pri' : 'au-btn--sec') + '" data-ir="' + m[0] + '">' + m[4] + ' →</button></article>').join('') + '</div></section>' +
      '<section class="au-sec au-confianza"><h2>Datos, seguridad y confianza</h2><p class="au-muted">Trabajamos con datos agregados. No pedimos nombres, cédulas ni diagnósticos individuales. Los datos que ingresas o cargas se procesan en tu navegador y se borran al finalizar la sesión.</p>' +
      '<ul>' + conf.map((x) => '<li>' + x + '</li>').join('') + '</ul></section>' +
      (C.MOSTRAR_PRECIOS ? '<section class="au-sec"><h2>De la herramienta gratuita al acompañamiento</h2><p class="au-muted">Valores de referencia en validación durante el piloto; no son precios definitivos.</p><div class="au-oferta">' +
        C.OFERTA.map((o) => '<div class="au-of au-of--' + o.id + '"><span class="au-pill">' + esc(o.etiqueta) + '</span><b>' + esc(o.nombre) + '</b><strong>' + esc(o.precio) + '</strong><small>' + esc(o.alcance) + '</small>' +
          (o.id === 'premium' ? '<button type="button" class="au-link" data-cta="acompanado" data-origen="oferta">Solicitar →</button>' : o.id === 'ic' ? '<button type="button" class="au-link" data-cta="demo" data-origen="oferta">Agendar demo →</button>' : o.id === 'report' ? '<button type="button" class="au-link" data-ir="completo">Iniciar →</button>' : o.id === 'continuity' ? '<button type="button" class="au-link" data-cta="asesoria" data-origen="oferta seguimiento">Consultar →</button>' : '<button type="button" class="au-link" data-ir="rapido">Empezar →</button>') + '</div>').join('') + '</div></section>' : '') +
      '<section class="au-sec au-metodo"><h2>¿Cómo estimamos el impacto del ausentismo?</h2><div class="au-formulas">' +
      '<div><b>Tasa de ausentismo</b><p>Proporción de tiempo laboral perdido por ausencias, frente al tiempo laboral disponible durante el período.</p><strong>Mide la pérdida de capacidad laboral.</strong></div>' +
      '<div><b>Costo salarial estimado</b><p>Estimación del valor salarial correspondiente a los días laborales perdidos.</p><strong>Cuantifica el valor salarial de las ausencias.</strong></div>' +
      '<div><b>Impacto económico estimado</b><p>Incluye el costo salarial estimado y otros costos asociados, como cobertura, reemplazos y administración, cuando se dispone de la información.</p><strong>Ofrece una visión del impacto económico del ausentismo.</strong></div></div>' +
      '<p class="au-metodo__nota">Los resultados son estimaciones y dependen de la calidad, cobertura y precisión de los datos suministrados.</p></section>';
  }

  /* ======================= MODALIDAD 1 · DIAGNÓSTICO RÁPIDO ======================= */
  const CAMPOS_R = {
    1: [['periodo', 'Mes inicial del periodo', 'month', 'Primer mes que quieres analizar'], ['meses', 'Número de meses', 'meses', 'De 1 a 12 meses'], ['trabajadores', 'Trabajadores promedio', 'n', 'Promedio de personas en el periodo', true],
      ['diasMes', 'Días laborales por mes', 'n', 'Días laborables de un mes típico (1 a 31)', true], ['horas', 'Horas de la jornada diaria', 'n', 'Horas estándar por día', true]],
    2: [['casos', 'Casos de ausencia', 'n', 'Número total de episodios de ausencia registrados durante el período analizado.', true], ['dias', 'Días de ausencia laborales', 'n', 'Total de días laborales perdidos por ausencias durante el período analizado.', true], ['afectados', 'Trabajadores afectados (opcional)', 'n', 'Número de personas que tuvieron al menos una ausencia durante el período analizado. Cada persona se cuenta una sola vez.']],
    3: [['salario', 'Salario promedio mensual (opcional)', 'mon', 'Si lo dejas vacío se usa el supuesto del modelo: $' + nf(0).format(M.PARAMETROS.salarioDefecto)], ['heHoras', 'Horas extra para cubrir ausencias', 'n', 'Opcional'], ['heCosto', 'Costo de esas horas extra', 'mon', 'Opcional, en pesos'],
      ['reemplazos', 'Costo de reemplazos temporales', 'mon', 'Opcional, sin incluir lo ya sumado en horas extra'], ['admHoras', 'Horas de gestión administrativa', 'n', 'Opcional'], ['admCosto', 'Costo administrativo', 'mon', 'Opcional, en pesos'], ['pago', '% de ausentismo pago', 'pct', 'Parte de los días de ausencia que la empresa paga, de 0 % a 100 %', true]]
  };
  const TIT_R = { 1: 'Periodo y población', 2: 'Ausencias del periodo', 3: 'Costos (opcionales)' };
  function vValidacionRapida() {
    const v = S.rapido.v, disp = (v.trabajadores || 0) * (v.diasMes || 0) * (v.meses || 1);
    const salSup = v.salario == null || v.salario === '' || isNaN(v.salario);
    const cob = (v.heCosto || 0) + (v.reemplazos || 0);
    const fila = (ok, txt) => '<li class="' + (ok === true ? 'ok' : ok === 'warn' ? 'warn' : 'info') + '">' + txt + '</li>';
    return '<section class="au-panel au-wizard"><div class="au-wiz-cab"><p class="au-kicker">Diagnóstico rápido · validación</p><h1>Revisa antes de procesar</h1>' +
      '<p class="au-muted">Validamos la estructura y la coherencia de tus datos. Si algo no cuadra, vuelve a editarlo.</p></div>' +
      '<div class="au-resumen-datos"><div><span>Periodo</span><b>' + esc(per(v.periodo)) + (v.meses > 1 ? ' + ' + (v.meses - 1) + ' mes(es)' : '') + '</b></div><div><span>Trabajadores</span><b>' + num(v.trabajadores, v.trabajadores % 1 ? 2 : 0) + '</b></div>' +
      '<div><span>Días disponibles</span><b>' + num(disp) + '</b></div><div><span>Casos</span><b>' + num(v.casos) + '</b></div><div><span>Días de ausencia</span><b>' + num(v.dias, v.dias % 1 ? 2 : 0) + '</b></div>' +
      '<div><span>Ausentismo pago</span><b>' + nf(0).format(v.pago) + ' %</b></div><div><span>Salario promedio</span><b>' + (salSup ? '$' + nf(0).format(M.PARAMETROS.salarioDefecto) + ' *' : '$' + nf(0).format(v.salario)) + '</b></div></div>' +
      '<ul class="au-checks">' +
      fila(true, 'Población, días laborales y jornada con valores válidos.') +
      fila(true, 'Días de ausencia dentro de los días disponibles (' + num(v.dias, 2) + ' de ' + num(disp) + ').') +
      fila(v.dias < v.casos ? 'warn' : true, v.dias < v.casos ? MSG_DIAS_CASOS : 'Días de ausencia iguales o mayores que los casos (cada caso equivale al menos a un día).') +
      fila(v.afectados == null || v.afectados === '' ? 'info' : true, v.afectados == null || v.afectados === '' ? 'Trabajadores afectados no informado: no se calcula la población afectada.' : 'Trabajadores afectados dentro de la población.') +
      fila(salSup ? 'warn' : true, salSup ? '* Sin salario: se usará el supuesto del modelo ($' + nf(0).format(M.PARAMETROS.salarioDefecto) + ').' : 'Salario promedio informado.') +
      fila(cob ? true : 'warn', cob ? 'Costos de cobertura informados.' : 'Sin costos de horas extra ni reemplazos: el impacto puede quedar subestimado.') +
      '</ul><div class="au-wiz-pie"><button type="button" class="au-btn au-btn--sec" id="rEditar2">← Editar datos</button><button type="button" class="au-btn au-btn--pri" id="rProcesar">Procesar y ver resultados →</button></div></section>';
  }
  function vRapido() {
    if (S.rapido.paso >= 4) return vValidacionRapida();
    const R = S.rapido, v = R.v, p = R.paso;
    const campo = (c) => {
      const [k, lbl, tipo, ayuda, req] = c;
      let ctrl;
      if (tipo === 'month') ctrl = '<input type="month" id="r_' + k + '" data-k="' + k + '" value="' + esc(v[k] || '') + '" min="2015-01" max="2035-12">';
      else if (tipo === 'meses') ctrl = '<select id="r_' + k + '" data-k="' + k + '">' + Array.from({ length: 12 }, (_, i) => '<option value="' + (i + 1) + '"' + (+v[k] === i + 1 ? ' selected' : '') + '>' + (i + 1) + (i ? ' meses' : ' mes') + '</option>').join('') + '</select>';
      else ctrl = '<div class="au-in">' + (tipo === 'mon' ? '<em>$</em>' : '') + '<input type="text" inputmode="decimal" id="r_' + k + '" data-k="' + k + '" data-t="' + tipo + '" value="' + esc(tipo === 'pct' ? (v[k] == null || v[k] === '' || isNaN(v[k]) ? '' : nf(0).format(v[k])) : fmtIn(v[k])) + '" autocomplete="off"' + (k === 'salario' ? ' placeholder="' + nf(0).format(M.PARAMETROS.salarioDefecto) + '"' : '') + '>' + (tipo === 'pct' ? '<em class="suf">%</em>' : '') + '</div>';
      return '<div class="au-campo"><label for="r_' + k + '">' + lbl + (req ? ' <span class="req">*</span>' : '') + '</label>' + ctrl + '<small>' + esc(ayuda) + '</small><p class="au-err" id="e_' + k + '"></p></div>';
    };
    return '<section class="au-panel au-wizard"><div class="au-wiz-cab"><p class="au-kicker">Diagnóstico rápido · gratis</p><h1>' + TIT_R[p] + '</h1>' +
      '<div class="au-prog" role="progressbar" aria-valuemin="1" aria-valuemax="3" aria-valuenow="' + p + '" aria-label="Paso ' + p + ' de 3"><i style="width:' + (p / 3 * 100) + '%"></i></div><p class="au-muted">Paso ' + p + ' de 3 · No pedimos datos personales de trabajadores.</p></div>' +
      '<form id="rForm" novalidate><div class="au-campos">' + CAMPOS_R[p].map(campo).join('') + '</div><div class="au-alerta err" id="rAlert" role="alert" hidden></div>' +
      '<div class="au-wiz-pie">' + (p > 1 ? '<button type="button" class="au-btn au-btn--sec" id="rAtras">← Atrás</button>' : '<button type="button" class="au-btn au-btn--sec" data-ir="inicio">← Inicio</button>') +
      '<button type="submit" class="au-btn au-btn--pri">' + (p < 3 ? 'Siguiente →' : 'Calcular resultados') + '</button></div></form></section>';
  }
  const MSG_DIAS_CASOS = 'Revisa los datos ingresados. Los días laborales de ausencia son inferiores al número de casos. Verifica que ambos valores correspondan al mismo período y que los casos contabilizados representen ausencias de días completos.';
  /* Sugerencias de costo: valor hora = salario mensual ÷ (días laborales del mes × horas de jornada).
     Horas extra con recargo del 25 %; horas administrativas al valor hora. */
  function sugerencias(v) {
    const sal = v.salario == null || v.salario === '' || isNaN(v.salario) ? M.PARAMETROS.salarioDefecto : v.salario;
    const vh = (v.diasMes > 0 && v.horas > 0) ? sal / (v.diasMes * v.horas) : 0;
    return { vh, supuesto: sal !== v.salario, he: v.heHoras > 0 && vh ? v.heHoras * vh * 1.25 : null, adm: v.admHoras > 0 && vh ? v.admHoras * vh : null };
  }
  function validarRapido(paso) {
    const v = S.rapido.v, e = {}, w = [];
    const req = (k, n) => { if (v[k] == null || v[k] === '') e[k] = 'Este dato es obligatorio.'; else if (isNaN(v[k])) e[k] = 'Escribe un número.'; else if (v[k] < 0) e[k] = 'No puede ser negativo.'; else if (n != null && v[k] < n) e[k] = 'Debe ser mayor que ' + (n - 1 < 0 ? 0 : n - 1 + (n % 1 ? '' : '')) + '.'; };
    const opc = (k) => { if (v[k] != null && v[k] !== '' && (isNaN(v[k]) || v[k] < 0)) e[k] = isNaN(v[k]) ? 'Escribe un número.' : 'No puede ser negativo.'; };
    if (paso === 1) {
      if (!/^\d{4}-\d{2}$/.test(v.periodo || '')) e.periodo = 'Elige el mes inicial.';
      req('trabajadores'); if (!e.trabajadores && !(v.trabajadores > 0)) e.trabajadores = 'Debe haber al menos un trabajador.';
      req('diasMes'); if (!e.diasMes && (v.diasMes < 1 || v.diasMes > 31)) e.diasMes = 'Entre 1 y 31 días.';
      req('horas'); if (!e.horas && (v.horas <= 0 || v.horas > 24)) e.horas = 'Entre 1 y 24 horas.';
    }
    if (paso === 2) {
      req('casos'); req('dias'); opc('afectados');
      const disp = (v.trabajadores || 0) * (v.diasMes || 0) * (v.meses || 1);
      if (!e.dias && v.dias > disp) e.dias = 'Supera los días disponibles del periodo (' + nf(0).format(disp) + ' = trabajadores × días × meses).';
      // Regla: casos = episodios de ausencia (entero > 0); días laborales perdidos > 0
      if (!e.casos && (v.casos <= 0 || v.casos % 1)) e.casos = 'Los casos deben ser un número entero mayor que 0.';
      if (!e.dias && v.dias <= 0) e.dias = 'Los días de ausencia deben ser mayores que 0.';
      if (!e.afectados && v.afectados > v.trabajadores) e.afectados = 'No puede superar a los trabajadores promedio (' + num(v.trabajadores) + ').';
      // Consistencia: si cada caso es al menos un día completo, días ≥ casos. Es alerta, no bloqueo (puede haber ausencias parciales).
      if (!e.casos && !e.dias && v.dias < v.casos) w.push(MSG_DIAS_CASOS);
    }
    if (paso === 3) {
      ['salario', 'heHoras', 'heCosto', 'reemplazos', 'admHoras', 'admCosto'].forEach(opc);
      req('pago'); if (!e.pago && (v.pago > 100 || v.pago % 1)) e.pago = 'Escribe un porcentaje entero entre 0 y 100.';
    }
    return { e, w };
  }

  /* ======================= MODALIDAD 3 · ANÁLISIS COMPLETO ======================= */
  function vCompleto() {
    const P = S.completo, p = P.paso;
    const pasos = ['Alcance y condiciones', 'Plantilla', 'Carga y validación'];
    let html = '<section class="au-panel"><p class="au-kicker">Análisis completo</p><ol class="au-pasos">' + pasos.map((x, i) => '<li class="' + (i + 1 < p ? 'hecha' : i + 1 === p ? 'actual' : '') + '">' + x + '</li>').join('') + '</ol>';
    if (p === 1) {
      const of = C.OFERTA.find((o) => o.id === 'report');
      html += '<h1>Alcance del análisis</h1><div class="au-cols2"><div><p>Con tus datos agregados la calculadora entrega:</p><ul class="au-check">' +
        ['Indicadores: días, casos, tasa, población, costo por caso y por día', 'Tendencia mensual', 'Análisis por área, sede, turno y categoría', 'Pareto y mapa de calor', 'Impacto económico por componente', 'Escenarios de recuperación editables', 'Hallazgos, recomendaciones y plan de acción', 'Informe ejecutivo descargable en PDF'].map((x) => '<li>' + x + '</li>').join('') + '</ul></div>' +
        '<div class="au-caja-suave"><h3>Condiciones</h3>' + (C.MOSTRAR_PRECIOS && of ? '<p>Valor de referencia del informe completo: <b>' + esc(of.precio) + '</b> (precio en validación durante el piloto).</p>' : '') +
        '<p>Esta versión <b>no procesa pagos</b>. El análisis se ejecuta en tu navegador; el archivo no se envía ni se guarda en servidores de Ideas Control.</p>' +
        '<p>Los resultados son estimaciones a partir de los datos que cargas. Los escenarios no son ahorros garantizados.</p>' +
        (C.REGISTRO_ANALISIS_COMPLETO ? '<p>Para continuar te pedimos tus datos de contacto (registro y autorización).</p>' : '') + '</div></div>' +
        '<div class="au-wiz-pie"><button type="button" class="au-btn au-btn--sec" data-ir="simulador">Ver primero la simulación</button>' +
        '<button type="button" class="au-btn au-btn--pri" id="cSeguir">' + (C.REGISTRO_ANALISIS_COMPLETO && !P.registrado ? 'Registrarme y continuar →' : 'Continuar →') + '</button></div>';
    } else if (p === 2) {
      const req = { Periodo: 1, Area: 1, Sede: 1, Turno: 1, Trabajadores_Promedio: 1, Dias_Laborales_Periodo: 1, Categoria_Ausencia: 1, Casos: 1, Dias_Ausencia_Laborales: 1 };
      html += '<h1>Descarga y diligencia la plantilla</h1><div class="au-cols2"><div><a class="au-btn au-btn--pri au-btn--lg" href="plantilla/Plantilla_Impacto_Ausentismo_IC.xlsx" download>⬇ Descargar plantilla oficial (Excel)</a>' +
        '<ol class="au-instr"><li>Hoja <b>PLANTILLA_POBLACION</b>: una fila por Periodo + Área + Sede + Turno.</li><li>Hoja <b>PLANTILLA_AUSENCIAS</b>: una fila por Periodo + Área + Sede + Turno + Categoría.</li>' +
        '<li>Cada combinación de ausencias debe existir en población.</li><li>Usa días <b>laborales</b> y costos en pesos (COP), sin símbolos.</li><li>No cambies los nombres de hojas ni columnas. También puedes cargar dos CSV con los mismos encabezados.</li></ol>' +
        '<div class="au-alerta info"><b>Privacidad:</b> no incluyas nombres, cédulas, identificadores de trabajadores ni diagnósticos médicos. Solo datos agregados.</div></div>' +
        '<div><h3>Campos</h3><div class="au-tabla au-tabla--comp"><table><thead><tr><th>Hoja</th><th>Columna</th><th>Obligatorio</th></tr></thead><tbody>' +
        IMP.COL_POB.map((c) => '<tr><td>Población</td><td><code>' + c + '</code></td><td>' + (req[c] ? 'Sí' : 'No') + '</td></tr>').join('') +
        IMP.COL_AUS.map((c) => '<tr><td>Ausencias</td><td><code>' + c + '</code></td><td>' + (req[c] ? 'Sí' : 'No') + '</td></tr>').join('') + '</tbody></table></div></div></div>' +
        '<div class="au-wiz-pie"><button type="button" class="au-btn au-btn--sec" id="cAtras">← Atrás</button><button type="button" class="au-btn au-btn--pri" id="cSeguir">Ya tengo mi archivo →</button></div>';
    } else {
      const V = P.validacion;
      html += '<h1>Carga tu archivo</h1><label class="au-drop" id="cDrop" for="cFile"><input type="file" id="cFile" accept=".xlsx,.xls,.csv" multiple>' +
        '<b>Arrastra aquí la plantilla diligenciada</b><span>o haz clic para elegirla · Excel (.xlsx) o dos archivos CSV · máximo 5 MB</span>' + (P.archivos ? '<em>' + esc(P.archivos.join(', ')) + '</em>' : '') + '</label>' +
        '<div id="cEstado" aria-live="polite">' + (V ? vValidacion(V) : '') + '</div>' +
        (V && !V.errores.length && V.datos ? '<div class="au-config"><h3>Configuración</h3><div class="au-campo"><label for="cPago">% de ausentismo pago <span class="req">*</span></label><div class="au-in au-in--pct0"><input type="text" inputmode="numeric" id="cPago" value="' + nf(0).format(P.pago == null ? 100 : P.pago) + '"><em class="suf">%</em></div><small>Parte de los días de ausencia que la empresa paga, de 0 % a 100 %. Se aplica al costo salarial estimado.</small><p class="au-err" id="e_cPago"></p></div></div>' : '') +
        '<div class="au-wiz-pie"><button type="button" class="au-btn au-btn--sec" id="cAtras">← Plantilla</button>' + (V && !V.errores.length && V.datos ? '<button type="button" class="au-btn au-btn--pri" id="cProcesar">' + (V.advertencias.length ? 'Procesar con advertencias →' : 'Procesar y ver resultados →') + '</button>' : '') + '</div>';
    }
    return html + '</section>';
  }
  function vValidacion(V) {
    const fila = (x) => '<tr><td>' + esc(x.hoja) + '</td><td class="n">' + (x.fila || '—') + '</td><td>' + esc(x.msg) + '</td></tr>';
    const tabla = (l) => '<div class="au-tabla au-tabla--comp"><table><thead><tr><th>Hoja</th><th class="n">Fila</th><th>Detalle</th></tr></thead><tbody>' + l.slice(0, 200).map(fila).join('') + '</tbody></table></div>' + (l.length > 200 ? '<p class="au-muted">Se muestran 200 de ' + l.length + '.</p>' : '');
    if (V.fatal) return '<div class="au-alerta err"><b>No se pudo leer el archivo.</b> ' + esc(V.fatal) + '</div>';
    let h = '';
    if (V.errores.length) h += '<div class="au-alerta err"><b>' + V.errores.length + (V.errores.length === 1 ? ' error impide' : ' errores impiden') + ' procesar el archivo.</b> Corrígelos en la plantilla y vuelve a cargarla.</div>' + tabla(V.errores);
    else h += '<div class="au-alerta ok"><b>Estructura y datos válidos.</b> ' + num(V.datos.meta.filas.poblacion) + ' filas de población y ' + num(V.datos.meta.filas.ausencias) + ' de ausencias · ' + V.datos.meta.meses.length + ' periodo(s): ' + esc(per(V.datos.meta.meses[0])) + (V.datos.meta.meses.length > 1 ? ' a ' + esc(per(V.datos.meta.meses[V.datos.meta.meses.length - 1])) : '') + '.</div>';
    if (V.advertencias.length) h += '<details class="au-det"' + (V.errores.length ? '' : ' open') + '><summary>' + V.advertencias.length + ' advertencia' + (V.advertencias.length === 1 ? '' : 's') + ' (no bloquean el análisis)</summary>' + tabla(V.advertencias) + '</details>';
    return h;
  }
  async function cargarArchivos(files) {
    const est = document.getElementById('cEstado');
    est.innerHTML = '<div class="au-cargando"><span class="au-spin"></span> Leyendo y validando el archivo…</div>';
    S.completo.archivos = Array.from(files).map((f) => f.name);
    try {
      const crudo = await IMP.leerArchivos(files);
      S.completo.validacion = IMP.validar(crudo, M.PARAMETROS);
    } catch (e) { S.completo.validacion = { fatal: e.message, errores: [e.message], advertencias: [] }; }
    render();
  }

  /* ======================= MODALIDAD 2 · SIMULADOR ======================= */
  function iniciarSimulacion() {
    S.modalidad = MODOS.SIMULACION;
    S.datos = M.desdeSimulacion(SIM, S.sim); S.filtro = {}; S.tab = 'resumen';
    location.replace('#resultados/resumen');
  }

  /* ======================= 11 · RESULTADOS ======================= */
  let R = null;   // resultado vigente del motor
  function calcular() { R = M.calcular(S.datos, S.filtro, S.pcts); return R; }
  const TABS = [['resumen', 'Resumen'], ['segmentos', 'Segmentación'], ['economico', 'Impacto económico'], ['escenarios', 'Escenarios'], ['recomendaciones', 'Recomendaciones'], ['informe', 'Informe ejecutivo']];

  function vResultados() {
    calcular();
    const d = S.datos, sim = d.fuente === 'SIMULACION';
    const origen = sim ? 'Simulación con datos ficticios' : d.fuente === 'RAPIDO' ? 'Diagnóstico rápido · ' + per(d.pob[0].periodo) + (d.meta.meses > 1 ? ' + ' + (d.meta.meses - 1) + ' mes(es)' : '') : 'Análisis completo · ' + esc((d.meta.archivos || []).join(', '));
    return (sim ? bandaSim() : '') +
      '<div class="au-res-cab"><div><p class="au-kicker">' + esc(S.modalidad) + '</p><h1>Resultados</h1><p class="au-muted">' + origen + '</p></div><div class="au-res-acc">' +
      (d.fuente === 'RAPIDO' ? '<button type="button" class="au-btn au-btn--sec au-btn--sm" id="rEditar">✎ Editar datos</button>' : d.fuente === 'CLIENTE' ? '<button type="button" class="au-btn au-btn--sec au-btn--sm" id="cRecargar">⟳ Cargar otro archivo</button>' : '') +
      '<button type="button" class="au-btn au-btn--sec au-btn--sm" id="xExcel">⬇ Resultados (Excel)</button><button type="button" class="au-btn au-btn--pri au-btn--sm" data-tab="informe">Informe ejecutivo</button></div></div>' +
      (sim ? panelSim() : '') + filtros() +
      '<nav class="au-tabs" role="tablist">' + TABS.map((t) => '<a role="tab" href="#resultados/' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</a>').join('') + '</nav>' +
      '<div class="au-tab" id="auTab">' + (S.tab === 'segmentos' ? tSegmentos() : S.tab === 'economico' ? tEconomico() : S.tab === 'escenarios' ? tEscenarios() : S.tab === 'recomendaciones' ? tRecomendaciones() : S.tab === 'informe' ? tInforme() : tResumen()) + '</div>' +
      (S.tab !== 'informe' ? bandaCta('dashboard') : '');
  }
  const bandaSim = () => '<div class="au-sim" role="note"><b>DATOS FICTICIOS — SIMULACIÓN — NO CORRESPONDE A UNA EMPRESA REAL</b><span><b>EXPLORA EL POTENCIAL DE LA HERRAMIENTA</b> · Estás viendo un ejemplo con datos simulados para descubrir cómo transformar el ausentismo en información para tomar decisiones.</span></div>';
  function panelSim() {
    return '<section class="au-simvars"><h3>Variables de la simulación</h3><p class="au-muted">Cambia las variables y observa cómo responden los resultados. Se aplican sobre los datos ficticios antes del motor de cálculo.</p><div class="au-simvars__g">' +
      '<label>Intensidad del ausentismo <output id="oInt">' + Math.round(S.sim.intensidad * 100) + ' %</output><input type="range" id="sInt" min="0" max="200" step="10" value="' + Math.round(S.sim.intensidad * 100) + '"><small>Multiplica casos, días, afectados, horas extra y costos de ausencia. 100 % = simulación original; 0 % = sin ausencias.</small></label>' +
      '<label>Ajuste salarial <output id="oSal">' + (S.sim.salario >= 1 ? '+' : '') + Math.round((S.sim.salario - 1) * 100) + ' %</output><input type="range" id="sSal" min="-20" max="20" step="5" value="' + Math.round((S.sim.salario - 1) * 100) + '"><small>Cambia el salario promedio de todos los segmentos.</small></label>' +
      '<label>Ausentismo pago <output id="oPag">' + Math.round(S.sim.pago * 100) + ' %</output><input type="range" id="sPag" min="0" max="100" step="1" value="' + Math.round(S.sim.pago * 100) + '"><small>Parte de los días de ausencia que la empresa paga. Se aplica al costo salarial estimado.</small></label>' +
      '<button type="button" class="au-link" id="sReset">Restablecer</button></div></section>';
  }
  function filtros() {
    const d = S.datos, f = S.filtro, meses = Array.from(new Set(d.pob.map((r) => r.periodo))).sort();
    const sel = (k, lbl, vals) => '<label><span>' + lbl + '</span><select data-f="' + k + '"><option value="">Todos</option>' + vals.map((v) => '<option' + (f[k] === v ? ' selected' : '') + '>' + esc(v) + '</option>').join('') + '</select></label>';
    const partes = [];
    if (meses.length > 1 && d.fuente !== 'RAPIDO') {
      partes.push('<label><span>Desde</span><select data-f="desde">' + meses.map((m, i) => '<option value="' + m + '"' + ((f.desde || meses[0]) === m ? ' selected' : '') + '>' + per(m) + '</option>').join('') + '</select></label>');
      partes.push('<label><span>Hasta</span><select data-f="hasta">' + meses.map((m) => '<option value="' + m + '"' + ((f.hasta || meses[meses.length - 1]) === m ? ' selected' : '') + '>' + per(m) + '</option>').join('') + '</select></label>');
    }
    [['area', 'Área'], ['sede', 'Sede'], ['turno', 'Turno'], ['categoria', 'Categoría']].forEach(([k, l]) => { if (M.dimDisponible(d, k)) partes.push(sel(k, l, M.valores(d, k))); });
    if (!partes.length) return '';
    const activos = Object.keys(f).filter((k) => f[k]).length;
    return '<div class="au-filtros">' + partes.join('') + (activos ? '<button type="button" class="au-link" id="fLimpiar">Quitar filtros</button>' : '') + '</div>';
  }

  /* ---------- Pestaña: Resumen (dashboard) ---------- */
  const kpi = (lbl, val, sub, cls, ayuda) => '<div class="au-kpi ' + (cls || '') + '"' + (ayuda ? ' title="' + esc(ayuda) + '"' : '') + '><span>' + lbl + '</span><b>' + val + '</b><small>' + sub + '</small></div>';
  const sinInfo = (txt) => '<div class="au-vacio">No hay información suficiente para generar este análisis.' + (txt ? '<small>' + txt + '</small>' : '') + '</div>';
  const tarjeta = (id, tit, sub, cuerpo, cls) => '<section class="au-card ' + (cls || '') + '"><header><h3>' + tit + '</h3>' + (sub ? '<span>' + sub + '</span>' : '') + '</header>' + (cuerpo != null ? cuerpo : '<div class="au-graf" id="' + id + '"></div>') + '</section>';
  function kpis(t) {
    const orig = S.datos.fuente === 'SIMULACION' ? 'ficticio' : 'estimado';
    return '<div class="au-kpis">' +
      kpi('Días de ausencia', num(t.dias, 2), 'días laborales perdidos') +
      kpi('Casos', num(t.casos), 'episodios de ausencia') +
      kpi('Tasa de ausentismo', pct(t.tasa), 'de ' + num(t.disponibles) + ' días disponibles', 'pri', 'Días de ausencia ÷ días disponibles (trabajadores × días laborales)') +
      kpi('Impacto económico', mon(t.total), orig === 'ficticio' ? 'estimado · datos ficticios' : 'estimado', 'osc', 'Costo salarial estimado + horas extra + reemplazos + administración') +
      kpi('Costo por caso', t.costoCaso == null ? 'No aplica' : mon(t.costoCaso), t.costoCaso == null ? 'sin casos' : 'impacto ÷ casos') +
      kpi('Costo por día', t.costoDia == null ? 'No aplica' : mon(t.costoDia), t.costoDia == null ? 'sin días de ausencia' : 'impacto ÷ días de ausencia') +
      kpi('Población promedio', num(t.poblacion, t.poblacion % 1 ? 2 : 0), S.datos.fuente === 'RAPIDO' ? 'trabajadores' : 'promedio mensual') +
      (S.datos.fuente !== 'RAPIDO' || S.datos.meta.afectadosInformado ? kpi('Población afectada (proxy)', pct(t.pctAfectados, 1), 'puede repetir personas entre categorías', '', 'MIN(población, afectados) ÷ población. No es un conteo único de personas.') : kpi('Población afectada', '—', 'no informada')) +
      '</div>';
  }
  function tResumen() {
    const t = R.total, td = R.disponible.tendencia;
    if (S.datos.fuente === 'RAPIDO') return kpis(t) + '<div class="au-grid2">' + tarjeta('gEco', 'Componentes del impacto', 'Pesos colombianos (COP)', t.total ? null : sinInfo('No hay costos en el periodo.')) + hallazgosCard() + '</div>' +
      '<div class="au-alerta info"><b>El diagnóstico rápido no tiene detalle mensual ni por área, sede, turno o categoría.</b> Esos análisis (tendencia, Pareto, mapa de calor) se habilitan en el análisis completo con la plantilla.</div>';
    return kpis(t) + '<div class="au-grid2">' +
      tarjeta('gTasa', 'Tendencia mensual de la tasa', 'Tasa de ausentismo por mes', td ? null : sinInfo(S.datos.fuente === 'RAPIDO' ? 'El diagnóstico rápido no tiene detalle mensual.' : 'Se requiere más de un periodo.')) +
      tarjeta('gDiasMes', 'Días de ausencia por mes', 'Días laborales perdidos', td ? null : sinInfo()) + '</div>' +
      '<div class="au-grid2">' + tarjeta('gAreaR', 'Ausentismo por área', 'Tasa por área', R.porArea.length ? null : sinInfo('Los datos no tienen detalle por área.')) + hallazgosCard() + '</div>';
  }
  function hallazgosCard() {
    return '<section class="au-card"><header><h3>Hallazgos</h3><span>Hechos calculados con tus datos</span></header><ul class="au-hall">' +
      R.hallazgos.map((h) => '<li class="' + h.tipo + '">' + esc(h.texto) + '</li>').join('') + '</ul></section>';
  }
  function graficasResumen() {
    if (R.disponible.tendencia) {
      const ms = R.meses.filter((m) => m.disponibles);
      grafica(document.getElementById('gTasa'), { grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true }, tooltip: tip((p) => per(ms[p[0].dataIndex].periodo) + '<br>Tasa <b>' + pct(p[0].value) + '</b><br>' + num(ms[p[0].dataIndex].dias, 2) + ' días · ' + num(ms[p[0].dataIndex].casos) + ' casos'),
        xAxis: ejeCat(ms.map((m) => per(m.periodo).slice(0, 3))), yAxis: ejeVal((v) => nf(2).format(v * 100) + ' %', { min: (x) => Math.max(0, Math.floor(x.min * 1000 - 5) / 1000) }),
        series: [{ type: 'line', data: ms.map((m) => m.tasa), smooth: false, symbolSize: 7, lineStyle: { width: 2, color: COL.teal }, itemStyle: { color: COL.teal, borderColor: '#fff', borderWidth: 2 },
          markLine: { symbol: 'none', silent: true, data: [{ yAxis: R.total.tasa }], lineStyle: { color: COL.suave, type: 'dashed' }, label: { formatter: 'promedio ' + pct(R.total.tasa), color: COL.gris, fontSize: 10, position: 'insideEndTop' } } }] });
      grafica(document.getElementById('gDiasMes'), { grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true }, tooltip: tip((p) => per(ms[p[0].dataIndex].periodo) + '<br><b>' + num(p[0].value, 2) + '</b> días'),
        xAxis: ejeCat(ms.map((m) => per(m.periodo).slice(0, 3))), yAxis: ejeVal((v) => nf(0).format(v)),
        series: [{ type: 'bar', data: ms.map((m) => Math.round(m.dias * 100) / 100), barMaxWidth: 26, itemStyle: { color: COL.pri, borderRadius: [4, 4, 0, 0] } }] });
    }
    if (R.porArea.length) barrasTasa('gAreaR', R.porArea);
    if (S.datos.fuente === 'RAPIDO') graficasEconomico();
  }
  function barrasTasa(id, lista) {
    const l = lista.slice().sort((a, b) => b.tasa - a.tasa);
    grafica(document.getElementById(id), { grid: { left: 4, right: 70, top: 8, bottom: 4, containLabel: true }, tooltip: tip((p) => { const x = l[p[0].dataIndex]; return esc(x.valor) + '<br>Tasa <b>' + pct(x.tasa) + '</b><br>' + num(x.dias, 2) + ' días · ' + num(x.casos) + ' casos<br>Impacto ' + mon(x.total); }),
      xAxis: ejeVal(null, { show: false }), yAxis: ejeCat(l.map((x) => x.valor), { inverse: true, axisLabel: { color: COL.tinta, fontSize: 12 } }),
      series: [{ type: 'bar', data: l.map((x) => x.tasa), barMaxWidth: 18, itemStyle: { color: COL.pri, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', color: COL.tinta, fontSize: 11, formatter: (p) => pct(p.value) },
        markLine: { symbol: 'none', silent: true, data: [{ xAxis: R.total.tasa }], lineStyle: { color: COL.oro, type: 'dashed', width: 1.5 }, label: { formatter: 'total', color: COL.gris, fontSize: 10 } } }] });
  }

  /* ---------- Pestaña: Segmentación ---------- */
  const tablaSeg = (l, nombre) => '<details class="au-det"><summary>Ver tabla</summary><div class="au-tabla au-tabla--comp"><table><thead><tr><th>' + nombre + '</th><th class="n">Casos</th><th class="n">Días</th><th class="n">Tasa</th><th class="n">Impacto</th></tr></thead><tbody>' +
    l.map((x) => '<tr><td>' + esc(x.valor) + '</td><td class="n">' + num(x.casos) + '</td><td class="n">' + num(x.dias, 2) + '</td><td class="n">' + pct(x.tasa) + '</td><td class="n">' + mon(x.total) + '</td></tr>').join('') + '</tbody></table></div></details>';
  function tSegmentos() {
    const seg = (id, tit, l, nombre) => tarjeta(id, tit, 'Tasa · línea dorada: total', l.length ? '<div class="au-graf" id="' + id + '"></div>' + tablaSeg(l, nombre) : sinInfo('Los datos no tienen detalle por ' + nombre.toLowerCase() + '.'));
    const tc = R.porCategoria.reduce((s, x) => s + x.dias, 0);
    return '<div class="au-grid2">' + seg('gArea', 'Ausentismo por área', R.porArea, 'Área') + seg('gSede', 'Ausentismo por sede', R.porSede, 'Sede') + '</div>' +
      '<div class="au-grid2">' + seg('gTurno', 'Ausentismo por turno', R.porTurno, 'Turno') +
      tarjeta('gCat', 'Composición por categoría', 'Días de ausencia y participación', R.porCategoria.length ? '<div class="au-graf" id="gCat"></div>' + tablaSeg(R.porCategoria, 'Categoría') : sinInfo('Los datos no tienen detalle por categoría.')) + '</div>' +
      '<div class="au-grid2">' + tarjeta('gPareto', 'Pareto · área y categoría', 'Combinaciones ordenadas · etiqueta: % acumulado', R.pareto.length ? '<div class="au-graf alto" id="gPareto"></div>' : sinInfo('Se requiere detalle por área y por categoría.')) +
      tarjeta('gCalor', 'Mapa de calor · área × mes', 'Tasa de ausentismo · más oscuro = mayor tasa', R.calor ? '<div class="au-graf alto" id="gCalor"></div>' : sinInfo('Se requiere detalle por área y más de un periodo.')) + '</div>' +
      (tc ? '' : '');
  }
  function graficasSegmentos() {
    if (R.porArea.length) barrasTasa('gArea', R.porArea);
    if (R.porSede.length) barrasTasa('gSede', R.porSede);
    if (R.porTurno.length) barrasTasa('gTurno', R.porTurno);
    if (R.porCategoria.length) {
      const l = R.porCategoria, tot = l.reduce((s, x) => s + x.dias, 0);
      grafica(document.getElementById('gCat'), { grid: { left: 4, right: 90, top: 8, bottom: 4, containLabel: true }, tooltip: tip((p) => { const x = l[p[0].dataIndex]; return esc(x.valor) + '<br><b>' + num(x.dias, 2) + '</b> días · ' + pct(x.dias / tot, 1) + '<br>' + num(x.casos) + ' casos · ' + mon(x.total); }),
        xAxis: ejeVal(null, { show: false }), yAxis: ejeCat(l.map((x) => x.valor), { inverse: true, axisLabel: { color: COL.tinta, fontSize: 12 } }),
        series: [{ type: 'bar', data: l.map((x) => Math.round(x.dias * 100) / 100), barMaxWidth: 18, itemStyle: { color: COL.teal, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', color: COL.tinta, fontSize: 11, formatter: (p) => num(p.value, 1) + ' d · ' + pct(p.value / tot, 1) } }] });
    }
    if (R.pareto.length) {
      const l = R.pareto.slice(0, 15);
      grafica(document.getElementById('gPareto'), { grid: { left: 4, right: 60, top: 8, bottom: 4, containLabel: true }, tooltip: tip((p) => { const x = l[p[0].dataIndex]; return esc(x.clave) + '<br><b>' + num(x.dias, 2) + '</b> días · ' + pct(x.pct, 1) + '<br>Acumulado ' + pct(x.acumulado, 1); }),
        xAxis: ejeVal(null, { show: false }), yAxis: ejeCat(l.map((x) => x.clave), { inverse: true, axisLabel: { color: COL.tinta, fontSize: 11, width: 190, overflow: 'truncate' } }),
        series: [{ type: 'bar', data: l.map((x) => ({ value: Math.round(x.dias * 100) / 100, itemStyle: { color: x.acumulado - x.pct < 0.8 ? COL.pri : '#A9C6E3', borderRadius: [0, 3, 3, 0] } })), barMaxWidth: 14,
          label: { show: true, position: 'right', color: COL.gris, fontSize: 10, formatter: (p) => pct(l[p.dataIndex].acumulado, 0) } }] });
    }
    if (R.calor) {
      const c = R.calor, vals = c.celdas.map((x) => x[2]);
      grafica(document.getElementById('gCalor'), { grid: { left: 4, right: 8, top: 8, bottom: 46, containLabel: true },
        tooltip: { formatter: (p) => esc(c.areas[p.value[1]]) + ' · ' + per(c.periodos[p.value[0]]) + '<br>Tasa <b>' + pct(p.value[2]) + '</b> · ' + num(p.value[3], 2) + ' días' },
        xAxis: ejeCat(c.periodos.map((p) => per(p).slice(0, 3)), { splitArea: { show: false } }), yAxis: ejeCat(c.areas, { axisLabel: { color: COL.tinta, fontSize: 11 } }),
        visualMap: { dimension: 2, min: Math.min.apply(null, vals), max: Math.max.apply(null, vals), calculable: false, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 140, itemWidth: 10, text: ['mayor', 'menor'], textStyle: { color: COL.gris, fontSize: 10 }, inRange: { color: ['#EAF3FA', '#8DC0E6', '#0E76BC', '#0B2945'] } },
        series: [{ type: 'heatmap', data: c.celdas.map((x) => { const mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals); return { value: x, label: { color: mx > mn && (x[2] - mn) / (mx - mn) > 0.55 ? '#fff' : COL.tinta } }; }), itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 3 }, label: { show: c.periodos.length <= 12, fontSize: 9, formatter: (p) => nf(2).format(p.value[2] * 100), color: COL.tinta } }] });
    }
  }

  /* ---------- Pestaña: Impacto económico ---------- */
  const pagoPct = () => Math.round(((S.datos && S.datos.meta && S.datos.meta.pagoAus != null) ? S.datos.meta.pagoAus : 1) * 100);
  function componentes(t) {
    const sim = S.datos.fuente === 'SIMULACION', rep = sim ? 'Ficticio (simulación)' : 'Reportado por la empresa';
    return [
      { k: 'salarial', grupo: 'Costo directo', nombre: 'Costo salarial estimado de los días perdidos', v: t.salarial, origen: sim ? 'Ficticio · calculado' : S.datos.meta.salarioSupuesto ? 'Estimado con salario supuesto' : 'Estimado (calculado)', expl: 'Σ(trabajadores × salario mensual) ÷ días disponibles × días de ausencia, por periodo' + (pagoPct() < 100 ? ', × ' + pagoPct() + ' % de ausentismo pago.' : '. Ausentismo pago: 100 %.') },
      { k: 'he', grupo: 'Costo de cobertura', nombre: 'Horas extra de cobertura', v: t.heCosto, origen: rep, expl: num(t.heHoras, 1) + ' horas extra informadas para cubrir ausencias.' },
      { k: 'rem', grupo: 'Costo de cobertura', nombre: 'Reemplazos temporales', v: t.reemplazos, origen: rep, expl: 'No debe incluir lo ya sumado en horas extra.' },
      { k: 'adm', grupo: 'Costo administrativo', nombre: 'Gestión administrativa', v: t.admCosto, origen: rep, expl: num(t.admHoras, 1) + ' horas administrativas informadas.' }
    ];
  }
  function tEconomico() {
    const t = R.total, cs = componentes(t);
    return '<div class="au-kpis au-kpis--4">' + kpi('Impacto económico estimado', mon(t.total), 'salarial + cobertura + administración', 'osc') + kpi('Costo por caso', t.costoCaso == null ? 'No aplica' : mon(t.costoCaso), 'impacto ÷ casos') +
      kpi('Costo por día de ausencia', t.costoDia == null ? 'No aplica' : mon(t.costoDia), 'impacto ÷ días') + kpi('Horas extra de cobertura', num(t.heHoras, 1), 'horas informadas') + '</div>' +
      '<div class="au-grid2">' + tarjeta('gEco', 'Componentes del impacto', 'Pesos colombianos (COP)', t.total ? null : sinInfo('No hay costos en la selección.')) +
      '<section class="au-card"><header><h3>Desglose y origen de cada costo</h3></header><div class="au-tabla"><table><thead><tr><th>Componente</th><th class="n">Valor</th><th class="n">%</th><th>Origen</th></tr></thead><tbody>' +
      cs.map((c) => '<tr><td><b>' + c.nombre + '</b><span class="sec">' + c.grupo + ' · ' + esc(c.expl) + '</span></td><td class="n">' + mon(c.v) + '</td><td class="n">' + pct(t.total ? c.v / t.total : 0, 1) + '</td><td><span class="au-origen">' + c.origen + '</span></td></tr>').join('') +
      '<tr class="tot"><td>Impacto económico estimado</td><td class="n">' + mon(t.total) + '</td><td class="n">100 %</td><td></td></tr>' +
      '<tr><td><b>Costos indirectos</b><span class="sec">Productividad, calidad, clima laboral</span></td><td class="n">No estimado</td><td></td><td><span class="au-origen">Fuera del modelo</span></td></tr></tbody></table></div></section></div>' +
      '<div class="au-alerta info"><b>Cómo leer este impacto.</b> Es una <b>estimación</b>: el costo salarial se calcula con el salario promedio y los costos de cobertura y administración son los que ' + (S.datos.fuente === 'SIMULACION' ? 'trae la simulación (ficticios)' : 'informó la empresa') + '. Para evitar doble conteo, los reemplazos no deben incluir horas extra ya informadas, y el costo salarial no debe sumarse si tu nómina ya lo registra como otro rubro. Los costos indirectos no se incluyen en el modelo. Nada de esto es un ahorro garantizado.</div>';
  }
  function graficasEconomico() {
    const t = R.total; if (!t.total) return;
    const cs = componentes(t);
    grafica(document.getElementById('gEco'), { grid: { left: 4, right: 96, top: 8, bottom: 4, containLabel: true }, tooltip: tip((p) => cs[p[0].dataIndex].nombre + '<br><b>' + mon(cs[p[0].dataIndex].v) + '</b> · ' + pct(cs[p[0].dataIndex].v / t.total, 1)),
      xAxis: ejeVal(null, { show: false }), yAxis: ejeCat(['Costo salarial\nestimado', 'Horas extra', 'Reemplazos', 'Administración'], { inverse: true, axisLabel: { color: COL.tinta, fontSize: 12, lineHeight: 15, width: 110, overflow: 'break' } }),
      series: [{ type: 'bar', data: cs.map((c) => Math.round(c.v)), barMaxWidth: 22, itemStyle: { color: COL.osc, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', color: COL.tinta, fontSize: 11, formatter: (p) => monM(p.value) } }] });
  }

  /* ---------- Pestaña: Escenarios ---------- */
  function tEscenarios() {
    const t = R.total, e = R.escenarios;
    return '<div class="au-alerta warn"><b>Los escenarios son simulaciones hipotéticas. No representan resultados garantizados ni compromisos de ahorro.</b> Son sensibilidades proporcionales a la línea base (días × % y costo × %), no predicciones causales.</div>' +
      '<div class="au-grid2"><section class="au-card"><header><h3>Escenarios de recuperación</h3><span>Edita los porcentajes</span></header><div class="au-tabla"><table><thead><tr><th>Escenario</th><th class="n">Días recup.</th><th class="n">Impacto evitado</th><th class="n">Tasa</th></tr></thead><tbody>' +
      '<tr class="base"><td>Situación actual</td><td class="n">—</td><td class="n">—</td><td class="n">' + pct(t.tasa) + '</td></tr>' +
      e.map((x, i) => '<tr><td><div class="au-in au-in--pct"><input type="text" inputmode="decimal" data-esc="' + i + '" value="' + nf(x.pct * 100 % 1 ? 2 : 0).format(x.pct * 100) + '" aria-label="Porcentaje del escenario ' + (i + 1) + '"><em>%</em></div></td><td class="n">' + num(x.diasRecuperados, 2) + '</td><td class="n"><b>' + mon(x.costoEvitado) + '</b></td><td class="n">' + pct(x.tasaResultante) + '</td></tr>').join('') +
      '</tbody></table></div><button type="button" class="au-link" id="eReset">Volver a 5 %, 10 %, 15 % y 20 %</button></section>' +
      tarjeta('gEsc', 'Diferencia frente a la situación actual', 'Impacto económico estimado', t.total ? null : sinInfo('Sin impacto económico no hay diferencia que mostrar.')) + '</div>';
  }
  function graficasEscenarios() {
    const t = R.total; if (!t.total) return;
    const e = R.escenarios, cats = ['Actual'].concat(e.map((x) => '−' + pct(x.pct)));
    grafica(document.getElementById('gEsc'), { grid: { left: 8, right: 16, top: 26, bottom: 8, containLabel: true }, tooltip: tip((p) => { const i = p[0].dataIndex; return i ? cats[i] + '<br>Impacto ' + mon(e[i - 1].costoResultante) + '<br>Evitado ' + mon(e[i - 1].costoEvitado) : 'Actual<br>' + mon(t.total); }),
      xAxis: ejeCat(cats), yAxis: ejeVal((v) => monM(v)),
      series: [{ type: 'bar', barMaxWidth: 40, data: [{ value: t.total, itemStyle: { color: COL.osc } }].concat(e.map((x) => ({ value: x.costoResultante, itemStyle: { color: COL.teal } }))), itemStyle: { borderRadius: [4, 4, 0, 0] },
        label: { show: true, position: 'top', fontSize: 10, color: COL.gris, formatter: (p) => p.dataIndex ? '−' + monM(e[p.dataIndex - 1].costoEvitado) : monM(p.value) } }] });
  }

  /* ---------- Pestaña: Recomendaciones ---------- */
  function tablaPlan(rec) {
    return '<div class="au-tabla"><table class="au-plan"><colgroup><col style="width:4%"><col style="width:11%"><col style="width:19%"><col style="width:21%"><col style="width:11%"><col style="width:9%"><col style="width:11%"><col style="width:14%"></colgroup><thead><tr><th class="n">#</th><th>Frente</th><th>Señal en tus datos</th><th>Acción sugerida</th><th>Responsable</th><th>Horizonte</th><th>Indicador</th><th>Tipo</th></tr></thead><tbody>' +
      rec.map((r) => '<tr><td class="n"><b>' + r.prioridad + '</b></td><td><b>' + r.frente + '</b></td><td data-l="Señal">' + esc(r.senal) + '</td><td data-l="Acción">' + esc(r.accion) + '</td><td data-l="Responsable">' + r.responsable + '</td><td data-l="Horizonte">' + r.horizonte + '</td><td data-l="Indicador">' + r.kpi + '</td><td><span class="au-tipo ' + r.tipo + '">' + (r.tipo === 'auto' ? 'Automática' : 'Con acompañamiento profesional') + '</span></td></tr>').join('') + '</tbody></table></div>';
  }
  function tRecomendaciones() {
    return '<section class="au-card"><header><h3>Recomendaciones y plan de acción</h3><span>Priorizado según la hoja PLAN_ACCION del modelo</span></header>' + tablaPlan(R.recomendaciones) +
      '<p class="au-muted">Las recomendaciones <b>automáticas</b> salen de reglas explicables sobre tus indicadores. Las que <b>requieren acompañamiento profesional</b> necesitan interpretación con tu equipo de RR. HH.: la calculadora no infiere causas médicas ni diagnósticos. El semáforo de prioridades queda pendiente hasta que se formalicen sus reglas.</p></section>' +
      (R.total.dias ? '' : '<div class="au-alerta info">Sin ausencias en la selección: solo aplica la recomendación de datos.</div>');
  }

  /* ---------- Pestaña: Informe ejecutivo ---------- */
  function tInforme() {
    const t = R.total, d = S.datos, sim = d.fuente === 'SIMULACION', meses = R.meses.filter((m) => m.disponibles);
    const rango = meses.length ? per(meses[0].periodo) + (meses.length > 1 ? ' – ' + per(meses[meses.length - 1].periodo) : '') + (d.fuente === 'RAPIDO' && d.meta.meses > 1 ? ' (' + d.meta.meses + ' meses)' : '') : '—';
    const sec = (n, tit, cuerpo) => '<section class="inf-sec"><h2><span>' + n + '</span>' + tit + '</h2>' + cuerpo + '</section>';
    const vacio = '<p class="inf-vacio">No hay información suficiente para generar este análisis.</p>';
    const segTabla = (l, nom) => l.length ? '<table class="inf-t"><thead><tr><th>' + nom + '</th><th class="n">Casos</th><th class="n">Días</th><th class="n">Tasa</th><th class="n">Impacto</th></tr></thead><tbody>' + l.map((x) => '<tr><td>' + esc(x.valor) + '</td><td class="n">' + num(x.casos) + '</td><td class="n">' + num(x.dias, 2) + '</td><td class="n">' + pct(x.tasa) + '</td><td class="n">' + mon(x.total) + '</td></tr>').join('') + '</tbody></table>' : vacio;
    const filtrosTxt = Object.keys(S.filtro).filter((k) => S.filtro[k]).map((k) => ({ desde: 'Desde', hasta: 'Hasta', area: 'Área', sede: 'Sede', turno: 'Turno', categoria: 'Categoría' }[k] + ': ' + (k === 'desde' || k === 'hasta' ? per(S.filtro[k]) : S.filtro[k]))).join(' · ');
    const cs = componentes(t);
    return '<div class="inf-barra no-print"><label>Nombre de la empresa en el informe (opcional) <input type="text" id="iEmpresa" maxlength="80" value="' + esc(S.empresaInforme) + '" placeholder="Tu empresa"></label>' +
      '<button type="button" class="au-btn au-btn--pri" id="iPdf">⬇ Descargar PDF</button><button type="button" class="au-btn au-btn--sec" id="xExcel2">⬇ Resultados (Excel)</button></div>' +
      '<article class="inf" id="informe">' +
      '<header class="inf-portada">' + (sim ? '<p class="inf-sim">DATOS FICTICIOS — SIMULACIÓN — NO CORRESPONDE A UNA EMPRESA REAL</p>' : '') +
      '<img src="/ideascontrol/assets/ideascontrol.webp" alt="Ideas Control"><p class="au-kicker">Informe ejecutivo</p><h1>Impacto del ausentismo laboral</h1>' +
      '<p class="inf-emp">' + esc(S.empresaInforme || (sim ? 'Empresa ficticia de simulación' : 'Empresa')) + '</p><p>Periodo analizado: <b>' + esc(rango) + '</b> · Modalidad: ' + esc(S.modalidad) + ' · Generado el ' + new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) + '</p></header>' +
      sec(1, 'Resumen ejecutivo', '<ul class="inf-l">' + R.hallazgos.slice(0, 3).map((h) => '<li>' + esc(h.texto) + '</li>').join('') + '</ul>') +
      sec(2, 'Alcance', '<p>Fuente: ' + (sim ? 'datos ficticios del Modelo Excel Auditado' : d.fuente === 'RAPIDO' ? 'datos resumidos ingresados en el diagnóstico rápido (sin detalle por área, sede, turno ni categoría)' : 'plantilla agregada cargada por la empresa (' + esc((d.meta.archivos || []).join(', ')) + ')') + '. ' + (filtrosTxt ? 'Filtros aplicados: ' + esc(filtrosTxt) + '.' : 'Sin filtros.') + ' Solo datos agregados; sin información personal de trabajadores.</p>') +
      sec(3, 'Periodo analizado', '<p>' + esc(rango) + ' · ' + num(t.periodos) + ' periodo(s) · ' + num(t.disponibles) + ' días disponibles.</p>') +
      sec(4, 'Indicadores principales', '<div class="inf-kpis">' + [['Días de ausencia', num(t.dias, 2)], ['Casos', num(t.casos)], ['Tasa de ausentismo', pct(t.tasa)], ['Impacto económico estimado', mon(t.total)], ['Costo por caso', t.costoCaso == null ? 'No aplica' : mon(t.costoCaso)], ['Costo por día', t.costoDia == null ? 'No aplica' : mon(t.costoDia)], ['Población promedio', num(t.poblacion, t.poblacion % 1 ? 2 : 0)], ['Población afectada (proxy)', d.fuente !== 'RAPIDO' || d.meta.afectadosInformado ? pct(t.pctAfectados, 1) : 'No informada']].map((k) => '<div><span>' + k[0] + '</span><b>' + k[1] + '</b></div>').join('') + '</div>') +
      sec(5, 'Tendencias', R.disponible.tendencia ? '<div class="au-graf inf-g" id="iTasa"></div>' : vacio) +
      sec(6, 'Análisis por área', R.porArea.length ? '<div class="au-graf inf-g" id="iArea"></div>' + segTabla(R.porArea, 'Área') : vacio) +
      sec(7, 'Análisis por sede', segTabla(R.porSede, 'Sede')) +
      sec(8, 'Análisis por turno', segTabla(R.porTurno, 'Turno')) +
      sec(9, 'Categorías', segTabla(R.porCategoria, 'Categoría')) +
      sec(10, 'Pareto', R.pareto.length ? '<table class="inf-t"><thead><tr><th>Área · categoría</th><th class="n">Días</th><th class="n">%</th><th class="n">Acumulado</th></tr></thead><tbody>' + R.pareto.slice(0, 10).map((x) => '<tr><td>' + esc(x.clave) + '</td><td class="n">' + num(x.dias, 2) + '</td><td class="n">' + pct(x.pct, 1) + '</td><td class="n">' + pct(x.acumulado, 1) + '</td></tr>').join('') + '</tbody></table><p class="inf-nota">Se muestran las 10 combinaciones con más días.</p>' : vacio) +
      sec(11, 'Impacto económico', '<table class="inf-t"><thead><tr><th>Componente</th><th class="n">Valor</th><th>Origen</th></tr></thead><tbody>' + cs.map((c) => '<tr><td>' + c.nombre + '</td><td class="n">' + mon(c.v) + '</td><td>' + c.origen + '</td></tr>').join('') + '<tr class="tot"><td>Impacto económico estimado</td><td class="n">' + mon(t.total) + '</td><td>Estimación</td></tr><tr><td>Costos indirectos</td><td class="n">No estimado</td><td>Fuera del modelo</td></tr></tbody></table>') +
      sec(12, 'Escenarios', '<table class="inf-t"><thead><tr><th>Escenario</th><th class="n">Días recuperables</th><th class="n">Impacto potencial evitado</th><th class="n">Tasa resultante</th></tr></thead><tbody>' + R.escenarios.map((x) => '<tr><td>Recuperación ' + pct(x.pct, x.pct * 100 % 1 ? 2 : 0) + '</td><td class="n">' + num(x.diasRecuperados, 2) + '</td><td class="n">' + mon(x.costoEvitado) + '</td><td class="n">' + pct(x.tasaResultante) + '</td></tr>').join('') + '</tbody></table><p class="inf-nota">Los escenarios son simulaciones hipotéticas. No representan resultados garantizados ni compromisos de ahorro.</p>') +
      sec(13, 'Hallazgos', '<ul class="inf-l">' + R.hallazgos.map((h) => '<li>' + esc(h.texto) + '</li>').join('') + '</ul>') +
      sec(14, 'Recomendaciones', '<ul class="inf-l">' + R.recomendaciones.map((r) => '<li><b>' + r.frente + ':</b> ' + esc(r.accion) + ' <em>(' + (r.tipo === 'auto' ? 'automática' : 'requiere acompañamiento profesional') + ')</em></li>').join('') + '</ul>') +
      sec(15, 'Plan de acción', tablaPlan(R.recomendaciones)) +
      sec(16, 'Limitaciones', '<ul class="inf-l">' + limitaciones().map((x) => '<li>' + x + '</li>').join('') + '</ul>') +
      sec(17, 'Próximos pasos con Ideas Control', '<p>Valida estos resultados con un consultor de Ideas Control: interpretación de hallazgos, priorización de acciones y seguimiento mensual. Conoce cómo TimeVision convierte las marcaciones en indicadores de ausentismo, cobertura y costo.</p><p class="no-print"><button type="button" class="au-btn au-btn--pri" data-cta="acompanado" data-origen="informe">Solicitar diagnóstico acompañado</button> <button type="button" class="au-btn au-btn--sec" data-cta="demo" data-origen="informe">Agendar demostración de TimeVision</button></p><p class="print-only">Contacto: info@ideascontrol.com · +57 321 318 4853 · www.ideascontrol.com</p>') +
      '<footer class="inf-pie">Ideas Control Equipos y Soluciones S.A.S. · Calculadora de Impacto del Ausentismo · Modelo Excel Auditado · Estimaciones con datos agregados; no es una auditoría financiera, legal ni médica.</footer></article>';
  }
  function limitaciones() {
    const d = S.datos, l = [
      'Los costos son estimaciones: el costo salarial usa el salario promedio y los días laborales del periodo; su significado económico (costo directo, costo de capacidad o indicador de productividad) debe validarse con la política de costos de la empresa.',
      'La población afectada es un proxy: los afectados por categoría pueden repetir personas.',
      'Los escenarios son sensibilidades proporcionales, no predicciones causales ni ahorros garantizados.',
      'Las recomendaciones no infieren causas médicas ni diagnósticos.',
      'Modelo apto para pruebas de prototipo; no certificado para producción.'
    ];
    if (d.fuente === 'SIMULACION') l.unshift('Datos ficticios de simulación: no corresponden a una empresa real ni son benchmark de mercado.');
    if (d.fuente === 'RAPIDO') l.unshift('Diagnóstico rápido: sin detalle mensual, por área, sede, turno ni categoría; los análisis segmentados no aplican.');
    l.push('El costo salarial considera un ' + pagoPct() + ' % de ausentismo pago' + (d.fuente === 'SIMULACION' ? ' (variable de la simulación).' : ', según lo informado.'));
    if (d.meta && d.meta.salarioSupuesto) l.push('Se usó el salario de referencia del modelo ($' + nf(0).format(M.PARAMETROS.salarioDefecto) + ') porque no se informó salario.');
    if (!R.total.heCosto && !R.total.reemplazos && R.total.dias) l.push('No se informaron costos de cobertura: el impacto puede estar subestimado.');
    return l;
  }
  function graficasInforme() {
    if (R.disponible.tendencia) {
      const ms = R.meses.filter((m) => m.disponibles);
      grafica(document.getElementById('iTasa'), { animation: false, grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true }, xAxis: ejeCat(ms.map((m) => per(m.periodo).slice(0, 3))), yAxis: ejeVal((v) => nf(2).format(v * 100) + ' %', { min: (x) => Math.max(0, Math.floor(x.min * 1000 - 5) / 1000) }),
        series: [{ type: 'line', data: ms.map((m) => m.tasa), symbolSize: 6, lineStyle: { width: 2, color: COL.teal }, itemStyle: { color: COL.teal }, label: { show: true, fontSize: 9, color: COL.gris, formatter: (p) => nf(2).format(p.value * 100) } }] });
    }
    if (R.porArea.length) { barrasTasa('iArea', R.porArea); }
  }

  /* ---------- 12 · Exportación a Excel ---------- */
  function exportarExcel() {
    if (!window.XLSX) { aviso('No se pudo cargar el módulo de Excel. Revisa tu conexión.'); return; }
    const t = R.total, wb = XLSX.utils.book_new(), sim = S.datos.fuente === 'SIMULACION';
    const hoja = (n, filas) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), n);
    hoja('RESUMEN', [['Calculadora de Impacto del Ausentismo · Ideas Control'], [sim ? 'DATOS FICTICIOS — SIMULACIÓN — NO CORRESPONDE A UNA EMPRESA REAL' : 'Modalidad: ' + S.modalidad], ['Generado', new Date().toISOString().slice(0, 10)], [],
      ['Indicador', 'Valor'], ['% de ausentismo pago', pagoPct() / 100], ['Población promedio', t.poblacion], ['Días disponibles', t.disponibles], ['Casos', t.casos], ['Días de ausencia', t.dias], ['Tasa de ausentismo', t.tasa], ['Horas extra cobertura', t.heHoras],
      ['Costo salarial estimado', Math.round(t.salarial)], ['Costo horas extra', t.heCosto], ['Costo reemplazos', t.reemplazos], ['Costo administrativo', t.admCosto], ['Impacto económico estimado', Math.round(t.total)],
      ['Costo por caso', t.costoCaso == null ? 'No aplica' : Math.round(t.costoCaso)], ['Costo por día', t.costoDia == null ? 'No aplica' : Math.round(t.costoDia)], ['% población afectada (proxy)', t.pctAfectados]]);
    hoja('MENSUAL', [['Periodo', 'Población', 'Días disponibles', 'Casos', 'Días ausencia', 'Horas extra', 'Costo salarial', 'Costo HE', 'Reemplazos', 'Administración', 'Costo total', 'Tasa', '% afectados (proxy)']].concat(R.meses.map((m) => [m.periodo, m.poblacion, m.disponibles, m.casos, m.dias, m.heHoras, Math.round(m.salarial), m.heCosto, m.reemplazos, m.admCosto, Math.round(m.total), m.tasa, m.pctAfectados])));
    [['AREA', R.porArea], ['SEDE', R.porSede], ['TURNO', R.porTurno], ['CATEGORIA', R.porCategoria]].forEach(([n, l]) => { if (l.length) hoja(n, [[n, 'Casos', 'Días', 'Tasa', 'Impacto']].concat(l.map((x) => [x.valor, x.casos, x.dias, x.tasa, Math.round(x.total)]))); });
    hoja('ESCENARIOS', [['Reducción', 'Días recuperables', 'Impacto potencial evitado', 'Tasa resultante']].concat(R.escenarios.map((x) => [x.pct, x.diasRecuperados, Math.round(x.costoEvitado), x.tasaResultante])).concat([[], ['Los escenarios son simulaciones hipotéticas. No representan resultados garantizados ni compromisos de ahorro.']]));
    hoja('PLAN_ACCION', [['Prioridad', 'Frente', 'Señal', 'Acción sugerida', 'Responsable', 'Horizonte', 'Indicador', 'Tipo']].concat(R.recomendaciones.map((r) => [r.prioridad, r.frente, r.senal, r.accion, r.responsable, r.horizonte, r.kpi, r.tipo === 'auto' ? 'Automática' : 'Requiere acompañamiento profesional'])));
    hoja('NOTAS', [['Limitaciones']].concat(limitaciones().map((x) => [x])));
    XLSX.writeFile(wb, 'Impacto_Ausentismo_' + (sim ? 'SIMULACION_' : '') + new Date().toISOString().slice(0, 10) + '.xlsx');
  }

  /* ---------- 13 · Opciones finales (CTA según modalidad) ---------- */
  function bandaCta(origen) {
    const f = S.datos.fuente;
    const b = (cta, txt, cls) => '<button type="button" class="au-btn ' + (cls || 'au-btn--sec') + '" data-cta="' + cta + '" data-origen="' + origen + '">' + txt + '</button>';
    let tit, txt, btns;
    if (f === 'RAPIDO') { tit = '¿Quieres ver dónde se concentra el ausentismo?'; txt = 'El análisis completo agrega tendencia mensual, áreas, sedes, turnos, categorías, Pareto e informe ejecutivo.'; btns = '<button type="button" class="au-btn au-btn--pri" data-ir="completo">Iniciar análisis completo</button>' + b('acompanado', 'Solicitar diagnóstico acompañado') + b('demo', 'Agendar demostración de TimeVision'); }
    else if (f === 'SIMULACION') { tit = 'Ahora con los datos de tu empresa'; txt = 'Haz el diagnóstico rápido en 2 minutos o carga tu plantilla para el análisis completo.'; btns = '<button type="button" class="au-btn au-btn--pri" data-ir="rapido">Diagnóstico rápido</button><button type="button" class="au-btn au-btn--sec" data-ir="completo">Análisis completo</button>' + b('demo', 'Agendar demostración de TimeVision'); }
    else { tit = 'Convierte el diagnóstico en un plan'; txt = 'Un consultor de Ideas Control valida los hallazgos, prioriza acciones y te acompaña en el seguimiento.'; btns = b('acompanado', 'Solicitar diagnóstico acompañado', 'au-btn--pri') + b('asesoria', 'Solicitar asesoría') + b('demo', 'Agendar demostración de TimeVision'); }
    return '<section class="au-cta"><div><h3>' + tit + '</h3><p>' + txt + '</p></div><div class="au-cta__b">' + btns + '</div></section>';
  }

  /* ---------- 14 · Finalizar y limpiar sesión ---------- */
  function confirmar(titulo, texto, si, alSi) {
    const m = document.createElement('div');
    m.className = 'au-modal'; m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="au-modal__caja au-modal__caja--sm"><h2>' + titulo + '</h2><p>' + texto + '</p><div class="au-wiz-pie"><button type="button" class="au-btn au-btn--sec" data-no>Cancelar</button><button type="button" class="au-btn au-btn--pri" data-si>' + si + '</button></div></div>';
    document.body.appendChild(m);
    m.querySelector('[data-no]').onclick = () => m.remove();
    m.querySelector('[data-si]').onclick = () => { m.remove(); alSi(); };
    m.querySelector('[data-si]').focus();
  }
  function finalizar() {
    confirmar('Finalizar y limpiar sesión', 'Se borrarán de esta ventana los datos ingresados o cargados y los resultados. Los datos de contacto que hayas enviado a Ideas Control no se ven afectados. ¿Deseas continuar?', 'Finalizar y limpiar', () => {
      limpiarGraficas(); R = null; nuevaSesion();
      const fi = document.getElementById('cFile'); if (fi) fi.value = '';
      ir('inicio'); aviso('Sesión finalizada: se eliminaron los datos y resultados de esta sesión.');
    });
  }
  function aviso(txt) {
    const a = document.createElement('div'); a.className = 'au-aviso'; a.setAttribute('role', 'status'); a.textContent = txt;
    document.body.appendChild(a); setTimeout(() => a.classList.add('on'), 10); setTimeout(() => { a.classList.remove('on'); setTimeout(() => a.remove(), 300); }, 4200);
  }

  /* ---------- Eventos ---------- */
  function enlazar(vista) {
    raiz.querySelectorAll('[data-ir]').forEach((b) => { b.onclick = () => {
      const d = b.dataset.ir;
      if (d === 'rapido') { S.modalidad = MODOS.RAPIDO; if (!S.datos || S.datos.fuente !== 'RAPIDO') S.rapido.paso = 1; }
      if (d === 'completo') { S.modalidad = MODOS.CLIENTE; S.completo.paso = S.completo.registrado || !C.REGISTRO_ANALISIS_COMPLETO ? Math.max(S.completo.paso, 1) : 1; }
      if (d === 'simulador') S.sim = { intensidad: 1, salario: 1, pago: 1 };
      ir(d);
    }; });
    raiz.querySelectorAll('[data-cta]').forEach((b) => { b.onclick = () => AUS.lead.abrir({ cta: b.dataset.cta, origen: b.dataset.origen, modalidad: S.modalidad || 'Presentación' }); });
    raiz.querySelectorAll('[data-acc="finalizar"]').forEach((b) => { b.onclick = finalizar; });
    raiz.querySelectorAll('[data-etapa]').forEach((b) => { b.onclick = () => irEtapa(b.dataset.etapa); });
    raiz.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => ir('resultados/' + b.dataset.tab); });

    if (vista === 'rapido') { if (S.rapido.paso >= 4) enlazarValidacionRapida(); else enlazarRapido(); }
    if (vista === 'completo') enlazarCompleto();
    if (vista === 'resultados') enlazarResultados();
  }
  function enlazarRapido() {
    const R0 = S.rapido, f = document.getElementById('rForm');
    f.querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k;
      el.addEventListener(el.tagName === 'SELECT' || el.type === 'month' ? 'change' : 'input', () => {
        R0.v[k] = el.tagName === 'SELECT' ? +el.value : el.type === 'month' ? el.value : leerNum(el.value);
        const p = document.getElementById('e_' + k); if (p && p.textContent) p.textContent = '';
      });
      if (el.dataset.t) el.addEventListener('blur', () => { const x = R0.v[k]; if (x != null && !isNaN(x)) el.value = fmtIn(x); });
    });
    const atras = document.getElementById('rAtras'); if (atras) atras.onclick = () => { R0.paso--; render(); };
    if (R0.paso === 3) {
      const ponSug = (k, campoHoras, extra) => {
        const caja = f.querySelector('#r_' + k).closest('.au-campo');
        caja.insertAdjacentHTML('beforeend', '<p class="au-sug" id="sug_' + k + '"></p>');
        return () => {
          const sg = sugerencias(R0.v), el = document.getElementById('sug_' + k), val = sg[k === 'heCosto' ? 'he' : 'adm'];
          if (val == null) { el.innerHTML = 'Ingresa las ' + campoHoras + ' y te sugerimos el costo.'; return; }
          el.innerHTML = 'Sugerencia: <b>' + mon(val) + '</b> = ' + num(R0.v[k === 'heCosto' ? 'heHoras' : 'admHoras']) + ' ' + campoHoras + ' × valor hora ' + mon(sg.vh) + extra + (sg.supuesto ? ' · con el salario supuesto del modelo' : '') +
            ' <button type="button" class="au-link" data-usar="' + k + '">Usar sugerencia</button>';
          el.querySelector('[data-usar]').onclick = () => { R0.v[k] = Math.round(val); f.querySelector('#r_' + k).value = fmtIn(R0.v[k]); };
        };
      };
      const sHe = ponSug('heCosto', 'horas extra', ' × 1,25 (recargo del 25 %)'), sAdm = ponSug('admCosto', 'horas administrativas', '');
      const act = () => { sHe(); sAdm(); };
      ['salario', 'heHoras', 'admHoras'].forEach((k) => f.querySelector('#r_' + k).addEventListener('input', act));
      act();
    }
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const { e, w } = validarRapido(R0.paso), al = document.getElementById('rAlert');
      Object.keys(e).forEach((k) => { const p = document.getElementById('e_' + k); if (p) p.textContent = e[k]; });
      if (Object.keys(e).length) { al.textContent = 'Revisa los datos marcados.'; al.hidden = false; const first = f.querySelector('#r_' + Object.keys(e)[0]); if (first) first.focus(); return; }
      if (w.length && !R0.avisado) { R0.avisado = true; al.className = 'au-alerta warn'; al.textContent = w.join(' ') + ' Si los datos son correctos, pulsa «Siguiente» de nuevo para continuar.'; al.hidden = false; return; }
      R0.avisado = false;
      R0.paso++;
      if (R0.paso === 4) R0.validado = true;
      render();
    });
  }
  function enlazarValidacionRapida() {
    const R0 = S.rapido;
    document.getElementById('rEditar2').onclick = () => { R0.paso = 1; render(); };
    document.getElementById('rProcesar').onclick = () => {
      procesar(() => {
        const v = R0.v, salSup = v.salario == null || v.salario === '' || isNaN(v.salario);
        S.datos = M.desdeRapido(Object.assign({}, v, { salario: salSup ? M.PARAMETROS.salarioDefecto : v.salario, salarioSupuesto: salSup }));
        S.modalidad = MODOS.RAPIDO; S.filtro = {}; S.tab = 'resumen';
        ir('resultados/resumen');
      });
    };
  }
  // Etapa 10 · Procesamiento: indicador visible y cálculo en el siguiente ciclo
  function procesar(fn) {
    const m = document.getElementById('auMain');
    m.insertAdjacentHTML('beforeend', '<div class="au-procesando" role="status"><span class="au-spin"></span>Procesando: calculando indicadores, impacto y escenarios…</div>');
    setTimeout(fn, 350);
  }
  function enlazarCompleto() {
    const P = S.completo, seguir = document.getElementById('cSeguir'), atras = document.getElementById('cAtras');
    if (atras) atras.onclick = () => { P.paso--; render(); };
    if (seguir) seguir.onclick = () => {
      if (P.paso === 1 && C.REGISTRO_ANALISIS_COMPLETO && !P.registrado) {
        AUS.lead.abrir({ cta: 'completo', origen: 'análisis completo', modalidad: MODOS.CLIENTE, texto: 'Regístrate para descargar la plantilla y procesar tu análisis completo.', mensajeExito: 'acompañarte en el análisis y compartirte información sobre nuestra solución.', alExito: () => { P.paso = 2; render(); } });
        return;
      }
      P.paso++; render();
    };
    const fi = document.getElementById('cFile'), drop = document.getElementById('cDrop');
    if (fi) {
      fi.onchange = () => { if (fi.files.length) cargarArchivos(fi.files); };
      ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('sobre'); }));
      ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('sobre'); }));
      drop.addEventListener('drop', (e) => { if (e.dataTransfer.files.length) cargarArchivos(e.dataTransfer.files); });
    }
    const pr = document.getElementById('cProcesar');
    const cp = document.getElementById('cPago'); if (cp) cp.oninput = () => { P.pago = leerNum(cp.value); document.getElementById('e_cPago').textContent = ''; };
    if (pr) pr.onclick = () => {
      const pg = P.pago == null ? 100 : P.pago;
      if (pg == null || isNaN(pg) || pg < 0 || pg > 100 || pg % 1) { document.getElementById('e_cPago').textContent = 'Escribe un porcentaje entero entre 0 y 100.'; cp.focus(); return; }
      P.validacion.datos.meta.pagoAus = pg / 100;
      prOrig();
    };
    const prOrig = () => procesar(() => { S.datos = P.validacion.datos; S.modalidad = MODOS.CLIENTE; S.filtro = {}; S.tab = 'resumen'; ir('resultados/resumen'); });
  }
  function enlazarResultados() {
    raiz.querySelectorAll('[data-f]').forEach((s) => { s.onchange = () => {
      S.filtro[s.dataset.f] = s.value;
      if (S.filtro.desde && S.filtro.hasta && S.filtro.desde > S.filtro.hasta) { const x = S.filtro.desde; S.filtro.desde = S.filtro.hasta; S.filtro.hasta = x; }
      render();
    }; });
    const fl = document.getElementById('fLimpiar'); if (fl) fl.onclick = () => { S.filtro = {}; render(); };
    const ed = document.getElementById('rEditar'); if (ed) ed.onclick = () => { S.rapido.paso = 1; ir('rapido'); };
    const rc = document.getElementById('cRecargar'); if (rc) rc.onclick = () => { S.completo.paso = 3; ir('completo'); };
    ['xExcel', 'xExcel2'].forEach((id) => { const b = document.getElementById(id); if (b) b.onclick = exportarExcel; });
    // Variables de simulación
    const si = document.getElementById('sInt'), ss = document.getElementById('sSal');
    const resim = () => { S.datos = M.desdeSimulacion(SIM, S.sim); render(); };
    if (si) {
      si.oninput = () => { document.getElementById('oInt').textContent = si.value + ' %'; };
      si.onchange = () => { S.sim.intensidad = +si.value / 100; resim(); };
      ss.oninput = () => { document.getElementById('oSal').textContent = (+ss.value >= 0 ? '+' : '') + ss.value + ' %'; };
      ss.onchange = () => { S.sim.salario = 1 + +ss.value / 100; resim(); };
      const sp = document.getElementById('sPag');
      sp.oninput = () => { document.getElementById('oPag').textContent = sp.value + ' %'; };
      sp.onchange = () => { S.sim.pago = +sp.value / 100; resim(); };
      document.getElementById('sReset').onclick = () => { S.sim = { intensidad: 1, salario: 1, pago: 1 }; resim(); };
    }
    // Escenarios editables
    raiz.querySelectorAll('[data-esc]').forEach((inp) => { inp.onchange = () => {
      const v = leerNum(inp.value);
      if (v == null || isNaN(v) || v < 0 || v > 100) { inp.classList.add('invalid'); aviso('El porcentaje debe estar entre 0 y 100.'); return; }
      S.pcts[+inp.dataset.esc] = v / 100; render();
    }; });
    const er = document.getElementById('eReset'); if (er) er.onclick = () => { S.pcts = M.PARAMETROS.escenarios.slice(); render(); };
    // Informe
    const ie = document.getElementById('iEmpresa'); if (ie) ie.oninput = () => { S.empresaInforme = ie.value.replace(/[<>]/g, ''); const e = raiz.querySelector('.inf-emp'); if (e) e.textContent = S.empresaInforme || (S.datos.fuente === 'SIMULACION' ? 'Empresa ficticia de simulación' : 'Empresa'); };
    const ip = document.getElementById('iPdf'); if (ip) ip.onclick = () => { graficas.forEach((g) => g.resize()); window.print(); };
    // Gráficas de la pestaña
    ({ resumen: graficasResumen, segmentos: graficasSegmentos, economico: graficasEconomico, escenarios: graficasEscenarios, informe: graficasInforme }[S.tab] || graficasResumen)();
  }

  /* ---------- API para el formulario comercial ---------- */
  function sesion() { return { id: S.id, modalidad: S.modalidad }; }
  function registrarLead(ctx) { S.leads.push(ctx); if (ctx.interes && /Informe completo/.test(ctx.interes) && S.modalidad === MODOS.CLIENTE) S.completo.registrado = true; }

  nuevaSesion();
  render();
  return { sesion, registrarLead, _estado: () => S, _resultado: () => R };
})();
