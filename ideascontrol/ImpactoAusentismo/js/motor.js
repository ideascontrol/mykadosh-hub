/* =====================================================================
   Calculadora de Impacto del Ausentismo — MOTOR UNIFICADO
   Única fuente de cálculos para las tres modalidades (diagnóstico rápido,
   simulador y análisis completo). Cada modalidad convierte sus datos al
   formato normalizado y llama a calcular().

   Fórmulas = Modelo Excel Auditado, hoja MOTOR (por periodo mensual):
     Población promedio   = Σ Trabajadores_Promedio
     Días disponibles     = Σ Trabajadores × Días_Laborales_Periodo
     Casos / Días / HE    = Σ de ausencias
     Costo salario perdido= Σ(Trabajadores × Salario) ÷ Días disponibles × Días ausencia
     Costo total estimado = salario perdido + costo HE + reemplazos + administración
     Tasa                 = Días ausencia ÷ Días disponibles
     % población afectada = MIN(Población, Σ afectados) ÷ Población   (proxy)
     Costo por caso / día = Costo total ÷ casos / días
   Totales (fila TOTAL): población = promedio mensual; sumas; tasa = Σdías ÷ Σdisponibles;
   % afectada = promedio mensual; costo por caso y por día sobre los totales.
   Escenarios (hoja ESCENARIOS): días × %, costo total × %.

   Cambios documentados frente al Excel (ver README):
   - Costo por caso / por día: el Excel devuelve 0 cuando no hay casos o días (IFERROR);
     la Especificación indica «No calcular si casos = 0»: aquí se devuelve null («No aplica»).
   - % de ausentismo pago (meta.pagoAus, por defecto 100 %): el costo salarial estimado se multiplica por
     la parte de los días de ausencia que paga la empresa. Con 100 % el resultado es igual al Excel.
   - Campo interno «meses» en población (solo diagnóstico rápido, por defecto 1): permite
     un periodo de varios meses sin alterar la fórmula salarial (salario mensual × meses).
   - Los segmentos (área, sede, turno, categoría) usan la misma fórmula del MOTOR
     restringida al segmento (ANALISIS_AREA del Excel omite el costo salarial; ver README).
   ===================================================================== */
(function (root) {
  'use strict';

  const PARAMETROS = {               // hoja PARAMETROS del Excel
    moneda: 'COP',
    jornada: 8,                      // B3
    diasSemana: 5,                   // B4
    salarioDefecto: 3000000,         // B5 · editable si no se ingresa salario segmentado
    escenarios: [0.05, 0.10, 0.15, 0.20]   // B6:B9
  };
  const CATEGORIAS_REF = ['Incapacidad', 'Ausencia injustificada', 'Permiso', 'Calamidad', 'Otros'];
  const DIMS = ['area', 'sede', 'turno', 'categoria'];
  const SIN_DETALLE = 'General';     // valor de dimensión cuando la modalidad no la tiene

  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
  const div = (a, b) => (b ? a / b : 0);                  // IFERROR(a/b, 0)
  const divNull = (a, b) => (b ? a / b : null);          // «No calcular si … = 0»

  /* ---------- Normalización desde la simulación del Excel ---------- */
  // ajustes: { intensidad (multiplica casos, días, afectados, HE y costos de ausencia), salario (factor), pago (% de ausentismo pago, 0 a 1) }
  function desdeSimulacion(S, ajustes) {
    const k = ajustes && ajustes.intensidad != null ? ajustes.intensidad : 1;
    const ks = ajustes && ajustes.salario != null ? ajustes.salario : 1;
    const r2 = (x) => Math.round(x * 100) / 100;
    const pob = S.poblacion.map((r) => ({ periodo: r[0], area: S.areas[r[1]], sede: S.sedes[r[2]], turno: S.turnos[r[3]], trabajadores: r[4], dias: r[5], horas: r[6], salario: Math.round(r[7] * ks), meses: 1 }));
    const aus = S.ausencias.map((r) => ({ periodo: r[0], area: S.areas[r[1]], sede: S.sedes[r[2]], turno: S.turnos[r[3]], categoria: S.categorias[r[4]],
      casos: k === 1 ? r[5] : Math.round(r[5] * k), dias: r2(r[6] * k), afectados: k === 1 ? r[7] : Math.round(r[7] * k),
      heHoras: r2(r[8] * k), heCosto: Math.round(r[9] * k), reemplazos: Math.round(r[10] * k), admHoras: r2(r[11] * k), admCosto: Math.round(r[12] * k) }));
    const pago = ajustes && ajustes.pago != null ? ajustes.pago : 1;   // % de ausentismo pago (0 a 1)
    return { fuente: 'SIMULACION', pob, aus, meta: { ajustes: { intensidad: k, salario: ks, pago }, pagoAus: pago, origenCostos: 'ficticio' } };
  }

  /* ---------- Normalización desde el diagnóstico rápido ---------- */
  // f: { periodo 'YYYY-MM', meses, trabajadores, diasMes, horas, salario, salarioSupuesto, casos, dias, afectados, heHoras, heCosto, reemplazos, admHoras, admCosto }
  function desdeRapido(f) {
    const g = SIN_DETALLE;
    return {
      fuente: 'RAPIDO',
      pob: [{ periodo: f.periodo, area: g, sede: g, turno: g, trabajadores: num(f.trabajadores), dias: num(f.diasMes) * (f.meses || 1), horas: num(f.horas) || PARAMETROS.jornada, salario: num(f.salario), meses: f.meses || 1 }],
      aus: [{ periodo: f.periodo, area: g, sede: g, turno: g, categoria: 'Total', casos: num(f.casos), dias: num(f.dias), afectados: num(f.afectados),
        heHoras: num(f.heHoras), heCosto: num(f.heCosto), reemplazos: num(f.reemplazos), admHoras: num(f.admHoras), admCosto: num(f.admCosto) }],
      meta: { meses: f.meses || 1, pagoAus: f.pago == null || f.pago === '' || isNaN(f.pago) ? 1 : Math.min(100, Math.max(0, f.pago)) / 100, salarioSupuesto: !!f.salarioSupuesto, origenCostos: 'reportado', afectadosInformado: f.afectados != null && f.afectados !== '' }
    };
  }

  /* ---------- Filtro ---------- */
  // f = { desde, hasta ('YYYY-MM'), area, sede, turno, categoria } ('' = todos)
  function filtrar(datos, f) {
    f = f || {};
    const enRango = (p) => (!f.desde || p >= f.desde) && (!f.hasta || p <= f.hasta);
    const okDim = (r) => (!f.area || r.area === f.area) && (!f.sede || r.sede === f.sede) && (!f.turno || r.turno === f.turno);
    return {
      pob: datos.pob.filter((r) => enRango(r.periodo) && okDim(r)),
      aus: datos.aus.filter((r) => enRango(r.periodo) && okDim(r) && (!f.categoria || r.categoria === f.categoria))
    };
  }

  /* ---------- Núcleo: hoja MOTOR ---------- */
  function vacio(periodo) {
    return { periodo, poblacion: 0, disponibles: 0, masa: 0, casos: 0, dias: 0, afectados: 0, heHoras: 0, heCosto: 0, reemplazos: 0, admHoras: 0, admCosto: 0, salarial: 0, total: 0 };
  }
  // pago = % de ausentismo pago (0 a 1). 1 = 100 % = fórmula original del Excel.
  function cerrar(m, pago) {
    m.salarial = div(m.masa, m.disponibles) * m.dias * (pago == null ? 1 : pago);   // MOTOR!G × % pagado
    m.total = m.salarial + m.heCosto + m.reemplazos + m.admCosto;            // MOTOR!K
    m.tasa = div(m.dias, m.disponibles);                                     // MOTOR!L
    m.pctAfectados = div(Math.min(m.poblacion, m.afectados), m.poblacion);   // MOTOR!M (proxy)
    m.costoCaso = divNull(m.total, m.casos);                                 // MOTOR!N
    m.costoDia = divNull(m.total, m.dias);                                   // MOTOR!O
    return m;
  }
  function indicadores(pob, aus, pago) {
    const mp = new Map();
    const de = (p) => { let m = mp.get(p); if (!m) mp.set(p, m = vacio(p)); return m; };
    pob.forEach((r) => { const m = de(r.periodo); m.poblacion += r.trabajadores; m.disponibles += r.trabajadores * r.dias; m.masa += r.trabajadores * r.salario * (r.meses || 1); });
    aus.forEach((r) => { const m = de(r.periodo); m.casos += r.casos; m.dias += r.dias; m.afectados += r.afectados; m.heHoras += r.heHoras; m.heCosto += r.heCosto; m.reemplazos += r.reemplazos; m.admHoras += r.admHoras; m.admCosto += r.admCosto; });
    const meses = Array.from(mp.values()).sort((a, b) => (a.periodo < b.periodo ? -1 : 1)).map((m) => cerrar(m, pago));
    // Fila TOTAL / PROMEDIO
    const t = vacio('TOTAL');
    meses.forEach((m) => { ['disponibles', 'casos', 'dias', 'afectados', 'heHoras', 'heCosto', 'reemplazos', 'admHoras', 'admCosto', 'salarial', 'total'].forEach((k) => { t[k] += m[k]; }); });
    const conPob = meses.filter((m) => m.poblacion > 0);
    t.poblacion = conPob.length ? conPob.reduce((s, m) => s + m.poblacion, 0) / conPob.length : 0;   // AVERAGE(B2:B13)
    t.tasa = div(t.dias, t.disponibles);                                                              // E14/C14
    t.pctAfectados = conPob.length ? conPob.reduce((s, m) => s + m.pctAfectados, 0) / conPob.length : 0;   // AVERAGE(M2:M13)
    t.costoCaso = divNull(t.total, t.casos);
    t.costoDia = divNull(t.total, t.dias);
    t.periodos = meses.length;
    return { meses, total: t };
  }

  /* ---------- Segmentos ---------- */
  function valores(datos, dim) {
    const src = dim === 'categoria' ? datos.aus : datos.pob.concat(datos.aus);
    return Array.from(new Set(src.map((r) => r[dim]))).filter((v) => v != null && v !== '').sort((a, b) => String(a).localeCompare(String(b), 'es'));
  }
  // Una dimensión es analizable si tiene más de un valor real (no «General»/«Total»)
  function dimDisponible(datos, dim) {
    const v = valores(datos, dim).filter((x) => x !== SIN_DETALLE && x !== 'Total');
    return v.length > 1;
  }
  function porDimension(sub, dim, pago) {
    const vals = valores(sub, dim);
    return vals.map((v) => {
      const pob = dim === 'categoria' ? sub.pob : sub.pob.filter((r) => r[dim] === v);
      const aus = sub.aus.filter((r) => r[dim] === v);
      return { valor: v, ...indicadores(pob, aus, pago).total };
    }).sort((a, b) => b.dias - a.dias);
  }
  // Pareto: concentración de días de ausencia por área · categoría
  function pareto(sub) {
    const m = new Map();
    sub.aus.forEach((r) => { const k = r.area + ' · ' + r.categoria; m.set(k, (m.get(k) || 0) + r.dias); });
    const tot = Array.from(m.values()).reduce((s, x) => s + x, 0);
    let acc = 0;
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).filter((x) => x[1] > 0).map(([k, d]) => { acc += d; return { clave: k, dias: d, pct: div(d, tot), acumulado: div(acc, tot) }; });
  }
  // Mapa de calor: tasa por área × periodo
  function calor(sub, pago) {
    const areas = valores(sub, 'area'), periodos = Array.from(new Set(sub.pob.map((r) => r.periodo))).sort();
    const celdas = [];
    areas.forEach((a, i) => {
      const ind = indicadores(sub.pob.filter((r) => r.area === a), sub.aus.filter((r) => r.area === a), pago).meses;
      periodos.forEach((p, j) => { const m = ind.find((x) => x.periodo === p); celdas.push([j, i, m ? m.tasa : 0, m ? m.dias : 0]); });
    });
    return { areas, periodos, celdas };
  }

  /* ---------- Escenarios (hoja ESCENARIOS) ---------- */
  function escenarios(total, pcts) {
    return (pcts || PARAMETROS.escenarios).map((p) => ({
      pct: p,
      diasRecuperados: total.dias * p,                 // MOTOR!E14 × B
      costoEvitado: total.total * p,                   // MOTOR!K14 × B
      diasResultantes: total.dias * (1 - p),
      costoResultante: total.total * (1 - p),
      tasaResultante: div(total.dias * (1 - p), total.disponibles)
    }));
  }

  /* ---------- Cálculo completo ---------- */
  function calcular(datos, f, pcts) {
    const sub = filtrar(datos, f);
    const pago = datos.meta && datos.meta.pagoAus != null ? datos.meta.pagoAus : 1;
    const ind = indicadores(sub.pob, sub.aus, pago);
    const disp = {};
    DIMS.forEach((d) => { disp[d] = dimDisponible(datos, d); });
    disp.tendencia = ind.meses.length > 1 && datos.fuente !== 'RAPIDO';
    const out = {
      fuente: datos.fuente, filtro: f || {}, meta: datos.meta || {},
      total: ind.total, meses: ind.meses, disponible: disp,
      porArea: disp.area ? porDimension(sub, 'area', pago) : [],
      porSede: disp.sede ? porDimension(sub, 'sede', pago) : [],
      porTurno: disp.turno ? porDimension(sub, 'turno', pago) : [],
      porCategoria: disp.categoria ? porDimension(sub, 'categoria', pago) : [],
      pareto: disp.area && disp.categoria ? pareto(sub) : [],
      calor: disp.area && disp.tendencia ? calor(sub, pago) : null,
      escenarios: escenarios(ind.total, pcts)
    };
    out.hallazgos = hallazgos(out);
    out.recomendaciones = recomendaciones(out);
    return out;
  }

  /* ---------- Hallazgos: solo hechos que soportan los datos ---------- */
  // Presentación: cantidades sin decimales y porcentajes con 2 decimales (el segundo argumento se ignora a propósito)
  const pc = (x) => (x * 100).toLocaleString('es-CO', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) + ' %';
  const n0 = (x) => (x || 0).toLocaleString('es-CO', { maximumFractionDigits: 0, minimumFractionDigits: 0 });
  const mon = (x) => '$' + Math.round(x || 0).toLocaleString('es-CO');
  function hallazgos(r) {
    const t = r.total, h = [];
    if (!t.disponibles) return [{ tipo: 'limite', texto: 'No hay población ni días disponibles en la selección: no se pueden calcular indicadores.' }];
    if (!t.dias && !t.casos) { h.push({ tipo: 'dato', texto: 'No se registran ausencias en la selección: tasa 0 % e impacto económico $0.' }); return h; }
    h.push({ tipo: 'dato', texto: 'Se perdieron ' + n0(t.dias, 2) + ' días laborales en ' + n0(t.casos) + ' casos: tasa de ausentismo de ' + pc(t.tasa) + ' sobre ' + n0(t.disponibles) + ' días disponibles.' });
    h.push({ tipo: 'dato', texto: 'El impacto económico estimado es ' + mon(t.total) + '; el ' + pc(div(t.salarial, t.total), 1) + ' corresponde al costo salarial estimado de los días perdidos.' });
    const top = (lista, nombre) => {
      if (lista.length < 2) return;
      const tot = lista.reduce((s, x) => s + x.dias, 0), a = lista.slice().sort((x, y) => y.tasa - x.tasa)[0], b = lista[0];
      h.push({ tipo: 'patron', dim: nombre, texto: 'Por ' + nombre + ': la mayor tasa está en ' + a.valor + ' (' + pc(a.tasa) + ' frente a ' + pc(t.tasa) + ' del total); ' + b.valor + ' concentra el ' + pc(div(b.dias, tot), 1) + ' de los días perdidos.' });
    };
    top(r.porArea, 'área'); top(r.porSede, 'sede'); top(r.porTurno, 'turno');
    if (r.porCategoria.length > 1) {
      const tot = r.porCategoria.reduce((s, x) => s + x.dias, 0), c = r.porCategoria[0];
      h.push({ tipo: 'patron', dim: 'categoría', texto: 'La categoría «' + c.valor + '» suma ' + n0(c.dias, 2) + ' días, el ' + pc(div(c.dias, tot), 1) + ' del total de días de ausencia.' });
    }
    if (r.disponible.tendencia) {
      const m = r.meses.filter((x) => x.disponibles).slice().sort((a, b) => b.tasa - a.tasa);
      if (m.length > 1) h.push({ tipo: 'patron', dim: 'periodo', texto: 'El periodo con mayor tasa fue ' + etiquetaPeriodo(m[0].periodo) + ' (' + pc(m[0].tasa) + '); el menor, ' + etiquetaPeriodo(m[m.length - 1].periodo) + ' (' + pc(m[m.length - 1].tasa) + ').' });
    }
    if (r.pareto.length > 2) {
      const k = r.pareto.findIndex((x) => x.acumulado >= 0.8) + 1;
      h.push({ tipo: 'patron', dim: 'pareto', texto: k + ' de ' + r.pareto.length + ' combinaciones área · categoría concentran el 80,00 % de los días perdidos.' });
    }
    const cob = t.heCosto + t.reemplazos;
    if (cob > 0) h.push({ tipo: 'dato', texto: 'La cobertura (horas extra y reemplazos) suma ' + mon(cob) + ', el ' + pc(div(cob, t.total), 1) + ' del impacto' + (t.heHoras > 0 ? '; se informaron ' + n0(t.heHoras, 1) + ' horas extra de cobertura' : '') + '.' });
    else h.push({ tipo: 'limite', texto: 'No se informaron costos de horas extra ni de reemplazos: el impacto puede estar subestimado.' });
    if (r.fuente === 'RAPIDO' && r.meta.salarioSupuesto) h.push({ tipo: 'limite', texto: 'El costo salarial usa el salario de referencia del modelo (' + mon(PARAMETROS.salarioDefecto) + ' mensuales) porque no se informó salario promedio.' });
    return h;
  }

  /* ---------- Recomendaciones: base PLAN_ACCION del Excel + señal de los datos ---------- */
  // tipo 'auto' = generada con reglas explicables sobre los indicadores; 'profesional' = requiere validación con un consultor.
  function recomendaciones(r) {
    const t = r.total, rec = [];
    const pa = (prioridad, frente, senal, accion, responsable, horizonte, kpi, tipo) => rec.push({ prioridad, frente, senal, accion, responsable, horizonte, kpi, tipo });
    pa(1, 'Datos', 'Definiciones y fuentes: ' + (r.fuente === 'CLIENTE' ? 'datos cargados por la empresa' : r.fuente === 'RAPIDO' ? 'datos resumidos del diagnóstico rápido' : 'datos ficticios de simulación') + '.',
      'Acordar definiciones, fuentes, frecuencia y responsable del dato', 'RRHH / Operaciones', '0–15 días', '% registros validados', 'auto');
    if (!t.dias) return rec;
    const seg = [];
    [['área', r.porArea], ['turno', r.porTurno], ['sede', r.porSede]].forEach(([n, l]) => { if (l.length > 1) { const a = l.slice().sort((x, y) => y.tasa - x.tasa)[0]; if (a.tasa > t.tasa) seg.push(n + ' ' + a.valor + ' (' + pc(a.tasa) + ')'); } });
    if (seg.length) pa(2, 'Patrones', 'Tasa por encima del total (' + pc(t.tasa) + '): ' + seg.join(' · ') + '.',
      'Revisar causas, condiciones operativas y horarios con mayor incidencia', 'RRHH + líderes', '15–30 días', 'Días por área/turno', 'auto');
    else pa(2, 'Patrones', r.fuente === 'RAPIDO' ? 'El diagnóstico rápido no tiene detalle por área, sede o turno.' : 'Sin segmentos por encima de la tasa total en la selección.',
      'Identificar áreas, turnos y meses concentradores con información detallada', 'RRHH + líderes', '15–30 días', 'Días por área/turno', r.fuente === 'RAPIDO' ? 'profesional' : 'auto');
    if (r.porCategoria.length > 1) {
      const tot = r.porCategoria.reduce((s, x) => s + x.dias, 0), c = r.porCategoria[0];
      pa(3, 'Gestión', '«' + c.valor + '» concentra el ' + pc(div(c.dias, tot), 1) + ' de los días perdidos.',
        'Separar con RR. HH. las categorías gestionables de las no gestionables (sin inferir causas médicas) y crear acciones preventivas, protocolos de seguimiento y coordinación', 'RRHH', '30–60 días', 'Tasa mensual', 'profesional');
    } else pa(3, 'Gestión', 'Sin detalle por categoría de ausencia.', 'Registrar la categoría de cada ausencia para separar causas gestionables y no gestionables', 'RRHH', '30–60 días', 'Tasa mensual', 'profesional');
    const cob = t.heCosto + t.reemplazos;
    pa(4, 'Operación', cob > 0 ? 'Cobertura: ' + n0(t.heHoras, 1) + ' h extra y ' + mon(cob) + ' en horas extra y reemplazos (' + pc(div(cob, t.total), 1) + ' del impacto).' : 'No se informó costo de cobertura.',
      'Revisar programación, suplencias, redistribución y costo de cobertura', 'Operaciones / WFM', '30–60 días', 'Horas extra de cobertura', 'auto');
    pa(5, 'Seguimiento', 'Línea base: tasa ' + pc(t.tasa) + ' · impacto ' + mon(t.total) + '.', 'Recalcular indicadores y comparar línea base vs periodo posterior', 'Comité', 'Mensual', 'Variación de tasa / costo', 'auto');
    return rec;
  }

  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function etiquetaPeriodo(p) { const m = /^(\d{4})-(\d{2})$/.exec(p || ''); return m ? MESES[+m[2] - 1] + ' ' + m[1] : String(p); }

  const api = { PARAMETROS, CATEGORIAS_REF, DIMS, SIN_DETALLE, desdeSimulacion, desdeRapido, filtrar, indicadores, porDimension, calcular, escenarios, valores, dimDisponible, etiquetaPeriodo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.AUS = root.AUS || {}; root.AUS.motor = api; }
})(this);
