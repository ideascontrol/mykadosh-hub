/* =====================================================================
   Business Case Express · Inversión en Control Biométrico — MOTOR ÚNICO
   La simulación y los datos de la empresa se normalizan al mismo formato y
   pasan por calcular(). Ninguna fórmula se repite en la interfaz.

   Fórmulas (Prompt Maestro §10):
     10.1 Costo mensual de gestión   = horas mensuales de gestión × costo promedio por hora
          (las horas son el total de todas las personas: no se multiplican por personas)
          Costo actual total estimado = costo de gestión + herramientas actuales + costos adicionales
     10.2 Inversión inicial          = dispositivos × costo unitario + instalación + configuración + implementación + otros
     10.3 Costo recurrente mensual   = software + mantenimiento + otros recurrentes
     10.4 Capacidad recuperada       = costo de gestión × % de tiempo recuperable (escenario)
          → «VALOR POTENCIAL DE CAPACIDAD ADMINISTRATIVA RECUPERADA»: no es ahorro de caja
     10.5 Ahorro de caja potencial   = capacidad recuperada × % de conversión a ahorro (variable explícita)
                                       + herramienta actual reemplazada (solo si el usuario lo indica)
     10.6 Beneficio neto mensual     = ahorro de caja potencial − costo recurrente
     10.7 Período de recuperación    = inversión ÷ beneficio neto  (solo si beneficio neto > 0)
     10.8/9 ROI 12 / 24 meses        = (beneficio neto × meses − inversión) ÷ inversión × 100  (solo si inversión > 0)
     10.10 Beneficio acumulado       = beneficio neto × meses − inversión
   Vista complementaria (no es caja): las mismas fórmulas tomando como beneficio el valor de la
   capacidad recuperada completa, para quien quiera valorar el tiempo liberado.
   ===================================================================== */
(function (root) {
  'use strict';

  const SISTEMAS = ['Manual', 'Excel', 'Reloj o dispositivo', 'Software', 'Sistema mixto', 'Otro'];
  const ESCENARIOS = [['conservador', 'Conservador', 'Mejora limitada'], ['esperado', 'Esperado', 'Hipótesis intermedia'], ['potencial', 'Mayor potencial', 'Mayor captura de las oportunidades']];
  // SUPUESTOS DE SIMULACIÓN: porcentajes editables, no son benchmarks de mercado
  const SUPUESTOS = { conservador: 0.20, esperado: 0.40, potencial: 0.60, conversion: 0, reemplaza: false, escenario: 'esperado' };

  /* Empresa FICTICIA de la simulación (no corresponde a una empresa real ni son precios de Ideas Control) */
  const SIMULACION = {
    empresa: { trabajadores: 250, sedes: 3, sistema: 'Excel', personas: 3, horas: 120 },
    costos: { costoHora: 22000, herramienta: 180000, adicionales: 150000 },
    inversion: { dispositivos: 3, costoUnitario: 1800000, instalacion: 600000, configuracion: 500000, implementacion: 900000, otros: 0 },
    recurrentes: { software: 300000, mantenimiento: 0, otros: 0 },
    supuestos: { conservador: 0.30, esperado: 0.50, potencial: 0.70, conversion: 0.60, reemplaza: true, escenario: 'esperado' }
  };
  const ILUSTRATIVOS = { inversion: Object.assign({}, SIMULACION.inversion), recurrentes: Object.assign({}, SIMULACION.recurrentes) };

  const n = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : 0);
  const clon = (o) => JSON.parse(JSON.stringify(o));

  /* ---------- Normalización ---------- */
  function normalizar(d, fuente) {
    d = d || {};
    const e = d.empresa || {}, c = d.costos || {}, i = d.inversion || {}, r = d.recurrentes || {}, s = Object.assign({}, SUPUESTOS, d.supuestos || {});
    return {
      fuente: fuente || 'EMPRESA',
      empresa: { trabajadores: n(e.trabajadores), sedes: n(e.sedes) || 1, sistema: SISTEMAS.indexOf(e.sistema) >= 0 ? e.sistema : 'Otro', personas: n(e.personas), horas: n(e.horas) },
      costos: { costoHora: n(c.costoHora), herramienta: n(c.herramienta), adicionales: n(c.adicionales) },
      inversion: { dispositivos: n(i.dispositivos), costoUnitario: n(i.costoUnitario), instalacion: n(i.instalacion), configuracion: n(i.configuracion), implementacion: n(i.implementacion), otros: n(i.otros) },
      recurrentes: { software: n(r.software), mantenimiento: n(r.mantenimiento), otros: n(r.otros) },
      supuestos: { conservador: lim(s.conservador), esperado: lim(s.esperado), potencial: lim(s.potencial), conversion: lim(s.conversion), reemplaza: !!s.reemplaza, escenario: ESCENARIOS.some((x) => x[0] === s.escenario) ? s.escenario : 'esperado' }
    };
  }
  const lim = (p) => Math.min(1, Math.max(0, typeof p === 'number' && isFinite(p) ? p : 0));
  const desdeSimulacion = (ajustes) => normalizar(Object.assign(clon(SIMULACION), ajustes || {}), 'SIMULACION');

  /* ---------- Validación de datos de la empresa ---------- */
  // Devuelve { campo: mensaje } para el paso indicado (1 a 4)
  function validar(d, paso) {
    const e = {};
    const ent = (v) => typeof v === 'number' && isFinite(v) && v % 1 === 0;
    const num = (v) => typeof v === 'number' && isFinite(v);
    const vacio = (v) => v == null || v === '' || (typeof v === 'number' && isNaN(v));
    const opc = (k, v) => { if (!vacio(v) && (!num(v) || v < 0)) e[k] = !num(v) ? 'Escribe un número.' : 'No puede ser negativo.'; };
    const E = d.empresa || {}, C = d.costos || {}, I = d.inversion || {}, R = d.recurrentes || {}, S = d.supuestos || {};
    if (paso === 1) {
      if (vacio(E.trabajadores)) e.trabajadores = 'Este dato es obligatorio.'; else if (!ent(E.trabajadores) || E.trabajadores <= 0) e.trabajadores = 'Debe ser un número entero mayor que 0.';
      if (!vacio(E.sedes) && (!ent(E.sedes) || E.sedes <= 0)) e.sedes = 'Debe ser un número entero mayor que 0 (si lo dejas vacío usamos 1).';
      if (vacio(E.sistema)) e.sistema = 'Elige cómo controlas hoy la asistencia.';
      if (vacio(E.personas)) e.personas = 'Este dato es obligatorio.'; else if (!num(E.personas) || E.personas <= 0) e.personas = 'Debe ser mayor que 0 (puede tener decimales si alguien dedica solo parte de su tiempo).';
      if (vacio(E.horas)) e.horas = 'Este dato es obligatorio.'; else if (!num(E.horas) || E.horas <= 0) e.horas = 'Debe ser mayor que 0.';
      else if (num(E.personas) && E.personas > 0 && E.horas > E.personas * 744) e.horas = 'Supera las horas que tiene un mes para ' + E.personas + ' persona(s). Revisa el dato.';
    }
    if (paso === 2) {
      if (vacio(C.costoHora)) e.costoHora = 'Este dato es obligatorio.'; else if (!num(C.costoHora) || C.costoHora <= 0) e.costoHora = 'Debe ser mayor que 0.';
      opc('herramienta', C.herramienta); opc('adicionales', C.adicionales);
    }
    if (paso === 3) {
      if (!vacio(I.dispositivos) && (!ent(I.dispositivos) || I.dispositivos < 0)) e.dispositivos = 'Debe ser un número entero de 0 en adelante.';
      ['costoUnitario', 'instalacion', 'configuracion', 'implementacion', 'otros'].forEach((k) => opc(k, I[k]));
      ['software', 'mantenimiento', 'otrosRec'].forEach((k) => opc(k, k === 'otrosRec' ? R.otros : R[k]));
    }
    if (paso === 4) {
      ['conservador', 'esperado', 'potencial', 'conversion'].forEach((k) => { const v = S[k]; if (vacio(v) || !num(v) || v < 0 || v > 1) e[k] = 'Escribe un porcentaje entre 0 y 100.'; });
      if (!e.conservador && !e.esperado && !e.potencial && !(S.conservador <= S.esperado && S.esperado <= S.potencial)) e.esperado = 'Ordena los escenarios: conservador ≤ esperado ≤ mayor potencial.';
    }
    return e;
  }

  /* ---------- Núcleo de cálculo ---------- */
  function evaluar(beneficio, recurrente, inversion) {
    const neto = beneficio - recurrente;
    const recup = neto > 0 ? inversion / neto : null;                       // meses; 0 si no hay inversión
    const roi = (m) => (inversion > 0 ? (neto * m - inversion) / inversion * 100 : null);
    return { beneficio, neto, recuperacion: recup, roi12: roi(12), roi24: roi(24), acum12: neto * 12 - inversion, acum24: neto * 24 - inversion };
  }
  function calcular(d) {
    const D = d.fuente ? d : normalizar(d);
    const E = D.empresa, C = D.costos, I = D.inversion, R = D.recurrentes, S = D.supuestos;
    const costoTiempo = E.horas * C.costoHora;                                               // 10.1
    const costoActual = costoTiempo + C.herramienta + C.adicionales;
    const dispositivos = I.dispositivos * I.costoUnitario;
    const inversion = dispositivos + I.instalacion + I.configuracion + I.implementacion + I.otros;   // 10.2
    const recurrente = R.software + R.mantenimiento + R.otros;                                     // 10.3
    const reemplazo = S.reemplaza ? C.herramienta : 0;
    const escenarios = ESCENARIOS.map(([id, nombre, desc]) => {
      const p = S[id], horasRec = E.horas * p, capacidad = costoTiempo * p;                    // 10.4
      const caja = capacidad * S.conversion + reemplazo;                                         // 10.5
      return { id, nombre, desc, pct: p, horasRec, capacidad, caja,
        financiero: evaluar(caja, recurrente, inversion),                                        // 10.6 – 10.10
        economico: evaluar(capacidad + reemplazo, recurrente, inversion) };                      // vista complementaria
    });
    const sel = escenarios.find((x) => x.id === S.escenario) || escenarios[1];
    const r = { fuente: D.fuente, datos: D, costoTiempo, costoActual, dispositivos, inversion, recurrente, reemplazo, escenarios, sel };
    r.conclusion = conclusion(r);
    r.recomendaciones = recomendaciones(r);
    r.serie = serie(r);
    return r;
  }

  /* Evolución mensual del beneficio acumulado del escenario seleccionado (0 a 24 meses) */
  function serie(r) {
    const f = r.sel.financiero;
    return Array.from({ length: 25 }, (_, m) => ({ mes: m, acumulado: f.neto * m - r.inversion, economico: r.sel.economico.neto * m - r.inversion }));
  }

  /* ---------- Conclusión automática (Prompt §13) ----------
     Periodo analizado = 24 meses (horizonte del ROI más largo que reporta la herramienta).
     Favorable: el escenario seleccionado recupera la inversión dentro de 12 meses.
     Por explorar: la recupera entre 12 y 24 meses, o solo el escenario de mayor potencial la recupera en 24 meses.
     No favorable: ningún caso anterior. */
  function conclusion(r) {
    const rec = (x) => x.financiero.recuperacion;
    const s = rec(r.sel), pot = rec(r.escenarios[2]);
    if (s != null && s <= 12) return { tipo: 'favorable', titulo: 'Oportunidad potencial de recuperación', texto: 'La estimación muestra una oportunidad potencial de recuperación bajo los supuestos utilizados. Antes de tomar una decisión, conviene validar los costos, beneficios y alcance de implementación.' };
    if ((s != null && s <= 24) || (pot != null && pot <= 24)) return { tipo: 'explorar', titulo: 'Oportunidad por explorar', texto: 'Los resultados indican una oportunidad que requiere revisar algunos supuestos. Explora los escenarios y valida los costos y beneficios considerados.' };
    return { tipo: 'nofavorable', titulo: 'Recuperación no favorable en el periodo analizado', texto: 'Con los supuestos actuales, la inversión no muestra una recuperación favorable en el período analizado. Puedes revisar los costos, el alcance de la inversión y las oportunidades identificadas.' };
  }

  /* ---------- Recomendaciones contextuales (Prompt §14) ----------
     Cada regla compara datos del propio usuario; no hay umbrales externos ni benchmarks. */
  function recomendaciones(r) {
    const D = r.datos, l = [];
    if (r.costoTiempo > 0 && r.costoTiempo >= r.recurrente) l.push({ id: 'tiempo', texto: 'Tu proceso actual requiere una dedicación importante de tiempo. Explora qué actividades podrían automatizarse y qué capacidad podría liberarse.' });
    if (D.empresa.sedes > 1) l.push({ id: 'sedes', texto: 'Una operación con varias sedes puede requerir mayor coordinación y consolidación. Evalúa la importancia de centralizar la información y facilitar su supervisión.' });
    if (['Reloj o dispositivo', 'Software', 'Sistema mixto'].indexOf(D.empresa.sistema) >= 0 || D.costos.herramienta > 0) l.push({ id: 'sistema', texto: 'Antes de realizar una inversión, compara las capacidades del sistema actual con las necesidades identificadas y las oportunidades de mejora.' });
    if (D.supuestos.conversion === 0) l.push({ id: 'conversion', texto: 'Todo el beneficio de tiempo está como capacidad recuperada, no como ahorro. Define cómo se usaría ese tiempo (menos horas extra, tareas de mayor valor, evitar una contratación) para saber si se convierte en ahorro.' });
    if (r.sel.financiero.neto <= 0) l.push({ id: 'bajo', texto: 'Con los datos actuales, la oportunidad económica identificada es limitada. Considera revisar otros costos o beneficios operativos que no hayan sido incluidos.' });
    else if (r.sel.financiero.recuperacion != null && r.sel.financiero.recuperacion <= 12) l.push({ id: 'favorable', texto: 'Los supuestos utilizados muestran un potencial de recuperación. Valida los costos de implementación y las condiciones de tu operación antes de tomar una decisión.' });
    return l;
  }

  const BENEFICIOS_OPERATIVOS = ['Mayor confiabilidad de la información de asistencia', 'Centralización de los registros', 'Trazabilidad de marcaciones y novedades', 'Menor dependencia de procesos manuales', 'Mejor visibilidad para los líderes', 'Facilidad de supervisión entre sedes y turnos', 'Información más oportuna para la nómina'];

  const api = { SISTEMAS, ESCENARIOS, SUPUESTOS, SIMULACION, ILUSTRATIVOS, BENEFICIOS_OPERATIVOS, normalizar, desdeSimulacion, validar, calcular };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.BCE = root.BCE || {}; root.BCE.motor = api; }
})(this);
