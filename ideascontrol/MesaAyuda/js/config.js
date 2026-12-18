/* Mesa de Ayuda IC · configuración pública (2312-MAN-OPE)
   La llave «publishable» de Supabase es pública por diseño: lo que el visitante puede hacer lo limitan
   la seguridad por filas y las funciones publico_* de la base de datos. Aquí NUNCA va la llave de servicio. */
window.MESA = {
  version: '0.1.1',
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
  tiposAdjunto: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'pdf']
};
