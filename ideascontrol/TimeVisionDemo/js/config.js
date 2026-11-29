/* =====================================================================
   APP-120 · TimeVision — Demo Plan vs Real (Gestión Operativa)
   Dashboards de muestra con datos ficticios para presentaciones a clientes potenciales.
   Acceso: Matriz de permisos (APP-120.abrir). Sin matriz activa: solo la Dirección de Operaciones.
   Datos: se simulan en el navegador desde la calculadora de capacidad (CalculaCapacidad.xlsx), 6 meses feb–jul 2026.
   ===================================================================== */
window.CFG = {
  app: { id: 'APP-120', nombre: 'TimeVision · Demo Plan vs Real', version: '0.2.3' },
  auth: {
    clientId: 'bfe1678b-5690-4aa5-8ce8-6c2522b2a7d0',
    tenantId: 'f947955a-8748-4cc4-a54b-61ad1d4b0ba7',
    redirectPath: '/ideascontrol/Portal/',
    scopes: ['User.Read', 'Sites.ReadWrite.All']
  },
  sitio: { host: 'ideascontrolsas.sharepoint.com', ruta: '/sites/ICApps' },
  logo: '/ideascontrol/assets/ideascontrol.webp',
  admins: ['operaciones@ideascontrol.com']
};
