/* =====================================================================
   APP-105 · Gestión documental (SharePoint) — configuración
   Misma vista del portal de manuales, pero los documentos se leen de la
   biblioteca 00_Documentacion_Maestra del sitio Ideas Control con la
   cuenta de Microsoft de cada persona (sin claves compartidas).
   ===================================================================== */
window.CFG = {
  app: { id: 'APP-105', nombre: 'Gestión documental', version: '1.9.0' },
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
      ] },
      { n: 2, titulo: 'Configuración y administración', lecciones: [
        { n: '2.1', codigo: '2210-MAN-OPE', titulo: 'Usuarios y roles', seg: 85, resumen: 'Dos controles por usuario: el rol dice qué puede hacer y las estructuras dicen a quién ve.', practica: 'En la demo, crea un rol que vea Planificación pero no pueda crear turnos, y pruébalo con un usuario.' },
        { n: '2.2', codigo: '2211-MAN-OPE', titulo: 'Aprobación y notificaciones', seg: 79, resumen: 'Los tres niveles de aprobación, los avisos que recibe cada administrador y de qué personas.', practica: 'En la demo, dale nivel Verificación a un usuario de prueba y confirma que no puede aprobar un permiso.' },
        { n: '2.3', codigo: '2212-MAN-OPE', titulo: 'Quién marca y quién administra', seg: 76, resumen: 'Cómo llegan las personas a un equipo nuevo y cómo proteger su menú con un administrador.', practica: 'En la demo, asigna la misma sede a un dispositivo y a un perfil, y búscalo en Perfiles asociados.' },
        { n: '2.4', codigo: '2213-MAN-OPE', titulo: 'Operaciones y diagnóstico', seg: 84, resumen: 'Conexión, eventos y comandos: tres revisiones antes de programar una visita.', practica: 'En la demo, revisa los eventos y comandos de un dispositivo, y pide los marcajes de los últimos dos días.' },
        { n: '2.5', codigo: '2214-MAN-OPE', titulo: 'Configuraciones generales y avanzadas', seg: 80, resumen: 'Eventos, plantillas y opciones avanzadas, y el paso que todos olvidan: guardar.', practica: 'En la demo, pon en 15 el tiempo menor de novedades, guarda y comprueba que una tardanza de 5 minutos ya no aparece.' },
        { n: '2.6', codigo: '2215-MAN-OPE', titulo: 'Turnos: marcajes y tiempo de gracia', seg: 89, resumen: 'El máximo de horas continuas y el tiempo de gracia: cómo cambian los marcajes y las tardanzas.', practica: 'En la demo, crea un turno de 8:00 a. m. a 5:00 p. m., con 14 horas continuas y 15 minutos de gracia al inicio.' },
        { n: '2.7', codigo: '2216-MAN-OPE', titulo: 'Turnos: descansos y horas por aprobar', seg: 76, resumen: 'Ventana y duración del descanso, y cuándo las horas extra se aprueban solas.', practica: 'En la demo, agrega al turno un descanso no pago de una hora, entre las 12:00 y las 3:00, y comprueba que calcule ocho horas.' },
        { n: '2.8', codigo: '2217-MAN-OPE', titulo: 'Adivinación y rotación de turnos', seg: 83, resumen: 'Dos formas de no planificar turno por turno, y cuándo usar cada una.', practica: 'En la demo, crea una rotación cíclica de una semana, con sábado y domingo libres, y publícala a dos empleados.' },
        { n: '2.9', codigo: '2218-MAN-OPE', titulo: 'Modalidad de tiempo', seg: 87, resumen: 'De dónde salen las horas extra: recargo nocturno, límite de horas, cruzar días y personas sin turno.', practica: 'En la demo, crea una modalidad semanal de 42 horas, con cruzar días activo, y asígnala a un empleado de prueba.' },
        { n: '2.10', codigo: '2219-MAN-OPE', titulo: 'Vacaciones y descansos automáticos', seg: 85, resumen: 'Activa las vacaciones, haz la carga inicial y decide cuándo usar los descansos automáticos.', practica: 'En la demo, activa Vacaciones, carga 10 días a un empleado de prueba, aprueba 2 y comprueba que queden 8.' }
      ] },
      { n: 3, titulo: 'Control de marcajes', lecciones: [
        { n: '3.1', codigo: '2220-MAN-OPE', titulo: 'Periodos y cierre', seg: 77, resumen: 'Qué es un periodo, cómo generarlos y qué revisar antes de cerrar.', practica: 'En la demo, genera los periodos quincenales de un mes para un contrato de prueba, con cierre automático a los 3 días.' },
        { n: '3.2', codigo: '2221-MAN-OPE', titulo: 'Permisos y días festivos', seg: 81, resumen: 'Permiso parcial o diario, sus opciones, y cómo agregar un festivo propio.', practica: 'En la demo, crea un permiso parcial llamado Cita médica, con archivo obligatorio, y agrega el aniversario de la empresa como festivo.' },
        { n: '3.3', codigo: '2222-MAN-OPE', titulo: 'Geocercas: dónde se puede marcar', seg: 69, resumen: 'Crea una geocerca, asígnala, y decide si solo avisa o si rechaza el marcaje.', practica: 'En la demo, crea una geocerca de la oficina, asígnala a un perfil de prueba y marca por fuera: primero sin restringir y luego restringiendo.' },
        { n: '3.4', codigo: '2223-MAN-OPE', titulo: 'Geocercas: zonas y personas que se mueven', seg: 75, resumen: 'Varias zonas, equipos de ventas y qué hacer cuando alguien viaja.', practica: 'En la demo, crea dos geocercas que se crucen y asígnalas al mismo perfil de prueba.' },
        { n: '3.5', codigo: '2224-MAN-OPE', titulo: 'Perfiles de marcaje', seg: 72, resumen: 'Biométrico, Clock, teléfono y computadora: cuál usar y cómo asignarlo.', practica: 'En la demo, asigna a un empleado de prueba un perfil biométrico y uno de teléfono, y comprueba los dos íconos en la lista de empleados.' },
        { n: '3.6', codigo: '2225-MAN-OPE', titulo: 'Marcar desde el teléfono y el computador', seg: 72, resumen: 'Qué puede ver la persona y cómo se controla su marcaje: rostro, vida, lugar y red.', practica: 'En la demo, crea un perfil de teléfono con reconocimiento facial y detección de vida, sin acceso a permisos, y pruébalo con un usuario.' },
        { n: '3.7', codigo: '2226-MAN-OPE', titulo: 'Leer la línea de tiempo', seg: 72, resumen: 'Qué significan el verde, el azul y el amarillo, y cómo revisar cada marcaje.', practica: 'En la demo, busca un empleado con un marcaje amarillo, abre Ver marcajes y di cuál le falta.' },
        { n: '3.8', codigo: '2227-MAN-OPE', titulo: 'Crear y enrolar personas', seg: 67, resumen: 'Las personas van de la plataforma al equipo; la biometría regresa.', practica: 'En la demo, crea un empleado de prueba, asígnale un perfil biométrico y busca en los últimos comandos del equipo que haya llegado.' },
        { n: '3.9', codigo: '2228-MAN-OPE', titulo: 'El marcaje que no llegó', seg: 81, resumen: 'Cuatro pasos para encontrar un marcaje antes de abrir un ticket.', practica: 'En la demo, escoge un marcaje de hoy y búscalo en la línea de tiempo y en los eventos del dispositivo.' },
        { n: '3.10', codigo: '2229-MAN-OPE', titulo: 'Reportes y licencias de dispositivos', seg: 78, resumen: 'Encuentra qué equipos consumen licencia y qué reportes usar.', practica: 'En la demo, genera el Listado de dispositivos y cuenta cuántos activos son Clock.' }
      ] },
      { n: 4, titulo: 'Soporte de nivel 1', lecciones: [
        { n: '4.1', codigo: '2230-MAN-OPE', titulo: 'Qué revisar en un caso', seg: 64, resumen: 'Los cuatro datos que necesitas antes de buscar la causa.', practica: 'Toma un caso reciente y anota la instancia, el colaborador, la fecha y la captura. Marca cuál faltaba.' },
        { n: '4.2', codigo: '2231-MAN-OPE', titulo: 'Marcajes en el mismo minuto', seg: 69, resumen: 'Por qué no salen en la línea de tiempo y dónde encontrarlos.', practica: 'En la demo, haz dos marcajes seguidos con un usuario de prueba y compara la línea de tiempo con Ver marcajes.' },
        { n: '4.3', codigo: '2232-MAN-OPE', titulo: 'La memoria de la modalidad de tiempo', seg: 65, resumen: 'Los cambios aplican desde el día en que se hacen, nunca hacia atrás.', practica: 'En la demo, mira la modalidad de tiempo de un empleado de prueba y revisa si tiene activa ¿Auto aprobar?' },
        { n: '4.4', codigo: '2233-MAN-OPE', titulo: 'Tiempos que no se dejan aprobar', seg: 59, resumen: 'El marcaje fuera de geocerca que bloquea los tiempos, y el orden para aprobar.', practica: 'En la demo, marca fuera de la geocerca con un usuario de prueba e intenta aprobar sus tiempos antes y después de aprobar el marcaje.' },
        { n: '4.5', codigo: '2234-MAN-OPE', titulo: 'El teléfono que no sincroniza', seg: 61, resumen: 'Qué hacer con un marcaje pendiente, sin desinstalar la aplicación.', practica: 'Con un usuario de prueba, marca con el teléfono sin datos ni wifi. Luego conéctalo y comprueba que el marcaje suba.' },
        { n: '4.6', codigo: '2235-MAN-OPE', titulo: 'Quién puede administrar un dispositivo', seg: 65, resumen: 'Los equipos solo reciben personas: créala, asigna la estructura y agrégala.', practica: 'En la demo, crea una persona de acceso, asígnale la estructura de un equipo y agrégala como administradora.' },
        { n: '4.7', codigo: '2236-MAN-OPE', titulo: 'Cambiar turnos ya asignados', seg: 71, resumen: 'Ajusta, elimina, carga y comprueba, para que el cambio no se devuelva.', practica: 'En la demo, cambia el máximo de horas de un turno asignado a un empleado de prueba. Comprueba que el horario no cambia hasta que lo vuelves a asignar.' },
        { n: '4.8', codigo: '2237-MAN-OPE', titulo: '¿Reporte o desarrollo?', seg: 74, resumen: 'Qué responder cuando un cliente pide un cálculo especial.', practica: 'Escribe la regla de un cálculo especial de un cliente, con un ejemplo de entrada, salida y horas esperadas.' },
        { n: '4.9', codigo: '2238-MAN-OPE', titulo: 'Escalar a nivel 2', seg: 65, resumen: 'Cuándo escalar a MyIntelli y qué debe llevar el ticket.', practica: 'Toma un caso ya cerrado y reescribe el ticket con instancia, identificación, fechas, capturas y lo que se revisó.' }
      ] },
      { n: 5, titulo: 'Auditoría, integraciones y soporte', lecciones: [
        { n: '5.1', codigo: '2239-MAN-OPE', titulo: 'Quién cambió un marcaje', seg: 57, resumen: 'El reporte que dice quién hizo el cambio, a quién, qué cambió y cuándo.', practica: 'En la demo, edita la hora de un marcaje de prueba y búscalo en Marcajes modificados. Identifica Anterior, Actual y Fecha.' },
        { n: '5.2', codigo: '2240-MAN-OPE', titulo: 'Quién cambió un turno', seg: 61, resumen: 'El histórico de cambios en horarios, y por qué hay que restarle cinco horas.', practica: 'En la demo, asigna un turno a un empleado de prueba, elimínalo y busca los dos eventos en el histórico.' },
        { n: '5.3', codigo: '2241-MAN-OPE', titulo: 'Busca el reporte antes de pedirlo', seg: 66, resumen: 'Cómo encontrar un reporte que ya existe y qué decir si le falta un dato.', practica: 'En la demo, busca «marcajes» en la lista Todos y anota tres reportes que no conocías.' },
        { n: '5.4', codigo: '2242-MAN-OPE', titulo: 'Integraciones: cómo entran los datos', seg: 55, resumen: 'Qué llega desde nómina: empleados, tiempos y ausencias.', practica: 'En la demo, abre Integraciones y mira los tres interruptores de un sistema de nómina. No cambies nada.' },
        { n: '5.5', codigo: '2243-MAN-OPE', titulo: 'Cuando la integración trae datos errados', seg: 58, resumen: 'Un campo mal conectado o personas que no llegaron: qué preguntar y qué enviar.', practica: 'Arma un ticket de ejemplo con una persona ficticia: el dato que debió llegar, el que llegó y la fecha.' },
        { n: '5.6', codigo: '2244-MAN-OPE', titulo: 'Enviar los tiempos a nómina', seg: 56, resumen: 'Dos caminos: la integración o un archivo plano.', practica: 'En la demo, genera el reporte Horas extra en CSV y revisa sus columnas.' },
        { n: '5.7', codigo: '2245-MAN-OPE', titulo: 'Recalcular sin cambiar nada', seg: 60, resumen: 'Edita y guarda para que se calcule de nuevo, y cuida las aprobaciones.', practica: 'En la demo, aprueba unas horas extra de un empleado de prueba. Edita y guarda uno de sus marcajes, y mira si la aprobación se mantiene.' },
        { n: '5.8', codigo: '2246-MAN-OPE', titulo: 'Contraseñas y engaños', seg: 64, resumen: 'Cómo atender un usuario bloqueado sin abrirle la puerta a un extraño.', practica: 'Con un compañero, simula una llamada de alguien que pide cambiar una clave y no es administrador. Respóndele en dos frases.' },
        { n: '5.9', codigo: '2247-MAN-OPE', titulo: 'Qué resuelve cada nivel', seg: 60, resumen: 'Qué atiendes tú, qué pasa a MyIntelli y cómo cerrar bien el ticket.', practica: 'Toma cinco casos recientes y clasifícalos en nivel 1 o nivel 2. Compara tu lista con la de un compañero.' }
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
