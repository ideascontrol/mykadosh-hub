/* =====================================================================
   TimeVision Demo — datos: carga, lectura del Excel y cálculos
   Una fila = empleado × día programado (hoja PLAN_VS_REAL) con sus reductores reales.
   ===================================================================== */
window.TV = window.TV || {};
TV.datos = (function () {
  'use strict';
  let D = null;          // datos crudos
  const F = {};          // índices de campos

  function preparar(d) {
    D = d;
    d.campos.forEach((c, i) => { F[c] = i; });
    d.nRed = d.reductores.length;
    d.meses = Array.from(new Set(d.dias.map((x) => x.slice(0, 7))));
    d.mesDe = d.dias.map((x) => d.meses.indexOf(x.slice(0, 7)));
    d.semDe = d.dias.map((x) => lunes(x));
    d.semanas = Array.from(new Set(d.semDe));
    d.empIdx = {}; d.empleados.forEach((e, i) => { d.empIdx[e.id] = i; });
    d.areaNom = {}; d.areas.forEach((a) => { d.areaNom[a.id] = a.nombre; });
    d.turnoNom = {}; d.turnos.forEach((t) => { d.turnoNom[t.id] = t.nombre; });
    d.supNom = {}; d.supervisores.forEach((s) => { d.supNom[s.id] = s.nombre; });
    return d;
  }
  function lunes(iso) {
    const t = new Date(iso + 'T12:00:00Z'), w = (t.getUTCDay() + 6) % 7;
    t.setUTCDate(t.getUTCDate() - w); return t.toISOString().slice(0, 10);
  }

  async function cargar(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error('No se pudo leer el archivo de datos (' + r.status + ')');
    return preparar(await r.json());
  }

  /* ---------- Excel → datos (mismo formato que el archivo publicado) ---------- */
  function desdeExcel(buffer, nombre) {
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
    const hoja = (n, desde) => {
      const ws = wb.Sheets[n]; if (!ws) throw new Error('Falta la hoja ' + n + ' en el Excel');
      return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }).slice(desde || 4).filter((r) => r && r[0] != null);
    };
    const iso = (v) => { const t = v instanceof Date ? v : new Date(v); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    const hm = (v) => { if (v instanceof Date) return String(v.getHours()).padStart(2, '0') + ':' + String(v.getMinutes()).padStart(2, '0'); const m = Math.round(Number(v) * 1440); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
    const P = {}; hoja('PARAMETROS', 3).forEach((r) => { P[r[0]] = r[1]; });
    const areas = hoja('AREAS').map((r) => ({ id: r[0], nombre: r[1] }));
    const turnos = hoja('TURNOS').map((r) => ({ id: r[0], nombre: r[1], inicio: hm(r[2]), fin: hm(r[3]) }));
    const sups = hoja('SUPERVISORES').map((r) => ({ id: r[0], nombre: r[1], turno: r[2], salario: r[3], prest: r[4] }));
    const emps = hoja('EMPLEADOS').map((r) => ({ id: r[0], nombre: r[1], area: r[2], cargo: r[3], sup: r[4], turno: r[5], vh: r[8], prest: r[7] }));
    const cat = hoja('CAT_REDUCTORES').map((r) => ({ nombre: r[0], pctPlan: r[1], categoria: r[2] }));
    const cats = cat.map((c) => c.nombre), eidx = {}; emps.forEach((e, i) => { eidx[e.id] = i; });
    const red = new Map();
    hoja('REDUCTORES').forEach((r) => { const k = iso(r[0]) + '|' + r[1]; let a = red.get(k); if (!a) red.set(k, a = cats.map(() => 0)); a[cats.indexOf(r[2])] += Number(r[4]) || 0; });
    const dias = [], didx = {}, filas = [];
    const n = (v) => Math.round((Number(v) || 0) * 1000) / 1000;
    hoja('PLAN_VS_REAL').forEach((r) => {
      const d = iso(r[0]); if (!(d in didx)) { didx[d] = dias.length; dias.push(d); }
      const rr = red.get(d + '|' + r[1]) || cats.map(() => 0);
      filas.push([didx[d], eidx[r[1]], n(r[5]), n(r[6]), n(r[9]), n(r[10]), n(r[15]), r[16] === true || r[16] === 'TRUE' ? 1 : 0, Math.round(r[17] || 0), Math.round(r[18] || 0), Math.round(r[19] || 0), Math.round(r[20] || 0), Math.round(r[21] || 0)].concat(rr.map(n)));
    });
    return preparar({
      meta: { titulo: 'TimeVision T&A · Plan vs Real', desde: iso(P.Fecha_Inicio), hasta: iso(P.Fecha_Fin), fuente: nombre, generado: new Date().toISOString().slice(0, 10),
        params: { productividadEsperada: P.Productividad_Esperada, recargoHE: P.Recargo_HE, horasPlanDia: P.Horas_Plan_Diarias, horasSemana: P.Horas_Semana, toleranciaMin: P.Tolerancia_Descuento_Min, umbralHE: P.Umbral_HE_Min } },
      areas, turnos, supervisores: sups, empleados: emps, reductores: cat,
      campos: ['dia', 'emp', 'hPlan', 'hReal', 'pPlan', 'pReal', 'he', 'aus', 'tardMin', 'salMin', 'minDed', 'costoPlan', 'costoReal'].concat(cats.map((c, i) => 'r' + i)),
      dias, filas
    });
  }

  /* ---------- Filtro ---------- */
  // f = { mesDesde, mesHasta, area, turno, sup, emp } (índices de mes; '' = todos)
  function filtrar(f) {
    const ok = D.empleados.map((e) => (!f.area || e.area === f.area) && (!f.turno || e.turno === f.turno) && (!f.sup || e.sup === f.sup) && (!f.emp || e.id === f.emp));
    return D.filas.filter((r) => ok[r[F.emp]] && D.mesDe[r[F.dia]] >= f.mesDesde && D.mesDe[r[F.dia]] <= f.mesHasta);
  }

  /* ---------- Agregación ---------- */
  function vacio() { return { hPlan: 0, hReal: 0, pPlan: 0, pReal: 0, he: 0, aus: 0, jornadas: 0, tard: 0, tardMin: 0, sal: 0, salMin: 0, minDed: 0, costoPlan: 0, costoReal: 0, costoHE: 0, costoRed: 0, costoAus: 0, costoAusPago: 0, costoTS: 0, heBase: 0, red: new Array(D.nRed).fill(0), redCosto: new Array(D.nRed).fill(0), redPlan: new Array(D.nRed).fill(0), redCostoPlan: new Array(D.nRed).fill(0), costoRedPlan: 0 }; }
  function sumar(a, r) {
    const e = D.empleados[r[F.emp]], vh = e.vh * (1 + e.prest);
    a.hPlan += r[F.hPlan]; a.hReal += r[F.hReal]; a.pPlan += r[F.pPlan]; a.pReal += r[F.pReal]; a.he += r[F.he];
    a.aus += r[F.aus]; a.jornadas += 1; a.tardMin += r[F.tardMin]; a.salMin += r[F.salMin]; a.minDed += r[F.minDed];
    if (r[F.tardMin] > 0) a.tard += 1; if (r[F.salMin] > 0) a.sal += 1;
    a.costoPlan += r[F.costoPlan]; a.costoReal += r[F.costoReal];
    a.heBase += r[F.he] * vh; a.costoHE += r[F.he] * vh * (1 + (D.meta.params.recargoHE || 0));
    const pago = D.meta.params.ausPago == null ? 1 : D.meta.params.ausPago;
    if (r[F.aus]) { a.costoAus += r[F.costoPlan]; a.costoAusPago += r[F.costoPlan] * pago; }
    a.costoTS += (r[F.tardMin] + r[F.salMin]) / 60 * vh;
    // Costo de un reductor = horas × valor hora; el ausentismo solo cuesta en la parte que se paga
    for (let i = 0; i < D.nRed; i++) {
      const h = r[F['r' + i]], fp = D.reductores[i].nombre === 'Ausentismo' ? pago : 1, hp = r[F.hPlan] * D.reductores[i].pctPlan;
      a.red[i] += h; a.redCosto[i] += h * vh * fp; a.costoRed += h * vh * fp;
      a.redPlan[i] += hp; a.redCostoPlan[i] += hp * vh * fp; a.costoRedPlan += hp * vh * fp;
    }
  }
  function total(filas) { const a = vacio(); filas.forEach((r) => sumar(a, r)); return a; }
  // Agrupa por clave(fila) → { clave: agregado }
  function agrupar(filas, clave) {
    const m = new Map();
    filas.forEach((r) => { const k = clave(r); let a = m.get(k); if (!a) m.set(k, a = vacio()); sumar(a, r); });
    return m;
  }
  const porMes = (filas) => agrupar(filas, (r) => D.mesDe[r[F.dia]]);
  const porSemana = (filas) => agrupar(filas, (r) => D.semDe[r[F.dia]]);
  const porDia = (filas) => agrupar(filas, (r) => r[F.dia]);
  const porArea = (filas) => agrupar(filas, (r) => D.empleados[r[F.emp]].area);
  const porTurno = (filas) => agrupar(filas, (r) => D.empleados[r[F.emp]].turno);
  const porEmpleado = (filas) => agrupar(filas, (r) => r[F.emp]);
  const porAreaMes = (filas) => agrupar(filas, (r) => D.empleados[r[F.emp]].area + '|' + D.mesDe[r[F.dia]]);

  /* Costo de supervisores del periodo, prorrateado por la parte de su equipo que está en el filtro */
  function costoSupervisores(f) {
    const meses = f.mesHasta - f.mesDesde + 1;
    return D.supervisores.reduce((s, sp) => {
      const equipo = sp.nivel === 'Senior' ? D.empleados : D.empleados.filter((e) => e.sup === sp.id);   // el senior responde por todos
      const dentro = equipo.filter((e) => (!f.area || e.area === f.area) && (!f.turno || e.turno === f.turno) && (!f.sup || e.sup === f.sup) && (!f.emp || e.id === f.emp)).length;
      return s + (equipo.length ? sp.salario * (1 + sp.prest) * meses * dentro / equipo.length : 0);
    }, 0);
  }

  return { preparar, cargar, desdeExcel, filtrar, total, porMes, porSemana, porDia, porArea, porTurno, porEmpleado, porAreaMes, costoSupervisores, get D() { return D; }, F };
})();
