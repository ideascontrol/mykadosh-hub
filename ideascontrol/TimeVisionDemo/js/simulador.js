/* =====================================================================
   TimeVision Demo — Calculadora de capacidad y simulación Plan vs Real
   Modelo: CalculaCapacidad.xlsx (hojas «Calculos Capacidad» y «Costos»).
   - Capacidad persona-mes = horas semanales × 4,33
   - Reductores (% de la capacidad) → horas disponibles → productividad esperada
   - Personas necesarias = horas requeridas al mes ÷ horas disponibles por persona
   - Supervisores = ⌈personas ÷ 15⌉ · Supervisor senior = ⌈personas ÷ 50⌉
   - Costo = cantidad × salario × (1 + carga prestacional)
   - % de ausentismo pago: parte de las horas de ausencia que la empresa paga (entra al costo real)
   La simulación genera 6 meses (2 feb – 31 jul 2026) de Plan vs Real por persona y día,
   con los reductores reales moviéndose dentro de los rangos «Para el random».
   Es determinística: los mismos datos de entrada (y la misma variación) dan el mismo resultado.
   ===================================================================== */
window.TV = window.TV || {};
TV.sim = (function () {
  'use strict';
  const SEMANAS_MES = 4.33;
  const DESDE = '2026-02-02', HASTA = '2026-07-31';   // 6 meses, mismas fechas de la simulación original

  // Valores por defecto = CalculaCapacidad.xlsx
  const BASE = {
    horasReq: 5500, horasSem: 42, dias: 5, lunch: 1,
    red: [ // nombre, % plan, mín, máx (rango para la simulación), categoría
      ['Ausentismo', 5, 3.5, 7, 'Disponibilidad'],
      ['Capacitación', 1, 0.5, 3, 'Desarrollo'],
      ['Tardanza', 3, 1.5, 5, 'Disponibilidad'],
      ['Salidas temprano', 3, 1.5, 5, 'Disponibilidad'],
      ['Coaching', 0.75, 0.5, 1.5, 'Desarrollo'],
      ['Break', 6.25, 6.25, 6.25, 'Pausas']
    ],
    breaks: 2, breakMin: 15,
    ratioSup: 15, ratioSenior: 50,
    salOp: 1900000, salSup: 2200000, salSenior: 2500000, carga: 44, ausPago: 100,
    variacion: 1
  };
  const copia = (o) => JSON.parse(JSON.stringify(o));

  /* ---------- Cálculo de capacidad (igual al Excel) ---------- */
  function calcular(p) {
    const cap = p.horasSem * SEMANAS_MES;                       // capacidad persona-mes
    const pct = p.red.map((r) => r[1] / 100);
    const pctTot = pct.reduce((s, x) => s + x, 0);
    const redH = pct.map((x) => x * cap);                        // horas-mes por reductor
    const disp = cap - redH.reduce((s, x) => s + x, 0);          // horas disponibles por persona-mes
    const prod = disp / cap;                                     // productividad esperada
    const personas = p.horasReq / disp;
    const contratar = Math.ceil(personas - 1e-9);
    const sup = Math.ceil(personas / p.ratioSup - 1e-9), senior = Math.ceil(personas / p.ratioSenior - 1e-9);
    const k = 1 + p.carga / 100;
    const costos = [
      ['Operativos', personas, contratar, p.salOp, p.salOp * k, 'Operative'],
      ['Supervisores', sup, sup, p.salSup, p.salSup * k, 'Management'],
      ['Supervisor senior', senior, senior, p.salSenior, p.salSenior * k, 'Management']
    ].map((c) => ({ rol: c[0], cantidad: c[1], contratar: c[2], salario: c[3], cargado: c[4], total: c[1] * c[4], totalContratado: c[2] * c[4], tipo: c[5] }));
    const pago = (p.ausPago == null ? 100 : p.ausPago) / 100, vh = p.salOp / cap;
    const ausH = redH[0] || 0;                                   // horas de ausentismo por persona-mes
    return {
      ausPago: pago, ausH, ausPagoH: ausH * pago, ausPagoMes: personas * ausH * pago * vh * k, ausPagoMesContratado: contratar * ausH * pago * vh * k,
      cap, pct, pctTot, redH, redSem: redH.map((h) => h / SEMANAS_MES), disp, prod, personas, contratar, sup, senior,
      turnoDia: p.horasSem / p.dias, jornada: p.horasSem / p.dias + p.lunch,
      horasCubiertas: contratar * disp, costos,
      costoMes: costos.reduce((s, c) => s + c.total, 0), costoMesContratado: costos.reduce((s, c) => s + c.totalContratado, 0)
    };
  }

  /* ---------- Aleatorio con semilla ---------- */
  function rng(semilla) {
    let a = semilla >>> 0;
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  const NOMBRES = ['Ana', 'Carlos', 'María', 'Juan', 'Laura', 'Andrés', 'Paola', 'Diego', 'Camila', 'Santiago', 'Valentina', 'Felipe', 'Natalia', 'Sebastián', 'Daniela', 'Julián', 'Carolina', 'Mateo', 'Lucía', 'Alejandro', 'Sara', 'David', 'Mónica', 'Ricardo', 'Diana', 'Esteban', 'Juliana', 'Óscar', 'Sofía', 'Hernán', 'Isabel', 'Miguel', 'Tatiana', 'Jorge', 'Gabriela', 'Nicolás', 'Adriana', 'Fernando', 'Liliana', 'Mauricio'];
  const APELLIDOS = ['Gómez', 'Rodríguez', 'Martínez', 'López', 'Hernández', 'García', 'Pérez', 'Ramírez', 'Torres', 'Díaz', 'Moreno', 'Rojas', 'Vargas', 'Castro', 'Ortiz', 'Jiménez', 'Suárez', 'Zuluaga', 'Restrepo', 'Ospina', 'Cárdenas', 'Mejía', 'Arango', 'Salazar', 'Rincón'];
  const AREAS = [['A01', 'Operaciones'], ['A02', 'Servicio al Cliente'], ['A03', 'Logística'], ['A04', 'Administración'], ['A05', 'Comercial']];

  /* ---------- Simulación 6 meses ---------- */
  function simular(p) {
    const c = calcular(p), R = rng(hash(JSON.stringify(Object.assign({}, p, { ausPago: undefined })))), pago = c.ausPago;   // el % pago no cambia la simulación, solo los costos
    const N = c.contratar, nRed = p.red.length, k = 1 + p.carga / 100;
    const hDia = p.horasSem / p.dias, tolerancia = 5;
    const iAus = 0, iCap = 1, iTar = 2, iSal = 3, iCoa = 4, iBrk = 5;
    // Días laborables (L-V, o L-S si son 6 días)
    const dias = [];
    for (let t = new Date(DESDE + 'T12:00:00Z'); t <= new Date(HASTA + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1)) {
      const w = t.getUTCDay(); if (w >= 1 && w <= Math.min(6, p.dias)) dias.push(t.toISOString().slice(0, 10));
    }
    const meses = Array.from(new Set(dias.map((d) => d.slice(0, 7))));
    // Turnos: jornada = horas del día + almuerzo
    const fmt = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
    const jor = Math.round(c.jornada * 60);
    const turnos = [{ id: 'T1', nombre: 'Turno 1', inicio: fmt(360), fin: fmt(360 + jor) }, { id: 'T2', nombre: 'Turno 2', inicio: fmt(1140 - jor), fin: fmt(1140) }];
    // Supervisores (1:15) y senior (1:50)
    const supervisores = [];
    for (let i = 0; i < c.sup; i++) supervisores.push({ id: 'SUP' + String(i + 1).padStart(2, '0'), nombre: 'Supervisor ' + (i + 1), turno: turnos[i % 2].id, salario: p.salSup, prest: p.carga / 100, nivel: 'Supervisor' });
    for (let i = 0; i < c.senior; i++) supervisores.push({ id: 'SEN' + String(i + 1).padStart(2, '0'), nombre: 'Supervisor senior ' + (i + 1), turno: '', salario: p.salSenior, prest: p.carga / 100, nivel: 'Senior' });
    // Empleados: repartidos entre supervisores (máx. 1:15) y áreas
    const vh = p.salOp / (p.horasSem * SEMANAS_MES);
    const usados = new Set(), empleados = [];
    for (let i = 0; i < N; i++) {
      let nom; do { nom = NOMBRES[Math.floor(R() * NOMBRES.length)] + ' ' + APELLIDOS[Math.floor(R() * APELLIDOS.length)]; } while (usados.has(nom) && usados.size < NOMBRES.length * APELLIDOS.length);
      usados.add(nom);
      const sp = supervisores[i % c.sup];
      empleados.push({ id: 'E' + String(i + 1).padStart(3, '0'), nombre: nom, area: AREAS[i % AREAS.length][0], cargo: 'Operativo', sup: sp.id, turno: sp.turno, vh, prest: p.carga / 100,
        // Propensión individual: unas personas faltan o llegan tarde más que otras (promedio 1)
        f: [0, 0, 0, 0, 0, 0].map(() => clamp(Math.exp((R() + R() + R() - 1.5) * 0.9), 0.3, 2.6)) });
    }
    // normalizar propensiones a promedio 1 por reductor
    for (let j = 0; j < nRed; j++) { const m = empleados.reduce((s, e) => s + e.f[j], 0) / N; empleados.forEach((e) => { e.f[j] /= m; }); }
    // Tasa real por mes y área de cada reductor: alrededor del plan, dentro del rango mín–máx
    const tasa = {};
    meses.forEach((m) => AREAS.forEach((a) => {
      tasa[m + a[0]] = p.red.map((r) => { const plan = r[1] / 100, mn = r[2] / 100, mx = r[3] / 100; if (mx <= mn) return plan; const z = (R() + R() + R() + R() - 2) / 1.15; return clamp(plan + z * (mx - mn) / 5, mn, mx); });
    }));
    const pctTot = c.pctTot;
    const filas = [];
    dias.forEach((d, di) => {
      const mes = d.slice(0, 7), lunes = new Date(d + 'T12:00:00Z').getUTCDay() === 1;
      empleados.forEach((e, ei) => {
        const t = tasa[mes + e.area], hPlan = hDia, pPlan = hDia * (1 - pctTot);
        const red = new Array(nRed).fill(0);
        let hReal = 0, pReal = 0, he = 0, aus = 0, tardMin = 0, salMin = 0, minDed = 0;
        // Ausentismo (los lunes un poco más)
        const pAus = clamp(t[iAus] * e.f[iAus] * (lunes ? 1.35 : 0.91), 0, 0.5);
        if (R() < pAus) { aus = 1; red[iAus] = hPlan; }
        else {
          // Tardanza: ~30 % de los días; minutos para que el promedio coincida con la tasa
          // (÷ asistencia: la tasa es sobre las horas plan, pero solo ocurre los días que la persona viene)
          const asis = 1 - t[iAus];
          const pT = 0.45, mediaT = t[iTar] * e.f[iTar] * hPlan * 60 / pT / asis;
          if (R() < pT) tardMin = Math.round(clamp(-Math.log(1 - R()) * mediaT, 1, 240));
          const pS = 0.35, mediaS = t[iSal] * e.f[iSal] * hPlan * 60 / pS / asis;
          if (R() < pS) salMin = Math.round(clamp(-Math.log(1 - R()) * mediaS, 5, 300));
          red[iTar] = tardMin / 60; red[iSal] = salMin / 60; minDed = Math.max(0, tardMin - tolerancia);
          // Capacitación en sesiones de 2 h; coaching en sesiones de 30 min
          if (R() < t[iCap] * e.f[iCap] * hPlan / 2 / asis) red[iCap] = 2;
          if (R() < t[iCoa] * e.f[iCoa] * hPlan / 0.5 / asis) red[iCoa] = 0.5;
          red[iBrk] = clamp(t[iBrk] * hPlan / asis + (R() - 0.5) * 0.08, 0, hPlan);
          // Horas extra: pocos días, en bloques de 30 min, más cuando el área tuvo más ausencias
          if (R() < 0.04 * clamp(t[iAus] / (p.red[iAus][1] / 100 || 0.05), 0.6, 1.8)) he = 0.5 * (1 + Math.floor(R() * 4));
          hReal = Math.max(0, hPlan - red[iTar] - red[iSal]) + he;
          pReal = Math.max(0, hReal - red[iCap] - red[iCoa] - red[iBrk]);
        }
        const r3 = (x) => Math.round(x * 1000) / 1000;
        filas.push([di, ei, r3(hPlan), r3(hReal), r3(pPlan), r3(pReal), he, aus, tardMin, salMin, minDed, Math.round(hPlan * vh * k), Math.round((hReal + (aus ? hPlan * pago : 0)) * vh * k)].concat(red.map(r3)));
      });
    });
    return {
      meta: { titulo: 'TimeVision T&A · Capacidad y Plan vs Real', desde: dias[0], hasta: dias[dias.length - 1], fuente: 'Simulación desde la calculadora de capacidad', generado: new Date().toISOString().slice(0, 10),
        params: { productividadEsperada: c.prod, recargoHE: 0.25, horasPlanDia: hDia, horasSemana: p.horasSem, toleranciaMin: tolerancia, umbralHE: 10, horasReq: p.horasReq, capacidad: c, ausPago: pago } },
      areas: AREAS.map((a) => ({ id: a[0], nombre: a[1] })), turnos, supervisores,
      empleados: empleados.map((e) => { const x = Object.assign({}, e); delete x.f; return x; }),
      reductores: p.red.map((r) => ({ nombre: r[0], pctPlan: r[1] / 100, categoria: r[4], min: r[2] / 100, max: r[3] / 100 })),
      campos: ['dia', 'emp', 'hPlan', 'hReal', 'pPlan', 'pReal', 'he', 'aus', 'tardMin', 'salMin', 'minDed', 'costoPlan', 'costoReal'].concat(p.red.map((r, i) => 'r' + i)),
      dias, filas
    };
  }

  return { BASE: () => copia(BASE), calcular, simular, SEMANAS_MES };
})();
