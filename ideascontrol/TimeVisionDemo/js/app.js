/* =====================================================================
   APP-120 · TimeVision — Demo Plan vs Real
   Cuatro tableros con filtros (periodo, área, turno, supervisor, empleado):
   1 Resumen ejecutivo · 2 Plan vs Real · 3 Asistencia y novedades · 4 Impacto económico
   Gráficas: Apache ECharts. Datos ficticios de demostración.
   ===================================================================== */
(function () {
  'use strict';
  const U = IC.ui, esc = U.esc, T = TV.datos;
  let D = null, yo = null;
  const f = { mesDesde: 0, mesHasta: 0, area: '', turno: '', sup: '', emp: '' };
  const graficas = [];

  // ---------- Paleta (validada: 5 categorías, plan/real, estado) ----------
  const C = {
    plan: '#A9B8C8', real: '#257de0', prod: '#00b894', ok: '#1F8A4C', bad: '#C0392B', warn: '#B7791F',
    cat: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2'],
    ink: '#1D2B36', muted: '#5B6770', suave: '#8A96A0', grid: '#E8EEF3', navy: '#0B2545'
  };
  const TABS = [
    ['capacidad', '0', 'Calculadora de capacidad', '¿Cuántas personas necesito para cubrir las horas requeridas? Ajuste los datos y simule 6 meses de Plan vs Real'],
    ['resumen', '1', 'Resumen ejecutivo', 'Resultado acumulado, tendencia y áreas con mayor desviación'],
    ['plan', '2', 'Plan vs Real', 'Programación frente a ejecución, por mes, semana, turno y área'],
    ['asistencia', '3', 'Asistencia y novedades', 'Ausentismo, tardanzas, salidas tempranas, reductores y horas extra'],
    ['costos', '4', 'Impacto económico', 'Costo laboral Plan vs Real en COP, con salarios y prestaciones']
  ];

  // ---------- Formatos ----------
  const nf = (d) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: d, minimumFractionDigits: d });
  const num = (v, d = 0) => nf(d).format(v || 0);
  const pct = (v, d = 1) => nf(d).format((v || 0) * 100) + ' %';
  const pp = (v, d = 1) => (v >= 0 ? '+' : '−') + nf(d).format(Math.abs(v * 100)) + ' pp';
  const signo = (v, d = 0) => (v > 0 ? '+' : v < 0 ? '−' : '') + nf(d).format(Math.abs(v));
  const mill = (v, d = 1) => '$' + nf(d).format((v || 0) / 1e6) + ' M';
  const millS = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + '$' + nf(d).format(Math.abs(v) / 1e6) + ' M';
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const mesTxt = (k, largo) => { const [y, m] = k.split('-').map(Number); return (largo ? ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][m - 1] : MESES[m - 1]) + (largo ? ' ' + y : ''); };
  const diaTxt = (iso) => { const [, m, d] = iso.split('-').map(Number); return d + ' ' + MESES[m - 1]; };
  const safe = (a, b) => (b ? a / b : 0);
  const pagoAus = () => (D.meta.params.ausPago == null ? 1 : D.meta.params.ausPago);   // % de ausentismo pago (calculadora)
  /* Horas plan = horas disponibles (contratadas menos reductores planeados). Horas reales = horas disponibles reales.
     Cumplimiento = horas reales ÷ horas plan; meta: 95 % o más (por debajo, en rojo). */
  const META = 0.95;
  const estado = (v) => (v >= META ? 'ok' : 'bad');
  /* Demanda de horas productivas del periodo filtrado: horas requeridas al mes, proporcional a días y personas */
  function demanda(filas) {
    const P = D.meta.params, c = P.capacidad, dias = new Set(filas.map((r) => r[T.F.dia])).size, hc = new Set(filas.map((r) => r[T.F.emp])).size;
    return P.horasReq * dias / (P.horasSemana / P.horasPlanDia * TV.sim.SEMANAS_MES) * hc / c.contratar;
  }

  // ---------- Encabezado, pestañas y filtros ----------
  function marco() {
    const raiz = document.getElementById('raiz');
    raiz.innerHTML =
      '<header class="tv-top"><a href="/ideascontrol/Portal/" class="tv-logo" title="Portal"><img src="' + CFG.logo + '" alt="Ideas Control"></a>' +
      '<div class="tv-marca"><span class="tv-ico">' + icoBarras() + '</span><div><b>TimeVision <em>T&amp;A</em></b><span>Control de Tiempo y Asistencia · Plan vs Real</span></div></div>' +
      '<div class="tv-periodo" id="tvPer"></div><div class="tv-esp"></div>' +
      '<button class="tv-btn" id="bPres" title="Modo presentación (pantalla completa, ← → para cambiar de tablero)">⛶ Presentar</button>' +
      '<button class="tv-btn" id="bXls" title="Descargar en Excel los datos simulados (capacidad y Plan vs Real diario)">⬇ Excel</button>' +
      IC.portal.boton() + '<div class="ic-avatar tv-av" title="' + esc(yo.email) + '">' + esc(U.fmt.iniciales(yo.nombre)) + '</div></header>' +
      '<nav class="tv-tabs" id="tvTabs">' + TABS.map((t) => '<a href="#' + t[0] + '" data-t="' + t[0] + '"><i>' + t[1] + '</i>' + t[2] + '</a>').join('') + '</nav>' +
      '<section class="tv-filtros" id="tvF"></section>' +
      '<main class="tv-main" id="tvV"></main>' +
      '<footer class="tv-pie" id="tvPie"></footer>';
    raiz.querySelector('#bPres').onclick = presentar;
    raiz.querySelector('#bXls').onclick = exportar;
    filtros();
  }
  function icoBarras() { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 20V11M10 20V5M15 20v-7M20 20V8"/></svg>'; }

  function filtros() {
    const c = document.getElementById('tvF');
    const meses = D.meses.map((k, i) => '<option value="' + i + '">' + esc(mesTxt(k, true)) + '</option>').join('');
    const emps = D.empleados.filter((e) => (!f.area || e.area === f.area) && (!f.turno || e.turno === f.turno) && (!f.sup || e.sup === f.sup));
    const sel = (id, lbl, todos, ops, v) => '<label><span>' + lbl + '</span><select id="' + id + '"><option value="">' + todos + '</option>' + ops.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
    c.innerHTML =
      '<label><span>Desde</span><select id="fDe">' + meses + '</select></label><label><span>Hasta</span><select id="fHa">' + meses + '</select></label>' +
      sel('fAr', 'Área', 'Todas', D.areas.map((a) => [a.id, a.nombre]), f.area) +
      sel('fTu', 'Turno', 'Todos', D.turnos.map((t) => [t.id, t.nombre + ' (' + t.inicio + '–' + t.fin + ')']), f.turno) +
      sel('fSu', 'Supervisor', 'Todos', D.supervisores.map((s) => [s.id, s.nombre]), f.sup) +
      sel('fEm', 'Empleado', 'Todos (' + emps.length + ')', emps.map((e) => [e.id, e.nombre + ' · ' + e.id]), f.emp) +
      '<button class="tv-limpiar" id="fLimp"' + (activos() ? '' : ' hidden') + '>✕ Limpiar filtros</button>';
    c.querySelector('#fDe').value = f.mesDesde; c.querySelector('#fHa').value = f.mesHasta;
    const set = (k, v) => { f[k] = v; if (f.mesDesde > f.mesHasta) { if (k === 'mesDesde') f.mesHasta = f.mesDesde; else f.mesDesde = f.mesHasta; } if (k !== 'emp' && f.emp && !empOk()) f.emp = ''; filtros(); pintar(); };
    c.querySelector('#fDe').onchange = (e) => set('mesDesde', +e.target.value);
    c.querySelector('#fHa').onchange = (e) => set('mesHasta', +e.target.value);
    c.querySelector('#fAr').onchange = (e) => set('area', e.target.value);
    c.querySelector('#fTu').onchange = (e) => set('turno', e.target.value);
    c.querySelector('#fSu').onchange = (e) => set('sup', e.target.value);
    c.querySelector('#fEm').onchange = (e) => set('emp', e.target.value);
    c.querySelector('#fLimp').onclick = () => { Object.assign(f, { mesDesde: 0, mesHasta: D.meses.length - 1, area: '', turno: '', sup: '', emp: '' }); filtros(); pintar(); };
    document.getElementById('tvPer').innerHTML = '<small>Periodo</small><b>' + esc(mesTxt(D.meses[f.mesDesde], true)) + (f.mesHasta !== f.mesDesde ? ' – ' + esc(mesTxt(D.meses[f.mesHasta], true)) : '') + '</b>';
  }
  function empOk() { const e = D.empleados[D.empIdx[f.emp]]; return e && (!f.area || e.area === f.area) && (!f.turno || e.turno === f.turno) && (!f.sup || e.sup === f.sup); }
  const activos = () => f.area || f.turno || f.sup || f.emp || f.mesDesde !== 0 || f.mesHasta !== D.meses.length - 1;
  function filtrarPor(k, v) { f[k] = f[k] === v ? '' : v; if (k !== 'emp' && f.emp && !empOk()) f.emp = ''; filtros(); pintar(); }
  function chipsFiltro() {
    const l = [];
    if (f.area) l.push(D.areaNom[f.area]); if (f.turno) l.push(D.turnoNom[f.turno]); if (f.sup) l.push(D.supNom[f.sup]);
    if (f.emp) l.push(D.empleados[D.empIdx[f.emp]].nombre);
    return l.length ? '<span class="tv-chips">' + l.map((x) => '<span>' + esc(x) + '</span>').join('') + '</span>' : '';
  }

  // ---------- Vista ----------
  function tabActual() { const h = (location.hash || '#capacidad').slice(1); return TABS.some((t) => t[0] === h) ? h : 'capacidad'; }
  function pintar() {
    graficas.splice(0).forEach((g) => g.dispose());
    const t = tabActual(), info = TABS.find((x) => x[0] === t);
    document.querySelectorAll('#tvTabs a').forEach((a) => a.classList.toggle('on', a.dataset.t === t));
    document.getElementById('tvF').hidden = t === 'capacidad';
    const nSup = D.supervisores.filter((x) => x.nivel !== 'Senior').length, nSen = D.supervisores.length - nSup;
    document.getElementById('tvPie').innerHTML = 'Simulación ficticia de demostración · ' + D.empleados.length + ' colaboradores · ' + nSup + ' supervisores' + (nSen ? ' · ' + nSen + ' senior' : '') + ' · ' + D.areas.length + ' áreas · ' +
      num(D.meta.params.horasReq) + ' h requeridas al mes · TimeVision es una solución de Ideas Control';
    const v = document.getElementById('tvV');
    v.innerHTML = '<div class="tv-tit"><h1><i>' + info[1] + '</i>' + esc(info[2]) + '</h1><p>' + esc(info[3]) + (t === 'capacidad' ? '' : chipsFiltro()) + '</p></div>';
    if (t === 'capacidad') { TV.capacidad.pintar(v); return; }
    const filas = T.filtrar(f);
    if (!filas.length) { v.innerHTML += '<div class="tv-vacio">No hay datos para estos filtros.</div>'; return; }
    ({ resumen, plan, asistencia, costos })[t](v, filas);
  }
  function grafica(el, opt, onClick) {
    const g = echarts.init(el, null, { renderer: 'svg' });
    g.setOption(Object.assign({ animationDuration: 600, textStyle: { fontFamily: 'Inter, system-ui, sans-serif', color: C.ink } }, opt));
    if (onClick) g.on('click', onClick);
    graficas.push(g); return g;
  }
  window.addEventListener('resize', () => graficas.forEach((g) => g.resize()));

  // Piezas de UI
  function kpi(lbl, val, sub, estado, ayuda) {
    return '<div class="tv-kpi' + (estado ? ' ' + estado : '') + '"' + (ayuda ? ' title="' + esc(ayuda) + '"' : '') + '><span>' + esc(lbl) + '</span><b>' + val + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  }
  const delta = (v, txt, buenoSiSube) => { const bien = buenoSiSube ? v >= 0 : v <= 0; return '<em class="' + (bien ? 'up' : 'dn') + '">' + (v >= 0 ? '▲ ' : '▼ ') + txt + '</em>'; };
  const card = (id, titulo, sub, clase) => '<section class="tv-card ' + (clase || '') + '"><header><h3>' + esc(titulo) + '</h3>' + (sub ? '<span>' + sub + '</span>' : '') + '</header><div class="tv-g" id="' + id + '"></div></section>';
  const tabla = (titulo, sub, cab, filas, clase) => '<section class="tv-card ' + (clase || '') + '"><header><h3>' + esc(titulo) + '</h3>' + (sub ? '<span>' + sub + '</span>' : '') + '</header><div class="tv-tabla"><table><thead><tr>' + cab.map((h, i) => '<th' + (i ? ' class="n"' : '') + '>' + h + '</th>').join('') + '</tr></thead><tbody>' + filas + '</tbody></table></div></section>';
  const chipCump = (v) => { const e = estado(v); return '<span class="tv-chip ' + e + '">' + (e === 'ok' ? '● ' : '○ ') + pct(v) + '</span>'; };
  const varTd = (v, txt) => '<td class="n ' + (v < 0 ? 'neg' : 'pos') + '">' + txt + '</td>';
  function hallazgos(l) { return '<section class="tv-card tv-hall"><header><h3>💡 Hallazgos clave</h3><span>Se recalculan con cada filtro</span></header><ul>' + l.map((x) => '<li>' + x + '</li>').join('') + '</ul></section>'; }

  // Opciones base de ejes
  const ejeX = (data, extra) => Object.assign({ type: 'category', data, axisTick: { show: false }, axisLine: { lineStyle: { color: '#C9D3DC' } }, axisLabel: { color: C.muted, fontSize: 11 } }, extra || {});
  const ejeY = (fmt, extra) => Object.assign({ type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.suave, fontSize: 11, formatter: fmt } }, extra || {});
  const tipEje = (fmt) => ({ trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(37,125,224,.06)' } }, backgroundColor: '#fff', borderColor: '#DCE4EA', textStyle: { color: C.ink, fontSize: 12 }, valueFormatter: fmt });
  const leyenda = (top) => ({ top: top || 0, right: 0, icon: 'roundRect', itemWidth: 12, itemHeight: 8, textStyle: { color: C.muted, fontSize: 11 } });
  const barra = (name, data, color, extra) => Object.assign({ name, type: 'bar', data, barMaxWidth: 26, barGap: '12%', itemStyle: { color, borderRadius: [4, 4, 0, 0] } }, extra || {});

  // =====================================================================
  // 1 · RESUMEN EJECUTIVO
  // =====================================================================
  function resumen(v, filas) {
    const t = T.total(filas), cump = safe(t.pReal, t.pPlan), asis = 1 - safe(t.aus, t.jornadas);
    const prodP = safe(t.pPlan, t.hPlan), prodR = safe(t.pReal, t.hPlan), hc = new Set(filas.map((r) => r[T.F.emp])).size;
    const meses = f.mesHasta - f.mesDesde + 1, semanas = new Set(filas.map((r) => D.semDe[r[T.F.dia]])).size;
    v.innerHTML += '<div class="tv-kpis k8">' +
      kpi('Colaboradores', num(hc), meses + ' mes' + (meses > 1 ? 'es' : '') + ' · ' + semanas + ' semanas') +
      kpi('Horas plan', num(t.pPlan), 'disponibles, después de reductores · ' + num(t.hPlan) + ' h contratadas', '', 'Horas contratadas menos los reductores planeados (ausentismo, capacitación, tardanza, salidas temprano, coaching y break)') +
      kpi('Horas reales', num(t.pReal), delta(t.pReal - t.pPlan, signo(t.pReal - t.pPlan) + ' h', true), t.pReal >= t.pPlan ? 'ok' : 'bad', 'Horas disponibles reales: horas trabajadas (con horas extra) menos los reductores reales') +
      kpi('Cumplimiento', pct(cump), 'meta ≥ ' + pct(META, 0) + ' · horas reales ÷ horas plan', estado(cump), 'Horas reales ÷ horas plan. Por debajo de ' + pct(META, 0) + ' se marca en rojo.') +
      kpi('Asistencia', pct(asis), num(t.aus) + ' ausencias de ' + num(t.jornadas) + ' jornadas', asis >= 0.96 ? 'ok' : 'warn') +
      kpi('Horas extra', num(t.he, 1), 'pagables, con recargo ' + pct(D.meta.params.recargoHE, 0)) +
      kpi('Productividad esperada', pct(prodP), 'horas productivas ÷ horas contratadas', '', 'Igual a la calculadora de capacidad: horas disponibles ÷ capacidad') +
      kpi('Productividad real', pct(prodR), delta(prodR - prodP, pp(prodR - prodP) + ' vs plan', true), prodR >= prodP ? 'ok' : 'bad', 'Horas productivas reales ÷ horas contratadas (plan). Misma base que la productividad esperada.') +
      '</div><div class="tv-grid g-res">' +
      card('gMes', 'Plan vs Real · horas por mes', 'Horas plan (disponibles) y reales · etiqueta: cumplimiento · rojo &lt; ' + pct(META, 0), 'span2') +
      card('gGauge', 'Cobertura de la demanda', 'Horas productivas reales ÷ horas requeridas') +
      card('gArea', 'Cumplimiento por área', 'Verde ≥ ' + pct(META, 0) + ' · rojo por debajo · clic para filtrar') +
      card('gProd', 'Productividad por mes', 'Horas productivas ÷ horas contratadas') +
      '<div id="hall"></div></div>';
    // Plan vs Real por mes
    const pm = T.porMes(filas), ks = Array.from(pm.keys()).sort((a, b) => a - b), mx = ks.map((k) => mesTxt(D.meses[k]));
    grafica(document.getElementById('gMes'), {
      grid: { left: 8, right: 8, top: 36, bottom: 4, containLabel: true }, legend: leyenda(), tooltip: tipEje((x) => num(x) + ' h'),
      xAxis: ejeX(mx), yAxis: ejeY((x) => num(x)),
      series: [barra('Horas plan', ks.map((k) => Math.round(pm.get(k).pPlan)), C.plan),
        barra('Horas reales', ks.map((k) => { const g = pm.get(k); return { value: Math.round(g.pReal), itemStyle: { color: estado(safe(g.pReal, g.pPlan)) === 'ok' ? C.real : C.bad } }; }), C.real, { label: { show: true, position: 'top', fontSize: 11, fontWeight: 600, formatter: (p) => pct(safe(pm.get(ks[p.dataIndex]).pReal, pm.get(ks[p.dataIndex]).pPlan)), color: C.muted } })]
    });
    // Gauge: cobertura de la demanda (horas requeridas de la calculadora de capacidad)
    const dem = demanda(filas), cob = safe(t.pReal, dem), estCob = cob >= 1 ? 'ok' : cob >= 0.97 ? 'warn' : 'bad';
    grafica(document.getElementById('gGauge'), {
      series: [{ type: 'gauge', startAngle: 210, endAngle: -30, min: 80, max: 120, radius: '96%', center: ['50%', '56%'], splitNumber: 4,
        axisLine: { lineStyle: { width: 16, color: [[1, '#EEF2F6']] } },
        progress: { show: true, width: 16, itemStyle: { color: C[estCob] } },
        pointer: { show: false }, axisTick: { show: false }, splitLine: { length: 6, lineStyle: { color: '#fff', width: 2 } },
        axisLabel: { color: C.suave, fontSize: 10, distance: 22, formatter: (x) => x + '%' },
        title: { offsetCenter: [0, '28%'], color: C.muted, fontSize: 12 },
        detail: { offsetCenter: [0, '0%'], fontSize: 34, fontWeight: 800, color: C.ink, formatter: (x) => nf(1).format(x) + '%' },
        data: [{ value: Math.max(80, Math.min(120, Math.round(cob * 1000) / 10)), name: num(t.pReal) + ' / ' + num(dem) + ' h' }] }],
      graphic: [{ type: 'text', left: 'center', bottom: 18, style: { text: '● ≥ 100 % cubre la demanda   ◐ 97–100 %   ○ < 97 % no alcanza', fill: C.suave, fontSize: 11 } }]
    });
    // Cumplimiento por área
    const pa = T.porArea(filas), areas = D.areas.filter((a) => pa.has(a.id)).map((a) => ({ a, c: safe(pa.get(a.id).pReal, pa.get(a.id).pPlan) })).sort((x, y) => x.c - y.c);
        grafica(document.getElementById('gArea'), {
      grid: { left: 4, right: 56, top: 6, bottom: 4, containLabel: true }, tooltip: { trigger: 'item', formatter: (p) => '<b>' + esc(areas[p.dataIndex].a.nombre) + '</b><br>Cumplimiento ' + pct(areas[p.dataIndex].c) + '<br>Plan ' + num(pa.get(areas[p.dataIndex].a.id).pPlan) + ' h · Real ' + num(pa.get(areas[p.dataIndex].a.id).pReal) + ' h' },
      xAxis: { type: 'value', min: (x) => Math.min(0.9, Math.floor(x.min * 100 - 3) / 100), max: (x) => Math.max(1.02, Math.ceil(x.max * 100 + 1) / 100), show: false },
      yAxis: { type: 'category', data: areas.map((x) => x.a.nombre), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: C.ink, fontSize: 12 } },
      series: [{ type: 'bar', barMaxWidth: 18, data: areas.map((x) => ({ value: x.c, itemStyle: { color: estado(x.c) === 'ok' ? C.ok : C.bad, borderRadius: [0, 4, 4, 0], opacity: !f.area || f.area === x.a.id ? 1 : 0.35 } })),
        label: { show: true, position: 'right', color: C.ink, fontWeight: 600, fontSize: 12, formatter: (p) => pct(p.value) },
        markLine: { symbol: 'none', silent: true, data: [{ xAxis: META }], lineStyle: { color: C.muted, type: 'dashed', width: 1.5 }, label: { formatter: 'meta ' + pct(META, 0), color: C.muted, fontSize: 10, position: 'end' } } }]
    }, (p) => filtrarPor('area', areas[p.dataIndex].a.id));
    // Productividad por mes (dos líneas, un eje)
    grafica(document.getElementById('gProd'), {
      grid: { left: 8, right: 52, top: 36, bottom: 4, containLabel: true }, legend: leyenda(), tooltip: Object.assign(tipEje((x) => pct(x)), { axisPointer: { type: 'line' } }),
      xAxis: ejeX(mx, { boundaryGap: false }), yAxis: ejeY((x) => Math.round(x * 100) + '%', { min: (x) => Math.floor(x.min * 20) / 20, max: (x) => Math.ceil(x.max * 20) / 20 }),
      series: [
        { name: 'Plan', type: 'line', data: ks.map((k) => safe(pm.get(k).pPlan, pm.get(k).hPlan)), symbolSize: 8, lineStyle: { width: 2, type: 'dashed', color: C.plan }, itemStyle: { color: C.plan } },
        { name: 'Real', type: 'line', data: ks.map((k) => safe(pm.get(k).pReal, pm.get(k).hPlan)), symbolSize: 8, lineStyle: { width: 2.5, color: C.real }, itemStyle: { color: C.real, borderColor: '#fff', borderWidth: 2 }, areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(37,125,224,.18)' }, { offset: 1, color: 'rgba(37,125,224,0)' }]) },
          endLabel: { show: true, formatter: (p) => pct(p.value), color: C.real, fontWeight: 700 } }]
    });
    // Hallazgos
    const peor = areas[0], mejor = areas[areas.length - 1];
    const noPausa = (i) => D.reductores[i].categoria !== 'Pausas';
    const redT = t.red.reduce((s, x, i) => s + (noPausa(i) ? x : 0), 0), iMax = t.red.reduce((m, x, i) => (noPausa(i) && (m < 0 || x > t.red[m]) ? i : m), -1);
    const mesCorto = ks.map((k) => [k, safe(pm.get(k).pReal, demanda(filas.filter((r) => D.mesDe[r[T.F.dia]] === k)))]).filter((x) => x[1] < 1);
    const l = [
      'Con <b>' + num(hc) + ' personas</b> se cubrió el <b>' + pct(cob) + '</b> de la demanda de horas productivas (' + num(t.pReal) + ' de ' + num(dem) + ' h)' + (mesCorto.length ? '; no alcanzó en <b>' + mesCorto.map((x) => mesTxt(D.meses[x[0]], true)).join(', ') + '</b>, ' + (mesCorto.length > 1 ? 'meses' : 'mes') + ' con menos días hábiles o más ausencias.' : '.'),
      'El cumplimiento fue <b>' + pct(cump) + '</b> (meta ' + pct(META, 0) + '): <b>' + num(t.pReal) + ' horas reales</b> frente a ' + num(t.pPlan) + ' horas plan, ya descontados los reductores.',
      'La productividad real fue <b>' + pct(prodR) + '</b>, ' + (prodR >= prodP ? '<b>' + pp(prodR - prodP) + '</b> por encima' : '<b>' + pp(prodR - prodP) + '</b> por debajo') + ' de lo planeado (' + pct(prodP) + ').',
      areas.length > 1 ? 'El área con mayor desviación es <b>' + esc(peor.a.nombre) + '</b> (' + pct(peor.c) + ' de cumplimiento); la mejor, <b>' + esc(mejor.a.nombre) + '</b> (' + pct(mejor.c) + ').' : '',
      'Sin contar las pausas planeadas, el reductor que más horas consume es <b>' + esc(D.reductores[iMax].nombre.toLowerCase()) + '</b>: ' + num(t.red[iMax]) + ' h, el ' + pct(safe(t.red[iMax], redT), 0) + ' de esos reductores.',
      'Se pagaron <b>' + num(t.he, 1) + ' horas extra</b> mientras ausencias, tardanzas y salidas tempranas restaron ' + num(t.hPlan - t.hReal + t.he) + ' horas contratadas: TimeVision permite ver dónde se puede reprogramar en vez de pagar recargo.'
    ].filter(Boolean);
    document.getElementById('hall').outerHTML = hallazgos(l);
  }

  // =====================================================================
  // 2 · PLAN VS REAL
  // =====================================================================
  function plan(v, filas) {
    const t = T.total(filas);
    v.innerHTML += '<div class="tv-kpis k6">' +
      kpi('Horas contratadas', num(t.hPlan), num(t.jornadas) + ' jornadas programadas') +
      kpi('Horas plan', num(t.pPlan), pct(safe(t.pPlan, t.hPlan)) + ' de las contratadas, después de reductores') +
      kpi('Horas reales', num(t.pReal), delta(t.pReal - t.pPlan, pct(safe(t.pReal - t.pPlan, t.pPlan)), true), t.pReal >= t.pPlan ? 'ok' : 'bad') +
      kpi('Variación horas', signo(t.pReal - t.pPlan) + ' h', 'real − plan', t.pReal >= t.pPlan ? 'ok' : 'bad') +
      kpi('Horas extra', num(t.he, 1), 'incluidas en las horas reales') +
      kpi('Cumplimiento', pct(safe(t.pReal, t.pPlan)), 'meta ≥ ' + pct(META, 0) + ' · horas reales ÷ horas plan', estado(safe(t.pReal, t.pPlan))) +
      '</div><div class="tv-grid g-plan">' +
      card('gSem', 'Evolución semanal · horas plan vs reales', 'Semanas completas · arrastre el control inferior para acercar un rango', 'span2') +
      card('gHeat', 'Cumplimiento por área y mes', 'Rojo: por debajo de la meta (' + pct(META, 0) + ') · clic para filtrar el área') +
      card('gVar', 'Variación diaria de horas (real − plan)', 'Rojo: faltaron horas · verde: se superó el plan', 'span3') +
      '<div id="tTur"></div><div id="tAre"></div></div>';
    // Semanal
    const ps = T.porSemana(filas), diasSem = new Map();
    filas.forEach((r) => { const k = D.semDe[r[T.F.dia]]; if (!diasSem.has(k)) diasSem.set(k, new Set()); diasSem.get(k).add(r[T.F.dia]); });
    const maxD = Math.max.apply(null, Array.from(diasSem.values()).map((x) => x.size));
    // Las semanas incompletas del inicio y del final del periodo se omiten (bajarían la curva sin ser una caída real)
    let sk = Array.from(ps.keys()).sort();
    while (sk.length > 2 && diasSem.get(sk[0]).size < maxD) sk.shift();
    while (sk.length > 2 && diasSem.get(sk[sk.length - 1]).size < maxD) sk.pop();
    grafica(document.getElementById('gSem'), {
      grid: { left: 8, right: 16, top: 36, bottom: 44, containLabel: true }, legend: leyenda(), tooltip: Object.assign(tipEje((x) => num(x) + ' h'), { axisPointer: { type: 'line' } }),
      xAxis: ejeX(sk.map((k) => 'Sem ' + diaTxt(k)), { boundaryGap: false }), yAxis: ejeY((x) => num(x), { min: (x) => Math.floor(x.min * 0.9 / 100) * 100 }),
      dataZoom: [{ type: 'slider', height: 18, bottom: 6, borderColor: 'transparent', backgroundColor: '#F3F6F9', fillerColor: 'rgba(37,125,224,.12)', handleSize: 14, showDetail: false }, { type: 'inside' }],
      series: [
        { name: 'Horas plan', type: 'line', step: 'middle', data: sk.map((k) => Math.round(ps.get(k).pPlan)), symbol: 'none', lineStyle: { width: 2, color: C.plan, type: 'dashed' }, itemStyle: { color: C.plan } },
        { name: 'Horas reales', type: 'line', smooth: 0.3, data: sk.map((k) => Math.round(ps.get(k).pReal)), symbolSize: 6, lineStyle: { width: 2.5, color: C.real }, itemStyle: { color: C.real, borderColor: '#fff', borderWidth: 1.5 },
          areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(37,125,224,.20)' }, { offset: 1, color: 'rgba(37,125,224,0)' }]) } }]
    });
    // Heatmap área × mes
    const pam = T.porAreaMes(filas), ar = D.areas.filter((a) => filas.some((r) => D.empleados[r[T.F.emp]].area === a.id));
    const mk = Array.from(new Set(filas.map((r) => D.mesDe[r[T.F.dia]]))).sort((a, b) => a - b), hd = [];
    ar.forEach((a, y) => mk.forEach((m, x) => { const g = pam.get(a.id + '|' + m); if (g) hd.push([x, y, Math.round(safe(g.pReal, g.pPlan) * 1000) / 10]); }));
    grafica(document.getElementById('gHeat'), {
      grid: { left: 4, right: 8, top: 4, bottom: 40, containLabel: true },
      tooltip: { formatter: (p) => '<b>' + esc(ar[p.value[1]].nombre) + '</b> · ' + mesTxt(D.meses[mk[p.value[0]]], true) + '<br>Cumplimiento ' + nf(1).format(p.value[2]) + ' %' },
      xAxis: ejeX(mk.map((k) => mesTxt(D.meses[k])), { splitArea: { show: false } }), yAxis: { type: 'category', data: ar.map((a) => a.nombre), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: C.ink, fontSize: 11 } },
      visualMap: { type: 'piecewise', orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 12, itemHeight: 10, itemGap: 14, textStyle: { color: C.muted, fontSize: 10 },
        pieces: [{ lt: META * 100, color: '#E8796E', label: '< ' + pct(META, 0) }, { gte: META * 100, lt: 100, color: '#A9DDBB', label: pct(META, 0) + ' – 100 %' }, { gte: 100, color: '#4FB37A', label: '≥ 100 %' }] },
      series: [{ type: 'heatmap', data: hd, itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 }, label: { show: true, fontSize: 10, color: C.ink, formatter: (p) => nf(1).format(p.value[2]) },
        emphasis: { itemStyle: { borderColor: C.navy, borderWidth: 2 } } }]
    }, (p) => filtrarPor('area', ar[p.value[1]].id));
    // Variación diaria
    const pd = T.porDia(filas), dk = Array.from(pd.keys()).sort((a, b) => a - b);
    grafica(document.getElementById('gVar'), {
      grid: { left: 8, right: 16, top: 12, bottom: 44, containLabel: true }, tooltip: Object.assign(tipEje((x) => signo(x, 1) + ' h'), {}),
      xAxis: ejeX(dk.map((k) => diaTxt(D.dias[k]))), yAxis: ejeY((x) => num(x)),
      dataZoom: [{ type: 'slider', height: 18, bottom: 6, borderColor: 'transparent', backgroundColor: '#F3F6F9', fillerColor: 'rgba(37,125,224,.12)', showDetail: false }, { type: 'inside' }],
      series: [{ name: 'Variación', type: 'bar', barMaxWidth: 10, data: dk.map((k) => { const x = pd.get(k).pReal - pd.get(k).pPlan; return { value: Math.round(x * 10) / 10, itemStyle: { color: x < 0 ? C.bad : C.ok, borderRadius: x < 0 ? [0, 0, 3, 3] : [3, 3, 0, 0] } }; }) }]
    });
    // Tablas
    const filaT = (nombre, g, extra) => '<tr' + (extra || '') + '><td><b>' + esc(nombre) + '</b></td><td class="n">' + num(g.pPlan) + '</td><td class="n">' + num(g.pReal) + '</td>' + varTd(g.pReal - g.pPlan, signo(g.pReal - g.pPlan)) + varTd(g.pReal - g.pPlan, pct(safe(g.pReal - g.pPlan, g.pPlan))) + '<td class="n">' + num(g.he, 1) + '</td><td class="n">' + chipCump(safe(g.pReal, g.pPlan)) + '</td></tr>';
    const cab = ['', 'Horas plan', 'Horas reales', 'Variación', 'Var. %', 'Horas extra', 'Cumplimiento'];
    const pt = T.porTurno(filas);
    const filaTu = (nombre, sub, g, extra) => '<tr' + (extra || '') + '><td><b>' + esc(nombre) + '</b>' + (sub ? '<span class="sec" style="margin-left:0">' + esc(sub) + '</span>' : '') + '</td><td class="n">' + num(g.pPlan) + '</td><td class="n">' + num(g.pReal) + '</td>' + varTd(g.pReal - g.pPlan, signo(g.pReal - g.pPlan)) + '<td class="n">' + chipCump(safe(g.pReal, g.pPlan)) + '</td></tr>';
    document.getElementById('tTur').outerHTML = tabla('Por turno', 'Clic en una fila para filtrar', ['Turno', 'Plan', 'Real', 'Var.', 'Cumpl.'],
      D.turnos.filter((x) => pt.has(x.id)).map((x) => { const ns = D.supervisores.filter((sp) => sp.turno === x.id && sp.nivel !== 'Senior').length; return filaTu(x.nombre, x.inicio + '–' + x.fin + (ns ? ' · ' + ns + ' supervisor' + (ns === 1 ? '' : 'es') : ''), pt.get(x.id), ' data-k="turno" data-v="' + x.id + '"'); }).join('') + filaTu('Total', '', t, ' class="tot"'), 'compacta');
    const pa = T.porArea(filas);
    document.getElementById('tAre').outerHTML = tabla('Por área', 'Clic en una fila para filtrar', ['Área'].concat(cab.slice(1)),
      D.areas.filter((x) => pa.has(x.id)).map((x) => filaT(x.nombre, pa.get(x.id), ' data-k="area" data-v="' + x.id + '"')).join('') + filaT('Total', t, ' class="tot"'), 'span2');
    v.querySelectorAll('tr[data-k]').forEach((tr) => { tr.onclick = () => filtrarPor(tr.dataset.k, tr.dataset.v); });
  }

  // =====================================================================
  // 3 · ASISTENCIA Y NOVEDADES
  // =====================================================================
  function asistencia(v, filas) {
    const t = T.total(filas), redT = t.red.reduce((s, x) => s + x, 0), asis = 1 - safe(t.aus, t.jornadas);
    v.innerHTML += '<div class="tv-kpis k6">' +
      kpi('Asistencia', pct(asis), num(t.jornadas - t.aus) + ' de ' + num(t.jornadas) + ' jornadas', asis >= 0.96 ? 'ok' : 'warn') +
      kpi('Ausencias', num(t.aus), pct(safe(t.aus, t.jornadas)) + ' de las jornadas · ' + pct(pagoAus(), 2) + ' pago', 'bad') +
      kpi('Tardanzas', num(t.tard), num(t.tardMin) + ' min · ' + num(t.minDed) + ' min descontables', 'warn', 'Descuento después de ' + D.meta.params.toleranciaMin + ' min de tolerancia') +
      kpi('Salidas tempranas', num(t.sal), num(t.salMin) + ' min en total', 'warn') +
      kpi('Horas extra', num(t.he, 1), 'después de ' + D.meta.params.umbralHE + ' min, en bloques de 30 min') +
      kpi('Reductores', pct(safe(redT, t.hPlan)), num(redT) + ' h · plan ' + pct(D.reductores.reduce((s, r) => s + r.pctPlan, 0), 0), safe(redT, t.hPlan) <= D.reductores.reduce((s, r) => s + r.pctPlan, 0) ? 'ok' : 'bad', 'Horas de reductores reales ÷ horas contratadas') +
      '</div><div class="tv-grid g-asis">' +
      card('gDona', 'Reductores por tipo', 'Horas reales · % sobre horas contratadas') +
      card('gEvo', 'Evolución de reductores', '% sobre horas contratadas, por mes', 'span2') +
      card('gCal', 'Calendario de ausencias', 'Ausencias por día · más oscuro = más ausencias', 'span2') +
      card('gTop', 'Top 10 colaboradores con más novedades', 'Horas de reductores · clic para ver al colaborador') +
      card('gRedA', 'Reductores por área', 'Horas reales, por tipo de reductor', 'span3') +
      '</div>';
    const nombres = D.reductores.map((r) => r.nombre);
    // Dona
    grafica(document.getElementById('gDona'), {
      tooltip: { trigger: 'item', formatter: (p) => '<b>' + esc(p.name) + '</b><br>' + num(p.value) + ' h · ' + pct(safe(p.value, t.hPlan)) + ' de las horas contratadas<br>Plan: ' + pct(D.reductores[p.dataIndex].pctPlan) },
      legend: { bottom: 0, left: 'center', icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: { color: C.muted, fontSize: 11 } },
      graphic: [{ type: 'text', left: 'center', top: '34%', style: { text: pct(safe(redT, t.hPlan)), fontSize: 26, fontWeight: 800, fill: C.ink, textAlign: 'center' } },
        { type: 'text', left: 'center', top: '47%', style: { text: num(redT) + ' h', fontSize: 12, fill: C.muted, textAlign: 'center' } }],
      series: [{ type: 'pie', radius: ['52%', '74%'], center: ['50%', '42%'], padAngle: 1.5, itemStyle: { borderRadius: 5, borderColor: '#fff', borderWidth: 2 },
        label: { show: true, formatter: (p) => pct(safe(p.value, t.hPlan)), color: C.ink, fontSize: 11, fontWeight: 600 }, labelLine: { length: 6, length2: 6 },
        data: nombres.map((n, i) => ({ name: n, value: Math.round(t.red[i] * 10) / 10, itemStyle: { color: C.cat[i % 6] } })) }]
    });
    // Evolución mensual % sobre plan
    const pm = T.porMes(filas), ks = Array.from(pm.keys()).sort((a, b) => a - b);
    grafica(document.getElementById('gEvo'), {
      grid: { left: 8, right: 16, top: 36, bottom: 4, containLabel: true }, legend: leyenda(), tooltip: Object.assign(tipEje((x) => pct(x)), { axisPointer: { type: 'line' } }),
      xAxis: ejeX(ks.map((k) => mesTxt(D.meses[k])), { boundaryGap: false }), yAxis: ejeY((x) => nf(1).format(x * 100) + '%'),
      series: nombres.map((n, i) => ({ name: n, type: 'line', data: ks.map((k) => safe(pm.get(k).red[i], pm.get(k).hPlan)), symbolSize: 7, lineStyle: { width: 2, color: C.cat[i % 6] }, itemStyle: { color: C.cat[i % 6], borderColor: '#fff', borderWidth: 1.5 },
      }))
    });
    // Calendario
    const pd = T.porDia(filas), cal = Array.from(pd.keys()).map((k) => [D.dias[k], pd.get(k).aus]);
    const desde = D.dias[Math.min.apply(null, Array.from(pd.keys()))], hasta = D.dias[Math.max.apply(null, Array.from(pd.keys()))];
    const maxA = Math.max(1, Math.max.apply(null, cal.map((x) => x[1])));
    grafica(document.getElementById('gCal'), {
      tooltip: { formatter: (p) => '<b>' + diaTxt(p.value[0]) + '</b><br>' + p.value[1] + ' ausencia' + (p.value[1] === 1 ? '' : 's') },
      visualMap: { min: 0, max: maxA, orient: 'horizontal', right: 0, top: 0, itemHeight: 100, itemWidth: 10, text: ['más', 'menos'], textStyle: { color: C.suave, fontSize: 10 }, inRange: { color: ['#F1F5F9', '#F6C7A9', '#f47230', '#B4440F'] } },
      calendar: { range: [desde, hasta], top: 44, left: 34, right: 8, bottom: 6, cellSize: ['auto', 15], orient: 'horizontal', splitLine: { lineStyle: { color: '#C9D3DC', width: 1.5 } }, itemStyle: { borderColor: '#fff', borderWidth: 2 },
        dayLabel: { firstDay: 1, nameMap: ['D', 'L', 'M', 'M', 'J', 'V', 'S'], color: C.suave, fontSize: 10 }, monthLabel: { nameMap: MESES, color: C.muted, fontSize: 11 }, yearLabel: { show: false } },
      series: [{ type: 'heatmap', coordinateSystem: 'calendar', data: cal }]
    });
    // Top 10
    const pe = T.porEmpleado(filas), top = Array.from(pe.entries()).map(([k, g]) => ({ e: D.empleados[k], h: g.red.reduce((s, x) => s + x, 0), g })).sort((a, b) => b.h - a.h).slice(0, 10).reverse();
    grafica(document.getElementById('gTop'), {
      grid: { left: 4, right: 44, top: 4, bottom: 4, containLabel: true },
      tooltip: { trigger: 'item', formatter: (p) => { const x = top[p.dataIndex]; return '<b>' + esc(x.e.nombre) + '</b> · ' + esc(D.areaNom[x.e.area]) + '<br>' + nombres.map((n, i) => n + ': ' + num(x.g.red[i], 1) + ' h').join('<br>'); } },
      xAxis: { type: 'value', show: false }, yAxis: { type: 'category', data: top.map((x) => x.e.nombre), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: C.ink, fontSize: 11 } },
      series: [{ type: 'bar', barMaxWidth: 14, data: top.map((x) => Math.round(x.h * 10) / 10), itemStyle: { color: C.real, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', color: C.ink, fontSize: 11, formatter: (p) => num(p.value) + ' h' } }]
    }, (p) => filtrarPor('emp', top[p.dataIndex].e.id));
    // Reductores por área (barras apiladas horizontales)
    const pa = T.porArea(filas), ar = D.areas.filter((a) => pa.has(a.id));
    grafica(document.getElementById('gRedA'), {
      grid: { left: 4, right: 16, top: 36, bottom: 4, containLabel: true }, legend: leyenda(), tooltip: tipEje((x) => num(x, 1) + ' h'),
      xAxis: ejeY((x) => num(x)), yAxis: { type: 'category', data: ar.map((a) => a.nombre), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: C.ink, fontSize: 12 } },
      series: nombres.map((n, i) => ({ name: n, type: 'bar', stack: 'r', barMaxWidth: 22, data: ar.map((a) => Math.round(pa.get(a.id).red[i] * 10) / 10), itemStyle: { color: C.cat[i % 6], borderColor: '#fff', borderWidth: 1 },
        label: { show: i === 0, position: 'insideLeft', color: '#fff', fontSize: 10, fontWeight: 700, formatter: (p) => p.value > 40 ? num(p.value) : '' } }))
    }, (p) => filtrarPor('area', ar[p.dataIndex].id));
  }

  // =====================================================================
  // 4 · IMPACTO ECONÓMICO
  // =====================================================================
  function costos(v, filas) {
    const t = T.total(filas), sup = T.costoSupervisores(f), varC = t.costoReal - t.costoPlan;
    v.innerHTML += '<div class="tv-kpis k6">' +
      kpi('Costo plan', mill(t.costoPlan), 'horas contratadas × valor hora con prestaciones') +
      kpi('Costo real', mill(t.costoReal), delta(varC, millS(varC), false), varC <= 0 ? 'ok' : 'bad') +
      kpi('Variación', pct(safe(varC, t.costoPlan)), varC <= 0 ? 'menor costo que el plan' : 'mayor costo que el plan', varC <= 0 ? 'ok' : 'bad') +
      kpi('Costo horas extra', mill(t.costoHE, 2), num(t.he, 1) + ' h con recargo ' + pct(D.meta.params.recargoHE, 0), 'warn') +
      kpi('Costo de reductores', mill(t.costoRed), 'plan ' + mill(t.costoRedPlan) + ' · ' + delta(t.costoRed - t.costoRedPlan, millS(t.costoRed - t.costoRedPlan), false), t.costoRed <= t.costoRedPlan ? 'ok' : 'bad', 'Horas de reductores × valor hora con prestaciones. Plan: % planeado de cada reductor sobre las horas contratadas.') +
      kpi('Costo supervisores', mill(sup), (f.area || f.emp ? 'proporcional al equipo filtrado' : D.supervisores.length + ' supervisores')) +
      '</div><div class="tv-grid g-cost">' +
      card('gCMes', 'Costo laboral mensual · plan vs real', 'Millones de pesos', 'span2') +
      card('gComp', 'Composición del costo', 'Costo real del periodo + supervisores') +
      card('gCasc', 'Del costo plan al costo real', 'Qué explica la diferencia · verde reduce el costo, rojo lo aumenta', 'span2') +
      card('gRedC', 'Costo de reductores · plan vs real', 'Millones de pesos · rojo: el real superó el plan') +
      '<div id="tRed"></div><div id="hall"></div></div>';
    // Mensual
    const pm = T.porMes(filas), ks = Array.from(pm.keys()).sort((a, b) => a - b);
    grafica(document.getElementById('gCMes'), {
      grid: { left: 8, right: 8, top: 36, bottom: 4, containLabel: true }, legend: leyenda(), tooltip: tipEje((x) => mill(x * 1e6)),
      xAxis: ejeX(ks.map((k) => mesTxt(D.meses[k]))), yAxis: ejeY((x) => '$' + num(x) + ' M'),
      series: [barra('Costo plan', ks.map((k) => Math.round(pm.get(k).costoPlan / 1e5) / 10), C.plan),
        barra('Costo real', ks.map((k) => Math.round(pm.get(k).costoReal / 1e5) / 10), C.real, { label: { show: true, position: 'top', color: C.muted, fontSize: 11, formatter: (p) => '$' + nf(1).format(p.value) } })]
    });
    // Composición
    const ord = t.costoReal - t.heBase - t.costoAusPago, comp = [['Horas ordinarias', ord, C.cat[0]], ['Horas extra (con recargo)', t.costoHE, C.cat[1]], ['Supervisores', sup, C.cat[2]], ['Ausentismo pago', t.costoAusPago, C.cat[3]]].filter((x) => x[1] > 0);
    const tot = comp.reduce((s, x) => s + x[1], 0);
    grafica(document.getElementById('gComp'), {
      tooltip: { trigger: 'item', formatter: (p) => '<b>' + esc(p.name) + '</b><br>' + mill(p.value) + ' · ' + pct(safe(p.value, tot)) },
      legend: { bottom: 0, left: 'center', icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: { color: C.muted, fontSize: 11 } },
      graphic: [{ type: 'text', left: 'center', top: '35%', style: { text: mill(tot, 0), fontSize: 24, fontWeight: 800, fill: C.ink, textAlign: 'center' } }, { type: 'text', left: 'center', top: '47%', style: { text: 'costo total', fontSize: 12, fill: C.muted, textAlign: 'center' } }],
      series: [{ type: 'pie', radius: ['52%', '74%'], center: ['50%', '42%'], padAngle: 1.5, itemStyle: { borderRadius: 5, borderColor: '#fff', borderWidth: 2 },
        label: { formatter: (p) => pct(safe(p.value, tot)), fontSize: 11, fontWeight: 600, color: C.ink }, labelLine: { length: 14, length2: 10 }, labelLayout: { hideOverlap: false, moveOverlap: 'shiftY' },
        data: comp.map((x) => ({ name: x[0], value: Math.round(x[1]), itemStyle: { color: x[2] } })) }]
    });
    // Cascada: plan → ausencias → tardanzas/salidas → horas extra (base) → otros → real
    const ausNoPago = t.costoAus - t.costoAusPago;
    const pasos = [['Costo plan', t.costoPlan, 'tot'], ['Ausencias no pagas', -ausNoPago], ['Tardanzas y salidas', -t.costoTS], ['Horas extra', t.heBase]];
    const otros = t.costoReal - (t.costoPlan - ausNoPago - t.costoTS + t.heBase); pasos.push(['Otros ajustes', otros]); pasos.push(['Costo real', t.costoReal, 'tot']);
    let acum = 0; const base = [], val = [], col = [];
    pasos.forEach((p) => {
      if (p[2]) { base.push(0); val.push(p[1]); col.push(p[0] === 'Costo plan' ? C.plan : C.real); acum = p[1]; }
      else { const nuevo = acum + p[1]; base.push(Math.min(acum, nuevo)); val.push(Math.abs(p[1])); col.push(p[1] < 0 ? C.ok : C.bad); acum = nuevo; }
    });
    const piso = Math.min.apply(null, base.filter((x, i) => !pasos[i][2]).concat([t.costoReal, t.costoPlan])) * 0.97;
    grafica(document.getElementById('gCasc'), {
      grid: { left: 8, right: 8, top: 24, bottom: 4, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps) => { const i = ps[0].dataIndex, p = pasos[i]; return '<b>' + esc(p[0]) + '</b><br>' + (p[2] ? mill(p[1]) : millS(p[1], 2)); } },
      xAxis: ejeX(pasos.map((p) => p[0])), yAxis: ejeY((x) => '$' + num(x / 1e6) + ' M', { min: piso }),
      series: [{ type: 'bar', stack: 'c', data: base.map((b, i) => pasos[i][2] ? piso : b), itemStyle: { color: 'transparent' }, emphasis: { disabled: true }, tooltip: { show: false } },
        { type: 'bar', stack: 'c', barMaxWidth: 46, data: val.map((x, i) => ({ value: pasos[i][2] ? x - piso : x, itemStyle: { color: col[i], borderRadius: 4 } })),
          label: { show: true, position: 'top', color: C.ink, fontSize: 11, fontWeight: 600, formatter: (p) => { const s = pasos[p.dataIndex]; return s[2] ? mill(s[1]) : millS(s[1]); } } }]
    });
    // Costo de reductores plan vs real (barras horizontales agrupadas)
    const nR = D.reductores.map((r) => r.nombre);
    grafica(document.getElementById('gRedC'), {
      grid: { left: 4, right: 52, top: 30, bottom: 4, containLabel: true }, legend: leyenda(), tooltip: tipEje((x) => '$' + nf(2).format(x) + ' M'),
      xAxis: { type: 'value', show: false }, yAxis: { type: 'category', inverse: true, data: nR, axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: C.ink, fontSize: 11 } },
      series: [{ name: 'Plan', type: 'bar', barMaxWidth: 10, barGap: '20%', data: t.redCostoPlan.map((x) => Math.round(x / 1e4) / 100), itemStyle: { color: C.plan, borderRadius: [0, 3, 3, 0] } },
        { name: 'Real', type: 'bar', barMaxWidth: 10, data: t.redCosto.map((x, i) => ({ value: Math.round(x / 1e4) / 100, itemStyle: { color: x > t.redCostoPlan[i] ? C.bad : C.real, borderRadius: [0, 3, 3, 0] } })),
          label: { show: true, position: 'right', color: C.ink, fontSize: 10, formatter: (p) => '$' + nf(1).format(p.value) } }]
    });
    // Tabla de costo de reductores: plan vs real
    const filasR = D.reductores.map((r, i) => '<tr><td><span class="tv-dot" style="background:' + C.cat[i % 6] + '"></span><b>' + esc(r.nombre) + '</b><span class="sec">' + esc(r.categoria) + ' · plan ' + pct(r.pctPlan, 2) + '</span></td><td class="n">' + num(t.redPlan[i]) + '</td><td class="n">' + num(t.red[i]) + '</td><td class="n">' + mill(t.redCostoPlan[i], 2) + '</td><td class="n"><b>' + mill(t.redCosto[i], 2) + '</b></td>' + varTd(t.redCostoPlan[i] - t.redCosto[i], millS(t.redCosto[i] - t.redCostoPlan[i], 2)) + '<td class="n">' + pct(safe(t.redCosto[i], t.costoReal)) + '</td></tr>').join('');
    const hT = t.red.reduce((s, x) => s + x, 0), hTP = t.redPlan.reduce((s, x) => s + x, 0);
    document.getElementById('tRed').outerHTML = tabla('Costo de los reductores · plan vs real', 'Horas de reductores valoradas al costo hora con prestaciones · plan = % planeado sobre las horas contratadas', ['Reductor', 'Horas plan', 'Horas reales', 'Costo plan', 'Costo real', 'Variación', '% costo real'],
      filasR + '<tr class="tot"><td><b>Total</b></td><td class="n">' + num(hTP) + '</td><td class="n">' + num(hT) + '</td><td class="n">' + mill(t.costoRedPlan, 2) + '</td><td class="n"><b>' + mill(t.costoRed, 2) + '</b></td>' + varTd(t.costoRedPlan - t.costoRed, millS(t.costoRed - t.costoRedPlan, 2)) + '<td class="n">' + pct(safe(t.costoRed, t.costoReal)) + '</td></tr>', 'span2');
    const iMax = t.redCosto.reduce((m, x, i) => (D.reductores[i].categoria !== 'Pausas' && (m < 0 || x > t.redCosto[m]) ? i : m), -1);   // sin las pausas planeadas
    document.getElementById('hall').outerHTML = hallazgos([
      varC <= 0 ? 'El costo real fue <b>' + millS(varC) + '</b> frente al plan (' + pct(safe(varC, t.costoPlan)) + '), principalmente por horas no trabajadas.' : 'El costo real superó el plan en <b>' + millS(varC) + '</b> (' + pct(safe(varC, t.costoPlan)) + ').',
      'Los reductores costaron <b>' + mill(t.costoRed) + '</b> frente a ' + mill(t.costoRedPlan) + ' planeados (' + millS(t.costoRed - t.costoRedPlan) + '), el ' + pct(safe(t.costoRed, t.costoReal)) + ' del costo real; sin contar las pausas planeadas, el más costoso es <b>' + esc(D.reductores[iMax].nombre.toLowerCase()) + '</b> (' + mill(t.redCosto[iMax]) + ').',
      'Las horas extra suman <b>' + mill(t.costoHE, 2) + '</b> con recargo: cada hora extra cuesta ' + pct(D.meta.params.recargoHE, 0) + ' más que una hora ordinaria.',
      'Con el <b>' + pct(pagoAus(), 2) + '</b> de ausentismo pago, las ausencias cuestan <b>' + mill(t.costoAusPago) + '</b> sin horas trabajadas' + (ausNoPago > 0 ? ' y la parte no paga resta ' + mill(ausNoPago) + ' al costo plan' : '') + ': con TimeVision se detectan el mismo día para reprogramar.'
    ]);
  }

  // ---------- Modo presentación ----------
  function presentar() {
    const on = !document.body.classList.contains('tv-pres');
    document.body.classList.toggle('tv-pres', on);
    try { if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); else if (!on && document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* sin pantalla completa */ }
    setTimeout(() => graficas.forEach((g) => g.resize()), 250);
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('tv-pres')) { document.body.classList.remove('tv-pres'); setTimeout(() => graficas.forEach((g) => g.resize()), 250); } });
  document.addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('tv-pres') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const i = TABS.findIndex((t) => t[0] === tabActual());
    if (e.key === 'ArrowRight') location.hash = TABS[(i + 1) % TABS.length][0];
    if (e.key === 'ArrowLeft') location.hash = TABS[(i + TABS.length - 1) % TABS.length][0];
  });

  // ---------- Excel con los datos simulados ----------
  function exportar() {
    const P = D.meta.params, c = P.capacidad, wb = XLSX.utils.book_new();
    const cap = [['Cálculo de capacidad', ''], ['Horas requeridas al mes', P.horasReq], ['Horas semanales', P.horasSemana], ['Horas contrato persona-mes', c.cap], ['Horas disponibles persona-mes', c.disp], ['Productividad esperada', c.prod],
      ['Personas necesarias', c.personas], ['Personas a contratar', c.contratar], ['% de ausentismo pago', c.ausPago], ['Supervisores', c.sup], ['Supervisor senior', c.senior], ['Costo mensual (personas necesarias)', c.costoMes], [''], ['Reductor', '% plan', 'Mín. simulación', 'Máx. simulación']]
      .concat(D.reductores.map((r) => [r.nombre, r.pctPlan, r.min, r.max]));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cap), 'CAPACIDAD');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(D.empleados.map((e) => ({ Empleado_ID: e.id, Nombre: e.nombre, Area: D.areaNom[e.area], Supervisor: D.supNom[e.sup], Turno: D.turnoNom[e.turno], Valor_Hora: Math.round(e.vh) }))), 'EMPLEADOS');
    const F = T.F, cab = ['Fecha', 'Empleado_ID', 'Area', 'Turno', 'Horas_Contratadas', 'Horas_Trabajadas', 'Horas_Plan_Disponibles', 'Horas_Reales_Disponibles', 'HE', 'Ausente', 'Tardanza_Min', 'Salida_Temprano_Min', 'Costo_Plan', 'Costo_Real'].concat(D.reductores.map((r) => 'H_' + r.nombre.replace(/\s+/g, '_')));
    const filas = D.filas.map((r) => { const e = D.empleados[r[F.emp]]; return [D.dias[r[F.dia]], e.id, D.areaNom[e.area], D.turnoNom[e.turno], r[F.hPlan], r[F.hReal], r[F.pPlan], r[F.pReal], r[F.he], r[F.aus], r[F.tardMin], r[F.salMin], r[F.costoPlan], r[F.costoReal]].concat(D.reductores.map((x, i) => r[F['r' + i]])); });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([cab].concat(filas)), 'PLAN_VS_REAL');
    XLSX.writeFile(wb, 'TimeVision_Simulacion_' + P.horasReq + 'h.xlsx');
  }

  // Nueva simulación desde la calculadora de capacidad
  TV.aplicarSimulacion = function (datos) {
    D = T.preparar(datos);
    Object.assign(f, { mesDesde: 0, mesHasta: D.meses.length - 1, area: '', turno: '', sup: '', emp: '' });
    filtros();
    if (location.hash === '#resumen') pintar(); else location.hash = 'resumen';
  };
  TV.datosActuales = () => D;

  // ---------- Arranque ----------
  async function arrancar() {
    const raiz = document.getElementById('raiz');
    U.pantalla(raiz, { logo: CFG.logo, cargando: true, titulo: 'Cargando TimeVision…', texto: 'Conectando con Microsoft 365' });
    try {
      const cuenta = await IC.auth.iniciar(CFG.auth);
      if (!cuenta) { U.pantalla(raiz, { logo: CFG.logo, titulo: 'TimeVision · Demo Plan vs Real', texto: 'Ingrese con su cuenta de Microsoft de Ideas Control.', boton: 'Iniciar sesión', alClic: () => IC.auth.entrar() }); return; }
      const email = String(cuenta.username || '').toLowerCase();
      yo = { email, nombre: cuenta.name || email };
      await IC.graph.sitio(CFG.sitio.host, CFG.sitio.ruta);
      await IC.permisos.cargar(email);
      const m = IC.permisos.puede('APP-120.abrir');
      const puede = m === null ? CFG.admins.indexOf(email) >= 0 : m;   // sin matriz activa: solo la Dirección de Operaciones
      if (!puede) { U.pantalla(raiz, { logo: CFG.logo, titulo: 'Sin acceso', texto: 'Pida a la Dirección de Operaciones acceso a «TimeVision · Demo Plan vs Real» en la Matriz de permisos.', boton: 'Volver al portal', alClic: () => IC.portal.volver() }); return; }
      D = T.preparar(TV.sim.simular(TV.capacidad.parametros()));
      f.mesDesde = 0; f.mesHasta = D.meses.length - 1;
      marco(); pintar();
      window.addEventListener('hashchange', pintar);
    } catch (e) { console.error(e); U.pantalla(raiz, { logo: CFG.logo, titulo: 'No se pudo cargar', texto: U.mensajeError(e), boton: 'Reintentar', alClic: () => location.reload() }); }
  }
  window.addEventListener('DOMContentLoaded', arrancar);
})();
