/* =====================================================================
   APP-123 · Bonos por indicadores — cálculo (las mismas fórmulas del Excel v7)
   Hojas «Bono técnicos», «Bono Coordinador IMP», «Bono Contabilidad» y
   «Resumen bonos». Sin acceso a datos: recibe parámetros y capturas.
   ===================================================================== */
(function (raiz) {
  'use strict';
  const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v);
  const n0 = (v) => num(v) || 0;

  // ---------- Fechas ----------
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  const fecha = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; };
  // =YEAR(A)&"-T"&ROUNDUP(MONTH(A)/3,0)
  function trimestreDe(s) { const d = fecha(s); return d ? d.getUTCFullYear() + '-T' + Math.ceil((d.getUTCMonth() + 1) / 3) : ''; }
  function mesesDe(t) { const m = String(t || '').match(/^(\d{4})-T([1-4])$/); if (!m) return []; const a = +m[1], q = +m[2]; return [0, 1, 2].map((k) => a + '-' + pad((q - 1) * 3 + k + 1) + '-01'); }
  // =WORKDAY(EOMONTH(mes,0), n, Festivos)
  function diaHabil(mes, n, festivos) {
    const d = fecha(mes); if (!d || !(n > 0)) return '';
    const f = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    let k = 0;
    while (k < n) { f.setUTCDate(f.getUTCDate() + 1); const w = f.getUTCDay(); if (w !== 0 && w !== 6 && !(festivos && festivos.has(iso(f)))) k++; }
    return iso(f);
  }

  // ---------- Definición de un KPI (columna «Estado de la definición») ----------
  function definicion(k) {
    const esN = (v) => num(v) !== null;
    if (!esN(k.peso)) return '⚠ Falta peso';
    if (!esN(k.r1) || !esN(k.r1p)) return 'TBD – definir Rango 1';
    if (k.r2 === null || k.r2 === undefined || k.r2 === '') return 'Definida (Rango 1 y Rango 3)';
    if (!esN(k.r2) || !esN(k.r2p)) return 'TBD – definir Rango 2';
    if (k.sentido === 'Menor es mejor' ? num(k.r2) < num(k.r1) : num(k.r2) > num(k.r1)) return '⚠ Rango 2 debe ser menos exigente que el Rango 1';
    if (num(k.r2p) >= num(k.r1p)) return '⚠ % del Rango 2 debe ser menor al del Rango 1';
    if (esN(k.r3p) && num(k.r3p) >= num(k.r2p)) return '⚠ % del Rango 3 debe ser menor al del Rango 2';
    return 'Definida (3 rangos)';
  }
  const completa = (k) => definicion(k).slice(0, 8) === 'Definida';
  // Peso de cálculo: el ajustado por el Director si lo hay, si no el peso base
  const pesoCalculo = (k) => num(k.ajuste) !== null ? num(k.ajuste) : n0(k.peso);
  // % del peso según el rango en que cae el resultado
  function rango(k, v) {
    const r2 = num(k.r2);
    if (k.sentido === 'Menor es mejor') return v <= num(k.r1) ? 1 : (r2 !== null && v <= r2 ? 2 : 3);
    return v >= num(k.r1) ? 1 : (r2 !== null && v >= r2 ? 2 : 3);
  }
  const pctRango = (k, r) => r === 1 ? n0(k.r1p) : r === 2 ? n0(k.r2p) : n0(k.r3p);
  function sumaPesos(kpis) { return kpis.reduce((s, k) => s + n0(k.peso), 0); }

  // ---------- Condiciones de entrada (Parámetros B7:B10) ----------
  function condiciones(P) {
    const meta = num(P.ebitda_meta), real = num(P.ebitda_real), liq = P.liquidez || '';
    if (meta === null || real === null || !liq) return 'Pendiente';
    return real >= meta && liq === 'Sí' ? 'Cumplen' : 'No cumplen';
  }
  const baseTrimestral = (b) => n0(b.base_mensual) * 3;

  // Estado y bono (mismo orden de verificación del Excel)
  function estado(o) {
    if (o.b.activo !== 'Sí') return 'Bono desactivado';
    if (o.activoPersona !== 'Sí') return 'Excluido';
    if (o.puntaje === '') return 'Sin datos';
    if (o.puntaje === 'TBD') return 'Metas por definir';
    if (o.llave) return 'No aplica (llave CSAT)';
    if (o.sinDatos > 0 && o.b.aprobacion !== 'Sí') return 'Pendiente aprobación Director (KPI sin datos)';
    if (o.puntaje < n0(o.b.minimo)) return 'No aplica (puntaje)';
    if (o.cond === 'No cumplen') return 'No aplica (condiciones de entrada)';
    if (o.cond === 'Pendiente') return 'Pendiente condiciones de entrada';
    return 'Aplica';
  }
  function bonos(b, puntaje, est) {
    const base = baseTrimestral(b);
    if (typeof puntaje !== 'number') return { potencial: 0, pagar: 0 };
    const potencial = (est === 'Aplica' || est.slice(0, 9) === 'Pendiente') && puntaje >= n0(b.minimo) ? base * puntaje : 0;
    return { potencial, pagar: est === 'Aplica' ? base * puntaje : 0 };
  }

  // Puntos de una tabla de KPIs con base/cumplidos ya sumados (Bono Coordinador IMP y Bono Contabilidad)
  function tablaKpis(b, filas, persona, cond) {
    const sinDatos = filas.filter((f) => f.resultado === null).length;
    filas.forEach((f, i) => {
      const k = b.kpis[i];
      f.kpi = k; f.def = definicion(k);
      f.peso_aplicable = f.resultado === null ? 0 : (sinDatos > 0 ? pesoCalculo(k) : n0(k.peso));
      if (f.resultado === null) { f.puntos = 'N/A'; f.rango = null; return; }
      if (!completa(k)) { f.puntos = 'TBD'; f.rango = null; return; }
      f.rango = rango(k, f.resultado); f.puntos = f.peso_aplicable * pctRango(k, f.rango);
    });
    const J = filas.reduce((s, f) => s + f.peso_aplicable, 0);
    filas.forEach((f) => { f.peso_efectivo = f.resultado === null ? null : (J ? f.peso_aplicable / J : null); });
    const K = filas.reduce((s, f) => s + (typeof f.puntos === 'number' ? f.puntos : 0), 0);
    const puntaje = filas.some((f) => f.puntos === 'TBD') ? 'TBD' : (J === 0 ? '' : K / J);
    const est = estado({ b, activoPersona: persona.activo, puntaje, llave: false, sinDatos, cond });
    return Object.assign({ persona: persona.nombre, filas, sinDatos, sinDatosTexto: filas.filter((f) => f.resultado === null).map((f) => f.kpi.nombre).join(' · '),
      pesoAplicable: J, puntos: K, puntaje, estado: est, base: baseTrimestral(b) }, bonos(b, puntaje, est));
  }
  const ratio = (base, cumplidos) => base === 0 ? null : cumplidos / base;

  // =====================================================================
  // Bono técnicos (una fila por técnico del Equipo)
  // =====================================================================
  function tecnicos(P, capturas, t) {
    const b = P.tec, cond = condiciones(P), K = b.kpis;
    return (P.equipo.tecnicos || []).filter((x) => x.nombre).map((p) => {
      const mias = capturas.filter((c) => c.bono === 'tec' && c.trimestre === t && c.persona === p.nombre);
      const s = (campo) => mias.reduce((a, c) => a + n0(c.valores[campo]), 0);
      const d = { cerrados: s('cerrados'), en_sla: s('en_sla'), encuestas: s('encuestas'), suma_csat: s('suma_csat'), bien: s('bien'), inmediato: s('inmediato') };
      const res = [d.encuestas === 0 ? null : d.suma_csat / d.encuestas, ratio(d.cerrados, d.en_sla), ratio(d.cerrados, d.bien)];
      const sinDatos = res.filter((v) => v === null).length;
      const sinDatosTexto = [res[0] === null ? 'CSAT' : '', res[1] === null ? 'SLA' : '', res[2] === null ? 'Mesa de Ayuda' : ''].filter(Boolean).join(' ');
      const filas = res.map((v, i) => {
        const k = K[i], f = { kpi: k, resultado: v, def: definicion(k) };
        f.peso_aplicable = v === null ? 0 : (sinDatos > 0 ? pesoCalculo(k) : n0(k.peso));
        if (v === null) { f.puntos = 'N/A'; return f; }
        if (i === 2 && b.tolerancia === 'Sí' && d.inmediato > 0) { f.puntos = 0; f.tolerancia = true; return f; }   // tolerancia cero
        if (!completa(k)) { f.puntos = 'TBD'; return f; }
        f.rango = rango(k, v); f.puntos = f.peso_aplicable * pctRango(k, f.rango); return f;
      });
      const R = filas.reduce((a, f) => a + f.peso_aplicable, 0);
      const puntaje = (R === 0 || sinDatos === 3) ? '' : (filas.some((f) => f.puntos === 'TBD') ? 'TBD' : filas.reduce((a, f) => a + (typeof f.puntos === 'number' ? f.puntos : 0), 0) / R);
      const llave = b.llave === 'Sí' && res[0] !== null && res[0] < n0(b.piso);
      const est = estado({ b, activoPersona: p.activo, puntaje, llave, sinDatos, cond });
      return Object.assign({ persona: p.nombre, datos: d, meses: mias.length, filas, sinDatos, sinDatosTexto, pesoAplicable: R, puntaje, estado: est, base: baseTrimestral(b) }, bonos(b, puntaje, est));
    });
  }

  // =====================================================================
  // Bono Coordinador Implementaciones
  // =====================================================================
  function proyectoATiempo(p) { return p.fecha_comprometida && p.fecha_entrega ? ((p.fecha_entrega <= p.fecha_comprometida || p.retraso_cliente === 'Sí') ? 1 : 0) : null; }
  function coordinador(P, capturas, proyectos, t) {
    const mias = capturas.filter((c) => c.bono === 'coo' && c.trimestre === t);
    const s = (campo) => mias.reduce((a, c) => a + n0(c.valores[campo]), 0);
    const delT = proyectos.filter((p) => trimestreDe(p.fecha_entrega) === t);
    const conCsat = delT.filter((p) => n0(p.csat) > 0);
    const pares = [[conCsat.length, conCsat.reduce((a, p) => a + n0(p.csat), 0)], [s('iniciados'), s('fichas')], [s('act_prog'), s('act_ok')], [s('bloqueos'), s('bloq_ok')], [s('ceremonias'), s('cer_ok')]];
    const filas = pares.map(([base, cum]) => ({ base, cumplidos: cum, resultado: ratio(base, cum) }));
    const r = tablaKpis(P.coo, filas, P.equipo.coordinador, condiciones(P));
    const aTiempo = delT.map(proyectoATiempo).filter((v) => v !== null);
    r.retro = { entregados: delT.length, cumplimiento: delT.length ? aTiempo.reduce((a, v) => a + v, 0) / delT.length : null,
      csat45: conCsat.length ? conCsat.filter((p) => n0(p.csat) >= 4).length / conCsat.length : null,
      csatProm: conCsat.length ? conCsat.reduce((a, p) => a + n0(p.csat), 0) / conCsat.length : null };
    r.meses = mias.length; r.proyectos = delT;
    return r;
  }

  // =====================================================================
  // Bono Contabilidad y Administración
  // =====================================================================
  // Columnas calculadas de una fila de «Captura Contabilidad»
  function filaContable(c, b, festivos) {
    const v = c.valores, lc = diaHabil(c.mes, n0(b.dia_cierre), festivos), li = diaHabil(c.mes, n0(b.dia_informes), festivos);
    const a = (f) => (f && f <= li ? 1 : 0);
    return { limite_cierre: lc, cierre_ok: v.fecha_cierre ? (v.fecha_cierre <= lc ? 1 : 0) : null, limite_informes: li,
      informes_ok: a(v.entrega_pyg) + a(v.entrega_conciliacion) + a(v.entrega_flujo) };
  }
  function contabilidad(P, capturas, t, festivos) {
    const b = P.con, mias = capturas.filter((c) => c.bono === 'con' && c.trimestre === t);
    const calc = mias.map((c) => filaContable(c, b, festivos));
    const s = (campo) => mias.reduce((a, c) => a + n0(c.valores[campo]), 0);
    const pares = [[mias.length, calc.reduce((a, x) => a + n0(x.cierre_ok), 0)], [3 * mias.length, calc.reduce((a, x) => a + x.informes_ok, 0)],
      [s('obligaciones'), s('obl_ok')], [s('revisados'), s('revisados') - s('con_error')]];
    const filas = pares.map(([base, cum]) => ({ base, cumplidos: cum, resultado: ratio(base, cum) }));
    const r = tablaKpis(b, filas, P.equipo.contabilidad, condiciones(P));
    r.meses = mias.length;
    return r;
  }

  // Resumen de bonos del trimestre
  function resumen(P, capturas, proyectos, t, festivos) {
    const tec = tecnicos(P, capturas, t), coo = coordinador(P, capturas, proyectos, t), con = contabilidad(P, capturas, t, festivos);
    const filas = tec.map((x) => Object.assign({ bono: 'tec' }, x)).concat([Object.assign({ bono: 'coo' }, coo), Object.assign({ bono: 'con' }, con)]);
    return { condiciones: condiciones(P), tec, coo, con, filas,
      total: { potencial: filas.reduce((a, f) => a + f.potencial, 0), pagar: filas.reduce((a, f) => a + f.pagar, 0), limite: filas.reduce((a, f) => a + f.base, 0) } };
  }

  raiz.BON = Object.assign(raiz.BON || {}, { calc: { num, trimestreDe, mesesDe, diaHabil, definicion, completa, pesoCalculo, rango, sumaPesos, condiciones, baseTrimestral,
    tecnicos, coordinador, contabilidad, filaContable, proyectoATiempo, resumen } });
})(typeof window !== 'undefined' ? window : globalThis);
