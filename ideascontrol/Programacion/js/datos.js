/* =====================================================================
   APP-106 · Programación — datos y reglas de programación
   Listas: OPE_Tecnicos, OPE_Tipos, OPE_Actividades (+ SYS_Festivos, SYS_Accesos)
   Las reglas de validación son las mismas del Excel 2506-MAN-OPE (columna Validación).
   ===================================================================== */
window.Ope = (function () {
  const G = IC.graph;
  const D = {
    tecnicos: [], personal: [], tipos: [], festivos: {}, meses: {}, empresas: null
  };

  const ESTADOS = [['PROGRAMADO', 'Programado'], ['CONFIRMADO', 'Confirmado'], ['ESPERA_CLIENTE', 'Espera cliente'], ['ESPERA_INTERNA', 'Espera interna'], ['ESPERA_PROVEEDOR', 'Espera proveedor'], ['EJECUTADO', 'Ejecutado'], ['REPROGRAMADO', 'Reprogramado'], ['CANCELADO', 'Cancelado']];
  const ESTADOS_ANTES = { STANDBY: 'Stand By' };   // ya no se usa: solo para mostrar registros anteriores
  const ESPERAS = ['ESPERA_CLIENTE', 'ESPERA_INTERNA', 'ESPERA_PROVEEDOR', 'STANDBY'];
  const VINCULOS = [['IDEAS_CONTROL', 'Ideas Control'], ['TECNICO_CAMPO', 'Técnico de campo']];
  // Personal administrativo: está en OPE_Tecnicos solo para Novedades del personal; no se programa ni aparece en la Programación
  const ADMINISTRATIVO = 'ADMINISTRATIVO';
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  // ---------- Fechas (siempre texto yyyy-mm-dd, sin zona horaria) ----------
  const dia = (v) => String(v || '').slice(0, 10);
  const pad = (n, l) => String(n).padStart(l || 2, '0');
  function hoy() { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function aFecha(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); }
  function deFecha(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function sumar(s, n) { const d = aFecha(s); d.setDate(d.getDate() + n); return deFecha(d); }
  function dow(s) { const g = aFecha(s).getDay(); return g === 0 ? 7 : g; }          // 1 = lunes … 7 = domingo
  function lunesDe(s) { return sumar(s, 1 - dow(s)); }
  const ym = (s) => s.slice(0, 7);
  function finDeMes(y, m) { return y + '-' + pad(m) + '-' + pad(new Date(y, m, 0).getDate()); }
  function esFestivo(s) { return !!D.festivos[s]; }
  function esHabil(s) { return dow(s) <= 5 && !esFestivo(s); }
  function diasHabilesMes(y, m) {
    const out = []; let s = y + '-' + pad(m) + '-01'; const fin = finDeMes(y, m);
    while (s <= fin) { if (esHabil(s)) out.push(s); s = sumar(s, 1); }
    return out;
  }
  function textoFecha(s, conDia) {
    if (!s) return '';
    const d = aFecha(s);
    return (conDia ? DIAS[dow(s) - 1] + ' ' : '') + d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3).toLowerCase() + ' ' + d.getFullYear();
  }

  // ---------- Catálogos ----------
  // Los catálogos se vuelven a leer si tienen más de 1 minuto (cambios hechos en Administración desde otra pestaña o por otra persona)
  let catalogosEn = 0;
  async function catalogosFrescos(seg) { if (Date.now() - catalogosEn > (seg == null ? 60 : seg) * 1000) { try { await cargarCatalogos(); } catch (e) { /* se valida con lo que hay */ } } }
  async function cargarCatalogos() {
    catalogosEn = Date.now();
    const [tec, tip, fes] = await Promise.all([
      G.items('OPE_Tecnicos'), G.items('OPE_Tipos'), G.items('SYS_Festivos', { top: 999 }).catch(() => [])
    ]);
    D.personal = tec.sort((a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99) || String(a.nombre).localeCompare(b.nombre));
    D.tecnicos = D.personal.filter((t) => t.vinculacion !== ADMINISTRATIVO);
    D.tipos = tip.sort((a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99));
    D.festivos = {}; fes.forEach((f) => { D.festivos[dia(f.fecha || f.Title)] = f.descripcion || 'Festivo'; });
  }
  const tec = (id) => D.personal.find((t) => t.Title === id) || null;
  const tipo = (cod) => D.tipos.find((t) => t.Title === cod) || null;
  const habilidades = (t) => String((t && t.habilidades) || '').toUpperCase().split(/[;,\s]+/).filter(Boolean);
  const puede = (t, cod) => habilidades(t).indexOf(String(cod || '').trim().toUpperCase()) >= 0;
  const usaEquipos = (cod) => { const t = tipo(cod); return !!(t && Number(t.max_equipos) > 0); };
  const diasPref = (t) => String((t && t.dias_preferentes) || '').split(/[;,\s]+/).filter(Boolean).map(Number);
  const tecnicosActivos = () => D.tecnicos.filter((t) => t.estado !== 'INACTIVO');
  const tecnicosIC = () => tecnicosActivos().filter((t) => t.vinculacion === 'IDEAS_CONTROL');
  const nombreTec = (id) => { const t = tec(id); return t ? t.nombre : (id || '— sin técnico —'); };
  const nombreTipo = (cod) => { const t = tipo(cod); return t ? t.nombre : (cod || '—'); };
  const nombreEstado = (e) => (ESTADOS.find((x) => x[0] === e) || [e, ESTADOS_ANTES[e] || e])[1];

  // ---------- Actividades (se cargan por mes y se guardan en memoria) ----------
  function normalizar(a) { a.fecha = dia(a.fecha); a.equipos = a.equipos === null || a.equipos === undefined || a.equipos === '' ? '' : Number(a.equipos); return a; }
  async function cargarMes(clave, forzar) {
    if (D.meses[clave] && !forzar) return D.meses[clave];
    const [y, m] = clave.split('-').map(Number);
    const desde = clave + '-01T00:00:00Z', hasta = finDeMes(y, m) + 'T23:59:59Z';
    const r = await G.items('OPE_Actividades', { filtro: "fields/fecha ge '" + desde + "' and fields/fecha le '" + hasta + "'", top: 999 });
    D.meses[clave] = r.map(normalizar);
    // Outlook: al cargar el mes actual o uno futuro, se ponen al día las citas que organiza esta persona (sin esperar)
    if (window.IC && IC.outlook && clave >= ym(hoy())) IC.outlook.revisar(D.meses[clave]).then((x) => (x.cambiadas || []).forEach((id) => refrescar(id).catch(() => {}))).catch(() => {});
    return D.meses[clave];
  }
  // ---------- Outlook (shared/js/outlook.js): la cita de la actividad en el calendario del técnico ----------
  // Se lee otra vez la actividad para que la memoria tenga la versión nueva (si no, el siguiente guardado choca con el cambio de Outlook)
  async function refrescar(id) { const n = (await G.items('OPE_Actividades', { filtro: "fields/Title eq '" + String(id).replace(/'/g, "''") + "'", top: 1 }))[0]; if (n) recordar(n); return n; }
  function aOutlook(ids) {
    if (!(window.IC && IC.outlook)) return;
    IC.outlook.publicar(ids).then((out) => out.forEach((x) => { if (['creada', 'actualizada', 'cancelada'].indexOf(x[1]) >= 0) refrescar(x[0]).catch(() => {}); })).catch(() => {});
  }
  async function cargarRango(desde, hasta, forzar) {
    const claves = []; let s = desde.slice(0, 7) + '-01';
    while (ym(s) <= ym(hasta)) { claves.push(ym(s)); const [y, m] = ym(s).split('-').map(Number); s = (m === 12 ? (y + 1) + '-01' : y + '-' + pad(m + 1)) + '-01'; }
    await Promise.all(claves.map((c) => cargarMes(c, forzar)));
  }
  function delRango(desde, hasta) {
    const out = [];
    Object.keys(D.meses).forEach((k) => D.meses[k].forEach((a) => { if (a.fecha >= desde && a.fecha <= hasta) out.push(a); }));
    return out.sort(orden);
  }
  function orden(a, b) {
    return a.fecha.localeCompare(b.fecha) || (a.tipo === 'OFI' ? -1 : b.tipo === 'OFI' ? 1 : 0) ||
      String(a.hora_inicio || '99').localeCompare(String(b.hora_inicio || '99')) || nombreTec(a.tecnico_id).localeCompare(nombreTec(b.tecnico_id));
  }
  const delDia = (s) => (D.meses[ym(s)] || []).filter((a) => a.fecha === s);
  // En espera (cliente, interna o proveedor): queda quieta, no ocupa al técnico ni cuenta en la carga
  const activa = (a) => a.estado !== 'CANCELADO' && a.estado !== 'REPROGRAMADO' && ESPERAS.indexOf(a.estado) < 0;
  const buscar = (id) => { for (const k of Object.keys(D.meses)) { const a = D.meses[k].find((x) => x.Title === id); if (a) return a; } return null; };
  // Mantiene la memoria al día después de guardar
  function recordar(a) {
    normalizar(a);
    Object.keys(D.meses).forEach((k) => { D.meses[k] = D.meses[k].filter((x) => x.Title !== a.Title); });
    if (D.meses[ym(a.fecha)]) D.meses[ym(a.fecha)].push(a);
  }

  // ---------- Reglas de programación ----------
  // Carga del día de un técnico = Σ equipos / máximo del tipo (instalación 3, mantenimiento 4…). Nunca más de 100 %.
  function cargaDia(tecId, lista) {
    return lista.filter((x) => x.tecnico_id === tecId && activa(x) && usaEquipos(x.tipo))
      .reduce((s, x) => s + (Number(x.equipos) || 0) / Number(tipo(x.tipo).max_equipos), 0);
  }

  /**
   * Valida una actividad contra las demás del mismo día.
   * propuesta: actividad (guardada o en edición). otras: actividades del día (opcional).
   * Devuelve { errores: [], avisos: [], carga }
   */
  function validar(a, otras) {
    const out = { errores: [], avisos: [], carga: null };
    if (!a || !a.fecha || !activa(a)) return out;
    const E = (t) => out.errores.push(t), W = (t) => out.avisos.push(t);
    const base = (otras || delDia(a.fecha)).filter((x) => x.Title !== a.Title && activa(x));
    const dd = base.concat([a]);                                  // el día completo, con la propuesta
    const t = tec(a.tecnico_id), tp = tipo(a.tipo), wd = dow(a.fecha);
    const mismos = a.tecnico_id ? dd.filter((x) => x.tecnico_id === a.tecnico_id) : [a];

    // Un turno de oficina sin técnico se deja así a propósito (oficina sin técnico ese día): no es conflicto
    const ofiVacio = a.tipo === 'OFI' && !a.tecnico_id;
    if ((!a.tecnico_id && !ofiVacio) || !a.tipo) E('Faltan técnico o tipo');
    if (t && t.estado === 'INACTIVO') E('Técnico inactivo');
    if (tp && tp.estado === 'INACTIVO') E('Tipo de actividad inactivo');
    if (esFestivo(a.fecha) && !a.autorizado) E('Fecha festiva (' + D.festivos[a.fecha] + ')');
    if (a.tipo !== 'AUS' && wd > 5 && !a.autorizado) E('Fin de semana');
    if (a.tipo === 'OFI' && t && t.vinculacion !== 'IDEAS_CONTROL') E('Solo los técnicos de Ideas Control rotan en oficina');
    if (a.tipo === 'OFI' && a.tecnico_id && dd.filter((x) => x.tipo === 'OFI' && x.tecnico_id).length > 1) E('Más de un técnico de turno ese día (los técnicos sin asignación no se registran como Oficina)');
    if (a.tipo && a.tipo !== 'OFI' && t && !puede(t, a.tipo)) { E(t.nombre + ' no realiza ' + nombreTipo(a.tipo) + ' (' + a.tipo + ')'); out.faltaHab = { tecnico: t.Title, tipo: a.tipo }; }
    if (t && t.vinculacion === 'TECNICO_CAMPO' && /bogot/.test(IC.ui.norm(a.ciudad))) E('Técnico de campo solo para trabajos fuera de Bogotá');
    if (usaEquipos(a.tipo) && !(Number(a.equipos) >= 1)) E('Indique la cantidad de equipos');
    if (a.tipo === 'INV' && dd.filter((x) => x.tipo === 'INV').length < 2) E('El inventario debe programarse con más de 1 técnico ese día');
    if (usaEquipos(a.tipo) && a.tecnico_id) {
      out.carga = cargaDia(a.tecnico_id, dd);
      if (out.carga > 1.0001) E('Carga del día ' + Math.round(out.carga * 100) + ' % (máximo 100 %)');
    }
    if (t && t.vinculacion === 'IDEAS_CONTROL' && a.tipo !== 'AUS') {
      const noAus = mismos.filter((x) => x.tipo !== 'AUS');
      if (noAus.length > 1 && noAus.some((x) => !usaEquipos(x.tipo))) {
        // Se permite si otro técnico de Ideas Control está sin asignar ese día (capacidad libre para cubrir la oficina o el trabajo)
        const libres = tecnicosIC().filter((o) => o.Title !== a.tecnico_id && !dd.some((x) => x.tecnico_id === o.Title));
        const oficina = noAus.some((x) => x.tipo === 'OFI');
        // Cualquier tipo se puede agendar: varias asignaciones el mismo día son solo un aviso para revisar
        W('Varias asignaciones el mismo día para ' + t.nombre + ' (' + noAus.map((x) => x.tipo).join(', ') + '). ' + (libres.length ? (oficina ? 'La oficina la puede cubrir: ' : 'Hay capacidad libre en: ') + libres.map((o) => o.nombre).join(', ')
          : 'No hay otro técnico de Ideas Control sin asignar ese día' + (oficina ? ' para cubrir la oficina.' : '.')));
      }
    }
    if (a.tecnico_id && a.tipo !== 'AUS' && mismos.some((x) => x.tipo === 'AUS')) E('El técnico tiene ausencia ese día');
    if (a.tecnico_id && a.tipo === 'AUS' && mismos.some((x) => x.tipo !== 'AUS')) E('Tiene asignaciones durante su ausencia');

    if (ofiVacio) W('Turno de oficina sin técnico (definido así)');
    if (tp && wd <= 5 && diasPref(tp).length && diasPref(tp).indexOf(wd) < 0) W('Día no preferente para ' + tp.nombre);
    if (usaEquipos(a.tipo) && a.tecnico_id) {
      const ciudades = new Set(mismos.filter((x) => usaEquipos(x.tipo)).map((x) => IC.ui.norm(x.ciudad).trim()));
      if (ciudades.size > 1) W('Revisar distancia: visitas en ciudades distintas este día');
    }
    return out;
  }

  // Etiqueta corta, igual a la del Excel: "LR · INS ×2 · CLIENTE"
  function etiqueta(a) {
    const t = tec(a.tecnico_id);
    if (a.tipo === 'OFI' && !a.tecnico_id) return 'OFI · sin técnico';
    return (t ? t.iniciales : '??') + ' · ' + (a.tipo || '?') + (usaEquipos(a.tipo) && Number(a.equipos) > 1 ? ' ×' + a.equipos : '') +
      ((a.sitio || a.cliente) && a.tipo !== 'OFI' && a.tipo !== 'AUS' ? ' · ' + String(a.sitio || a.cliente).slice(0, 18) : '');
  }

  // Resumen de un día hábil (rotación de oficina)
  function resumenDia(s) {
    const dd = delDia(s).filter(activa);
    const ofi = dd.filter((x) => x.tipo === 'OFI' && x.tecnico_id);     // un turno sin técnico no cubre la oficina
    const sinAsignar = tecnicosIC().filter((t) => !dd.some((x) => x.tecnico_id === t.Title));
    const campo = dd.filter((x) => x.tipo !== 'OFI' && x.tipo !== 'AUS');
    const ausentes = dd.filter((x) => x.tipo === 'AUS');
    return { fecha: s, oficina: ofi, sinAsignar, campo, ausentes, vacio: dd.some((x) => x.tipo === 'OFI' && !x.tecnico_id),
      estado: ofi.length > 1 ? 'VARIOS' : ofi.length === 1 ? 'OK' : dd.some((x) => x.tipo === 'OFI' && !x.tecnico_id) ? 'VACIO' : 'SIN' };
  }

  // ---------- Empresas de la app Comercial (fuente única de clientes) ----------
  async function empresas() {
    if (D.empresas) return D.empresas;
    try { D.empresas = (await G.items('MAE_Empresas', { top: 5000 })).filter((e) => e.estado !== 'INACTIVO'); }
    catch (e) { D.empresas = []; }
    return D.empresas;
  }

  // ---------- Guardar ----------
  async function auditar(entidad, registro, accion, antes, despues) {
    try {
      const n = await G.siguiente('EVT');
      await G.crear('SYS_Auditoria', { Title: 'EVT-' + pad(n, 8), fecha_hora: new Date().toISOString(), usuario_id: App.usuario.usuario_id, app_id: CFG.app.id,
        entidad, registro_id: registro, accion, antes: antes ? JSON.stringify(antes) : '', despues: despues ? JSON.stringify(despues) : '' });
    } catch (e) { console.warn('Auditoría no registrada', e); }
  }
  const CAMPOS_ACT = ['fecha', 'tecnico_id', 'tipo', 'cliente', 'empresa_id', 'ciudad', 'equipos', 'hora_inicio', 'ticket_os', 'estado', 'observaciones', 'reprograma_de', 'autorizado', 'motivo_cambio', 'origen', 'sitio', 'sede', 'direccion', 'pry_id', 'pry_tarea', 'tar_id', 'proveedor', 'oc'];
  function soloCampos(o) { const r = {}; CAMPOS_ACT.forEach((k) => { if (o[k] !== undefined) r[k] = o[k]; }); return r; }

  // Cliente principal = quien contrata y paga (p. ej. Casa Limpia) · sitio = cliente final donde se instala
  function sitiosConocidos(cliente) {
    const c = IC.ui.norm(cliente), propios = new Set(), otros = new Set();
    Object.keys(D.meses).forEach((k) => D.meses[k].forEach((a) => {
      if (!a.sitio) return;
      (c && IC.ui.norm(a.cliente) === c ? propios : otros).add(a.sitio);
    }));
    return Array.from(propios).sort().concat(Array.from(otros).filter((x) => !propios.has(x)).sort());
  }
  // Sedes de clientes finales (OPE_Sedes): Title = código de sede
  async function sedes(forzar) {
    if (D.sedes && !forzar) return D.sedes;
    try { D.sedes = (await G.items('OPE_Sedes', { top: 2000 })).filter((x) => x.estado_fila !== 'INACTIVO'); } catch (e) { D.sedes = []; D.sedesError = e; }
    return D.sedes;
  }
  // Si falta la columna nueva en SharePoint, se explica qué hacer
  function explicarColumna(e) {
    if (/\bsede\b/i.test(String(e && e.message)) && /recogni|reconoc|not found|no existe|does not exist/i.test(String(e.message)))
      return new Error('Falta actualizar las listas de SharePoint (columna «sede»). Abra el Instalador (Programacion/Instalador/) y haga clic en «Crear estructura».');
    if (/sitio/i.test(String(e && e.message)) && /recogni|reconoc|not found|no existe|does not exist/i.test(String(e.message)))
      return new Error('Falta actualizar las listas de SharePoint (columna «sitio»). Abra el Instalador (Programacion/Instalador/) y haga clic en «Crear estructura».');
    if (/proveedor/i.test(String(e && e.message)) && /recogni|reconoc|not found|no existe|does not exist/i.test(String(e.message)))
      return new Error('Falta actualizar las listas de SharePoint (columna «proveedor» de la agenda). Abra el Instalador (Programacion/Instalador/) y haga clic en «Crear estructura».');
    if (/\boc\b/i.test(String(e && e.message)) && /recogni|reconoc|not found|no existe|does not exist/i.test(String(e.message)))
      return new Error('Falta actualizar las listas de SharePoint (columna «oc» de la agenda). Abra el Instalador (Programacion/Instalador/) y haga clic en «Crear estructura».');
    if (/tar_id/i.test(String(e && e.message)))
      return new Error('Falta actualizar las listas de SharePoint (enlace con Gestión de Clientes). Abra el Instalador (Programacion/Instalador/) y haga clic en «Crear estructura».');
    if (/pry_(id|tarea)/i.test(String(e && e.message)))
      return new Error('Falta actualizar las listas de SharePoint (enlace con Proyectos). Abra el Instalador (Programacion/Instalador/) y haga clic en «Crear estructura».');
    return e;
  }
  // ---------- Enlace con Proyectos (APP-114) ----------
  // Una actividad que viene de una tarea de proyecto lleva pry_id y pry_tarea (= clave de la tarea, p. ej. PRY-0001#TA-4-2).
  // Al quedar EJECUTADA, la tarea del proyecto se marca Completada con las notas de la visita y queda en la bitácora del proyecto.
  async function completarTareaProyecto(act) {
    if (!act || !act.pry_tarea) return null;
    const t = (await G.items('PRY_Tareas', { filtro: "fields/Title eq '" + String(act.pry_tarea).replace(/'/g, "''") + "'" }))[0];
    if (!t || ['Completada', 'No aplica', 'Cancelada'].indexOf(t.estado) >= 0) return null;
    const f = dia(act.fecha) > hoy() ? hoy() : dia(act.fecha);
    const nota = act.Title + ' · ' + textoFecha(dia(act.fecha)) + ' · ' + nombreTec(act.tecnico_id) + ': ejecutada en Programación' + (act.observaciones ? '. ' + act.observaciones : '');
    const campos = { estado: 'Completada', porcentaje: 100, fin_real: f, observaciones: (t.observaciones ? t.observaciones + '\n' : '') + nota };
    if (!t.inicio_real) campos.inicio_real = f;
    if (!t.evidencia) campos.evidencia = act.Title;
    await G.actualizar('PRY_Tareas', t._id, campos);
    const cambios = [['Estado', t.estado || '', 'Completada'], ['% avance', t.porcentaje || 0, 100], ['Fin real', t.fin_real ? textoFecha(dia(t.fin_real)) : '', textoFecha(f)]];
    let n = await G.reservar('PRYB', cambios.length);
    for (const c of cambios) {
      await G.crear('PRY_Bitacora', { Title: 'BIT-' + String(n++).padStart(6, '0'), proyecto_id: act.pry_id || String(act.pry_tarea).split('#')[0], tarea_id: t.tarea_id || '', fecha_hora: new Date().toISOString(),
        usuario: (App.usuario && App.usuario.nombre) || '', campo: c[0], anterior: String(c[1]), nuevo: String(c[2]), comentario: 'Sincronizado desde Programación · ' + nota, evidencia: act.Title });
    }
    return t;
  }
  // Actividad enlazada con una tarea de Gestión de Clientes (tar_id): la tarea toma la persona y la fecha
  // de la agenda y deja la nota en su bitácora. Si falla, la actividad queda igual y se avisa.
  const ESTADO_TXT = { PROGRAMADO: 'programada', CONFIRMADO: 'confirmada', EJECUTADO: 'ejecutada', REPROGRAMADO: 'reprogramada', CANCELADO: 'cancelada', ESPERA_CLIENTE: 'en espera del cliente', ESPERA_INTERNA: 'en espera interna', ESPERA_PROVEEDOR: 'en espera del proveedor', STANDBY: 'en stand by' };
  async function sincronizarTarea(act, antes) {
    if (!act || !act.tar_id) return;
    act = Object.assign({}, act, { fecha: dia(act.fecha) });
    const ff = (iso) => textoFecha(dia(iso));
    try {
      const t = (await G.items('TAR_Tareas', { filtro: "fields/Title eq '" + act.tar_id + "'" }))[0];
      if (!t) return;
      const campos = {}, cambios = [];
      const vigente = ['CANCELADO', 'REPROGRAMADO'].indexOf(act.estado) < 0;
      if (!antes && act.reprograma_de) {
        const vieja = Object.keys(D.meses).reduce((r, k) => r || D.meses[k].find((x) => x.Title === act.reprograma_de), null);
        cambios.push('Reprogramada: ' + act.reprograma_de + ' → ' + act.Title + ' · ' + ff(act.fecha) + ' · ' + nombreTec(act.tecnico_id) + (vieja && vieja.motivo_cambio ? '. Razón: ' + vieja.motivo_cambio : ''));
      } else if (!antes) cambios.push('Agendada en la Programación: ' + act.Title + ' · ' + nombreTec(act.tecnico_id) + ' · ' + ff(act.fecha));
      else {
        if (antes.fecha && dia(antes.fecha) !== act.fecha) cambios.push(act.Title + ': fecha ' + ff(antes.fecha) + ' → ' + ff(act.fecha));
        if (antes.tecnico_id !== undefined && antes.tecnico_id !== act.tecnico_id) cambios.push(act.Title + ': persona ' + (nombreTec(antes.tecnico_id) || '—') + ' → ' + (nombreTec(act.tecnico_id) || '—'));
        if (antes.estado && antes.estado !== act.estado) cambios.push(act.Title + ' ' + (ESTADO_TXT[act.estado] || act.estado) + ' en la Programación' + (act.motivo_cambio ? ' (' + act.motivo_cambio + ')' : ''));
        if (antes.hora_inicio !== undefined && (antes.hora_inicio || '') !== (act.hora_inicio || '')) cambios.push(act.Title + ': hora ' + (act.hora_inicio || 'sin hora'));
        if (antes.observaciones !== undefined && (antes.observaciones || '') !== (act.observaciones || '') && act.observaciones) cambios.push(act.Title + ' · observaciones: ' + act.observaciones);
      }
      if (!cambios.length) return;
      // Estado: la tarea refleja el estado de su actividad (REPROGRAMADO no cambia nada: la nueva actividad trae el estado)
      const EST = { PROGRAMADO: 'Programada', CONFIRMADO: 'Programada', EJECUTADO: 'Finalizada', CANCELADO: 'Cancelada', ESPERA_CLIENTE: 'Espera cliente', ESPERA_INTERNA: 'Espera interna', ESPERA_PROVEEDOR: 'Espera proveedor' };
      const nuevoEst = (!antes || antes.estado !== act.estado) ? EST[act.estado] : null;
      if (nuevoEst && t.estado !== nuevoEst && !(nuevoEst === 'Programada' && ['Finalizada', 'Cancelada'].indexOf(t.estado) >= 0 && antes)) {
        campos.estado = nuevoEst;
        if (nuevoEst === 'Finalizada') { campos.progreso = 100; campos.fecha_cierre = hoy(); }
        if (nuevoEst === 'Cancelada') campos.fecha_cierre = hoy();
      }
      if (vigente) {
        const tc = D.tecnicos.find((x) => x.Title === act.tecnico_id);
        if (tc && t.responsable_id !== tc.Title) { campos.responsable = tc.nombre; campos.responsable_id = tc.Title; }
        if (act.fecha && dia(t.fecha_inicio) !== act.fecha) campos.fecha_inicio = act.fecha;
      }
      const ids = String(t.agenda || '').split(/[;,\s]+/).filter(Boolean);
      if (ids.indexOf(act.Title) < 0) campos.agenda = ids.concat([act.Title]).join(';');
      const d = new Date();
      campos.bitacora = pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + '. ' + cambios.join('. ') + '.' + (t.bitacora ? '\n' + t.bitacora : '');
      try { await G.actualizar('TAR_Tareas', t.id || t._id, campos); }
      catch (e) { if (/responsable_id|agenda/i.test(e.message)) { delete campos.responsable_id; delete campos.agenda; await G.actualizar('TAR_Tareas', t.id || t._id, campos); } else throw e; }
    } catch (e) { console.warn(e); IC.ui.aviso('La actividad quedó guardada, pero no se pudo actualizar la tarea ' + act.tar_id + ' (' + IC.ui.mensajeError(e) + ').', 'warn', 8000); }
  }

  const avisoDireccion = () => IC.ui.aviso('La actividad se guardó sin la dirección: falta actualizar la lista. Abra el Instalador IC Apps y haga clic en «Crear estructura».', 'warn', 9000);
  // Regla: ninguna agenda se crea sin una tarea. Toda actividad nace de una tarea de Gestión de Clientes (tar_id)
  // o de Proyectos (pry_tarea). Excepciones: turnos de oficina (OFI) y ausencias (AUS), que no son trabajo para un
  // cliente, y la reprogramación de una actividad que ya existía (reprograma_de), que continúa la misma agenda.
  const SIN_TAREA = ['OFI', 'AUS'];
  const requiereTarea = (a) => SIN_TAREA.indexOf(a && a.tipo) < 0 && !(a && (a.tar_id || a.pry_tarea || a.reprograma_de));
  async function crearActividad(a) {
    if (requiereTarea(a)) throw new Error('Ninguna agenda se crea sin una tarea. Agéndela desde una tarea de Gestión de Clientes o de Proyectos.');
    const n = await G.siguiente('PRG');
    const campos = Object.assign(soloCampos(a), { Title: 'PRG-' + pad(n, 6) });
    if (campos.equipos === '') delete campos.equipos;
    let it;
    try { it = await G.crear('OPE_Actividades', campos); }
    catch (e) {   // sin la columna «direccion» (falta «Crear estructura» en el Instalador): se guarda sin ella
      if (!('direccion' in campos) || !/direccion/i.test(e.message)) throw explicarColumna(e);
      delete campos.direccion; it = await G.crear('OPE_Actividades', campos); avisoDireccion();
    }
    recordar(it);
    await auditar('ACTIVIDAD', it.Title, 'CREAR', null, campos);
    if (campos.tar_id) await sincronizarTarea(Object.assign({}, campos, { fecha: dia(campos.fecha) }), null);
    aOutlook([it.Title]);
    return it;
  }
  // Carga masiva: cuando la fila no trae tarea, primero se crea la tarea en Gestión de Clientes (TAR_Tareas)
  // y después la actividad enlazada a ella. Devuelve el ID de la tarea (T-0000).
  async function crearTareaCliente(p, nota) {
    const n = await G.siguiente('TAR'), id = 'T-' + pad(n, 4), d = new Date();
    const campos = { Title: id, orden: n, cliente_id: p.empresa_id || 'INTERNO', cliente_nombre: p.empresa_id ? p.cliente : 'Ideas Control (interno)',
      item: nombreTipo(p.tipo) + (p.sitio ? ' · ' + p.sitio : '') + (p.observaciones ? ': ' + p.observaciones : ''),
      responsable: p.tecnico_id ? nombreTec(p.tecnico_id) : '', responsable_id: p.tecnico_id || '', estado: 'Abierta', prioridad: 'Media',
      fecha_apertura: hoy(), fecha_inicio: p.fecha, fecha_limite: p.fecha, progreso: 0, oc: p.oc || '',
      bitacora: pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + '. ' + (nota || 'Creada por la carga masiva de la Programación.') };
    Object.keys(campos).forEach((k) => { if (campos[k] === '' || campos[k] == null) delete campos[k]; });
    try { await G.crear('TAR_Tareas', campos); }
    catch (e) { if (/responsable_id|\boc\b/i.test(e.message)) { delete campos.responsable_id; delete campos.oc; await G.crear('TAR_Tareas', campos); } else throw e; }
    await auditar('TAREA', id, 'CREAR', null, campos);
    return id;
  }

  async function actualizarActividad(actual, cambios, accion) {
    const campos = soloCampos(cambios);
    if (campos.equipos === '') campos.equipos = null;
    try { await G.actualizar('OPE_Actividades', actual._id, campos, actual._etag); }
    catch (e) {
      if (!('direccion' in campos) || !/direccion/i.test(e.message)) throw explicarColumna(e);
      delete campos.direccion; await G.actualizar('OPE_Actividades', actual._id, campos, actual._etag); avisoDireccion();
    }
    const nuevo = (await G.items('OPE_Actividades', { filtro: "fields/Title eq '" + actual.Title + "'" }))[0];
    if (actual.fecha !== nuevo.fecha) { /* cambió de mes */ }
    recordar(nuevo);
    const antes = {}; Object.keys(campos).forEach((k) => { antes[k] = actual[k]; });
    await auditar('ACTIVIDAD', actual.Title, accion || 'ACTUALIZAR', antes, campos);
    // Al reprogramar, la nota completa (con la razón) la deja la actividad nueva
    if (nuevo && nuevo.tar_id && accion !== 'ENLAZAR_TAREA' && campos.estado !== 'REPROGRAMADO') await sincronizarTarea(nuevo, antes);
    if (nuevo && nuevo.pry_tarea && campos.estado === 'EJECUTADO' && actual.estado !== 'EJECUTADO') {
      try { const t = await completarTareaProyecto(nuevo); if (t) IC.ui.aviso('Tarea ' + t.tarea_id + ' del proyecto ' + (nuevo.pry_id || '') + ' marcada como completada', 'ok', 6000); }
      catch (e) { console.warn(e); IC.ui.aviso('La actividad quedó ejecutada, pero no se pudo actualizar la tarea del proyecto (' + IC.ui.mensajeError(e) + '). Se actualizará cuando el líder abra el proyecto.', 'warn', 9000); }
    }
    aOutlook([actual.Title]);
    return nuevo;
  }

  // ---------- Actas de proveedores (técnicos externos) ----------
  // El proveedor llena la plantilla pública /ideascontrol/ActaExterna/ en su celular, la firman él y el cliente,
  // y el PDF le llega por WhatsApp al técnico de IC responsable de la actividad (su celular, el de hoy: si cambia
  // el responsable, se vuelve a enviar el enlace). El técnico la registra en Actas › «Registrar acta de proveedor».
  async function proveedores() {
    if (D.proveedores) return D.proveedores;
    try { D.proveedores = (await G.items('OPE_Proveedores', { top: 2000 })).filter((x) => x.estado !== 'INACTIVO').sort((a, b) => String(a.razon_social).localeCompare(String(b.razon_social), 'es')); }
    catch (e) { D.proveedores = []; }
    return D.proveedores;
  }
  const celularWA = (v) => { let d = String(v || '').replace(/\D/g, ''); if (d.length === 10) d = '57' + d; return d.length >= 11 ? d : ''; };
  async function enlaceProveedor(a) {
    const U = IC.ui, esc = U.esc, tc = D.personal.find((x) => x.Title === a.tecnico_id);
    const prov = (await proveedores()).find((x) => U.norm(x.razon_social) === U.norm(a.proveedor || '')) || null;
    const wTec = celularWA(tc && tc.celular), wProv = celularWA(prov && (prov.celular || prov.telefono));
    const q = { a: a.Title, f: dia(a.fecha), t: nombreTipo(a.tipo), c: a.cliente || '', s: a.sitio || a.sede || '', ci: a.ciudad || '', d: a.direccion || '', o: a.ticket_os || '', oc: a.oc || '',
      p: a.proveedor || '', r: tc ? tc.nombre : '', w: wTec };
    const url = location.origin + '/ideascontrol/ActaExterna/?' + Object.keys(q).filter((k) => q[k]).map((k) => k + '=' + encodeURIComponent(q[k])).join('&');
    const msg = 'Hola' + (prov ? ' ' + prov.razon_social : '') + '. Esta es el acta de entrega de Ideas Control para ' + (q.t || 'el servicio') + ' en ' + [q.s || q.c, q.ci].filter(Boolean).join(', ') +
      ' (' + a.Title + ', ' + textoFecha(q.f) + '). Llénala en el sitio, fírmenla tú y el cliente, y envía el PDF por WhatsApp a ' + (q.r || 'el técnico responsable de Ideas Control') + ':\n' + url;
    const avisos = [];
    if (!tc) avisos.push('La actividad no tiene técnico responsable de Ideas Control: asígnelo antes de enviar el enlace.');
    else if (!wTec) avisos.push('El técnico ' + tc.nombre + ' no tiene celular registrado (Administración › Técnicos): el proveedor no podrá enviarle el PDF directo por WhatsApp.');
    if (!a.proveedor) avisos.push('Escriba el proveedor en «Ejecuta un proveedor» y guarde la actividad.');
    U.modal('Acta del proveedor · ' + a.Title, '<div class="ic-form"><p style="margin-top:0">Envíe este enlace al proveedor. El PDF firmado le llegará por WhatsApp a <b>' + esc(q.r || 'el técnico responsable') + '</b>' + (wTec ? ' (+' + esc(wTec) + ')' : '') + ', que lo registra en Actas.</p>' +
      (avisos.length ? '<div class="ic-alerta chica">' + avisos.map(esc).join('<br>') + '</div>' : '') +
      '<textarea readonly rows="5" style="width:100%;font-size:13px" id="eTxt">' + esc(msg) + '</textarea>' +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="eCop">Copiar mensaje</button>' +
      (wProv ? '<a class="ic-btn" target="_blank" rel="noopener" href="https://wa.me/' + wProv + '?text=' + encodeURIComponent(msg) + '">Enviar por WhatsApp a ' + esc(prov.razon_social) + '</a>'
        : '<a class="ic-btn" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(msg) + '">Abrir WhatsApp</a>') + '</div></div>', (cu) => {
      cu.querySelector('#eCop').onclick = async () => { try { await navigator.clipboard.writeText(msg); U.aviso('Mensaje copiado', 'ok', 2500); } catch (e) { cu.querySelector('#eTxt').select(); } };
    });
  }

  return {
    D, ESTADOS, ESPERAS, VINCULOS, ADMINISTRATIVO, DIAS, DIAS_CORTOS, MESES,
    dia, pad, hoy, aFecha, sumar, dow, lunesDe, ym, finDeMes, esFestivo, esHabil, diasHabilesMes, textoFecha,
    cargarCatalogos, catalogosFrescos, tec, tipo, habilidades, puede, usaEquipos, diasPref, tecnicosActivos, tecnicosIC, nombreTec, nombreTipo, nombreEstado,
    cargarMes, cargarRango, delRango, delDia, activa, buscar, recordar, orden,
    cargaDia, validar, etiqueta, resumenDia, empresas, sedes, sitiosConocidos, auditar, crearActividad, actualizarActividad, requiereTarea, crearTareaCliente, completarTareaProyecto, proveedores, enlaceProveedor
  };
})();
