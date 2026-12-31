/* =====================================================================
   APP-105 · Gestión documental (SharePoint) — configuración
   Misma vista del portal de manuales, pero los documentos se leen de la
   biblioteca 00_Documentacion_Maestra del sitio Ideas Control con la
   cuenta de Microsoft de cada persona (sin claves compartidas).
   ===================================================================== */
window.CFG = {
  app: { id: 'APP-105', nombre: 'Gestión documental', version: '1.5.0' },
  // Quién puede publicar documentos aprobados desde la app (sube el PDF a la biblioteca con sus datos)
  editores: ['operaciones@ideascontrol.com'],
  auth: {
    clientId: 'bfe1678b-5690-4aa5-8ce8-6c2522b2a7d0',
    tenantId: 'f947955a-8748-4cc4-a54b-61ad1d4b0ba7',
    // El inicio de sesión se hace en el Portal (dirección ya registrada en Entra ID) y vuelve aquí
    redirectPath: '/ideascontrol/Portal/',
    scopes: ['User.Read', 'Sites.ReadWrite.All']
  },
  docs: { host: 'ideascontrolsas.sharepoint.com', ruta: '/sites/IdeasControl', biblioteca: '00_Documentacion_Maestra' },
  logo: '/ideascontrol/assets/ideascontrol.webp',
  // Herramientas interactivas e infografías (carpeta herramientas/ de esta app)
  herramientasBase: '/ideascontrol/Documentacion/herramientas/',
  empresa: 'Ideas Control Equipos y Soluciones S.A.S.',
  // Infografías de procesos: estructura de cada proceso en una vista (HTML + PDF carta en herramientasBase)
  infografias: [
    { area: '', serie: '', titulo: 'Estructura de la Gestión Documental', resumen: 'Las 7 áreas y sus series, cómo se lee un código, los tipos de documento, las carpetas raíz y cómo se usa el portal.', pagina: 'infografia-gestion-documental.html', icono: 'mapa' },
    { area: 'operativa', serie: '2100', titulo: 'Instalación de equipos biométricos', resumen: 'De la orden de servicio al acta de entrega: pasos con sus formatos e instructivos, seguridad, datos biométricos y cierre.', pagina: 'infografia-2100-instalacion.html', icono: 'mapa' },
    { area: 'operativa', serie: '2600', titulo: 'Proceso de proyectos de implementación', resumen: 'Las 11 fases con sus hitos y formatos, el seguimiento, el control de cambios y los códigos de la serie 2600.', pagina: 'infografia-2600-proyectos.html', icono: 'mapa' },
    { area: 'comercial', serie: '3100', titulo: 'Proceso comercial', resumen: 'De la primera llamada a la entrega a Operaciones: pasos en la microapp Comercial, estados de la cotización, seguimiento y tablero.', pagina: 'infografia-3100-comercial.html', icono: 'mapa' }
  ],
  // Manuales por lecciones (cursos.js): cada lección es un documento con su código, y puede tener video, PDF o los dos.
  // Los archivos van en SharePoint: «2201-MAN-OPE - Cap01 Lec01 Conoce MyIntelli.mp4» (y el .pdf con el mismo código).
  // Para agregar un capítulo: sumar otro elemento a «capitulos» y subir sus videos desde la tabla de contenido.
  cursos: [
    { codigo: '2200-MAN-OPE', grupo: 'software-tya', titulo: 'Software Gestión Tiempos Asistencia', resumen: 'Manual en video del software MyIntelli, por capítulos y lecciones cortas.', capitulos: [
      { n: 1, titulo: 'Conoce MyIntelli, de principio a fin', lecciones: [
        { n: '1.1', codigo: '2201-MAN-OPE', titulo: 'Conoce MyIntelli', seg: 104, resumen: 'Ubícate en la plataforma: servidor y versión, permisos, módulos y las opciones que más vas a usar.', practica: 'Entra a la instancia demo, anota su número y versión, y ubica Empleados, Planificación, Novedades y Hoja de horas.' },
        { n: '1.2', codigo: '2202-MAN-OPE', titulo: 'Empleados', seg: 103, resumen: 'La ficha del empleado, sus formas de marcar y cómo cerrar sesiones o bloquear accesos.', practica: 'En la instancia demo, cierra las sesiones de un empleado de prueba y comprueba que entra de nuevo con la misma clave.' },
        { n: '1.3', codigo: '2203-MAN-OPE', titulo: 'Planificación', seg: 95, resumen: 'Asigna turnos por selección, usa las operaciones masivas y registra la fecha de retiro.', practica: 'Asigna el turno de 8:00 a. m. a 5:00 p. m., de lunes a viernes, a dos empleados de prueba con una sola selección.' },
        { n: '1.4', codigo: '2204-MAN-OPE', titulo: 'Permisos recurrentes', seg: 97, resumen: 'Crea un permiso y prográmalo para que se repita, sin confundir crear con asignar.', practica: 'Crea «Coaching» como permiso parcial y planifícalo los viernes de un mes, 15 minutos, a dos empleados de prueba.' },
        { n: '1.5', codigo: '2205-MAN-OPE', titulo: 'Novedades', seg: 92, resumen: 'Distingue una ausencia de un marcaje impar y corrige cada caso antes del cierre.', practica: 'En la instancia demo, completa la salida de un marcaje impar y registra un permiso en una ausencia.' },
        { n: '1.6', codigo: '2206-MAN-OPE', titulo: 'Hoja de horas y periodos', seg: 95, resumen: 'Compara lo planificado con lo trabajado y entiende qué cambia cuando se cierra el periodo.', practica: 'Revisa la semana de un empleado de prueba e identifica un marcaje impar, una ausencia y un festivo.' },
        { n: '1.7', codigo: '2207-MAN-OPE', titulo: 'Productividad', seg: 91, resumen: 'Clasifica aplicaciones como productivas, neutrales o improductivas, según el perfil.', practica: 'En un perfil de prueba, clasifica una aplicación como productiva y otra como improductiva. Luego guarda.' },
        { n: '1.8', codigo: '2208-MAN-OPE', titulo: 'Estructuras', seg: 96, resumen: 'Tipos, estructuras y contenedores: cómo ordenarlos y el error más común.', practica: 'En la instancia demo, crea los contenedores Sedes y Cargos, con dos estructuras en cada uno.' },
        { n: '1.9', codigo: '2209-MAN-OPE', titulo: 'Implementación y cargas', seg: 109, resumen: 'El camino de un cliente nuevo: integración, formato guía y archivos de estructuras y personas.', practica: 'Con tres personas ficticias, llena primero el archivo de estructuras y luego el de personas.' }
      ] }
    ] }
  ],
  // Áreas y procesos (la serie del proceso = primeros 2 dígitos del código del documento).
  // Los grupos van en orden de serie; porDefecto marca el grupo que recibe los documentos sin serie reconocida.
  areas: [
    { id: 'comercial', nombre: 'Gestión Comercial', icono: 'comercial', descripcion: 'Relación con clientes, experiencia, fidelización y marketing.', bloque: '3',
      grupos: [{ id: 'comercial-clientes', nombre: 'Comercial y Relación con Clientes' }, { id: 'experiencia', nombre: 'Experiencia y Fidelización del Cliente' }, { id: 'marketing', nombre: 'Marketing' }] },
    { id: 'gerencia', nombre: 'Gerencia', icono: 'gerencia', descripcion: 'Direccionamiento estratégico, sistema normativo interno y políticas corporativas.', bloque: '1',
      grupos: [{ id: 'gestion-gerencial', serie: '1100', nombre: 'Gestión Gerencial', descripcion: 'Sistema normativo interno: reglamentos, código de ética y políticas corporativas.' }] },
    { id: 'operativa', nombre: 'Gestión Operativa', icono: 'operativa', descripcion: 'Instalación, configuración y mantenimiento de soluciones biométricas y de tiempos y asistencia.', bloque: '2', serie: '2000 · Operaciones Técnicas',
      herramientas: [
        { titulo: 'Ruta del técnico en una instalación', resumen: 'Flujograma del proceso: qué consultar, qué documento generar, qué diligenciar en sitio y cómo archivarlo.', pagina: 'ruta-tecnico.html', icono: 'ruta' },
        { titulo: 'Estructura de carpetas del servidor', resumen: 'Las seis carpetas raíz de IC, su contenido y cómo se nombran clientes, actividades y archivos.', pagina: 'estructura-carpetas.html', icono: 'carpeta' },
        { titulo: 'Diligenciar mantenimiento', resumen: 'Desde el celular: checklist, pruebas e informe por equipo y acta; entrega los Word 2401, 2402, 2403 y 2408 diligenciados.', pagina: 'mantenimiento.html', icono: 'movil' },
        { titulo: 'Generar documentos de trabajo', resumen: 'Plantillas prediligenciadas de instalación (2100) y mantenimiento (2400), con nombre definido y organizadas en la estructura del servidor.', pagina: 'generador.html', icono: 'generar' },
        { titulo: 'Evaluación de conocimientos', resumen: '10 preguntas de instalación, mantenimiento y seguridad de la información. Se aprueba con 80 %.', pagina: 'evaluacion.html', icono: 'evaluar' }
      ],
      grupos: [
        { id: 'instalacion', serie: '2100', nombre: 'Instalación Biométrico Hardware', descripcion: 'Instalación, configuración, integración y puesta en marcha de equipos biométricos.' },
        { id: 'software-tya', serie: '2200', nombre: 'Configuración Software Gestión de Tiempos y Asistencia', descripcion: 'Parametrización e integración del software de tiempos y asistencia.' },
        { id: 'soporte', serie: '2300', nombre: 'Soporte Técnico', descripcion: 'Atención de tickets de los equipos biométricos y de la plataforma.' },
        { id: 'mantenimiento', serie: '2400', nombre: 'Gestión de Mantenimiento de Equipos Biométricos', descripcion: 'Mantenimiento preventivo, correctivo y extraordinario con trazabilidad.' },
        { id: 'operaciones', serie: '2500', nombre: 'Operaciones y Procesos', descripcion: 'Políticas y procedimientos transversales de la operación: aplican a todo el personal y a cualquier actividad con clientes.', porDefecto: true },
        { id: 'proyectos', serie: '2600', nombre: 'Proyectos / Implementaciones', descripcion: 'Implementación de proyectos de tiempos y asistencia: fases, actas, diseño, pruebas, salida en vivo y cierre.' }
      ] },
    { id: 'financiera', nombre: 'Gestión Financiera', icono: 'financiera', descripcion: 'Procesos financieros, contables y de control.', bloque: '7', grupos: [{ id: 'financiera', serie: '7100', nombre: 'Administración y Finanzas', descripcion: 'Políticas y controles para el manejo del efectivo, los gastos y los recursos financieros.' }] },
    { id: 'inventario', nombre: 'Gestión de Inventario', icono: 'inventario', descripcion: 'Control de equipos, repuestos y accesorios.', bloque: '5', grupos: [{ id: 'inventario', nombre: 'Gestión de Inventario' }] },
    { id: 'talento', nombre: 'Gestión del Talento Humano', icono: 'talento', descripcion: 'Selección, vinculación, formación y bienestar del equipo.', bloque: '6', grupos: [{ id: 'talento', nombre: 'Gestión del Talento Humano' }] },
    { id: 'tecnologia', nombre: 'Gestión de la Información y Tecnología', icono: 'tecnologia', descripcion: 'Infraestructura, información y recursos tecnológicos.', bloque: '4',
      grupos: [{ id: 'ti', serie: '4100', nombre: 'Seguridad y Protección de la Información', descripcion: 'Políticas y reglas para proteger la información, los equipos y los datos.' }] }
  ]
};
