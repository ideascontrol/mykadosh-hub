/* =====================================================================
   APP-123 · Bonos por indicadores — configuración
   Reemplaza el Excel «IC_Metricas_Bonos_Tecnicos_PM_v7.xlsx»: bono trimestral
   de técnicos, Coordinador de Implementaciones y Contabilidad y Administración.
   Datos en IC Apps: BON_Parametros (uno por trimestre), BON_Capturas (mensual)
   y BON_Proyectos (proyectos entregados del coordinador). Festivos: SYS_Festivos.
   Los valores de PARAMETROS son los del Excel v7; cada trimestre guarda su copia
   y se editan en la app (pestaña Parámetros).
   ===================================================================== */
window.CFG = {
  app: { id: 'APP-123', nombre: 'Bonos por indicadores', version: '0.1.0' },
  auth: {
    clientId: 'bfe1678b-5690-4aa5-8ce8-6c2522b2a7d0',
    tenantId: 'f947955a-8748-4cc4-a54b-61ad1d4b0ba7',
    redirectPath: '/ideascontrol/Portal/',
    scopes: ['User.Read', 'Sites.ReadWrite.All']
  },
  sitio: { host: 'ideascontrolsas.sharepoint.com', ruta: '/sites/ICApps' },
  logo: '/ideascontrol/assets/ideascontrol.webp',
  // Acceso inicial: Martín, Patricia y Margarita
  usuarios: {
    'operaciones@ideascontrol.com': 'Dirección de Operaciones',
    'patricia@ideascontrol.com': '',
    'margarita@ideascontrol.com': ''
  },
  bonos: { tec: 'Técnicos', coo: 'Coordinador Implementaciones', con: 'Contabilidad y Administración' },
  tiposProyecto: ['Implementación', 'Instalación', 'Migración', 'Otro'],
  // Columnas de la captura mensual de cada bono (mismo orden y nombres que las hojas «Captura …» del Excel)
  capturas: {
    tec: [
      ['cerrados', 'Tiquetes cerrados'], ['en_sla', 'Cerrados dentro de SLA'], ['encuestas', 'Encuestas CSAT respondidas'],
      ['suma_csat', 'Suma de calificaciones CSAT (1–5)'], ['bien', 'Tiquetes bien actualizados en la Mesa de Ayuda'],
      ['inmediato', 'Tiquetes creados y cerrados de inmediato o sin actualizar']],
    coo: [
      ['iniciados', 'Proyectos iniciados'], ['fichas', 'Fichas de proyecto completas a tiempo'],
      ['act_prog', 'Actualizaciones de tablero programadas'], ['act_ok', 'Actualizaciones hechas a tiempo y con plantilla'],
      ['bloqueos', 'Bloqueos / novedades presentados'], ['bloq_ok', 'Registrados a tiempo y completos'],
      ['ceremonias', 'Ceremonias e informes programados'], ['cer_ok', 'Realizados a tiempo']],
    con: [
      ['fecha_cierre', 'Fecha real de cierre', 'fecha'], ['entrega_pyg', 'Entrega PyG', 'fecha'],
      ['entrega_conciliacion', 'Entrega conciliación bancaria', 'fecha'], ['entrega_flujo', 'Entrega flujo de caja', 'fecha'],
      ['obligaciones', 'Obligaciones tributarias del mes'], ['obl_ok', 'Presentadas y pagadas a tiempo'],
      ['revisados', 'Registros revisados'], ['con_error', 'Registros con error']]
  },
  // «cumplidos ≤ base»: las mismas celdas que el Excel marca en rojo (dato inconsistente)
  consistencia: {
    tec: [['en_sla', 'cerrados'], ['bien', 'cerrados'], ['inmediato', 'cerrados']],
    coo: [['fichas', 'iniciados'], ['act_ok', 'act_prog'], ['bloq_ok', 'bloqueos'], ['cer_ok', 'ceremonias']],
    con: [['obl_ok', 'obligaciones'], ['con_error', 'revisados']]
  },
  // Valores del Excel v7 (hojas Instrucciones, Parámetros y Equipo)
  PARAMETROS: {
    ebitda_meta: 0.2, ebitda_real: null, liquidez: '',
    tec: { activo: 'Sí', base_mensual: 200000, minimo: 0.35, llave: 'Sí', piso: 3, tolerancia: 'Sí', aprobacion: '',
      kpis: [
        { id: 'csat', nombre: 'CSAT', como: 'Promedio de las encuestas (escala 1–5) de soporte técnico, instalaciones y mantenimientos. Sin encuestas en el trimestre = KPI sin datos: se quita y su peso se redistribuye.', sentido: 'Mayor es mejor', unidad: 'Promedio (1–5)', peso: 0.5, r1: 4.1, r1p: 1, r2: 3.1, r2p: 0.5, r3p: 0, ajuste: null },
        { id: 'sla', nombre: 'SLA promedio', como: 'Tiquetes resueltos dentro del SLA (del cliente o, por defecto, el de IC según el manual de servicio) / Tiquetes cerrados.', sentido: 'Mayor es mejor', unidad: '% tiquetes', peso: 0.3, r1: 0.9, r1p: 1, r2: 0.751, r2p: 0.5, r3p: 0, ajuste: null },
        { id: 'mesa', nombre: 'Actualización Mesa de Ayuda', como: 'Tiquetes con tipología, resolución y avances registrados / Tiquetes cerrados. La Mesa de Ayuda es la fuente oficial, no un registro de fin de mes.', sentido: 'Mayor es mejor', unidad: '% tiquetes', peso: 0.2, r1: 0.9, r1p: 1, r2: 0.751, r2p: 0.5, r3p: 0, ajuste: null }] },
    coo: { activo: 'Sí', base_mensual: 200000, minimo: 0.85, aprobacion: '',
      kpis: [
        { id: 'csat', nombre: 'CSAT', como: 'Promedio de las encuestas CSAT (escala 1–5) de los proyectos entregados en el trimestre (una encuesta al firmar el acta de entrega, registrada en Proyectos entregados). Sin encuestas en el trimestre = KPI sin datos: se quita y su peso se redistribuye.', sentido: 'Mayor es mejor', unidad: 'Promedio (1–5)', peso: 0.4, r1: 4.1, r1p: 1, r2: 3.1, r2p: 0.5, r3p: 0, ajuste: null },
        { id: 'plan', nombre: 'Planificación del proyecto', como: 'Proyectos iniciados con ficha, alcance, backlog, responsables, fechas, dependencias y línea base definidos a tiempo / Proyectos iniciados.', sentido: 'Mayor es mejor', unidad: '% cumplimiento', peso: 0.25, r1: 0.9, r1p: 1, r2: 0.751, r2p: 0.5, r3p: 0, ajuste: null },
        { id: 'tablero', nombre: 'Seguimiento y actualización del tablero', como: 'Actualizaciones de tablero y cronograma hechas en la fecha semanal acordada y con la plantilla / Actualizaciones programadas.', sentido: 'Mayor es mejor', unidad: '% cumplimiento', peso: 0.15, r1: 0.9, r1p: 1, r2: 0.751, r2p: 0.5, r3p: 0, ajuste: null },
        { id: 'bloqueos', nombre: 'Gestión de bloqueos y novedades', como: 'Casos registrados a tiempo con causa, responsable, acción, fecha de seguimiento y escalamiento / Casos presentados.', sentido: 'Mayor es mejor', unidad: '% cumplimiento', peso: 0.1, r1: 0.9, r1p: 1, r2: 0.751, r2p: 0.5, r3p: 0, ajuste: null },
        { id: 'ciclo', nombre: 'Ciclo de gestión y reportes', como: 'Planificaciones, revisiones de Sprint, retrospectivas e informes semanales/mensuales hechos a tiempo / Programados.', sentido: 'Mayor es mejor', unidad: '% cumplimiento', peso: 0.1, r1: 0.9, r1p: 1, r2: 0.751, r2p: 0.5, r3p: 0, ajuste: null }] },
    con: { activo: 'Sí', base_mensual: 200000, minimo: 0.85, dia_cierre: 5, dia_informes: 6, aprobacion: '',
      kpis: [
        { id: 'cierre', nombre: 'Cierre contable oportuno', como: 'Meses cerrados dentro del calendario (5º día hábil del mes siguiente) / Meses del trimestre.', sentido: 'Mayor es mejor', unidad: '% meses', peso: 0.25, r1: 0.9, r1p: 1, r2: 0.751, r2p: 0.5, r3p: 0, ajuste: null },
        { id: 'informes', nombre: 'Entrega oportuna de informes financieros', como: 'Informes (PyG, conciliación bancaria, flujo de caja) entregados al 6º día hábil / Informes esperados (3 por mes).', sentido: 'Mayor es mejor', unidad: '% informes', peso: 0.2, r1: 0.9, r1p: 1, r2: 0.751, r2p: 0.5, r3p: 0, ajuste: null },
        { id: 'tributarias', nombre: 'Cumplimiento de obligaciones tributarias', como: 'Declaraciones y pagos presentados a tiempo / Obligaciones del periodo.', sentido: 'Mayor es mejor', unidad: '% obligaciones', peso: 0.3, r1: 0.9, r1p: 1, r2: 0.751, r2p: 0.5, r3p: 0, ajuste: null },
        { id: 'exactitud', nombre: 'Exactitud de registros contables', como: 'Registros sin errores en las revisiones / Registros revisados.', sentido: 'Mayor es mejor', unidad: '% registros', peso: 0.25, r1: 0.9, r1p: 1, r2: 0.751, r2p: 0.5, r3p: 0, ajuste: null }] },
    // Hoja Equipo del Excel (nombres de ejemplo: se cambian en Parámetros › Equipo)
    equipo: {
      tecnicos: [{ nombre: 'Técnico 1', cargo: 'Técnico de soporte', activo: 'Sí', alias: '' }, { nombre: 'Técnico 2', cargo: 'Técnico de soporte', activo: 'Sí', alias: '' }, { nombre: 'Técnico 3', cargo: 'Técnico de soporte', activo: 'Sí', alias: '' }],
      coordinador: { nombre: 'Coordinador IMP', cargo: 'Coordinador IMP', activo: 'Sí' },
      contabilidad: { nombre: 'Contabilidad', cargo: 'Contabilidad y Administración', activo: 'Sí' }
    }
  }
};
