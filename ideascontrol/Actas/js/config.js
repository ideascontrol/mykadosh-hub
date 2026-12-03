/* =====================================================================
   APP-121 · Actas de entrega y recibido a satisfacción — configuración
   Una acta por trabajo (instalación, mantenimiento, reparación, garantía, soporte en sitio, capacitación),
   diligenciada y firmada en sitio desde el celular. Base: formatos 2105-FOR-OPE (Acta de Entrega y Aceptación)
   y 2408-FOR-OPE (Acta de Entrega y Aceptación del Servicio de Mantenimiento).
   Datos: ACT_Actas y ACT_Tipos (IC Apps). PDF: sitio Ideas Control › 01_CLIENTES › [cliente] › [carpeta del tipo] › Actas de entrega.
   ===================================================================== */
window.CFG = {
  app: { id: 'APP-121', nombre: 'Actas de entrega', version: '0.3.0' },
  auth: {
    clientId: 'bfe1678b-5690-4aa5-8ce8-6c2522b2a7d0',
    tenantId: 'f947955a-8748-4cc4-a54b-61ad1d4b0ba7',
    redirectPath: '/ideascontrol/Portal/',      // el inicio de sesión se hace en el Portal y vuelve aquí
    scopes: ['User.Read', 'Sites.ReadWrite.All']
  },
  sitio: { host: 'ideascontrolsas.sharepoint.com', ruta: '/sites/ICApps' },
  docs: { host: 'ideascontrolsas.sharepoint.com', ruta: '/sites/IdeasControl', biblioteca: '01_CLIENTES', subcarpeta: 'Actas de entrega' },
  logo: '/ideascontrol/assets/ideascontrol.webp',
  dominio: '@ideascontrol.com',
  admins: ['operaciones@ideascontrol.com'],
  agendaDiasAtras: 30, agendaDiasAdelante: 7,

  // Tipos de trabajo iniciales (se administran en la app › Tipos de trabajo, lista ACT_Tipos)
  // [nombre, formato que toma el PDF, carpeta del cliente, categoría de la tarea en Gestión de Clientes]
  tiposIniciales: [
    ['Instalación', '2105-FOR-OPE', '03_Instalaciones', 'Instalación'],
    ['Mantenimiento preventivo', '2408-FOR-OPE', '04_Mantenimiento', 'Mantenimiento'],
    ['Mantenimiento correctivo', '2408-FOR-OPE', '04_Mantenimiento', 'Mantenimiento'],
    ['Reparación', '2408-FOR-OPE', '04_Mantenimiento', 'Mantenimiento'],
    ['Garantía', '2408-FOR-OPE', '04_Mantenimiento', 'Mantenimiento'],
    ['Soporte en sitio', '', '04_Mantenimiento', 'Soporte técnico'],
    ['Capacitación', '', '05_Documentos_cliente', 'Capacitación']
  ],
  carpetas: ['02_Proyectos', '03_Instalaciones', '04_Mantenimiento', '05_Documentos_cliente'],
  formatos: {
    '2105-FOR-OPE': 'Acta de Entrega y Aceptación',
    '2408-FOR-OPE': 'Acta de Entrega y Aceptación del Servicio de Mantenimiento'
  },

  // 2105-FOR-OPE §5 Actividades realizadas
  actividades: ['Instalación física', 'Configuración básica del equipo', 'Conexión eléctrica', 'Conectividad de red', 'Enrolamiento / usuario de prueba', 'Pruebas funcionales', 'Capacitación'],
  // 2408-FOR-OPE §3 estado por equipo y §4 estado general
  estadosEquipo: ['Operativo', 'Con observaciones', 'No operativo'],
  resultados: ['Todos operativos', 'Con observaciones', 'Con equipos no operativos', 'No aplica (sin equipos)'],
  // 2408-FOR-OPE §7 resultado de la aceptación
  aceptaciones: ['Aceptado', 'Aceptado con observaciones', 'No aceptado / pendiente de gestión'],
  // 2105-FOR-OPE §9 Declaración de aceptación
  declaracion: [
    'Mediante la firma del presente documento, las partes dejan constancia de la entrega de los equipos y servicios descritos, así como de la realización de las verificaciones correspondientes. El cliente manifiesta su conformidad con la entrega en las condiciones registradas en esta acta, incluyendo las observaciones o pendientes relacionados, si los hubiere.',
    'La aceptación no limita las obligaciones de garantía, soporte o atención de incidentes que correspondan de acuerdo con las condiciones comerciales y contractuales aplicables.'
  ],
  // Gestión de Clientes (APP-109): estado y nota al firmar
  // Envío del acta por correo al firmar (sale del buzón de quien envía; permiso delegado Mail.Send en Entra ID)
  correo: { contabilidad: 'asistente.admin@ideascontrol.com' },
  tareaFinal: 'Finalizada',
  notaFirma: 'Acta firmada'
};
