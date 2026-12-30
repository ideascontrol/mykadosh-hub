/* Mesa de Ayuda IC · configuración pública (2312-MAN-OPE)
   La llave «publishable» de Supabase es pública por diseño: lo que el visitante puede hacer lo limitan
   la seguridad por filas y las funciones publico_* de la base de datos. Aquí NUNCA va la llave de servicio. */
window.MESA = {
  version: '0.4.12',
  // Encabezado del menú. Configurable por organización: en la Fase 2B se leerá de la configuración de cada organización que use la app.
  marca: { logo: '../assets/ideascontrol.webp', alt: 'Ideas Control', titulo: 'Mesa de Ayuda', subtitulo: 'SOPORTE TÉCNICO' },
  supabaseUrl: 'https://zwymuhwhvigebgxfzkmw.supabase.co',
  supabaseKey: 'sb_publishable__F-_fKaJfu0HU1pL7uInQQ_-IDMJRj4',
  telefonoIC: '321 318 4853',
  politicaDatos: '/ideascontrol/Privacidad/',
  // Igual a cat_listas EQUIPO_SERVICIO en la base de datos
  equipos: ['Biométrico', 'Plataforma T&A', 'Otro'],
  // Igual al parámetro correo_dominios_personales de la base de datos (y a las landings)
  dominiosPersonales: ['gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.es', 'hotmail.co', 'outlook.com', 'outlook.es', 'live.com', 'live.com.mx', 'msn.com',
    'yahoo.com', 'yahoo.es', 'yahoo.com.co', 'yahoo.com.mx', 'ymail.com', 'icloud.com', 'me.com', 'aol.com', 'protonmail.com', 'proton.me'],
  adjuntosMax: 3,
  adjuntoMB: 8,
  tiposAdjunto: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'pdf'],
  // Portal de IDEAS CONTROL (SharePoint, sitio IC Apps): fuente de empresas, sedes y contactos de la sincronización (Configuración › Clientes).
  // Misma aplicación de Entra que el Portal; el inicio de sesión de Microsoft se hace en el Portal y vuelve aquí.
  portal: {
    clientId: 'bfe1678b-5690-4aa5-8ce8-6c2522b2a7d0',
    tenantId: 'f947955a-8748-4cc4-a54b-61ad1d4b0ba7',
    redirectPath: '/ideascontrol/Portal/',
    scopes: ['User.Read', 'Sites.ReadWrite.All'],
    sitio: { host: 'ideascontrolsas.sharepoint.com', ruta: '/sites/ICApps' },
    // Sincronización automática: al entrar un administrador, si la última tiene más de estas horas (0 = apagada)
    sincronizarCadaHoras: 4
  }
};
