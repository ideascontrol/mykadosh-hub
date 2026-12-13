-- =====================================================================
-- Mesa de Ayuda IC · 0002 · Datos iniciales
-- Catálogo 2313-CAT-OPE, listas de 2300-MAN-OPE, SLA de 2302-ACU-OPE, parámetros de 2312-MAN-OPE
-- y encuesta CSAT versión 1 (2308-FOR-OPE). Todo se puede cambiar después desde Administración.
-- =====================================================================

-- 2313-CAT-OPE: categorías (línea de servicio), subcategorías y tipologías
insert into public.cat_categorias (codigo, nombre, linea, definicion, orden) values
  ('BIO', 'BIO - Biométrico', 'Hardware', 'Todo lo relacionado con el dispositivo físico (huella, rostro, palma o tarjeta): comunicación, enrolamiento, marcaciones, configuración, hardware e instalación.', 1),
  ('SW', 'SW - Software', 'Software', 'Todo lo relacionado con la plataforma de tiempo y asistencia (MyIntelli, app móvil y tableros): acceso, turnos, cálculos, novedades, aprobaciones, reportes, nómina y fallas del sistema.', 2),
  ('GEN', 'GEN - Generales', 'Otro', 'Casos que no son falla del equipo ni de la plataforma: capacitación, información, mejoras, decisiones del cliente y cierres administrativos.', 3);

insert into public.cat_subcategorias (codigo, categoria, nombre, definicion) values
  ('BIO-01', 'BIO', 'Conectividad', 'El equipo enciende y marca, pero no se comunica correctamente con MyIntelli (red, IP, servidor o servicio de sincronización).'),
  ('BIO-02', 'BIO', 'Enrolamiento', 'Registro de la plantilla biométrica del empleado (huella, rostro, palma) y su asociación al equipo correcto.'),
  ('BIO-03', 'BIO', 'Marcaciones', 'Registros de entrada y salida generados por el equipo: que lleguen completos, una sola vez, con la hora y el lugar correctos.'),
  ('BIO-04', 'BIO', 'Configuración del dispositivo', 'Parámetros del equipo: reloj, zona horaria, sede asignada, memoria y opciones de operación.'),
  ('BIO-05', 'BIO', 'Hardware', 'Fallas físicas del equipo o de sus componentes (lector, pantalla, energía, carcasa).'),
  ('BIO-06', 'BIO', 'Instalación y traslado', 'Servicios programados de montaje, traslado o retiro de equipos. No son fallas.'),
  ('SW-01', 'SW', 'Acceso y usuarios', 'Ingreso a la plataforma y administración de cuentas, contraseñas y roles de los usuarios.'),
  ('SW-02', 'SW', 'Turnos y programación', 'Definición y asignación de los horarios esperados contra los que se comparan las marcaciones.'),
  ('SW-03', 'SW', 'Reglas de cálculo', 'Parámetros con los que la plataforma convierte marcaciones en horas, recargos y descuentos.'),
  ('SW-04', 'SW', 'Novedades y ausentismo', 'Registro de ausencias y situaciones que justifican la no marcación o modifican la jornada.'),
  ('SW-05', 'SW', 'Aprobaciones y flujos', 'Circuitos de autorización de horas extra, novedades y ajustes dentro de la plataforma.'),
  ('SW-06', 'SW', 'Reportes', 'Generación, consistencia y exportación de informes de la plataforma y de los tableros (TimeVision).'),
  ('SW-07', 'SW', 'Integración con nómina', 'Intercambio de información entre MyIntelli y el software de nómina del cliente (archivo plano, interfaz o API).'),
  ('SW-08', 'SW', 'Datos maestros', 'Información base de la plataforma: empleados, centros de costo, sedes, cargos y calendario de festivos.'),
  ('SW-09', 'SW', 'App móvil y geolocalización', 'Marcación desde el celular y validación de la ubicación del empleado (geocerca).'),
  ('SW-10', 'SW', 'Falla del sistema', 'Errores de la plataforma atribuibles al software o a su infraestructura. Normalmente se escalan al fabricante (N3).'),
  ('GEN-01', 'GEN', 'Capacitación y uso', 'Casos que se resuelven explicando cómo usar el equipo o la plataforma. No hay falla.'),
  ('GEN-02', 'GEN', 'Solicitud de información', 'Consultas que no implican falla ni cambio: políticas, condiciones del servicio o estado de casos.'),
  ('GEN-03', 'GEN', 'Solicitud de cambio o mejora', 'Requerimientos para que la herramienta haga algo nuevo o distinto. No son fallas.'),
  ('GEN-04', 'GEN', 'Proceso o política del cliente', 'El resultado se debe a una decisión interna del cliente, no a una falla de la herramienta ni de IC.'),
  ('GEN-05', 'GEN', 'Cierre administrativo', 'Motivos para cerrar un ticket sin solución técnica.');

insert into public.cat_tipologias (subcategoria, nombre, definicion, ejemplo) values
  ('BIO-01', 'Sin conexión a red', 'El equipo no tiene comunicación de red (cable, Wi-Fi, IP o puerto) y aparece fuera de línea en la plataforma.', 'El biométrico de la portería de la planta aparece desconectado en MyIntelli desde que el cliente cambió el router. El equipo enciende y marca, pero no responde ping.'),
  ('BIO-01', 'No sincroniza con la plataforma', 'El equipo tiene red, pero las marcaciones o los usuarios no suben ni bajan entre el equipo y MyIntelli.', 'El equipo responde ping, pero las marcaciones del turno de la mañana no aparecen en MyIntelli; el servicio de comunicación muestra error de conexión con el servidor.'),
  ('BIO-01', 'Sincronización intermitente', 'El equipo se conecta y desconecta de forma recurrente; los datos llegan con retraso o por momentos.', 'El biométrico del CEDI se cae varias veces al día y las marcaciones aparecen con 2 a 3 horas de retraso. El equipo está por Wi-Fi, lejos del access point.'),
  ('BIO-02', 'Huella o rostro no registrado', 'El empleado no tiene plantilla biométrica en el equipo donde intenta marcar.', 'Empleado que ingresó el lunes no puede marcar: RR. HH. lo creó en MyIntelli, pero nunca se enroló su huella en el equipo.'),
  ('BIO-02', 'Baja calidad de huella', 'La huella está registrada, pero el lector no la reconoce de forma consistente por desgaste, resequedad o mala captura inicial.', 'Operario de bodega con huellas desgastadas por manipulación de cajas es rechazado en la mayoría de intentos. Se re-enrolan otros dedos o se habilita rostro o tarjeta.'),
  ('BIO-02', 'Rostro no reconocido', 'El equipo facial no identifica al empleado por cambios de apariencia, iluminación o mala captura inicial.', 'Desde que la sede instaló una puerta de vidrio detrás del equipo, el contraluz de la tarde impide que reconozca a varios empleados.'),
  ('BIO-02', 'Enrolado en dispositivo equivocado', 'La plantilla quedó en un equipo o grupo de equipos distinto al que el empleado realmente usa.', 'Empleada trasladada de la sede principal a la sede Cota sigue enrolada solo en el equipo anterior; en Cota el equipo muestra ''usuario no registrado''.'),
  ('BIO-03', 'Marcación no descargada', 'El empleado marcó y el equipo lo confirmó, pero el registro no aparece en MyIntelli.', 'El supervisor reporta que 12 personas del turno noche marcaron salida a las 6:00 a. m., pero MyIntelli las muestra sin salida; las marcaciones siguen en la memoria del equipo.'),
  ('BIO-03', 'Marcación duplicada', 'El mismo registro aparece dos o más veces y distorsiona el cálculo de entradas y salidas.', 'Empleado aparece con entradas a las 7:58 y 7:59 porque marcó dos veces al no escuchar el pito de confirmación; la plataforma toma la segunda como salida.'),
  ('BIO-03', 'Marcación en dispositivo o sede incorrecta', 'El registro quedó en un equipo o sede que no corresponde y afecta reportes o reglas por sede. Si la causa es la configuración del equipo, ver BIO-04.', 'Operario de producción marcó en el equipo de las oficinas administrativas; el reporte lo muestra fuera de su sede y el supervisor pide validar.'),
  ('BIO-03', 'Marcación con hora errada', 'El registro llegó con una hora distinta a la real. Describe el efecto en las marcaciones; si la causa es el reloj del equipo, ver BIO-04.', 'Empleados que marcaron a las 6:55 a. m. aparecen a las 7:55 a. m. y quedan con llegada tarde en el reporte del día.'),
  ('BIO-04', 'Fecha u hora desfasada', 'El reloj del equipo no coincide con la hora oficial (corte de energía, batería interna o sin sincronización automática de hora).', 'Tras un corte de luz el fin de semana, el equipo de recepción quedó con fecha 01/01/2000 y todas las marcaciones del lunes llegaron con fecha errada.'),
  ('BIO-04', 'Zona horaria', 'El equipo o la plataforma tienen una zona horaria distinta a la de la sede (Colombia: UTC-5).', 'Equipo nuevo llegó con la zona horaria de fábrica y marca 13 horas adelante; se debe configurar UTC-5 (Bogotá) antes de la puesta en marcha.'),
  ('BIO-04', 'Asignación a sede', 'El equipo no está vinculado, o está mal vinculado, a la sede o área correcta en MyIntelli.', 'El biométrico reubicado del CEDI a la planta sigue asignado al CEDI en MyIntelli, por lo que el personal de planta aparece marcando en otra sede.'),
  ('BIO-04', 'Capacidad de memoria', 'El equipo llegó al límite de usuarios, plantillas o registros y deja de guardar o rechaza nuevos enrolamientos.', 'El equipo de la portería principal no permite enrolar más personal porque alcanzó el máximo de rostros; se depuran retirados o se propone un equipo de mayor capacidad.'),
  ('BIO-05', 'Lector dañado', 'El sensor de huella, la cámara o el lector de tarjeta no captura, o captura con error, por daño físico.', 'El sensor de huella del equipo de planta está rayado y no lee a nadie; el técnico confirma daño en el prisma y se gestiona el repuesto.'),
  ('BIO-05', 'Pantalla', 'La pantalla no enciende, no responde al tacto o muestra la imagen dañada.', 'La pantalla táctil del equipo de la portería no responde y los empleados no pueden seleccionar el tipo de marcación.'),
  ('BIO-05', 'Alimentación eléctrica', 'Falla del adaptador, cableado, PoE o UPS que impide que el equipo encienda o lo hace reiniciar.', 'El equipo se reinicia cada vez que arranca la maquinaria de la planta; el adaptador estaba conectado a una multitoma sin regulación.'),
  ('BIO-05', 'Daño físico o vandalismo', 'Golpes, humedad, manipulación indebida o daño intencional sobre el equipo.', 'El equipo del parqueadero exterior presenta humedad interna después de las lluvias porque no tiene caja de protección.'),
  ('BIO-06', 'Instalación nueva', 'Montaje y puesta en marcha de un equipo nuevo: ubicación, cableado, configuración, alta en MyIntelli y pruebas.', 'El cliente solicita instalar 2 biométricos faciales en su nueva sede de Mosquera, incluido el alta en la plataforma y la prueba de marcación.'),
  ('BIO-06', 'Reubicación', 'Mover un equipo ya instalado a otro punto o sede, con su reconfiguración.', 'Por remodelación, el cliente pide trasladar el equipo de la recepción al ingreso de personal del sótano.'),
  ('BIO-06', 'Retiro de equipo', 'Desmontaje del equipo por cierre de sede, fin de contrato, reemplazo o garantía.', 'Se retira el equipo de una sede que cierra operación; se respaldan las marcaciones y se da de baja en MyIntelli.'),
  ('SW-01', 'No puede ingresar', 'El usuario no logra entrar a la plataforma (credenciales, usuario bloqueado, URL o navegador).', 'La coordinadora de nómina recibe ''usuario bloqueado'' al ingresar a MyIntelli después de varios intentos fallidos.'),
  ('SW-01', 'Restablecer contraseña', 'Solicitud de reinicio o cambio de clave de un usuario que ya existe.', 'Un supervisor olvidó su contraseña y necesita restablecerla para aprobar las horas extra del fin de semana.'),
  ('SW-01', 'Permisos o rol incorrecto', 'El usuario entra, pero ve o puede hacer más (o menos) de lo que le corresponde por su rol.', 'Un jefe de área puede ver las marcaciones de toda la empresa y no solo las de su equipo, porque su rol quedó como administrador.'),
  ('SW-01', 'Creación o inactivación de usuario', 'Alta, baja o bloqueo de usuarios de la plataforma. No es la creación del empleado (ver SW-08).', 'RR. HH. solicita crear el usuario de la nueva analista de nómina e inactivar el de la persona que se retiró.'),
  ('SW-02', 'Asignación de turno', 'El empleado no tiene turno asignado o tiene uno que no le corresponde.', '15 empleados nuevos aparecen ''sin turno'' y por eso la plataforma no les calcula horas ni retardos.'),
  ('SW-02', 'Malla u horario', 'Creación o ajuste de la malla u horario (rotaciones, jornadas, horarios por área).', 'El cliente necesita configurar una malla 4x3 (4 días de trabajo y 3 de descanso) para el personal de vigilancia.'),
  ('SW-02', 'Cambio o intercambio de turno', 'Modificación puntual del turno de uno o varios empleados para fechas específicas.', 'Dos operarios intercambian turno el sábado (mañana por noche) y el supervisor no sabe cómo registrarlo en la plataforma.'),
  ('SW-02', 'Turno no aplicado', 'El turno está configurado y asignado, pero el sistema no lo toma al calcular.', 'Se asignó el turno nocturno desde el 1 de octubre, pero la plataforma sigue calculando con el turno diurno anterior.'),
  ('SW-03', 'Horas extra', 'Cálculo de las horas adicionales a la jornada (diurnas o nocturnas), sus topes y autorizaciones.', 'La plataforma reconoce como extra el tiempo que el empleado se quedó después del turno sin autorización, y el cliente solo paga las extra aprobadas.'),
  ('SW-03', 'Recargo nocturno', 'Cálculo del recargo por horas trabajadas en la franja nocturna, según la ley y la política del cliente.', 'Con la reforma laboral, el cliente indica que la franja nocturna inicia a las 7:00 p. m., pero el sistema sigue calculando el recargo desde las 9:00 p. m.'),
  ('SW-03', 'Dominicales y festivos', 'Cálculo del recargo por trabajo en domingo o festivo y del descanso compensatorio. Si el festivo no está cargado, ver SW-08.', 'A los empleados que trabajan domingos de forma habitual el sistema no les genera el día de descanso compensatorio configurado por el cliente.'),
  ('SW-03', 'Tolerancias y redondeos', 'Minutos de gracia y reglas de redondeo para entradas, salidas y horas extra.', 'Empleado que llegó a las 7:03 a. m. aparece con retardo, aunque la política del cliente da 5 minutos de tolerancia.'),
  ('SW-03', 'Descansos', 'Cálculo de pausas y almuerzo (descontables o no) dentro de la jornada.', 'El sistema descuenta 1 hora de almuerzo a todos, incluso a quienes marcan salida y regreso del almuerzo; el descuento queda doble.'),
  ('SW-04', 'Incapacidades', 'Registro de incapacidades para que esos días no figuren como ausencia injustificada.', 'Empleado con incapacidad de 3 días aparece como inasistente porque la novedad se cargó con fecha de inicio errada.'),
  ('SW-04', 'Vacaciones', 'Registro de los periodos de vacaciones disfrutadas.', 'Las vacaciones aprobadas del 5 al 19 de octubre no se cargaron y el reporte muestra 10 días de ausencia.'),
  ('SW-04', 'Permisos', 'Ausencias cortas autorizadas (horas o días), remuneradas o no.', 'Empleado con permiso de 2 horas en la mañana por una diligencia personal aparece con retardo porque el permiso no se registró.'),
  ('SW-04', 'Licencias', 'Licencias legales o pactadas (maternidad, paternidad, luto, calamidad, no remunerada).', 'Se registró una licencia por luto de 5 días hábiles, pero el sistema la tomó como días calendario y el empleado aparece ausente en los últimos días.'),
  ('SW-04', 'Novedad no reflejada', 'La novedad está registrada y aprobada, pero no se ve en el cálculo, el reporte o el archivo de nómina.', 'La incapacidad aparece aprobada en MyIntelli, pero el archivo de nómina sigue reportando el día como ausencia no justificada.'),
  ('SW-05', 'Aprobación pendiente o bloqueada', 'Una solicitud no avanza: sigue pendiente o el aprobador no puede aprobarla.', 'El jefe de planta intenta aprobar las horas extra de la quincena y el botón ''Aprobar'' aparece deshabilitado; el cierre de nómina es mañana.'),
  ('SW-05', 'Aprobador incorrecto', 'La solicitud llega a una persona distinta al jefe o responsable que debe aprobarla.', 'Las solicitudes de permisos del área de bodega siguen llegando al antiguo jefe, que ya fue trasladado a otra sede.'),
  ('SW-05', 'Flujo no se dispara', 'La acción ocurre, pero no se genera la solicitud ni la notificación esperada.', 'Los empleados registran horas extra en la app, pero al supervisor no le llega el correo ni la solicitud aparece en su bandeja.'),
  ('SW-06', 'Reporte no genera', 'El reporte no carga, se queda procesando o arroja error.', 'El reporte de horas extra del mes se queda ''procesando'' indefinidamente cuando se consultan más de 500 empleados.'),
  ('SW-06', 'Datos inconsistentes', 'El reporte muestra cifras que no cuadran con las marcaciones o con otro reporte.', 'El reporte de ausentismo muestra 8 ausencias en el área de empaque, pero en el detalle de marcaciones todos tienen registro ese día.'),
  ('SW-06', 'Solicitud de reporte nuevo', 'Requerimiento de un informe que hoy no existe en la plataforma o en los tableros.', 'La gerencia de operaciones pide un reporte semanal de llegadas tarde por supervisor y por sede.'),
  ('SW-06', 'Exportación', 'Fallas o formato incorrecto al descargar a Excel, PDF o CSV.', 'Al exportar el reporte de marcaciones a Excel, las fechas salen como texto y los códigos de empleado pierden los ceros iniciales.'),
  ('SW-07', 'Archivo o interfaz no genera', 'El archivo o la interfaz de nómina no se crea o sale vacío.', 'Al generar el archivo plano de nómina de la primera quincena, el sistema descarga un archivo vacío.'),
  ('SW-07', 'Mapeo de conceptos', 'Correspondencia entre los conceptos de MyIntelli (horas extra, recargos, novedades) y los códigos del software de nómina.', 'El recargo dominical sale en el archivo con el código del recargo nocturno porque los conceptos quedaron cruzados en la tabla de homologación.'),
  ('SW-07', 'Diferencias entre WFM y nómina', 'Los valores calculados en MyIntelli no coinciden con lo que finalmente liquidó nómina.', 'Para 20 empleados MyIntelli reporta 12 horas extra y nómina pagó 8; se valida si hubo ajustes manuales en nómina o un problema en el archivo.'),
  ('SW-07', 'Error de carga', 'El archivo se generó, pero el software de nómina lo rechaza al importarlo.', 'El software de nómina del cliente rechaza el archivo por ''formato de fecha inválido'' en la columna de novedades.'),
  ('SW-08', 'Empleado', 'Datos del empleado incompletos, errados o desactualizados (documento, ingreso, retiro, área, jefe).', 'Empleado retirado hace un mes sigue activo en la plataforma y aparece todos los días como ausente.'),
  ('SW-08', 'Centro de costo', 'Centro de costo faltante o errado, que afecta reportes y la distribución en nómina.', 'Las horas extra del personal de mantenimiento se cargan al centro de costo de producción.'),
  ('SW-08', 'Sede', 'Creación o corrección de sedes y su información (dirección, equipos, calendario).', 'Se abrió una sede nueva y no existe en MyIntelli, por lo que no se le pueden asignar equipos ni empleados.'),
  ('SW-08', 'Cargo', 'Cargo faltante o errado que afecta las reglas, turnos o permisos asociados.', 'Los conductores quedaron con cargo ''Auxiliar'' y se les aplica la regla de horas extra del personal administrativo.'),
  ('SW-08', 'Calendario de festivos', 'Festivos o días especiales no cargados, o mal cargados, en el calendario de la plataforma.', 'El festivo del lunes 12 de octubre no estaba en el calendario y las horas trabajadas ese día se liquidaron como ordinarias.'),
  ('SW-09', 'No marca desde el móvil', 'La app abre, pero no registra la marcación o da error al enviarla.', 'Asesores comerciales en campo reciben ''error de conexión'' al marcar desde la app, aunque tienen datos móviles activos.'),
  ('SW-09', 'Ubicación fuera de geocerca', 'La app rechaza la marcación porque el GPS ubica al empleado fuera del perímetro permitido.', 'Técnicos que marcan en la portería de una obra son rechazados: la geocerca quedó centrada en la oficina administrativa, a 800 m.'),
  ('SW-09', 'Problema de instalación', 'La app no se descarga, no instala o no es compatible con el celular del empleado.', 'La app no aparece en la tienda para celulares Android con una versión antigua del sistema operativo.'),
  ('SW-10', 'Error o bug', 'Comportamiento incorrecto y repetible de una función, que no se explica por configuración ni por datos.', 'Al guardar un cambio de turno la plataforma muestra ''Error 500'' y el cambio no queda; le ocurre a todos los usuarios.'),
  ('SW-10', 'Lentitud', 'La plataforma responde, pero con tiempos de carga anormales.', 'Los lunes en la mañana MyIntelli tarda más de 2 minutos en abrir el módulo de marcaciones.'),
  ('SW-10', 'Indisponibilidad', 'La plataforma no está accesible para los usuarios (caída total o parcial del servicio).', 'Ningún usuario del cliente puede ingresar a MyIntelli desde las 8:00 a. m.; la página no carga desde ninguna red.'),
  ('GEN-01', 'Desconocimiento del usuario', 'Lo reportado como falla es en realidad un uso incorrecto por falta de conocimiento.', 'Un supervisor reporta que ''el sistema no calcula las extra'', pero no había aprobado las solicitudes pendientes en su bandeja.'),
  ('GEN-01', 'Consulta de cómo hacer', 'El usuario pregunta el paso a paso de una función.', 'La nueva analista de RR. HH. pregunta cómo cargar vacaciones de forma masiva desde Excel.'),
  ('GEN-02', 'Consulta de política', 'Preguntas sobre condiciones del servicio, garantía, tiempos de atención o alcance del contrato.', 'El cliente pregunta si el cambio del adaptador de corriente está cubierto por la garantía del equipo.'),
  ('GEN-02', 'Estado de un caso', 'Seguimiento a un ticket ya abierto. Idealmente se registra en el caso original y no como ticket nuevo.', 'La jefe de RR. HH. llama para saber cuándo irá el técnico a revisar el equipo reportado el lunes.'),
  ('GEN-03', 'Nueva regla', 'Configurar una regla de cálculo o de validación que hoy no existe.', 'El cliente quiere que las horas extra que superen 2 diarias requieran también la aprobación del gerente, no solo del jefe directo.'),
  ('GEN-03', 'Nuevo campo o funcionalidad', 'Agregar un campo, pantalla o capacidad que la plataforma no tiene. Puede requerir al fabricante.', 'El cliente solicita que la app móvil tome una foto al marcar como evidencia adicional.'),
  ('GEN-03', 'Ajuste de proceso', 'Cambiar la forma en que se opera un flujo existente (pasos, responsables, frecuencia).', 'El cliente quiere pasar el cierre de novedades de quincenal a semanal y que IC ajuste la configuración y capacite a los supervisores.'),
  ('GEN-04', 'Decisión de RR. HH. o nómina (no es falla de la herramienta)', 'La herramienta funciona según lo configurado; el desacuerdo es con una política o decisión interna del cliente.', 'Un empleado reclama que no le pagaron horas extra: el sistema las calculó, pero su jefe no las aprobó, según la política interna.'),
  ('GEN-05', 'Caso duplicado', 'Ya existe un ticket abierto por el mismo problema; se cierra y se referencia el ticket original.', 'Dos supervisores de la misma sede reportan por separado que el equipo de la portería está fuera de línea.'),
  ('GEN-05', 'No reproducible', 'No fue posible replicar ni evidenciar la falla reportada.', 'El usuario reporta que la plataforma ''se cerró sola'', pero en la sesión remota todo funciona y no hay registro del error.'),
  ('GEN-05', 'Usuario no responde', 'Se cierra después de los intentos de contacto definidos en el protocolo, sin respuesta del cliente.', 'Se pidió al cliente la lista de empleados afectados y, después de 3 seguimientos, no hubo respuesta.'),
  ('GEN-05', 'Fuera de alcance', 'La solicitud no está cubierta por el contrato o por el servicio de IC.', 'El cliente pide revisar la red Wi-Fi de toda la planta, un servicio no incluido en el soporte de IC (se puede cotizar aparte).');

-- 2313-CAT-OPE: campos de cierre
insert into public.cat_cierre (campo, opcion, definicion, ejemplo, orden) values
  ('CAUSA_RAIZ', 'Usuario', 'Error u omisión de quien usa el equipo o la plataforma.', 'El supervisor no aprobó las horas extra antes del cierre de nómina.', 1),
  ('CAUSA_RAIZ', 'Configuración', 'Parámetro mal definido en el equipo o en la plataforma.', 'La tolerancia de entrada estaba en 0 minutos y no en 5.', 2),
  ('CAUSA_RAIZ', 'Dato maestro', 'Información base errada o desactualizada (empleado, sede, cargo, centro de costo, festivos).', 'Empleado retirado que seguía activo en MyIntelli.', 3),
  ('CAUSA_RAIZ', 'Dispositivo', 'Falla física o de firmware del biométrico.', 'Sensor de huella rayado en el equipo de planta.', 4),
  ('CAUSA_RAIZ', 'Software (fabricante)', 'Defecto de la plataforma que solo puede corregir el dueño del software.', '''Error 500'' al guardar cambios de turno, confirmado por el fabricante.', 5),
  ('CAUSA_RAIZ', 'Integración', 'Falla en el intercambio de datos con nómina u otro sistema del cliente.', 'Conceptos cruzados en la homologación con el software de nómina.', 6),
  ('CAUSA_RAIZ', 'Proceso del cliente', 'Política o decisión interna del cliente.', 'El cliente no paga horas extra sin aprobación previa del jefe.', 7),
  ('CAUSA_RAIZ', 'Infraestructura o red del cliente', 'Red, energía, internet o equipos de TI que son responsabilidad del cliente.', 'Cambio de router sin reservar la IP del biométrico.', 8),
  ('TIPO_SOLUCION', 'Orientación al usuario', 'Se explica o capacita al usuario; no se cambia nada en el equipo ni en la plataforma.', 'Se mostró al supervisor cómo aprobar desde su bandeja.', 1),
  ('TIPO_SOLUCION', 'Ajuste de configuración', 'Se corrige un parámetro del equipo o de la plataforma.', 'Se configuró la franja nocturna desde las 7:00 p. m.', 2),
  ('TIPO_SOLUCION', 'Corrección de datos', 'Se corrigen o cargan datos maestros, marcaciones o novedades.', 'Se inactivó al empleado retirado y se recalculó el periodo.', 3),
  ('TIPO_SOLUCION', 'Reparación o reemplazo de equipo', 'Intervención física, cambio de piezas o cambio del equipo.', 'Se cambió el adaptador de corriente y se instaló un regulador.', 4),
  ('TIPO_SOLUCION', 'Solución temporal (workaround)', 'Se habilita una alternativa mientras llega la solución definitiva. El caso debe tener seguimiento.', 'Se habilitó marcación con tarjeta mientras llega el repuesto del lector.', 5),
  ('TIPO_SOLUCION', 'Escalado a fabricante', 'Se traslada al dueño del software (N3) porque está fuera del alcance de IC.', 'Se escaló con evidencias el error de exportación de reportes.', 6),
  ('TIPO_SOLUCION', 'Sin solución / fuera de alcance', 'Se cierra sin intervención técnica porque no aplica o no está cubierto.', 'Revisión de la red Wi-Fi del cliente, no incluida en el contrato.', 7),
  ('NIVEL_RESOLVIO', 'N1', 'Primer nivel de IC: registro, diagnóstico inicial y soluciones conocidas (orientación, contraseñas, consultas).', 'Restablecer la contraseña de un supervisor.', 1),
  ('NIVEL_RESOLVIO', 'N2', 'Segundo nivel de IC (técnico o especialista): configuración, datos, hardware y visitas en sitio.', 'Reconfigurar en sitio la red de un biométrico.', 2),
  ('NIVEL_RESOLVIO', 'N3 (fabricante)', 'Dueño del software: defectos, desarrollos y fallas de la plataforma.', 'Corrección de un error en el cálculo de recargos.', 3),
  ('ALCANCE', 'Individual', 'Afecta a una sola persona.', 'Un empleado no puede marcar con su huella.', 1),
  ('ALCANCE', 'Grupo o área', 'Afecta a varios empleados, a un área o a un turno.', 'Todo el turno noche quedó sin la salida descargada.', 2),
  ('ALCANCE', 'Sede', 'Afecta a toda una sede o ubicación.', 'El único biométrico de la sede está fuera de línea.', 3),
  ('ALCANCE', 'Toda la operación', 'Afecta a todo el cliente.', 'La plataforma no está disponible para ningún usuario del cliente.', 4),
  ('KB', 'Sí, artículo nuevo', 'La solución es repetible y no existe documentación; se crea un artículo en la base de conocimiento.', 'Primer caso de geocerca mal centrada: se documenta el paso a paso.', 1),
  ('KB', 'Sí, actualizar existente', 'Ya existe un artículo, pero está incompleto o desactualizado.', 'Se agrega al artículo de sincronización el caso de IP cambiada por router nuevo.', 2),
  ('KB', 'No', 'Caso puntual que no deja conocimiento reutilizable.', 'Caso duplicado cerrado con referencia al original.', 3);

-- 2300-MAN-OPE §18 y 2305-FOR-OPE §2
insert into public.cat_listas (lista, valor, orden) values
  ('RAZON_CIERRE', 'Solución confirmada por el cliente', 1),
  ('RAZON_CIERRE', 'Solución aplicada sin observaciones en 3 días hábiles', 2),
  ('RAZON_CIERRE', 'Falta de respuesta del cliente', 3),
  ('RAZON_CANCELACION', 'Duplicado', 1),
  ('RAZON_CANCELACION', 'Error de registro', 2),
  ('RAZON_CANCELACION', 'Solicitud retirada', 3),
  ('RAZON_CANCELACION', 'Fuera de alcance', 4),
  ('EQUIPO_SERVICIO', 'Biométrico', 1),
  ('EQUIPO_SERVICIO', 'Plataforma T&A', 2),
  ('EQUIPO_SERVICIO', 'Otro', 3),
  ('MOTIVO_ESPERA', 'FABRICANTE', 1),
  ('MOTIVO_ESPERA', 'PROVEEDOR', 2),
  ('MOTIVO_ESPERA', 'OTRA_AREA', 3),
  ('MOTIVO_ESPERA', 'TECNICO', 4);

-- 2302-ACU-OPE §7–9: minutos dentro del horario de soporte (1 día hábil = 9 h = 540 min).
-- Consulta, Cambio y Problema quedan sin tiempos hasta que se definan (2312-MAN-OPE §7.1).
insert into public.sla_politicas (tipo, prioridad, respuesta_min, resolucion_min, despacho_min) values
  ('INCIDENTE', 'CRITICA',  30,  240,  240),
  ('INCIDENTE', 'ALTA',     60,  480,  480),
  ('INCIDENTE', 'MEDIA',   240, 1440, 1440),
  ('INCIDENTE', 'BAJA',    480, 4320, 2880),
  ('SOLICITUD', 'ALTA',    240, 1440, null),
  ('SOLICITUD', 'MEDIA',   480, 2880, null),
  ('SOLICITUD', 'BAJA',   1440, 2700, null);

-- 2312-MAN-OPE: parámetros de la app
insert into public.parametros (clave, valor, descripcion) values
  ('marca', '{"nombre": "Ideas Control Equipos y Soluciones S.A.S.", "nombre_corto": "Ideas Control", "logo": "/ideascontrol/assets/ideascontrol.webp", "web": "https://ideascontrol.com"}', 'Marca que muestran la app, los correos y la encuesta (no se escribe en el código)'),
  ('dominios_personal', '["ideascontrol.com"]', 'Dominios de correo del personal que puede ser agente'),
  ('zona_horaria', '"America/Bogota"', 'Todos los cálculos de negocio se hacen en esta zona (§7.2)'),
  ('horario_soporte', '{"dias": [1,2,3,4,5], "inicio": "08:00", "fin": "17:00"}', 'Lunes a viernes 8:00 a 5:00 (2302-ACU-OPE §4); 1 = lunes'),
  ('dias_habiles_resuelto', '3', 'Días hábiles que espera un ticket en Resuelto antes de cerrarse solo (§6.5)'),
  ('alerta_sla_pct', '0.75', 'Porcentaje del SLA consumido que marca riesgo y avisa (§6.4 y §7.3)'),
  ('aviso_sin_asignar_min', '120', 'Minutos en horario de soporte para avisar al Director un ticket sin asignar (§6.4)'),
  ('espera_cliente', '{"recordatorio_1": 1, "recordatorio_2": 2, "cierre": 3, "dias": "CALENDARIO"}', 'Política de Esperando Cliente (2300-MAN-OPE §18.1); por definir si pasa a días hábiles'),
  ('matriz_prioridad', '{"ALTO": {"ALTA": "CRITICA", "MEDIA": "ALTA", "BAJA": "MEDIA"}, "MEDIO": {"ALTA": "ALTA", "MEDIA": "MEDIA", "BAJA": "BAJA"}, "BAJO": {"ALTA": "MEDIA", "MEDIA": "BAJA", "BAJA": "BAJA"}}', 'Impacto × urgencia (2300-MAN-OPE §7)');

-- 2308-FOR-OPE: encuesta CSAT versión 1 (vigente)
insert into public.encuesta_versiones (numero, estado, titulo, introduccion, publicada_en) values
  (1, 'VIGENTE', 'Encuesta de satisfacción del servicio – Ideas Control Equipos y Soluciones S.A.S.',
   'Gracias por confiar en nosotros. Tu opinión nos ayuda a mejorar. Responder te tomará menos de 1 minuto.', now());

insert into public.encuesta_preguntas (version_id, seccion, orden, texto, tipo, opciones, obligatoria, es_satisfaccion, alerta_si)
select v.id, p.seccion, p.orden, p.texto, p.tipo, p.opciones::jsonb, p.obligatoria, p.es_satisfaccion, p.alerta_si::jsonb
from public.encuesta_versiones v,
(values
  ('A. Datos del caso', 1, 'N° de ticket', 'PRECARGADO', '{"campo": "ticket"}', false, false, null),
  ('A. Datos del caso', 2, 'Empresa / cliente', 'PRECARGADO', '{"campo": "empresa"}', false, false, null),
  ('A. Datos del caso', 3, 'Nombre del contacto', 'PRECARGADO', '{"campo": "contacto"}', false, false, null),
  ('A. Datos del caso', 4, 'Fecha de cierre del servicio', 'PRECARGADO', '{"campo": "fecha_cierre"}', false, false, null),
  ('A. Datos del caso', 5, 'Técnico que atendió', 'PRECARGADO', '{"campo": "tecnico"}', false, false, null),
  ('A. Datos del caso', 6, 'Tipo de servicio', 'PRECARGADO', '{"campo": "tipo_servicio"}', false, false, null),
  ('B. Satisfacción general', 1, 'En general, ¿qué tan satisfecho estás con el servicio recibido?', 'ESCALA_1_5', '{"min": "Muy insatisfecho", "max": "Muy satisfecho"}', true, true, '[1, 2]'),
  ('C. Razón de tu calificación', 1, '¿Cuál es la razón principal de tu calificación?', 'TEXTO', null, false, false, null),
  ('D. Evaluación de la atención', 1, 'Tiempo de respuesta a tu reporte', 'ESCALA_1_5', null, false, false, null),
  ('D. Evaluación de la atención', 2, 'Tiempo de solución del caso', 'ESCALA_1_5', null, false, false, null),
  ('D. Evaluación de la atención', 3, 'Conocimiento técnico del personal', 'ESCALA_1_5', null, false, false, null),
  ('D. Evaluación de la atención', 4, 'Amabilidad y comunicación', 'ESCALA_1_5', null, false, false, null),
  ('D. Evaluación de la atención', 5, 'Claridad de la información recibida', 'ESCALA_1_5', null, false, false, null),
  ('D. Evaluación de la atención', 6, '¿Tu caso o servicio quedó solucionado?', 'OPCION', '["Sí", "No", "Parcialmente"]', false, false, '["No"]'),
  ('D. Evaluación de la atención', 7, '¿Deseas que te contactemos para conversar sobre tu experiencia?', 'SI_NO', '["Sí", "No"]', false, false, '["Sí"]'),
  ('E. Comentarios adicionales', 1, '¿Qué podríamos hacer para mejorar nuestro servicio?', 'TEXTO', null, false, false, null)
) as p(seccion, orden, texto, tipo, opciones, obligatoria, es_satisfaccion, alerta_si)
where v.numero = 1;
