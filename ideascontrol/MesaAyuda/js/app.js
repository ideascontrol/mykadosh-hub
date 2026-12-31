/* Mesa de Ayuda IC · app del personal: bandeja de trabajo y detalle del ticket (2312-MAN-OPE §2.3, §6 y §7)
   Las reglas (transiciones de estado, prioridad, SLA, pausas, historial, campos obligatorios) viven en la base de datos
   (0004, 0005, 0008). Esta pantalla las muestra y envía los cambios; si la base rechaza algo, se muestra su mensaje.
   Gerencia (sin rol de administrador ni código de técnico) entra en modo consulta (2312-MAN-OPE §2.2). */
window.MesaApp = (function () {
  const ESTADOS = { ABIERTO: 'Abierto', EN_PROGRESO: 'En progreso', ESPERANDO_CLIENTE: 'Esperando cliente', EN_ESPERA_INTERNA: 'En espera interna', RESUELTO: 'Resuelto', CERRADO: 'Cerrado', CANCELADO: 'Cancelado' };
  const ACTIVOS = ['ABIERTO', 'EN_PROGRESO', 'ESPERANDO_CLIENTE', 'EN_ESPERA_INTERNA', 'RESUELTO'];
  // Igual a tickets_antes() en la base (0004_reglas.sql)
  const SIGUE = {
    ABIERTO: ['EN_PROGRESO', 'ESPERANDO_CLIENTE', 'EN_ESPERA_INTERNA', 'RESUELTO', 'CANCELADO'],
    EN_PROGRESO: ['ESPERANDO_CLIENTE', 'EN_ESPERA_INTERNA', 'RESUELTO', 'CANCELADO'],
    ESPERANDO_CLIENTE: ['EN_PROGRESO', 'EN_ESPERA_INTERNA', 'RESUELTO', 'CERRADO', 'CANCELADO'],
    EN_ESPERA_INTERNA: ['EN_PROGRESO', 'ESPERANDO_CLIENTE', 'RESUELTO', 'CANCELADO'],
    RESUELTO: ['EN_PROGRESO', 'CERRADO']
  };
  const PRIORIDADES = { CRITICA: 'Crítica', ALTA: 'Alta', MEDIA: 'Media', BAJA: 'Baja' };
  const TIPOS = { INCIDENTE: 'Incidente', SOLICITUD: 'Solicitud', CONSULTA: 'Consulta', CAMBIO: 'Cambio', PROBLEMA: 'Problema' };
  const IMPACTOS = { ALTO: 'Alto', MEDIO: 'Medio', BAJO: 'Bajo' };
  const URGENCIAS = { ALTA: 'Alta', MEDIA: 'Media', BAJA: 'Baja' };
  const MOTIVOS = { FABRICANTE: 'Fabricante', PROVEEDOR: 'Proveedor', OTRA_AREA: 'Otra área', TECNICO: 'Técnico' };
  const EVENTOS = { CREADO: 'Creado', ESTADO: 'Estado', ASIGNACION: 'Asignación', PRIORIDAD: 'Prioridad', CLASIFICACION: 'Clasificación', ESCALAMIENTO: 'Escalamiento', COMENTARIO: 'Respuesta', NOTA_INTERNA: 'Nota interna', SISTEMA: 'Sistema', ENCUESTA: 'Encuesta' };
  const VISTAS = { activos: 'Tickets activos', mios: 'Mis tickets', 'por-asignar': 'Por asignar', 'en-espera': 'En espera', resueltos: 'Resueltos', cerrados: 'Cerrados y cancelados',
    vencidos: 'Vencidos', 'vencen-hoy': 'Vencen hoy', 'por-vencer': 'Por vencer', 'sin-asignar-2h': 'Más de 2 h sin asignar' };
  const EN_ESPERA = ['ESPERANDO_CLIENTE', 'EN_ESPERA_INTERNA'];
  // Opciones del menú que todavía no están construidas: se muestran para tener el mapa completo (pantalla «Próximamente»)
  const PROXIMAMENTE = {
    catalogo: ['Catálogo de servicios', 'ti-briefcase', 'Servicios que los clientes pueden solicitar.'],
    solicitudes: ['Solicitudes', 'ti-calendar-time', 'Seguimiento de los casos de tipo Solicitud.'],
    conocimiento: ['Base de conocimiento', 'ti-book', 'Artículos de solución para reutilizar en casos nuevos.'],
    problemas: ['Problemas y cambios', 'ti-hierarchy-2', 'Gestión de problemas y cambios.'],
    sla: ['SLA y vencimientos', 'ti-stopwatch', 'Casos por vencer y vencidos según su SLA.'],
    informes: ['Informes', 'ti-file-analytics', 'Informes para descargar.'],
    usuarios: ['Usuarios y técnicos', 'ti-users', 'Agentes de la Mesa, sus roles y permisos.'],
    equipos: ['Equipos', 'ti-users-group', 'Grupos de técnicos para asignar casos.'],
    manualadmin: ['Manual de administrador', 'ti-shield-check', 'Configuración de la Mesa: clientes, tipologías, listas, horario, SLA y permisos.'],
    manualdiseno: ['Manual de diseño', 'ti-layout-board', 'Cómo está construida la app: arquitectura, datos y seguridad.']
  };

  const A = { sb: null, perfil: null, yo: null, agentes: [], listas: {}, cats: [], subs: [], tips: [], alerta: 0.75, responsable: null, filas: [], f: { estado: '', prioridad: '', asignado: '', q: '' } };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const ops = (obj, sel, vacio) => (vacio != null ? '<option value="">' + esc(vacio) + '</option>' : '') +
    Object.keys(obj).map((k) => '<option value="' + esc(k) + '"' + (k === sel ? ' selected' : '') + '>' + esc(obj[k]) + '</option>').join('');
  const fecha = (d) => d ? new Date(d).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  const lista = (n) => A.listas[n] || [];
  const nombreAg = (id) => { const a = A.agentes.find((x) => x.id === id); return a ? a.nombre : ''; };
  const soloGerencia = (a) => a.es_gerencia && a.rol !== 'ADMIN' && !a.tecnico_id;
  const puedeEditar = () => A.yo && !soloGerencia(A.yo);
  const esAdmin = () => !!(A.yo && A.yo.rol === 'ADMIN');

  function minTxt(m) {
    m = Math.abs(Math.round(m));
    const h = Math.floor(m / 60), r = m % 60;
    return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min';
  }
  function chipEstado(e) { return '<span class="chip e-' + esc(e) + '">' + esc(ESTADOS[e] || e) + '</span>'; }
  function chipPrio(p) { return p ? '<span class="chip p-' + esc(p) + '">' + esc(PRIORIDADES[p]) + '</span>' : '<span class="chip gris">Sin clasificar</span>'; }
  function slaHtml(t) {
    if (!ACTIVOS.slice(0, 4).includes(t.estado)) {
      if (t.estado === 'RESUELTO') return '<span class="sla ok">Resuelto</span>';
      return '<span class="sla gris">—</span>';
    }
    if (!t.prioridad || t.restante_min == null) return '<span class="sla gris">Sin SLA: falta clasificar</span>';
    const meta = t.meta === 'RESPUESTA' ? 'Respuesta' : 'Resolución';
    if (t.en_pausa) return '<span class="sla pausa" title="El SLA está en pausa">⏸ En pausa · ' + (t.restante_min < 0 ? 'vencido' : 'quedan ' + minTxt(t.restante_min)) + '</span>';
    if (t.restante_min < 0) return '<span class="sla venc" title="' + meta + ' vencida">' + meta + ' vencida hace ' + minTxt(t.restante_min) + '</span>';
    const riesgo = t.consumido != null && t.consumido >= A.alerta;
    return '<span class="sla ' + (riesgo ? 'riesgo' : 'ok') + '" title="' + (riesgo ? 'En riesgo: consumió el ' + Math.round(A.alerta * 100) + ' % o más del SLA' : 'Minutos hábiles restantes') + '">' + meta + ': ' + minTxt(t.restante_min) + '</span>';
  }

  // ---------- Carga inicial ----------
  async function iniciar(sb, perfil, salir) {
    A.sb = sb; A.perfil = perfil; A.salir = salir;
    const [ag, li, ca, su, ti, pa, re] = await Promise.all([
      sb.from('agentes').select('id,nombre,email,rol,nivel,es_director,es_gerencia,tecnico_id,estado').order('nombre'),
      sb.from('cat_listas').select('lista,valor,orden').eq('activo', true).order('orden'),
      sb.from('cat_categorias').select('codigo,nombre').order('codigo'),
      sb.from('cat_subcategorias').select('codigo,categoria,nombre').eq('activo', true).order('codigo'),
      sb.from('cat_tipologias').select('id,subcategoria,nombre').eq('activo', true).order('nombre'),
      sb.from('parametros').select('clave,valor').eq('clave', 'alerta_sla_pct'),
      sb.rpc('responsable_asignar')
    ]);
    const err = [ag, li, ca, su, ti].find((r) => r.error);
    if (err) throw new Error(err.error.message);
    A.agentes = ag.data || [];
    A.yo = A.agentes.find((a) => a.email === perfil.email) || null;
    A.listas = {}; (li.data || []).forEach((x) => { (A.listas[x.lista] = A.listas[x.lista] || []).push(x.valor); });
    A.cats = ca.data || []; A.subs = su.data || []; A.tips = ti.data || [];
    if (pa.data && pa.data[0]) A.alerta = Number(pa.data[0].valor) || 0.75;
    A.responsable = re.error ? null : re.data;
    pintarMarco();
    if (window.IC && IC.dictado) IC.dictado.auto(['#cTexto', '#xSol', '#xCau', '#xDet', '#kDes']);
    window.addEventListener('hashchange', ruta);
    if (!location.hash || location.hash === '#/tickets') location.hash = '#/panel'; else ruta();
    if (esAdmin()) setTimeout(sincronizarAuto, 1500);   // clientes del Portal al día, sin oprimir nada (Configuración › Clientes)
  }

  // Encabezado del menú: configurable por organización (MESA.marca; en la Fase 2B vendrá de la configuración de cada organización)
  function encabezado() {
    const m = window.MESA.marca || {};
    return '<div class="nav-logo"><img src="' + esc(m.logo || '../assets/ideascontrol.webp') + '" alt="' + esc(m.alt || '') + '"><div><b>' + esc(m.titulo || 'Mesa de Ayuda') + '</b><span>' + esc(m.subtitulo || '') + '</span></div></div>';
  }
  const sec = (t) => '<div class="nav-sec">' + esc(t) + '</div>';
  const it = (href, n, ico, txt, contador, clase) => '<a href="' + href + '" data-n="' + n + '"><i class="ti ' + ico + '"></i>' + esc(txt) +
    (contador ? '<em id="' + contador + '"' + (clase ? ' class="' + clase + '"' : '') + '></em>' : '') + '</a>';
  // Secciones plegables del menú: se recuerda en este navegador cuáles están abiertas; la sección de la opción actual se abre sola.
  function gruposAbiertos() { try { return JSON.parse(localStorage.getItem('mesa_menu_abiertos') || '[]'); } catch (e) { return []; } }
  function guardarGrupos() {
    const a = Array.from(document.querySelectorAll('.nav-grupo:not(.cerrado)')).map((g) => g.dataset.g);
    try { localStorage.setItem('mesa_menu_abiertos', JSON.stringify(a)); } catch (e) { /* sin almacenamiento */ }
  }
  const grupo = (id, t, items) => '<div class="nav-grupo' + (gruposAbiertos().includes(id) ? '' : ' cerrado') + '" data-g="' + id + '">' +
    '<button type="button" class="nav-sec plegable" aria-expanded="' + gruposAbiertos().includes(id) + '">' + esc(t) + '<i class="ti ti-chevron-down"></i></button>' +
    '<div class="nav-items">' + items + '</div></div>';
  function marcar(n) {
    const t = document.querySelector('.nav a[data-n="' + n + '"]'); if (!t) return;
    t.classList.add('act');
    const g = t.closest('.nav-grupo');
    if (g && g.classList.contains('cerrado')) { g.classList.remove('cerrado'); g.querySelector('.plegable').setAttribute('aria-expanded', 'true'); }
  }

  function pintarMarco() {
    const p = A.perfil;
    const ini = String(p.nombre || '?').split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
    document.body.className = 'conapp';
    document.body.innerHTML =
      '<div class="marco">' +
      '<aside class="nav">' +
      encabezado() +
      (puedeEditar() ? '<button type="button" class="nav-nuevo" id="btnNuevo"><i class="ti ti-plus"></i>Nuevo ticket</button>' : '') +
      sec('OPERACIÓN') + it('#/panel', 'panel', 'ti-layout-dashboard', 'Panel de control') +
      it('#/tickets', 'activos', 'ti-ticket', 'Tickets', 'nActivos') + it('#/tickets/mios', 'mios', 'ti-user-check', 'Mis tickets', 'nMios') +
      it('#/tickets/por-asignar', 'por-asignar', 'ti-inbox', 'Por asignar', 'nPorAsignar', 'alerta') + it('#/tickets/en-espera', 'en-espera', 'ti-clock', 'En espera', 'nEspera') +
      it('#/tickets/resueltos', 'resueltos', 'ti-circle-check', 'Resueltos', 'nResueltos') + it('#/tickets/cerrados', 'cerrados', 'ti-archive', 'Cerrados') +
      grupo('ayudas', 'AYUDAS', it('#/ayuda/usuario', 'ayuda-usuario', 'ti-book-2', 'Manual de usuario') + it('#/ayuda/estados', 'ayuda-estados', 'ti-route', 'Estados y reglas de SLA') + it('#/manualadmin', 'manualadmin', 'ti-shield-check', 'Manual de administrador') +
        it('#/manualdiseno', 'manualdiseno', 'ti-layout-board', 'Manual de diseño')) +
      grupo('servicios', 'GESTIÓN DE SERVICIOS', it('#/catalogo', 'catalogo', 'ti-briefcase', 'Catálogo de servicios') + it('#/solicitudes', 'solicitudes', 'ti-calendar-time', 'Solicitudes') +
        it('#/conocimiento', 'conocimiento', 'ti-book', 'Base de conocimiento') + it('#/problemas', 'problemas', 'ti-hierarchy-2', 'Problemas y cambios')) +
      grupo('seguimiento', 'SEGUIMIENTO', it('#/indicadores', 'indicadores', 'ti-chart-line', 'Indicadores') + it('#/sla', 'sla', 'ti-stopwatch', 'SLA y vencimientos') +
        it('#/informes', 'informes', 'ti-file-analytics', 'Informes')) +
      grupo('administracion', 'ADMINISTRACIÓN', it('#/usuarios', 'usuarios', 'ti-users', 'Usuarios y técnicos') + it('#/clientes', 'clientes', 'ti-building', 'Empresas y contactos') +
        it('#/equipos', 'equipos', 'ti-users-group', 'Equipos') + it('#/configuracion', 'configuracion', 'ti-settings', 'Configuración')) +
      '<div class="nav-pie"><span class="avatar">' + esc(ini) + '</span><div><b>' + esc(p.nombre) + '</b><span>' + esc(rolTxt(p)) + '</span></div></div>' +
      '<div class="nav-bot">' + (window.IC && IC.portal ? IC.portal.boton('nbtn') : '') + '<button type="button" class="nbtn" id="btnSalir">Salir</button></div>' +
      '</aside>' +
      '<section class="cuerpo"><div class="top"><div class="migas" id="migas"></div>' +
      '<label class="buscar"><i class="ti ti-search"></i><input id="buscar" type="search" placeholder="Buscar N°, cliente, asunto o quien reporta…"></label></div>' +
      '<div id="pagina" class="pagina"></div></section></div>';
    $('#btnSalir').onclick = A.salir;
    if ($('#btnNuevo')) $('#btnNuevo').onclick = abrirNuevo;
    document.querySelectorAll('.nav .plegable').forEach((b) => {
      b.onclick = () => { const g = b.closest('.nav-grupo'); g.classList.toggle('cerrado'); b.setAttribute('aria-expanded', String(!g.classList.contains('cerrado'))); guardarGrupos(); };
    });
    $('#buscar').addEventListener('input', (ev) => {
      A.f.q = ev.target.value;
      if (!/^#\/tickets/.test(location.hash)) { location.hash = '#/tickets'; return; }
      pintarTabla();
    });
  }
  function rolTxt(p) {
    const r = [];
    if (p.rol === 'ADMIN') r.push('Administrador');
    if (p.es_director) r.push('Director de Operaciones');
    if (p.es_gerencia) r.push('Gerencia');
    if (!r.length) r.push('Técnico ' + (p.nivel || 'N1'));
    return r.join(' · ');
  }

  function ruta() {
    const h = location.hash;
    const m = h.match(/^#\/caso\/(\d+)/);
    document.querySelectorAll('.nav a').forEach((a) => a.classList.remove('act'));
    if (m) return verCaso(Number(m[1]));
    if (/^#\/indicadores/.test(h)) { marcar('indicadores'); return verIndicadores(/casos/.test(h) ? 'casos' : 'tablero'); }
    if (/^#\/clientes/.test(h)) { marcar('clientes'); return verClientes(); }
    if (/^#\/tipologias/.test(h)) { marcar('configuracion'); return verTipologias(); }
    if (/^#\/configuracion/.test(h)) { marcar('configuracion'); return verConfiguracion(); }
    if (/^#\/panel/.test(h)) { marcar('panel'); return verPanel(); }
    if (/^#\/ayuda\/usuario/.test(h)) { marcar('ayuda-usuario'); return verManual('usuario'); }
    if (/^#\/ayuda\/estados/.test(h)) { marcar('ayuda-estados'); return verManual('estados'); }
    const px = (h.match(/^#\/([a-z]+)$/) || [])[1];
    if (px && PROXIMAMENTE[px]) { marcar(px); return verProximamente(px); }
    const v = (h.match(/^#\/tickets\/([a-z0-9-]+)/) || [])[1] || 'activos';
    const a = document.querySelector('.nav a[data-n="' + v + '"]'); if (a) a.classList.add('act');
    verBandeja(VISTAS[v] ? v : 'activos');
  }

  // ---------- Bandeja ----------
  async function verBandeja(vista) {
    A.vista = vista;
    $('#migas').innerHTML = '<b>Tickets</b> / ' + esc(VISTAS[vista]);
    const pg = $('#pagina');
    pg.innerHTML = '<p class="cargando">Cargando tickets…</p>';
    let q = A.sb.from('bandeja_tickets').select('*').order('id', { ascending: false });
    q = vista === 'cerrados' ? q.in('estado', ['CERRADO', 'CANCELADO']).limit(300) : q.in('estado', ACTIVOS);
    const { data, error } = await q;
    if (error) { pg.innerHTML = '<div class="aviso err-gen">No se pudieron leer los tickets: ' + esc(error.message) + '</div>'; return; }
    A.todas = data || [];
    if (vista !== 'cerrados') contar(A.todas);
    A.filas = A.todas.filter((t) => vista === 'mios' ? A.yo && t.asignado_a === A.yo.id : vista === 'por-asignar' ? !t.asignado_a :
      vista === 'en-espera' ? EN_ESPERA.includes(t.estado) : vista === 'resueltos' ? t.estado === 'RESUELTO' :
      vista === 'vencidos' ? esVencido(t) : vista === 'vencen-hoy' ? venceHoy(t) : vista === 'por-vencer' ? porVencer(t) :
      vista === 'sin-asignar-2h' ? sinAsignar2h(t) : true);
    const resp = A.responsable ? nombreAg(A.responsable) : '';
    pg.innerHTML =
      '<div class="tit"><div><h1>' + esc(VISTAS[vista]) + '</h1>' +
      '<p class="sub">' + (resp ? 'Responsable de asignar hoy: <b>' + esc(resp) + '</b>' : 'Hoy no hay responsable de asignar registrado') +
      (puedeEditar() ? '' : ' · <span class="chip gris">Modo consulta</span>') + '</p></div>' +
      '<button type="button" class="btn sec" id="btnAct"><i class="ti ti-refresh"></i>Actualizar</button></div>' +
      '<div class="filtros">' +
      '<select id="fEstado"><option value="">Todos los estados</option>' + Object.keys(ESTADOS).filter((e) => vista === 'cerrados' ? !ACTIVOS.includes(e) : ACTIVOS.includes(e)).map((e) => '<option value="' + e + '"' + (A.f.estado === e ? ' selected' : '') + '>' + ESTADOS[e] + '</option>').join('') + '</select>' +
      '<select id="fPrio">' + ops(Object.assign({ SIN: 'Sin clasificar' }, PRIORIDADES), A.f.prioridad, 'Todas las prioridades') + '</select>' +
      (vista === 'activos' || vista === 'cerrados' ? '<select id="fAsig"><option value="">Todos los asignados</option>' + A.agentes.filter((a) => !soloGerencia(a)).map((a) => '<option value="' + a.id + '"' + (A.f.asignado === a.id ? ' selected' : '') + '>' + esc(a.nombre) + '</option>').join('') + '</select>' : '') +
      '<span class="cuenta" id="cuenta"></span></div>' +
      '<div class="tabla-caja"><table class="tabla"><thead><tr><th>N°</th><th>Cliente y asunto</th><th>Estado</th><th>Prioridad</th><th>Asignado</th><th>SLA</th><th>Creado</th></tr></thead><tbody id="filas"></tbody></table></div>';
    $('#btnAct').onclick = () => verBandeja(vista);
    $('#fEstado').onchange = (e) => { A.f.estado = e.target.value; pintarTabla(); };
    $('#fPrio').onchange = (e) => { A.f.prioridad = e.target.value; pintarTabla(); };
    if ($('#fAsig')) $('#fAsig').onchange = (e) => { A.f.asignado = e.target.value; pintarTabla(); };
    pintarTabla();
  }
  function contar(filas) {
    const n = (id, v) => { const e = $('#' + id); if (e) e.textContent = v ? String(v) : ''; };
    n('nActivos', filas.length);
    n('nMios', A.yo ? filas.filter((t) => t.asignado_a === A.yo.id).length : 0);
    n('nPorAsignar', filas.filter((t) => !t.asignado_a).length);
    n('nEspera', filas.filter((t) => EN_ESPERA.includes(t.estado)).length);
    n('nResueltos', filas.filter((t) => t.estado === 'RESUELTO').length);
  }
  const sinTilde = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function pintarTabla() {
    const tb = $('#filas'); if (!tb) return;
    const q = sinTilde(A.f.q.trim());
    const filas = A.filas.filter((t) =>
      (!A.f.estado || t.estado === A.f.estado) &&
      (!A.f.prioridad || (A.f.prioridad === 'SIN' ? !t.prioridad : t.prioridad === A.f.prioridad)) &&
      (!A.f.asignado || t.asignado_a === A.f.asignado) &&
      (!q || sinTilde([t.id, t.empresa, t.asunto, t.reportante_nombre, t.reportante_correo, t.sede, t.ciudad].join(' ')).includes(q)));
    $('#cuenta').textContent = filas.length + (filas.length === 1 ? ' ticket' : ' tickets');
    tb.innerHTML = filas.length ? filas.map((t) =>
      '<tr data-id="' + t.id + '" class="' + (t.incidente_mayor ? 'mayor' : '') + '">' +
      '<td class="num">' + t.id + '</td>' +
      '<td><div class="emp">' + esc(t.empresa) + (t.sede || t.ciudad ? ' <span>· ' + esc(t.sede || t.ciudad) + '</span>' : '') + '</div>' +
      '<div class="asu">' + (t.incidente_mayor ? '<span class="chip p-CRITICA">Incidente mayor</span> ' : '') + esc(t.asunto) + '</div>' +
      '<div class="rep">' + esc(t.reportante_nombre || '') + (t.contacto_no_registrado ? ' <span class="chip amb">Contacto no registrado</span>' : '') + '</div></td>' +
      '<td>' + chipEstado(t.estado) + (t.estado === 'EN_ESPERA_INTERNA' && t.espera_motivo ? '<div class="peq">' + esc(MOTIVOS[t.espera_motivo] || t.espera_motivo) + (t.caso_fabricante ? ' · caso ' + esc(t.caso_fabricante) : '') + '</div>' : '') + '</td>' +
      '<td>' + chipPrio(t.prioridad) + '<div class="peq">' + esc(t.nivel) + '</div></td>' +
      '<td>' + (t.asignado_nombre ? esc(t.asignado_nombre) : '<span class="chip amb">Por asignar</span>') + '</td>' +
      '<td>' + slaHtml(t) + '</td>' +
      '<td class="peq">' + esc(fecha(t.creado_en)) + '</td></tr>').join('')
      : '<tr><td colspan="7" class="vacio">No hay tickets con estos filtros.</td></tr>';
    tb.querySelectorAll('tr[data-id]').forEach((tr) => { tr.onclick = () => { location.hash = '#/caso/' + tr.dataset.id; }; });
  }

  // ---------- Detalle del ticket ----------
  async function verCaso(id) {
    $('#migas').innerHTML = '<a href="#/tickets/' + (A.vista && A.vista !== 'activos' ? A.vista : '') + '">Tickets</a> / <b>N° ' + id + '</b>';
    const pg = $('#pagina');
    pg.innerHTML = '<p class="cargando">Cargando el ticket…</p>';
    const sb = A.sb;
    const [tk, bd, ev, ad] = await Promise.all([
      sb.from('tickets').select('*, empresas!tickets_empresa_id_fkey(razon_social,nit), sedes!tickets_sede_id_fkey(nombre,ciudad), contactos!tickets_contacto_id_fkey(nombres,apellidos,email,telefono)').eq('id', id).maybeSingle(),
      sb.from('bandeja_tickets').select('meta,vence,sla_min,restante_min,consumido,en_pausa,estado,prioridad').eq('id', id).maybeSingle(),
      sb.from('ticket_eventos').select('*').eq('ticket_id', id).order('id'),
      sb.from('adjuntos').select('*').eq('ticket_id', id).order('creado_en')
    ]);
    if (tk.error || !tk.data) { pg.innerHTML = '<div class="aviso err-gen">' + esc(tk.error ? tk.error.message : 'No existe el ticket N° ' + id + '.') + '</div>'; return; }
    const t = tk.data, s = bd.data || {}, edita = puedeEditar() && !['CERRADO', 'CANCELADO'].includes(t.estado);
    A.caso = t;
    const e = t.empresas || {}, c = t.contactos;
    pg.innerHTML =
      '<div class="caso">' +
      '<div class="col-a">' +
      '<div class="card cab-caso"><div class="num-g">N° ' + t.id + '</div><h1>' + esc(t.asunto) + '</h1>' +
      '<div class="chips">' + chipEstado(t.estado) + chipPrio(t.prioridad) + '<span class="chip gris">' + esc(TIPOS[t.tipo] || t.tipo) + ' · ' + esc(t.nivel) + '</span>' +
      (t.incidente_mayor ? '<span class="chip p-CRITICA">Incidente mayor</span>' : '') + slaHtml(Object.assign({}, s, { estado: t.estado, prioridad: t.prioridad })) + '</div>' +
      '<div class="peq">Creado ' + esc(fecha(t.creado_en)) + ' por ' + esc(String(t.canal).toLowerCase()) + (s.vence ? ' · vence ' + esc(fecha(s.vence)) : '') + (t.reaperturas ? ' · reabierto ' + t.reaperturas + ' ' + (t.reaperturas === 1 ? 'vez' : 'veces') : '') + '</div></div>' +
      '<div class="card"><h2>Descripción</h2><p class="desc">' + esc(t.descripcion) + '</p>' +
      '<dl class="dl">' + dd('Tipo de soporte', t.linea) + dd('Equipo o servicio', t.equipo_servicio) + dd('Serial', t.serial) + dd('Marca / modelo', [t.marca, t.modelo].filter(Boolean).join(' · ')) +
      dd('Pasos', t.pasos_reproducir) + dd('Impacto en el negocio', t.impacto_negocio) +
      (t.estado === 'EN_ESPERA_INTERNA' || t.espera_motivo ? dd('En espera de', [MOTIVOS[t.espera_motivo] || t.espera_motivo, t.espera_responsable].filter(Boolean).join(' · ')) + dd('Detalle de la espera', t.espera_detalle) : '') +
      dd('Caso del fabricante', t.caso_fabricante) + dd('ETA', fecha(t.eta)) + dd('Solución', t.solucion) + dd('Causa', t.causa) +
      dd('Razón de cierre', t.razon_cierre) + dd('Razón de cancelación', t.razon_cancelacion) + '</dl></div>' +
      bitacora(ev.data || [], edita) +
      '</div>' +
      '<div class="col-b">' +
      (edita ? gestion(t) : '<div class="card"><h2>Gestión</h2><p class="peq">' + (puedeEditar() ? 'El ticket está ' + esc(ESTADOS[t.estado].toLowerCase()) + ': queda en solo lectura.' : 'Modo consulta: puedes ver el ticket, pero no cambiarlo.') + '</p>' +
        '<dl class="dl">' + dd('Asignado', nombreAg(t.asignado_a) || 'Por asignar') + dd('Clasificación', [t.categoria, t.subcategoria, (A.tips.find((x) => x.id === t.tipologia_id) || {}).nombre].filter(Boolean).join(' · ')) +
        dd('Impacto / urgencia', [IMPACTOS[t.impacto], URGENCIAS[t.urgencia]].filter(Boolean).join(' / ')) + '</dl></div>') +
      '<div class="card"><h2>Cliente</h2><dl class="dl">' + dd('Empresa', e.razon_social) + dd('NIT', e.nit) + dd('Sede', t.sedes ? t.sedes.nombre : '') + dd('Ciudad', t.sedes ? t.sedes.ciudad : t.ciudad) +
      dd('Contacto', c ? [c.nombres, c.apellidos].filter(Boolean).join(' ') : '') +
      dd('Reportó', t.reportante_nombre) + dd('Correo', t.reportante_correo) + dd('Teléfono', t.reportante_telefono) + '</dl>' +
      (t.contacto_no_registrado ? '<div class="aviso amb-f">Contacto no registrado: agrégalo como contacto de la empresa en el Portal.</div>' : '') + '</div>' +
      '<div class="card"><h2>Adjuntos</h2>' + adjuntos(ad.data || []) + '</div>' +
      '</div></div>';
    montarCaso(t);
  }
  const dd = (k, v) => (v == null || v === '' ? '' : '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>');

  // Bitácora del caso: igual a las otras apps de IC (Programación, Seguimiento por cliente): escribir arriba a todo el
  // ancho, con dictado; debajo el historial con filtro por tipo y «Ampliar» a pantalla completa.
  const FILTROS = { '': 'Todo', NOTA_INTERNA: 'Notas internas', COMENTARIO: 'Respuestas al cliente', ESTADO: 'Cambios de estado', ASIGNACION: 'Asignaciones', CLASIF: 'Clasificación y prioridad' };
  const COLOR_EV = { NOTA_INTERNA: 'morado', COMENTARIO: 'azul', ESTADO: 'teal', ASIGNACION: 'dorado', PRIORIDAD: 'rojo', ESCALAMIENTO: 'rojo', CLASIFICACION: 'gris', CREADO: 'verde', SISTEMA: 'gris', ENCUESTA: 'verde' };
  function bitacora(evs, edita) {
    A.evs = evs;
    return '<div class="card bita" id="bita"><div class="bita-tit"><h2>Bitácora</h2>' +
      '<button type="button" class="btn sec chico" id="bAmpliar" title="Ver la bitácora en pantalla completa">⤢ Ampliar</button></div>' +
      (edita ? '<div class="bita-nuevo"><textarea id="cTexto" rows="4" placeholder="Escribe la nota interna…"></textarea>' +
        '<div class="bita-pie"><label>Tipo <select id="cTipo"><option value="NOTA_INTERNA">Nota interna (solo IC)</option><option value="COMENTARIO">Respuesta al cliente</option></select></label>' +
        '<span class="peq" id="cAyuda">Solo la ve el personal de IC.</span><button type="button" class="btn" id="cEnviar">Agregar comentario</button></div>' +
        '<div class="err" id="cErr"></div></div>' : '') +
      '<div class="bita-hist"><span class="peq" id="bCuenta"></span><select id="bFiltro">' + ops(FILTROS, '') + '</select></div>' +
      '<ol class="hist" id="hist"></ol></div>';
  }
  function grupoEv(t) { return t === 'PRIORIDAD' || t === 'CLASIFICACION' || t === 'ESCALAMIENTO' ? 'CLASIF' : t; }
  function pintarBitacora() {
    const f = $('#bFiltro').value, todos = A.evs || [];
    const l = todos.filter((x) => !f || grupoEv(x.tipo) === f).slice().reverse();
    $('#bCuenta').textContent = todos.length + (todos.length === 1 ? ' movimiento' : ' movimientos') + (f ? ' · ' + l.length + ' de «' + FILTROS[f] + '»' : '');
    $('#hist').innerHTML = l.length ? l.map((x) => {
      const txt = x.tipo === 'ESTADO' ? (ESTADOS[x.de] || x.de || '') + ' → ' + (ESTADOS[x.a] || x.a) + (x.texto ? ' · ' + x.texto : '')
        : x.tipo === 'PRIORIDAD' ? (PRIORIDADES[x.de] || 'Sin prioridad') + ' → ' + (PRIORIDADES[x.a] || x.a)
        : x.tipo === 'ASIGNACION' ? (x.de ? x.de + ' → ' : '') + (x.a || '') + (x.texto ? ' · ' + x.texto : '')
        : x.tipo === 'ESCALAMIENTO' ? x.de + ' → ' + x.a
        : x.tipo === 'CREADO' ? (x.texto || 'Ticket creado') : (x.texto || '');
      const c = COLOR_EV[x.tipo] || 'gris';
      return '<li class="ev"><span class="ev-punto ' + c + '"></span><div class="ev-cab"><span class="ev-tag ' + c + '">' + esc(EVENTOS[x.tipo] || x.tipo) + '</span>' +
        (x.interno ? '<span class="ev-int"><i class="ti ti-lock"></i>Interno</span>' : '') +
        '<b>' + esc(x.autor_nombre || '') + '</b><span>' + esc(fecha(x.creado_en)) + '</span></div><div class="ev-txt">' + esc(txt) + '</div></li>';
    }).join('') : '<li class="vacio">' + (todos.length ? 'No hay movimientos de ese tipo.' : 'Sin movimientos.') + '</li>';
  }
  function adjuntos(lst) {
    if (!lst.length) return '<p class="peq">Sin adjuntos.</p>';
    return '<ul class="adj">' + lst.map((a) => '<li><button type="button" class="lnk" data-ruta="' + esc(a.ruta) + '"><i class="ti ti-paperclip"></i>' + esc(a.nombre) + '</button>' +
      '<span class="peq">' + (a.tamano ? Math.max(1, Math.round(a.tamano / 1024)) + ' KB' : '') + (a.interno ? ' · interno' : '') + '</span></li>').join('') + '</ul>';
  }

  function gestion(t) {
    const tecnicos = A.agentes.filter((a) => a.estado === 'ACTIVO' && !soloGerencia(a));
    const sigue = SIGUE[t.estado] || [];
    const subs = A.subs.filter((x) => x.categoria === t.categoria);
    const tips = A.tips.filter((x) => x.subcategoria === t.subcategoria);
    return '<div class="card gest"><h2>Asignación</h2>' +
      '<div class="fila"><select id="gAsig"><option value="">Por asignar</option>' + tecnicos.map((a) => '<option value="' + a.id + '"' + (a.id === t.asignado_a ? ' selected' : '') + '>' + esc(a.nombre) + '</option>').join('') + '</select>' +
      '<button type="button" class="btn sec" id="gAsigOk">Guardar</button></div>' +
      (A.yo && t.asignado_a !== A.yo.id ? '<button type="button" class="lnk" id="gTomar"><i class="ti ti-hand-grab"></i>Tomarlo yo</button>' : '') +
      '<p class="peq aviso-bloq" hidden>Caso resuelto: para cambiarlo, reábrelo pasando el estado a «En progreso».</p>' +
      '<div class="err" id="gAsigErr"></div></div>' +

      '<div class="card gest"><h2>Estado</h2>' +
      '<div class="fila"><select id="gEst"><option value="">Cambiar a…</option>' + sigue.map((e) => '<option value="' + e + '">' + etiquetaDestino(t.estado, e) + '</option>').join('') + '</select></div>' +
      (t.estado === 'RESUELTO' ? '<p class="peq">Si el cliente confirma la solución, ciérralo. Si dice que no quedó solucionado, reábrelo: vuelve a En progreso y el SLA sigue desde donde iba. Un caso resuelto no se cancela.</p>'
        : sigue.includes('CERRADO') ? '' : '<p class="peq">Para cerrar el caso, primero pásalo a Resuelto con la solución aplicada.</p>') +
      '<div id="gEstCampos"></div>' +
      '<p class="peq">Cada botón guarda todos los cambios del caso: asignación, estado y clasificación.</p>' +
      '<button type="button" class="btn" id="gEstOk">Cambiar estado</button><div class="err" id="gEstErr"></div></div>' +

      '<div class="card gest"><h2>Clasificación</h2>' +
      '<div class="g2"><label>Tipo<select id="kTipo">' + ops(TIPOS, t.tipo) + '</select></label>' +
      '<label>Nivel<select id="kNivel">' + ops({ N1: 'N1', N2: 'N2', N3: 'N3 · fabricante' }, t.nivel) + '</select></label></div>' +
      '<label>Categoría<select id="kCat"><option value="">Elige…</option>' + A.cats.map((x) => '<option value="' + esc(x.codigo) + '"' + (x.codigo === t.categoria ? ' selected' : '') + '>' + esc(x.nombre) + '</option>').join('') + '</select></label>' +
      '<label>Subcategoría<select id="kSub"><option value="">Elige…</option>' + subs.map((x) => '<option value="' + esc(x.codigo) + '"' + (x.codigo === t.subcategoria ? ' selected' : '') + '>' + esc(x.codigo + ' · ' + x.nombre) + '</option>').join('') + '</select></label>' +
      '<label>Tipología<select id="kTip"><option value="">Elige…</option>' + tips.map((x) => '<option value="' + x.id + '"' + (x.id === t.tipologia_id ? ' selected' : '') + '>' + esc(x.nombre) + '</option>').join('') + '</select></label>' +
      '<div class="g2"><label>Impacto<select id="kImp">' + ops(IMPACTOS, t.impacto, 'Elige…') + '</select></label>' +
      '<label>Urgencia<select id="kUrg">' + ops(URGENCIAS, t.urgencia, 'Elige…') + '</select></label></div>' +
      '<p class="peq" id="kPrio"></p>' +
      '<label id="kFabC">Caso del fabricante<input type="text" id="kFab" value="' + esc(t.caso_fabricante || '') + '" placeholder="Obligatorio en N3"></label>' +
      '<label class="chk"><input type="checkbox" id="kMayor"' + (t.incidente_mayor ? ' checked' : '') + '>Incidente mayor</label>' +
      '<p class="peq aviso-bloq" hidden>Caso resuelto: para cambiarlo, reábrelo pasando el estado a «En progreso».</p>' +
      '<button type="button" class="btn sec" id="kOk">Guardar clasificación</button><div class="err" id="kErr"></div></div>';
  }

  // En Resuelto, las dos salidas se nombran por lo que hacen (2303-PRO-OPE: confirmar y cerrar, o reabrir)
  const etiquetaDestino = (de, a) => (de === 'RESUELTO' && a === 'EN_PROGRESO' ? 'Reabrir (vuelve a En progreso)' : de === 'RESUELTO' && a === 'CERRADO' ? 'Cerrar' : ESTADOS[a]);
  function camposEstado(dest, t) {
    if (dest === 'EN_ESPERA_INTERNA') {
      return '<label>Motivo de la espera<select id="xMot">' + ops(lista('MOTIVO_ESPERA').reduce((o, v) => (o[v] = MOTIVOS[v] || v, o), {}), t.espera_motivo, 'Elige…') + '</select></label>' +
        '<label>Responsable de la espera<input type="text" id="xResp" value="' + esc(t.espera_responsable || '') + '" placeholder="Quién debe responder"></label>' +
        '<label>Detalle<textarea id="xDet" rows="2">' + esc(t.espera_detalle || '') + '</textarea></label>' +
        '<label id="xFabC" hidden>Caso del fabricante<input type="text" id="xFab" value="' + esc(t.caso_fabricante || '') + '"></label>' +
        '<label>ETA (opcional)<input type="datetime-local" id="xEta"></label>';
    }
    if (dest === 'RESUELTO') return '<label>Solución<textarea id="xSol" rows="3">' + esc(t.solucion || '') + '</textarea></label><label>Causa (opcional)<textarea id="xCau" rows="2">' + esc(t.causa || '') + '</textarea></label>';
    if (dest === 'CERRADO') {
      const rz = t.estado === 'ESPERANDO_CLIENTE' ? lista('RAZON_CIERRE').filter((v) => v === 'Falta de respuesta del cliente') : lista('RAZON_CIERRE');
      return '<label>Razón de cierre<select id="xRaz"><option value="">Elige…</option>' + rz.map((v) => '<option>' + esc(v) + '</option>').join('') + '</select></label>';
    }
    if (dest === 'CANCELADO') return '<label>Razón de cancelación<select id="xRaz"><option value="">Elige…</option>' + lista('RAZON_CANCELACION').map((v) => '<option>' + esc(v) + '</option>').join('') + '</select></label>';
    return '';
  }

  async function guardar(cambios, errSel, btn) {
    const err = $(errSel); err.textContent = '';
    if (btn) btn.disabled = true;
    const { error } = await A.sb.from('tickets').update(cambios).eq('id', A.caso.id);
    if (btn) btn.disabled = false;
    if (error) { err.textContent = traducir(error.message); return false; }
    verCaso(A.caso.id);
    return true;
  }
  function traducir(m) {
    if (/caso_fabricante_obligatorio/.test(m)) return 'Falta el número del caso del fabricante (obligatorio en N3 y en espera del fabricante).';
    if (/espera_interna_completa/.test(m)) return 'Para En espera interna hay que indicar el motivo y el responsable.';
    if (/ticket_resuelto_bloqueado/.test(m)) return 'El caso está resuelto: para cambiarlo, reábrelo pasando el estado a «En progreso».';
    if (/row-level security|permission denied/i.test(m)) return 'No tienes permiso para hacer este cambio.';
    return m;
  }

  function montarCaso(t) {
    pintarBitacora();
    $('#bFiltro').onchange = pintarBitacora;
    const bita = $('#bita'), amp = $('#bAmpliar');
    const alternar = () => { const g = bita.classList.toggle('grande'); amp.textContent = g ? '✕ Volver al caso' : '⤢ Ampliar'; document.body.classList.toggle('sin-scroll', g); };
    amp.onclick = alternar;
    if (A.escBita) document.removeEventListener('keydown', A.escBita);
    A.escBita = (e) => { if (e.key === 'Escape' && bita.classList.contains('grande')) alternar(); };
    document.addEventListener('keydown', A.escBita);
    document.querySelectorAll('.adj [data-ruta]').forEach((b) => {
      b.onclick = async () => {
        const { data, error } = await A.sb.storage.from('adjuntos').createSignedUrl(b.dataset.ruta, 300);
        if (error) { alertar('No se pudo abrir el adjunto: ' + error.message); return; }
        window.open(data.signedUrl, '_blank', 'noopener');
      };
    });
    const env = $('#cEnviar');
    if (env) {
      const cTipo = $('#cTipo');
      cTipo.onchange = () => {
        const cli = cTipo.value === 'COMENTARIO';
        $('#cAyuda').textContent = cli ? 'La verá el cliente. El aviso por correo llega con el paso de notificaciones.' : 'Solo la ve el personal de IC.';
        $('#cTexto').placeholder = cli ? 'Escribe la respuesta para el cliente…' : 'Escribe la nota interna…';
      };
      env.onclick = async () => {
        const txt = $('#cTexto').value.trim(), tipo = $('#cTipo').value;
        $('#cErr').textContent = '';
        if (!txt) { $('#cErr').textContent = 'Escribe el texto.'; return; }
        env.disabled = true;
        const { data: u } = await A.sb.auth.getUser();
        const { error } = await A.sb.from('ticket_eventos').insert({ ticket_id: t.id, tipo, interno: tipo === 'NOTA_INTERNA', texto: txt, autor_user: u.user.id, autor_nombre: A.perfil.nombre });
        env.disabled = false;
        if (error) { $('#cErr').textContent = traducir(error.message); return; }
        verCaso(t.id);
      };
    }
    if (!$('#gAsigOk')) return;

    // Los tres botones (Guardar · Cambiar estado · Guardar clasificación) graban TODO lo cambiado en el caso
    // (asignación + estado + clasificación) en una sola actualización. Resuelto: asignación y clasificación
    // quedan bloqueadas; se desbloquean al elegir «En progreso» (reapertura: el SLA sigue desde donde iba).
    const gEst = $('#gEst'), ok = $('#gEstOk');
    const SEC_BLOQ = ['#gAsig', '#gAsigOk', '#gTomar', '#kTipo', '#kNivel', '#kCat', '#kSub', '#kTip', '#kImp', '#kUrg', '#kFab', '#kMayor', '#kOk'];
    const reabriendo = () => t.estado === 'RESUELTO' && gEst.value === 'EN_PROGRESO';
    const bloqueado = () => t.estado === 'RESUELTO' && !reabriendo();
    const aplicarBloqueo = () => {
      const b = bloqueado();
      SEC_BLOQ.forEach((sel) => { const e = $(sel); if (e) e.disabled = b; });
      document.querySelectorAll('.card.gest').forEach((c, i) => { if (i !== 1) c.classList.toggle('bloq', b); });
      document.querySelectorAll('.aviso-bloq').forEach((x) => { x.hidden = !b; });
      ok.disabled = !gEst.value && b;
    };
    const iguales = (a, b) => (a == null || a === '' ? null : a) === (b == null || b === '' ? null : b);

    function recolectar() {
      const c = {};
      if (!bloqueado()) {
        const asig = $('#gAsig').value || null;
        if (!iguales(asig, t.asignado_a)) c.asignado_a = asig;
        const k = {
          tipo: $('#kTipo').value, nivel: $('#kNivel').value,
          categoria: $('#kCat').value || null, subcategoria: $('#kSub').value || null, tipologia_id: $('#kTip').value ? Number($('#kTip').value) : null,
          impacto: $('#kImp').value || null, urgencia: $('#kUrg').value || null,
          caso_fabricante: $('#kFab').value.trim() || null
        };
        Object.keys(k).forEach((x) => { if (!iguales(k[x], t[x])) c[x] = k[x]; });
        if ($('#kMayor').checked !== !!t.incidente_mayor) c.incidente_mayor = $('#kMayor').checked;
      }
      const d = gEst.value;
      if (d) {
        c.estado = d;
        if (d === 'EN_ESPERA_INTERNA') {
          c.espera_motivo = $('#xMot').value; c.espera_responsable = $('#xResp').value.trim(); c.espera_detalle = $('#xDet').value.trim() || null;
          if (!c.espera_motivo || !c.espera_responsable) return 'Indica el motivo y el responsable de la espera.';
          if (c.espera_motivo === 'FABRICANTE') { const f = $('#xFab').value.trim(); if (!f) return 'Indica el número del caso del fabricante.'; c.caso_fabricante = f; }
          if ($('#xEta').value) c.eta = new Date($('#xEta').value).toISOString();
        }
        if (d === 'RESUELTO') { c.solucion = $('#xSol').value.trim(); c.causa = $('#xCau').value.trim() || null; if (!c.solucion) return 'Registra la solución.'; }
        if (d === 'CERRADO') { c.razon_cierre = $('#xRaz').value; if (!c.razon_cierre) return 'Elige la razón de cierre.'; }
        if (d === 'CANCELADO') { c.razon_cancelacion = $('#xRaz').value; if (!c.razon_cancelacion) return 'Elige la razón de cancelación.'; }
      }
      return c;
    }
    async function guardarTodo(errSel, btn) {
      document.querySelectorAll('#gAsigErr, #gEstErr, #kErr').forEach((e) => { e.textContent = ''; });
      const c = recolectar();
      if (typeof c === 'string') { $('#gEstErr').textContent = c; return; }
      if (!Object.keys(c).length) { $(errSel).textContent = 'No hay cambios para guardar.'; return; }
      if ((c.estado === 'CERRADO' || c.estado === 'CANCELADO') && !confirm('El ticket quedará ' + ESTADOS[c.estado].toLowerCase() + ' y en solo lectura. ¿Continuar?')) return;
      guardar(c, errSel, btn);
    }

    $('#gAsigOk').onclick = (ev) => guardarTodo('#gAsigErr', ev.currentTarget);
    if ($('#gTomar')) $('#gTomar').onclick = (ev) => { $('#gAsig').value = A.yo.id; guardarTodo('#gAsigErr', ev.currentTarget); };
    ok.onclick = (ev) => guardarTodo('#gEstErr', ev.currentTarget);
    $('#kOk').onclick = (ev) => guardarTodo('#kErr', ev.currentTarget);

    gEst.onchange = () => {
      $('#gEstCampos').innerHTML = camposEstado(gEst.value, t);
      $('#gEstErr').textContent = '';
      const mot = $('#xMot');
      if (mot) { const f = () => { $('#xFabC').hidden = mot.value !== 'FABRICANTE'; }; mot.onchange = f; f(); }
      aplicarBloqueo();
    };
    ok.disabled = false;

    const kCat = $('#kCat'), kSub = $('#kSub'), kTip = $('#kTip');
    kCat.onchange = () => {
      kSub.innerHTML = '<option value="">Elige…</option>' + A.subs.filter((x) => x.categoria === kCat.value).map((x) => '<option value="' + esc(x.codigo) + '">' + esc(x.codigo + ' · ' + x.nombre) + '</option>').join('');
      kTip.innerHTML = '<option value="">Elige…</option>';
    };
    kSub.onchange = () => {
      kTip.innerHTML = '<option value="">Elige…</option>' + A.tips.filter((x) => x.subcategoria === kSub.value).map((x) => '<option value="' + x.id + '">' + esc(x.nombre) + '</option>').join('');
    };
    const prio = () => {
      const i = $('#kImp').value, u = $('#kUrg').value;
      $('#kPrio').innerHTML = i && u ? 'La prioridad la calcula la matriz de 2300-MAN-OPE al guardar.' : 'Con impacto y urgencia se calcula la prioridad y empieza a correr el SLA.';
      $('#kFabC').classList.toggle('obl', $('#kNivel').value === 'N3');
    };
    $('#kImp').onchange = prio; $('#kUrg').onchange = prio; $('#kNivel').onchange = prio; prio();
    aplicarBloqueo();
  }

  // ---------- Indicadores (2312-MAN-OPE §10.1; cálculo en la base: public.indicadores, 0011) ----------
  // Fuente «demo»: histórico ficticio del esquema demo. Fuente «real»: tickets reales.
  // Administrador y Gerencia ven todo; un técnico ve solo los suyos (2312-MAN-OPE §5, «Ver indicadores»).
  const METAS = { cumple: 95, n1: 70, csat: 4.5 };
  // Colores por función (guía dataviz): categoría = identidad (3 primeros tonos validados para daltonismo);
  // satisfacción = escala divergente azul ↔ rojo con gris al centro; cumplimiento = estado frente a la meta.
  const COL_CAT = { SW: '#257de0', BIO: '#f47230', GEN: '#00b894' };
  const COL_CSAT = { 5: '#257de0', 4: '#8fbdf0', 3: '#c4c4c4', 2: '#f3a3a3', 1: '#ec4647' };
  const COL = { volumen: '#257de0', cumple: '#0aac23', bajo: '#f18a59', causa: '#6a4ce2', solucion: '#e24d8b' };
  const catDeSub = (cod) => String(cod || '').split('-')[0];
  const catDeTip = (nombre) => { const t = A.tips.find((x) => x.nombre === nombre); return t ? catDeSub(t.subcategoria) : ''; };
  const leyendaCat = () => '<div class="ley">' + Object.keys(COL_CAT).map((k) => '<span><i style="background:' + COL_CAT[k] + '"></i>' + esc(((A.cats.find((c2) => c2.codigo === k) || {}).nombre || k).replace(/^\w+ - /, '')) + '</span>').join('') + '</div>';
  const I = { fuente: 'demo', f: { desde: '', hasta: '', empresa: '', linea: '', agente: '', prioridad: '' }, casos: { q: '', estado: '', cumple: '', desde_fila: 0 } };
  const veTodo = () => !!(A.yo && (A.yo.rol === 'ADMIN' || A.yo.es_gerencia || A.yo.es_director));
  const horas = (m) => (m == null ? '—' : m >= 60 ? (m / 60).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' h' : Math.round(m) + ' min');
  const pctTxt = (v) => (v == null ? '—' : Number(v).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' %');
  const num = (v) => (v == null ? '—' : Number(v).toLocaleString('es-CO'));
  const dec = (v, n) => (v == null ? '—' : Number(v).toLocaleString('es-CO', { minimumFractionDigits: n, maximumFractionDigits: n }));
  const mesTxt = (d) => new Date(d + 'T12:00:00').toLocaleDateString('es-CO', { month: 'short', year: '2-digit' }).replace('.', '');
  const hoyISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

  function filtroAgente(op) {
    if (veTodo()) return I.f.agente;
    // Técnico: solo sus casos. En la demo se reconoce por el primer nombre; en datos reales, por su registro.
    if (I.fuente === 'real') return A.yo ? A.yo.id : '__nadie';
    const pn = sinTilde(String(A.perfil.nombre || '').split(' ')[0]);
    const a = (op.agentes || []).find((x) => sinTilde(String(x.k).split(' ')[0]) === pn);
    return a ? a.id : '__nadie';
  }
  function params(extra) {
    return Object.assign({ fuente: I.fuente }, I.f, { agente: filtroAgente(I.op || {}) }, extra || {});
  }

  async function verIndicadores(tab) {
    $('#migas').innerHTML = '<b>Seguimiento</b> / Indicadores';
    const pg = $('#pagina');
    if (!I.op || I.opFuente !== I.fuente) {
      pg.innerHTML = '<p class="cargando">Calculando indicadores…</p>';
      const r = await A.sb.rpc('indicadores', { p: { fuente: I.fuente } });
      if (r.error) { pg.innerHTML = '<div class="aviso err-gen">No se pudieron calcular los indicadores: ' + esc(r.error.message) + '</div>'; return; }
      I.op = r.data.opciones; I.opFuente = I.fuente;
      if (!I.f.desde && I.op.rango) { I.f.desde = I.op.rango.desde || ''; I.f.hasta = I.op.rango.hasta || ''; }
    }
    const op = I.op;
    pg.innerHTML =
      '<div class="tit"><div><h1>Indicadores</h1>' + (veTodo() ? '' : '<p class="sub"><span class="chip gris">Ves solo tus casos</span></p>') + '</div>' +
      '<label class="fuente">Datos <select id="iFuente"><option value="demo"' + (I.fuente === 'demo' ? ' selected' : '') + '>Histórico ficticio (demo)</option><option value="real"' + (I.fuente === 'real' ? ' selected' : '') + '>Casos reales</option></select></label></div>' +
      (I.fuente === 'demo' ? '<div class="aviso amb-f demo-aviso"><i class="ti ti-flask"></i> Estás viendo <b>datos inventados</b> para probar los reportes: empresas, contactos, casos y encuestas ficticios. No son clientes ni casos reales.</div>' : '') +
      '<div class="tabs"><a href="#/indicadores" class="' + (tab === 'tablero' ? 'act' : '') + '">Tablero</a><a href="#/indicadores/casos" class="' + (tab === 'casos' ? 'act' : '') + '">Casos</a></div>' +
      '<div class="filtros ind-filtros">' +
      '<label>Desde<input type="date" id="iDesde" value="' + esc(I.f.desde) + '"></label><label>Hasta<input type="date" id="iHasta" value="' + esc(I.f.hasta) + '"></label>' +
      '<span class="presets"><button type="button" class="lnk chico" data-pre="30">Últimos 30 días</button><button type="button" class="lnk chico" data-pre="mes">Este mes</button><button type="button" class="lnk chico" data-pre="todo">Todo</button></span>' +
      '<select id="iEmp"><option value="">Todas las empresas</option>' + (op.empresas || []).map((x) => '<option value="' + esc(x.id) + '"' + (I.f.empresa === x.id ? ' selected' : '') + '>' + esc(x.k) + '</option>').join('') + '</select>' +
      '<select id="iLinea">' + ops({ Hardware: 'Hardware', Software: 'Software', Otro: 'Otro' }, I.f.linea, 'Todas las líneas') + '</select>' +
      (veTodo() ? '<select id="iAg"><option value="">Todos los técnicos</option>' + (op.agentes || []).map((x) => '<option value="' + esc(x.id) + '"' + (I.f.agente === x.id ? ' selected' : '') + '>' + esc(x.k) + '</option>').join('') + '</select>' : '') +
      '<select id="iPrio">' + ops(PRIORIDADES, I.f.prioridad, 'Todas las prioridades') + '</select>' +
      '<button type="button" class="lnk chico" id="iLimpiar">Quitar filtros</button></div>' +
      '<div id="iCuerpo"><p class="cargando">Calculando…</p></div>';
    $('#iFuente').onchange = (e) => { I.fuente = e.target.value; I.f = { desde: '', hasta: '', empresa: '', linea: '', agente: '', prioridad: '' }; I.casos.desde_fila = 0; verIndicadores(tab); };
    const cambiar = () => {
      I.f.desde = $('#iDesde').value; I.f.hasta = $('#iHasta').value; I.f.empresa = $('#iEmp').value; I.f.linea = $('#iLinea').value;
      I.f.agente = $('#iAg') ? $('#iAg').value : ''; I.f.prioridad = $('#iPrio').value; I.casos.desde_fila = 0;
      cargarInd(tab);
    };
    ['#iDesde', '#iHasta', '#iEmp', '#iLinea', '#iAg', '#iPrio'].forEach((sel) => { const el = $(sel); if (el) el.onchange = cambiar; });
    document.querySelectorAll('[data-pre]').forEach((b) => {
      b.onclick = () => {
        const hoy = hoyISO(), p = b.dataset.pre;
        if (p === 'todo') { $('#iDesde').value = op.rango.desde || ''; $('#iHasta').value = op.rango.hasta || ''; }
        if (p === 'mes') { $('#iDesde').value = hoy.slice(0, 8) + '01'; $('#iHasta').value = hoy; }
        if (p === '30') { const d = new Date(hoy + 'T12:00:00'); d.setDate(d.getDate() - 29); $('#iDesde').value = d.toISOString().slice(0, 10); $('#iHasta').value = hoy; }
        cambiar();
      };
    });
    $('#iLimpiar').onclick = () => { I.f = { desde: op.rango.desde || '', hasta: op.rango.hasta || '', empresa: '', linea: '', agente: '', prioridad: '' }; verIndicadores(tab); };
    cargarInd(tab);
  }

  async function cargarInd(tab) {
    const c = $('#iCuerpo'); if (!c) return;
    c.innerHTML = '<p class="cargando">Calculando…</p>';
    if (tab === 'casos') return cargarCasos();
    const r = await A.sb.rpc('indicadores', { p: params() });
    if (r.error) { c.innerHTML = '<div class="aviso err-gen">' + esc(r.error.message) + '</div>'; return; }
    const d = r.data, k = d.kpis;
    if (!k.total) { c.innerHTML = '<p class="vacio">No hay casos con estos filtros.</p>'; return; }
    const tarjeta = (tit, val, meta, ok, pie) => '<div class="kpi' + (ok === true ? ' ok' : ok === false ? ' bajo' : '') + '"><span class="kpi-t">' + esc(tit) + '</span><b>' + val + '</b>' +
      (meta ? '<span class="kpi-m">' + (ok === true ? '<i class="ti ti-circle-check"></i>' : ok === false ? '<i class="ti ti-alert-triangle"></i>' : '') + esc(meta) + '</span>' : '') +
      (pie ? '<span class="kpi-p">' + pie + '</span>' : '') + '</div>';
    const cumpleOk = (v) => (v == null ? null : v >= METAS.cumple);
    c.innerHTML =
      '<div class="kpis">' +
      tarjeta('Cumplimiento SLA de resolución', pctTxt(k.cumple_resol), 'Meta ≥ 95 %', cumpleOk(k.cumple_resol), num(k.cerrados) + ' cerrados') +
      tarjeta('Cumplimiento SLA de respuesta', pctTxt(k.cumple_resp), 'Meta ≥ 95 %', cumpleOk(k.cumple_resp), 'Primera respuesta a tiempo') +
      tarjeta('Tiempo promedio de respuesta', horas(k.prom_resp_min), 'Dentro del SLA vigente', null, 'Horas hábiles') +
      tarjeta('Tiempo promedio de resolución', horas(k.prom_resol_min), 'Dentro del SLA vigente', null, 'Sin el tiempo en pausa') +
      tarjeta('Resolución en Nivel 1', pctTxt(k.n1), 'Meta ≥ 70 %', k.n1 == null ? null : k.n1 >= METAS.n1, 'De los cerrados') +
      tarjeta('Satisfacción (CSAT)', k.csat == null ? '—' : Number(k.csat).toLocaleString('es-CO') + ' / 5', 'Meta ≥ 4,5', k.csat == null ? null : k.csat >= METAS.csat, num(k.respondidas) + ' respuestas') +
      tarjeta('Clientes satisfechos', pctTxt(k.satisfechos), 'Tendencia', null, 'Respuestas con 4 o 5') +
      tarjeta('Respuesta a la encuesta', pctTxt(k.tasa_encuesta), 'Tendencia', null, num(k.respondidas) + ' de ' + num(k.encuestas) + ' enviadas') +
      tarjeta('Tickets reabiertos', pctTxt(k.reabiertos), 'Minimizar', null, 'De los cerrados') +
      tarjeta('Cerrados por falta de respuesta', pctTxt(k.falta_respuesta), 'Tendencia', null, 'Del cliente') +
      tarjeta('Tiempo en espera del cliente', horas(k.prom_espera_min), 'Tendencia', null, 'Promedio por caso') +
      tarjeta('Escalados al fabricante (N3)', num(k.n3), 'Tendencia', null, 'Casos') +
      tarjeta('Casos del periodo', num(k.total), '', null, num(k.cerrados) + ' cerrados · ' + num(k.activos) + ' activos · ' + num(k.cancelados) + ' cancelados') +
      '</div>' +
      '<div class="ind-g2">' +
      '<div class="card ind-card"><h2>Casos por mes</h2>' + barrasMes(d.por_mes, 'creados', (v) => num(v) + ' casos', null, null, () => COL.volumen) + '</div>' +
      '<div class="card ind-card"><h2>Cumplimiento del SLA de resolución por mes</h2>' + '<div class="ley"><span><i style="background:' + COL.cumple + '"></i>Cumple la meta</span><span><i style="background:' + COL.bajo + '"></i>Debajo de la meta</span></div>' +
        barrasMes(d.por_mes, 'cumple', (v) => pctTxt(v), 100, METAS.cumple, (v) => (v >= METAS.cumple ? COL.cumple : COL.bajo)) + '</div>' +
      '</div>' +
      '<div class="card ind-card"><h2>Por prioridad</h2>' + tabla(['Prioridad', 'Casos', 'Cerrados', 'SLA respuesta', 'SLA resolución', 'Resolución promedio'],
        d.por_prioridad.map((x) => [chipPrio(x.k), num(x.n), num(x.cerrados), semaforo(x.cumple_resp), semaforo(x.cumple_resol), horas(x.prom_resol)])) + '</div>' +
      '<div class="card ind-card"><h2>Por técnico</h2>' + tabla(['Técnico', 'Casos', 'Cerrados', 'SLA resolución', 'Resolución promedio', 'Resueltos en N1', 'CSAT'],
        d.por_tecnico.map((x) => ['<button type="button" class="lnk" data-ag="' + esc(x.id || '') + '">' + esc(x.k) + '</button>', num(x.n), num(x.cerrados), semaforo(x.cumple_resol), x.prom_resol == null ? '—' : dec(x.prom_resol / 60, 1) + ' h', pctTxt(x.n1), x.csat == null ? '—' : Number(x.csat).toLocaleString('es-CO')])) + '</div>' +
      '<div class="card ind-card"><h2>Clientes con más casos</h2>' + tabla(['Empresa', 'Casos', 'SLA resolución', 'CSAT'],
        d.por_cliente.map((x) => ['<button type="button" class="lnk" data-emp="' + esc(x.id) + '">' + esc(x.k) + '</button>', num(x.n), semaforo(x.cumple_resol), dec(x.csat, 2)])) + '</div>' +
      '<div class="ind-g2">' +
      '<div class="card ind-card"><h2>Por categoría</h2>' + barrasH(d.por_categoria.map((x) => ({ k: (A.cats.find((c2) => c2.codigo === x.k) || {}).nombre || x.k, n: x.n, c: COL_CAT[x.k] || '#8a96a0' })), true) + '</div>' +
      '<div class="card ind-card"><h2>Subcategorías con más casos</h2>' + leyendaCat() + barrasH(d.por_subcategoria.map((x) => Object.assign({ c: COL_CAT[catDeSub(x.k)] || '#8a96a0' }, x))) + '</div>' +
      '<div class="card ind-card"><h2>Tipologías con más casos</h2>' + leyendaCat() + barrasH(d.por_tipologia.map((x) => Object.assign({ c: COL_CAT[catDeTip(x.k)] || '#8a96a0' }, x))) + '</div>' +
      '<div class="card ind-card"><h2>Distribución de la satisfacción</h2>' + barrasH([5, 4, 3, 2, 1].map((v) => ({ k: v + (v === 1 ? ' · Muy insatisfecho' : v === 5 ? ' · Muy satisfecho' : ''), n: (d.csat_dist.find((x) => x.k === v) || {}).n || 0, c: COL_CSAT[v] }))) + '</div>' +
      '<div class="card ind-card"><h2>Causa raíz</h2>' + barrasH(d.causa_raiz.map((x) => Object.assign({ c: COL.causa }, x))) + '</div>' +
      '<div class="card ind-card"><h2>Tipo de solución</h2>' + barrasH(d.tipo_solucion.map((x) => Object.assign({ c: COL.solucion }, x))) + '</div>' +
      '</div>';
    c.querySelectorAll('[data-ag]').forEach((b) => { if (veTodo() && b.dataset.ag) b.onclick = () => { I.f.agente = b.dataset.ag; verIndicadores('tablero'); }; });
    c.querySelectorAll('[data-emp]').forEach((b) => { b.onclick = () => { I.f.empresa = b.dataset.emp; verIndicadores('tablero'); }; });
  }
  function semaforo(v) {
    if (v == null) return '—';
    const ok = v >= METAS.cumple;
    return '<span class="sem ' + (ok ? 'ok' : 'bajo') + '"><i class="ti ' + (ok ? 'ti-circle-check' : 'ti-alert-triangle') + '"></i>' + pctTxt(v) + '</span>';
  }
  function tabla(cab, filas) {
    return '<div class="tabla-caja"><table class="tabla ind-tabla"><thead><tr>' + cab.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
      (filas.length ? filas.map((f) => '<tr>' + f.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + cab.length + '" class="vacio">Sin datos.</td></tr>') + '</tbody></table></div>';
  }
  // Barras verticales por mes (un solo color; línea punteada de meta si aplica). Pasar el mouse muestra el valor.
  function barrasMes(serie, campo, fmt, maxFijo, meta, color) {
    if (!serie.length) return '<p class="peq">Sin datos.</p>';
    const max = maxFijo || Math.max(1, ...serie.map((x) => x[campo] || 0));
    const W = 560, H = 190, base = 160, top = 14, paso = W / serie.length, ancho = Math.min(46, paso * 0.6);
    const y = (v) => base - ((v || 0) / max) * (base - top);
    let svg = '<svg class="graf" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Gráfico por mes">';
    [0.5, 1].forEach((f) => { svg += '<line x1="0" x2="' + W + '" y1="' + y(max * f) + '" y2="' + y(max * f) + '" class="grid"/><text x="0" y="' + (y(max * f) - 3) + '" class="eje">' + esc(fmt(max * f)) + '</text>'; });
    serie.forEach((x, i) => {
      const v = x[campo], cx = i * paso + paso / 2, h = base - y(v);
      svg += '<g class="bar"><title>' + esc(mesTxt(x.mes) + ': ' + fmt(v)) + '</title><rect x="' + (i * paso) + '" y="' + top + '" width="' + paso + '" height="' + (base - top) + '" fill="transparent"/>' +
        (v == null ? '' : '<path d="M' + (cx - ancho / 2) + ',' + base + ' v' + -(Math.max(h, 0) - 4) + ' q0,-4 4,-4 h' + (ancho - 8) + ' q4,0 4,4 v' + (Math.max(h, 0) - 4) + ' z" class="barra" style="fill:' + (color ? color(v) : COL.volumen) + '"/>') +
        '<text x="' + cx + '" y="' + (base + 16) + '" text-anchor="middle" class="eje">' + esc(mesTxt(x.mes)) + '</text>' +
        (v == null ? '' : '<text x="' + cx + '" y="' + (y(v) - 5) + '" text-anchor="middle" class="val">' + esc(fmt(v)) + '</text>') + '</g>';
    });
    if (meta) svg += '<line x1="0" x2="' + W + '" y1="' + y(meta) + '" y2="' + y(meta) + '" class="meta"/><text x="' + W + '" y="' + (y(meta) - 4) + '" text-anchor="end" class="eje meta-t">Meta ' + meta + ' %</text>';
    return svg + '</svg>';
  }
  function barrasH(lst, conTotal) {
    if (!lst || !lst.length) return '<p class="peq">Sin datos.</p>';
    const max = Math.max(1, ...lst.map((x) => x.n)), tot = lst.reduce((s2, x) => s2 + x.n, 0);
    return '<ul class="bh">' + lst.map((x) => '<li title="' + esc(x.k + ': ' + num(x.n) + ' (' + pctTxt(tot ? 100 * x.n / tot : 0) + ')') + '"><span class="bh-k">' + esc(x.k) + '</span>' +
      '<span class="bh-b"><i style="width:' + (100 * x.n / max).toFixed(1) + '%' + (x.c ? ';background:' + x.c : '') + '"></i></span><span class="bh-n">' + num(x.n) + '</span></li>').join('') +
      (conTotal ? '<li class="bh-tot"><span class="bh-k">Total</span><span></span><span class="bh-n">' + num(tot) + '</span></li>' : '') + '</ul>';
  }

  async function cargarCasos() {
    const c = $('#iCuerpo'), K = I.casos;
    const r = await A.sb.rpc('indicadores_casos', { p: params({ q: K.q, estado: K.estado, cumple: K.cumple, desde_fila: K.desde_fila, limite: 50 }) });
    if (r.error) { c.innerHTML = '<div class="aviso err-gen">' + esc(r.error.message) + '</div>'; return; }
    const d = r.data, ini = K.desde_fila;
    c.innerHTML = '<div class="filtros"><input type="text" id="cBus" class="ancho" placeholder="Buscar N°, empresa, tipología o técnico…" value="' + esc(K.q) + '">' +
      '<select id="cEst"><option value="">Todos los estados</option>' + Object.keys(ESTADOS).map((e) => '<option value="' + e + '"' + (K.estado === e ? ' selected' : '') + '>' + ESTADOS[e] + '</option>').join('') + '</select>' +
      '<select id="cCum">' + ops({ true: 'Dentro del SLA', false: 'Fuera del SLA' }, K.cumple, 'SLA de resolución: todos') + '</select>' +
      '<span class="cuenta">' + num(d.total) + ' casos</span></div>' +
      '<div class="tabla-caja"><table class="tabla ind-tabla"><thead><tr><th>N°</th><th>Creado</th><th>Empresa</th><th>Tipología</th><th>Prioridad</th><th>Técnico</th><th>Estado</th><th>Respuesta</th><th>Resolución</th><th>CSAT</th></tr></thead><tbody>' +
      (d.filas.length ? d.filas.map((x) => '<tr' + (I.fuente === 'real' ? ' data-id="' + x.id + '" class="clic"' : '') + '><td class="num">' + x.id + '</td><td class="peq">' + esc(fecha(x.creado_en)) + '</td><td>' + esc(x.empresa) + '</td>' +
        '<td>' + esc(x.tipologia || '—') + '<div class="peq">' + esc(x.subcategoria || '') + ' · ' + esc(x.nivel) + '</div></td><td>' + chipPrio(x.prioridad) + '</td><td>' + esc(x.agente || 'Por asignar') + '</td><td>' + chipEstado(x.estado) + '</td>' +
        '<td>' + tiempo(x.min_resp, x.cumple_resp) + '</td><td>' + tiempo(x.min_resol, x.cumple_resol) + '</td><td>' + (x.csat == null ? (x.respondida ? '—' : '<span class="peq">—</span>') : '<b>' + x.csat + '</b>') + '</td></tr>').join('')
        : '<tr><td colspan="10" class="vacio">No hay casos con estos filtros.</td></tr>') + '</tbody></table></div>' +
      '<div class="pagin"><button type="button" class="btn sec chico" id="cAnt"' + (ini <= 0 ? ' disabled' : '') + '>← Anteriores</button><span class="peq">' + (d.total ? (ini + 1) + '–' + Math.min(ini + 50, d.total) + ' de ' + num(d.total) : '') + '</span>' +
      '<button type="button" class="btn sec chico" id="cSig"' + (ini + 50 >= d.total ? ' disabled' : '') + '>Siguientes →</button></div>';
    let tmr;
    $('#cBus').oninput = (e) => { clearTimeout(tmr); tmr = setTimeout(() => { K.q = e.target.value; K.desde_fila = 0; cargarCasos().then(() => { const b = $('#cBus'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }); }, 350); };
    $('#cEst').onchange = (e) => { K.estado = e.target.value; K.desde_fila = 0; cargarCasos(); };
    $('#cCum').onchange = (e) => { K.cumple = e.target.value; K.desde_fila = 0; cargarCasos(); };
    $('#cAnt').onclick = () => { K.desde_fila = Math.max(0, ini - 50); cargarCasos(); };
    $('#cSig').onclick = () => { K.desde_fila = ini + 50; cargarCasos(); };
    c.querySelectorAll('tr[data-id]').forEach((tr) => { tr.onclick = () => { location.hash = '#/caso/' + tr.dataset.id; }; });
  }
  function tiempo(m, ok) {
    if (m == null) return '<span class="peq">—</span>';
    return '<span class="sem ' + (ok === false ? 'bajo' : ok === true ? 'ok' : '') + '">' + (ok === false ? '<i class="ti ti-alert-triangle"></i>' : '') + horas(m) + '</span>';
  }

  // ---------- Catálogo de clasificación: categorías › subcategorías › tipologías (2313-CAT-OPE) ----------
  // Crear y editar lo hace el administrador (la base solo lo permite a ADMIN). No se borra: se desactiva.
  async function recargarCatalogo() {
    const [ca, su, ti] = await Promise.all([
      A.sb.from('cat_categorias').select('codigo,nombre,linea,orden,activo').order('codigo'),
      A.sb.from('cat_subcategorias').select('codigo,categoria,nombre,definicion,activo').order('codigo'),
      A.sb.from('cat_tipologias').select('id,subcategoria,nombre,definicion,ejemplo,activo').order('nombre')
    ]);
    const e = [ca, su, ti].find((r) => r.error); if (e) throw new Error(e.error.message);
    A.catTodo = { cats: ca.data, subs: su.data, tips: ti.data };
    A.cats = ca.data.filter((x) => x.activo !== false); A.subs = su.data.filter((x) => x.activo); A.tips = ti.data.filter((x) => x.activo);
  }
  function sigCodigoSub(cat) {
    const todos = (A.catTodo ? A.catTodo.subs : A.subs).filter((x) => x.categoria === cat);
    const n = todos.reduce((m, x) => Math.max(m, Number((x.codigo.split('-')[1] || '0').replace(/\D/g, '')) || 0), 0) + 1;
    return cat + '-' + String(n).padStart(2, '0');
  }
  function abrirClasif(pre, listo, tipEditar) {
    pre = pre || {};
    const f = document.createElement('div'); f.className = 'modal-fondo';
    const editar = !!tipEditar;
    f.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="modal-cab"><h2>' + (editar ? 'Editar tipología' : 'Nueva clasificación') + '</h2><button type="button" class="lnk" data-x>✕</button></div>' +
      (editar ? '' :
      '<p class="peq">Elige o crea los tres niveles. Lo nuevo queda disponible de inmediato para clasificar tickets. Recuerda actualizar el catálogo 2313-CAT-OPE.</p>' +
      '<fieldset><legend>1 · Categoría</legend><select id="nCat"><option value="">Elige…</option>' + A.cats.map((x) => '<option value="' + esc(x.codigo) + '"' + (x.codigo === pre.cat ? ' selected' : '') + '>' + esc(x.nombre) + '</option>').join('') + '<option value="__nueva">+ Nueva categoría…</option></select>' +
      '<div id="nCatNueva" class="g3" hidden><label>Código<input type="text" id="nCatCod" maxlength="4" placeholder="Ej. RED"></label><label>Nombre<input type="text" id="nCatNom" placeholder="Ej. Redes"></label>' +
      '<label>Línea<select id="nCatLin"><option>Hardware</option><option>Software</option><option>Otro</option></select></label></div></fieldset>' +
      '<fieldset><legend>2 · Subcategoría</legend><select id="nSub"></select>' +
      '<div id="nSubNueva" hidden><div class="g3"><label>Código<input type="text" id="nSubCod" readonly></label><label class="span2">Nombre<input type="text" id="nSubNom" placeholder="Ej. Cableado"></label></div>' +
      '<label>Definición (opcional)<textarea id="nSubDef" rows="2"></textarea></label></div></fieldset>') +
      '<fieldset><legend>' + (editar ? 'Tipología' : '3 · Tipología') + '</legend><label>Nombre<input type="text" id="nTipNom" value="' + esc(editar ? tipEditar.nombre : '') + '" placeholder="Ej. Punto de red sin señal"></label>' +
      '<label>Definición (opcional)<textarea id="nTipDef" rows="2">' + esc(editar ? tipEditar.definicion || '' : '') + '</textarea></label>' +
      '<label>Ejemplo (opcional)<textarea id="nTipEj" rows="2">' + esc(editar ? tipEditar.ejemplo || '' : '') + '</textarea></label></fieldset>' +
      '<div class="err" id="nErr"></div><div class="modal-pie"><button type="button" class="btn sec" data-x>Cancelar</button><button type="button" class="btn" id="nOk">Guardar</button></div></div>';
    document.body.appendChild(f);
    const cerrar = () => f.remove();
    f.querySelectorAll('[data-x]').forEach((b) => { b.onclick = cerrar; });
    f.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
    const q = (s2) => f.querySelector(s2);
    if (!editar) {
      const nCat = q('#nCat'), nSub = q('#nSub');
      const subs = () => {
        const c = nCat.value, nueva = c === '__nueva';
        q('#nCatNueva').hidden = !nueva;
        nSub.innerHTML = '<option value="">' + (c ? 'Elige…' : 'Primero elige la categoría') + '</option>' +
          (nueva ? '' : A.subs.filter((x) => x.categoria === c).map((x) => '<option value="' + esc(x.codigo) + '"' + (x.codigo === pre.sub ? ' selected' : '') + '>' + esc(x.codigo + ' · ' + x.nombre) + '</option>').join('')) +
          (c ? '<option value="__nueva"' + (nueva ? ' selected' : '') + '>+ Nueva subcategoría…</option>' : '');
        subNueva();
      };
      const subNueva = () => {
        const nueva = nSub.value === '__nueva'; q('#nSubNueva').hidden = !nueva;
        const c = nCat.value === '__nueva' ? q('#nCatCod').value.trim().toUpperCase() : nCat.value;
        if (nueva) q('#nSubCod').value = c ? sigCodigoSub(c) : '';
      };
      nCat.onchange = () => { pre.sub = ''; subs(); }; nSub.onchange = subNueva; q('#nCatCod').oninput = subNueva;
      subs();
    }
    setTimeout(() => { const i = q(editar ? '#nTipNom' : '#nCat'); if (i) i.focus(); }, 30);
    q('#nOk').onclick = async () => {
      const err = q('#nErr'); err.textContent = '';
      const tip = { nombre: q('#nTipNom').value.trim(), definicion: q('#nTipDef').value.trim() || null, ejemplo: q('#nTipEj').value.trim() || null };
      if (!tip.nombre) { err.textContent = 'Escribe el nombre de la tipología.'; return; }
      const ok = q('#nOk'); ok.disabled = true;
      try {
        if (editar) {
          const r = await A.sb.from('cat_tipologias').update(tip).eq('id', tipEditar.id); if (r.error) throw r.error;
          await recargarCatalogo(); cerrar(); if (listo) listo({ tip: tipEditar.id }); return;
        }
        let cat = q('#nCat').value, sub = q('#nSub').value;
        if (!cat) throw new Error('Elige o crea la categoría.');
        if (cat === '__nueva') {
          const cod = q('#nCatCod').value.trim().toUpperCase(), nom = q('#nCatNom').value.trim();
          if (!/^[A-Z]{2,4}$/.test(cod)) throw new Error('El código de la categoría lleva de 2 a 4 letras (ej. RED).');
          if (!nom) throw new Error('Escribe el nombre de la categoría.');
          if ((A.catTodo ? A.catTodo.cats : A.cats).some((x) => x.codigo === cod)) throw new Error('Ya existe una categoría con el código ' + cod + '.');
          const orden = (A.catTodo ? A.catTodo.cats : A.cats).reduce((m, x) => Math.max(m, x.orden || 0), 0) + 1;
          const r = await A.sb.from('cat_categorias').insert({ codigo: cod, nombre: cod + ' - ' + nom, linea: q('#nCatLin').value, orden }); if (r.error) throw r.error;
          cat = cod;
        }
        if (!sub) throw new Error('Elige o crea la subcategoría.');
        if (sub === '__nueva') {
          const nom = q('#nSubNom').value.trim(); if (!nom) throw new Error('Escribe el nombre de la subcategoría.');
          const cod = sigCodigoSub(cat);
          const r = await A.sb.from('cat_subcategorias').insert({ codigo: cod, categoria: cat, nombre: nom, definicion: q('#nSubDef').value.trim() || null }); if (r.error) throw r.error;
          sub = cod;
        }
        const r = await A.sb.from('cat_tipologias').insert(Object.assign({ subcategoria: sub }, tip)).select('id').single(); if (r.error) throw r.error;
        await recargarCatalogo(); cerrar();
        alertar('Clasificación guardada: ' + sub + ' · ' + tip.nombre);
        if (listo) listo({ cat, sub, tip: r.data.id });
      } catch (e) {
        ok.disabled = false; err.textContent = traducir(e.message || String(e));
      }
    };
  }

  async function verTipologias() {
    $('#migas').innerHTML = '<b>Configuración</b> / Tipologías';
    const pg = $('#pagina');
    pg.innerHTML = '<p class="cargando">Cargando el catálogo…</p>';
    try { await recargarCatalogo(); } catch (e) { pg.innerHTML = '<div class="aviso err-gen">' + esc(e.message) + '</div>'; return; }
    const T = A.catTodo, adm = esAdmin();
    pg.innerHTML = '<div class="tit"><div><h1>Tipologías</h1><p class="sub">Catálogo de clasificación (2313-CAT-OPE): categoría › subcategoría › tipología. ' +
      T.tips.filter((x) => x.activo).length + ' tipologías activas.' + (adm ? '' : ' · <span class="chip gris">Solo el administrador las crea o edita</span>') + '</p></div>' +
      (adm ? '<button type="button" class="btn" id="tNueva"><i class="ti ti-plus"></i>Nueva clasificación</button>' : '') + '</div>' +
      '<div class="filtros"><input type="text" id="tBuscar" placeholder="Buscar tipología, subcategoría o código…" class="ancho">' +
      '<label class="chk"><input type="checkbox" id="tInact"> Ver desactivadas</label></div><div id="tArbol"></div>';
    const pintar = () => {
      const qq = sinTilde($('#tBuscar').value.trim()), inact = $('#tInact').checked;
      $('#tArbol').innerHTML = T.cats.map((c) => {
        const subs = T.subs.filter((s2) => s2.categoria === c.codigo && (inact || s2.activo)).map((s2) => {
          const tips = T.tips.filter((t) => t.subcategoria === s2.codigo && (inact || t.activo) &&
            (!qq || sinTilde([c.nombre, s2.codigo, s2.nombre, t.nombre, t.definicion].join(' ')).includes(qq)));
          if (!tips.length && qq) return '';
          return '<div class="t-sub"><div class="t-sub-cab"><b>' + esc(s2.codigo) + '</b> ' + esc(s2.nombre) + ' <span class="peq">· ' + tips.length + '</span>' +
            (adm ? '<button type="button" class="lnk chico" data-agregar="' + esc(c.codigo) + '|' + esc(s2.codigo) + '">+ Tipología</button>' : '') + '</div>' +
            (s2.definicion ? '<div class="peq">' + esc(s2.definicion) + '</div>' : '') +
            '<ul class="t-tips">' + (tips.length ? tips.map((t) => '<li class="' + (t.activo ? '' : 'inact') + '"><div><b>' + esc(t.nombre) + '</b>' + (t.activo ? '' : ' <span class="chip gris">Desactivada</span>') +
              (t.definicion ? '<div class="peq">' + esc(t.definicion) + '</div>' : '') + (t.ejemplo ? '<div class="peq"><i>Ej.: ' + esc(t.ejemplo) + '</i></div>' : '') + '</div>' +
              (adm ? '<div class="t-acc"><button type="button" class="lnk chico" data-editar="' + t.id + '">Editar</button><button type="button" class="lnk chico" data-activo="' + t.id + '">' + (t.activo ? 'Desactivar' : 'Activar') + '</button></div>' : '') + '</li>').join('')
              : '<li class="peq">Sin tipologías.</li>') + '</ul></div>';
        }).join('');
        if (!subs && qq) return '';
        return '<div class="card t-cat"><h2>' + esc(c.nombre) + ' <span class="peq">· ' + esc(c.linea) + '</span></h2>' + subs + '</div>';
      }).join('') || '<p class="peq">No hay coincidencias.</p>';
      document.querySelectorAll('[data-agregar]').forEach((b) => { b.onclick = () => { const [c, s2] = b.dataset.agregar.split('|'); abrirClasif({ cat: c, sub: s2 }, () => verTipologias()); }; });
      document.querySelectorAll('[data-editar]').forEach((b) => { b.onclick = () => abrirClasif({}, () => verTipologias(), T.tips.find((t) => t.id === Number(b.dataset.editar))); });
      document.querySelectorAll('[data-activo]').forEach((b) => {
        b.onclick = async () => {
          const t = T.tips.find((x) => x.id === Number(b.dataset.activo));
          if (t.activo && !confirm('La tipología «' + t.nombre + '» deja de aparecer para clasificar tickets nuevos. Los tickets que ya la tienen no cambian. ¿Desactivar?')) return;
          const r = await A.sb.from('cat_tipologias').update({ activo: !t.activo }).eq('id', t.id);
          if (r.error) { alertar(traducir(r.error.message)); return; }
          verTipologias();
        };
      });
    };
    $('#tBuscar').oninput = pintar; $('#tInact').onchange = pintar;
    if ($('#tNueva')) $('#tNueva').onclick = () => abrirClasif({}, () => verTipologias());
    pintar();
  }

  // ---------- Panel de control (primera pantalla al entrar) ----------
  // Fila 1: números del momento (cada cuadro abre la lista filtrada). Fila 2: reparto de lo activo. Fila 3: periodo (30, 60, 90 días o todo).
  // Técnicos: ven los números del equipo y los suyos; la carga por técnico solo la ven administración, Dirección y Gerencia.
  const diaBog = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  const esVencido = (t) => t.vence != null && t.restante_min != null && t.restante_min < 0;
  const venceHoy = (t) => t.vence != null && !esVencido(t) && diaBog(t.vence) === hoyISO();
  const porVencer = (t) => !esVencido(t) && t.consumido != null && Number(t.consumido) >= A.alerta;
  const sinAsignar2h = (t) => !t.asignado_a && Date.now() - new Date(t.creado_en).getTime() > 2 * 3600000;
  async function verPanel() {
    $('#migas').innerHTML = '<b>Operación</b> / Panel de control';
    const pg = $('#pagina');
    pg.innerHTML = '<p class="cargando">Cargando el panel…</p>';
    const dias = A.panelDias == null ? 30 : A.panelDias;   // 30, 60, 90 o 0 = todos
    const desde = dias ? new Date(Date.now() - dias * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }) : '';
    const [bd, ind] = await Promise.all([
      A.sb.from('bandeja_tickets').select('*').in('estado', ACTIVOS),
      A.sb.rpc('indicadores', { p: desde ? { fuente: 'real', desde } : { fuente: 'real' } })
    ]);
    if (bd.error) { pg.innerHTML = '<div class="aviso err-gen">' + esc(bd.error.message) + '</div>'; return; }
    const T = bd.data || [];
    contar(T);
    const mios = A.yo ? T.filter((t) => t.asignado_a === A.yo.id) : [];
    const cuadro = (href, tit, n, clase, pie) => '<a class="kpi kpi-link' + (clase ? ' ' + clase : '') + '" href="' + href + '"><span class="kpi-t">' + esc(tit) + '</span><b>' + num(n) + '</b>' + (pie ? '<span class="kpi-p">' + pie + '</span>' : '') + '</a>';
    const nV = T.filter(esVencido).length, n2h = T.filter(sinAsignar2h).length, nPA = T.filter((t) => !t.asignado_a).length;
    const k = ind.error || !ind.data ? null : ind.data.kpis;
    const porClave = (lst, f, nombres, color) => Object.entries(lst.reduce((m, t) => { const c = f(t) || 'SIN'; m[c] = (m[c] || 0) + 1; return m; }, {}))
      .map(([c, n]) => ({ k: nombres[c] || (c === 'SIN' ? 'Sin dato' : c), n, c: color })).sort((a, b) => b.n - a.n);
    let carga = '';
    if (veTodo()) {
      const g = {}; T.forEach((t) => { const id = t.asignado_a || ''; g[id] = g[id] || { n: 0, v: 0 }; g[id].n++; if (esVencido(t)) g[id].v++; });
      carga = '<div class="card ind-card"><h2>Carga por técnico · casos activos</h2>' + tabla(['Técnico', 'Activos', 'Vencidos'],
        Object.entries(g).sort((a, b) => b[1].n - a[1].n).map(([id, x]) => [id ? esc(nombreAg(id)) : '<span class="chip amb">Por asignar</span>', num(x.n), x.v ? '<span class="chip p-CRITICA">' + num(x.v) + '</span>' : '0'])) + '</div>';
    }
    pg.innerHTML = '<div class="tit"><div><h1>Panel de control</h1><p class="sub">Así está la Mesa ahora · ' + esc(fecha(new Date())) + '</p></div>' +
      '<button type="button" class="btn sec" id="pAct"><i class="ti ti-refresh"></i>Actualizar</button></div>' +
      '<div class="kpis">' +
      cuadro('#/tickets/vencidos', 'Vencidos', nV, nV ? 'bajo' : 'ok', 'SLA ya pasado') +
      cuadro('#/tickets/vencen-hoy', 'Vencen hoy', T.filter(venceHoy).length, '', 'Antes de terminar el día') +
      cuadro('#/tickets/por-vencer', 'Por vencer', T.filter(porVencer).length, '', 'Con ' + Math.round(A.alerta * 100) + ' % o más del SLA consumido') +
      cuadro(n2h ? '#/tickets/sin-asignar-2h' : '#/tickets/por-asignar', 'Por asignar', nPA, n2h ? 'bajo' : '', n2h ? '<span class="rojo fuerte">' + num(n2h) + ' con más de 2 h sin asignar</span>' : 'Sin técnico') +
      cuadro('#/tickets/en-espera', 'En espera', T.filter((t) => EN_ESPERA.includes(t.estado)).length, '', 'SLA en pausa si espera al cliente o a un tercero') +
      cuadro('#/tickets', 'Activos', T.length, '', 'Todos los casos abiertos') +
      (A.yo && puedeEditar() ? cuadro('#/tickets/mios', 'Mis tickets', mios.length, '', mios.filter(esVencido).length ? '<span class="rojo fuerte">' + num(mios.filter(esVencido).length) + (mios.filter(esVencido).length === 1 ? ' vencido' : ' vencidos') + '</span>' : 'Asignados a mí') : '') +
      '</div>' +
      '<div class="ind-g3">' +
      '<div class="card ind-card"><h2>Activos por estado</h2>' + barrasH(porClave(T, (t) => t.estado, ESTADOS, COL.volumen), true) + '</div>' +
      '<div class="card ind-card"><h2>Activos por prioridad</h2><p class="peq">Sin clasificar = todavía sin SLA</p>' + barrasH(porClave(T, (t) => t.prioridad, Object.assign({ SIN: 'Sin clasificar' }, PRIORIDADES), COL.volumen)) + '</div>' +
      '<div class="card ind-card"><h2>Activos por línea</h2>' + barrasH(porClave(T, (t) => t.equipo_servicio || t.linea, {}, COL.volumen)) + '</div>' +
      '</div>' +
      '<div class="sec-fila"><h2 class="sec-t">' + (dias ? 'Últimos ' + dias + ' días' : 'Todo el historial') + ' <span class="peq">· ' + (dias ? 'casos creados desde ' + esc(desde) : 'todos los casos registrados') + '</span></h2>' +
      '<div class="seg" id="pDias">' + [[30, '30 días'], [60, '60 días'], [90, '90 días'], [0, 'Todos']].map(([v, t]) => '<button type="button" data-d="' + v + '"' + (v === dias ? ' class="act"' : '') + '>' + t + '</button>').join('') + '</div></div>' +
      (k ? '<div class="kpis">' +
        '<div class="kpi"><span class="kpi-t">Cumplimiento del SLA de resolución</span><b>' + pctTxt(k.cumple_resol) + '</b><span class="kpi-p">' + num(k.cerrados) + ' cerrados</span></div>' +
        '<div class="kpi"><span class="kpi-t">Tiempo promedio de resolución</span><b>' + horas(k.prom_resol_min) + '</b><span class="kpi-p">Horas hábiles, sin pausas</span></div>' +
        '<div class="kpi"><span class="kpi-t">Satisfacción (CSAT)</span><b>' + (k.csat == null ? '—' : Number(k.csat).toLocaleString('es-CO') + ' / 5') + '</b><span class="kpi-p">' + num(k.respondidas) + ' respuestas</span></div>' +
        '<div class="kpi"><span class="kpi-t">Casos del periodo</span><b>' + num(k.total) + '</b><span class="kpi-p">' + num(k.activos) + ' activos · ' + num(k.cancelados) + ' cancelados</span></div>' +
        '</div>' : '<p class="peq">No se pudieron calcular los indicadores del periodo' + (ind.error ? ': ' + esc(ind.error.message) : '') + '.</p>') +
      carga;
    $('#pAct').onclick = verPanel;
    document.querySelectorAll('#pDias [data-d]').forEach((b) => { b.onclick = () => { A.panelDias = Number(b.dataset.d); verPanel(); }; });
  }

  // ---------- Ayudas: manual de usuario (la misma fuente que el Word 2314-MAN-OPE) ----------
  const MANUALES = {
    usuario: { titulo: 'Manual de usuario', codigo: '2314-MAN-OPE · Versión 1.0 · Diciembre de 2026', html: 'ayuda/manual-usuario.html', docx: 'ayuda/2314-MAN-OPE_Manual_de_Usuario_Mesa_de_Ayuda.docx' },
    estados: { titulo: 'Estados de tickets y reglas de SLA', codigo: '2317-MAN-OPE · Manual IC Service Cloud · Versión 1.0 · Diciembre de 2026', html: 'ayuda/manual-estados-sla.html', docx: 'ayuda/2317-MAN-OPE_Manual_IC_Service_Cloud_Catalogo_Estados_Tickets_Reglas_SLA.docx' }
  };
  async function verManual(k) {
    const M = MANUALES[k];
    $('#migas').innerHTML = '<b>Ayudas</b> / ' + esc(M.titulo);
    const pg = $('#pagina');
    pg.innerHTML = '<p class="cargando">Cargando el manual…</p>';
    let html = '';
    try {
      const r = await fetch(M.html + '?v=' + encodeURIComponent((window.MESA && window.MESA.version) || ''), { cache: 'no-cache' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      html = await r.text();
    } catch (e) { pg.innerHTML = '<div class="aviso err-gen">No se pudo cargar el manual: ' + esc(e.message) + '</div>'; return; }
    pg.innerHTML = '<div class="tit"><div><h1>' + esc(M.titulo) + '</h1><p class="sub">' + esc(M.codigo) + '</p></div>' +
      '<a class="btn" href="' + M.docx + '" download><i class="ti ti-download"></i>Descargar en Word</a></div>' +
      '<div class="manual">' + html + '</div>';
    // El índice usa anclas: se desplaza sin cambiar la ruta (#/…) de la app
    pg.querySelectorAll('.man-indice a').forEach((a) => {
      a.onclick = (ev) => {
        ev.preventDefault();
        const d = pg.querySelector(a.getAttribute('href')); if (!d) return;
        let sc = d.parentElement;  // contenedor que hace scroll (el contenido de la app, no la ventana)
        while (sc && sc !== document.body && !(/(auto|scroll)/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
        if (sc && sc !== document.body) sc.scrollTo({ top: sc.scrollTop + d.getBoundingClientRect().top - sc.getBoundingClientRect().top - 12, behavior: 'smooth' });
        else window.scrollTo({ top: window.scrollY + d.getBoundingClientRect().top - 84, behavior: 'smooth' });  // 84: deja ver el título bajo la barra superior fija
      };
    });
  }
  function verProximamente(k) {
    const p = PROXIMAMENTE[k];
    $('#migas').innerHTML = '<b>' + esc(p[0]) + '</b>';
    $('#pagina').innerHTML = '<div class="tit"><div><h1>' + esc(p[0]) + '</h1><p class="sub">' + esc(p[2]) + '</p></div></div>' +
      '<div class="card izq"><h2><i class="ti ' + p[1] + '"></i> Próximamente</h2><p class="peq">Esta opción todavía no está construida. Queda en el menú para tener el mapa completo de la Mesa de Ayuda.</p></div>';
  }
  function verConfiguracion() {
    $('#migas').innerHTML = '<b>Administración</b> / Configuración';
    const op = (href, ico, t, d) => '<a class="card izq conf" href="' + href + '"><h2><i class="ti ' + ico + '"></i> ' + esc(t) + '</h2><p class="peq">' + esc(d) + '</p></a>';
    const px = (ico, t, d) => '<div class="card izq conf prox"><h2><i class="ti ' + ico + '"></i> ' + esc(t) + ' <span class="chip gris">Próximamente</span></h2><p class="peq">' + esc(d) + '</p></div>';
    $('#pagina').innerHTML = '<div class="tit"><div><h1>Configuración</h1><p class="sub">Parametrización de la Mesa de Ayuda.</p></div></div><div class="conf-grid">' +
      op('#/tipologias', 'ti-category', 'Tipologías', 'Catálogo de clasificación: categoría, subcategoría y tipología.') +
      px('ti-list-check', 'Estados', 'Catálogo de estados por organización y por empresa cliente.') +
      px('ti-list-details', 'Listas', 'Razones de cancelación y de cierre, motivos de espera y equipos o servicios, por organización y por empresa cliente.') +
      px('ti-clock-cog', 'SLA', 'Tiempos de respuesta y resolución, pausas y horario de servicio.') +
      px('ti-palette', 'Encabezado y marca', 'Logo, nombre y subtítulo que se muestran en el menú, por organización.') +
      px('ti-forms', 'Formulario público', 'Dirección del formulario y límites de envío por organización.') + '</div>';
  }

  // ---------- Configuración › Clientes (0012_importar_clientes) ----------
  // Las empresas, sedes y contactos de IDEAS CONTROL vienen del Portal (MAE_Empresas con tipo Cliente, MAE_Sucursales, MAE_Contactos).
  // Se leen con la cuenta Microsoft del administrador y se envían a importar_clientes(): primero una simulación y luego se aplican.
  async function verClientes() {
    $('#migas').innerHTML = '<b>Administración</b> / Empresas y contactos';
    const pg = $('#pagina'), adm = esAdmin();
    pg.innerHTML = '<p class="cargando">Cargando clientes…</p>';
    const [em, se, co] = await Promise.all([
      A.sb.from('empresas').select('id,razon_social,nit,codigo_cliente,tecnico_default,estado,sincronizado_en').order('razon_social'),
      A.sb.from('sedes').select('id,empresa_id,nombre,ciudad,direccion,estado').order('nombre'),
      A.sb.from('contactos').select('empresa_id,sede_id,nombres,apellidos,email,telefono,estado').order('nombres')
    ]);
    const err = em.error || se.error || co.error;
    if (err) { pg.innerHTML = '<div class="aviso err-gen">' + esc(err.message) + '</div>'; return; }
    const cuenta = (lst) => lst.reduce((m, x) => { if (x.estado === 'ACTIVO') m[x.empresa_id] = (m[x.empresa_id] || 0) + 1; return m; }, {});
    const nS = cuenta(se.data), nC = cuenta(co.data), E = em.data;
    const ult = E.reduce((m, e) => (e.sincronizado_en && (!m || e.sincronizado_en > m) ? e.sincronizado_en : m), null);
    const tec = (t) => { const a = A.agentes.find((x) => x.tecnico_id === t); return t ? (a ? esc(a.nombre) : esc(t) + ' <span class="chip amb">sin agente</span>') : '<span class="peq">—</span>'; };
    pg.innerHTML = '<div class="tit"><div><h1>Empresas y contactos</h1><p class="sub">' + E.filter((e) => e.estado === 'ACTIVO').length + ' empresas activas. ' +
      (ult ? 'Última sincronización con el Portal: ' + esc(fecha(ult)) + '.' : 'Aún no se ha sincronizado con el Portal.') +
      (adm ? '' : ' · <span class="chip gris">Solo el administrador sincroniza</span>') + '</p></div>' +
      (adm ? '<button type="button" class="btn" id="cSinc"><i class="ti ti-refresh"></i>Sincronizar con el Portal</button>' : '') + '</div>' +
      (A.auto && A.auto.estado === 'ok' ? '<div class="card izq"><h2>Sincronización automática · ' + esc(fecha(A.auto.fecha)) + '</h2>' + resumenImport(A.auto.resumen) + '</div>' : '') +
      (A.auto && A.auto.estado === 'error' ? '<div class="aviso err-gen">La sincronización automática no se pudo hacer (' + esc(fecha(A.auto.fecha)) + '): ' + esc(A.auto.mensaje) + '</div>' : '') +
      (A.auto && A.auto.estado === 'leyendo' ? '<div class="aviso">Sincronizando con el Portal en segundo plano…</div>' : '') +
      '<div id="cRes"></div>' +
      '<div class="filtros"><input type="text" id="cBuscar" placeholder="Buscar empresa, código o NIT…" class="ancho">' +
      '<label class="chk"><input type="checkbox" id="cInact"> Ver inactivas</label></div>' +
      '<p class="peq">Haz clic en una empresa para ver sus sedes y contactos.</p>' +
      '<div class="tabla-caja"><table class="tabla"><thead><tr><th>Código</th><th>Razón social</th><th>NIT</th><th>Técnico por defecto</th><th>Sedes</th><th>Contactos</th><th>Origen</th><th>Estado</th></tr></thead><tbody id="cFilas"></tbody></table></div>';
    // Detalle de la empresa: sus sedes y contactos (activos primero; los inactivos se marcan)
    let abierta = null;
    const nomSede = (id) => { const x = se.data.find((y) => y.id === id); return x ? x.nombre : ''; };
    const est = (v) => (v === 'ACTIVO' ? '' : ' <span class="chip gris">Inactivo</span>');
    const orden = (a, b) => (a.estado === 'ACTIVO' ? 0 : 1) - (b.estado === 'ACTIVO' ? 0 : 1);
    function detalleEmpresa(id) {
      const S = se.data.filter((x) => x.empresa_id === id).sort(orden), K = co.data.filter((x) => x.empresa_id === id).sort(orden);
      return '<div class="emp-det-g"><div><h3>Sedes (' + S.length + ')</h3>' + (S.length ? '<table class="tabla mini"><thead><tr><th>Sede</th><th>Ciudad</th><th>Dirección</th></tr></thead><tbody>' +
        S.map((x) => '<tr><td>' + esc(x.nombre) + est(x.estado) + '</td><td>' + esc(x.ciudad || '') + '</td><td>' + esc(x.direccion || '') + '</td></tr>').join('') + '</tbody></table>' : '<p class="peq">Sin sedes registradas.</p>') + '</div>' +
        '<div><h3>Contactos (' + K.length + ')</h3>' + (K.length ? '<table class="tabla mini"><thead><tr><th>Nombre</th><th>Correo</th><th>Teléfono</th><th>Sede</th></tr></thead><tbody>' +
        K.map((x) => '<tr><td>' + esc([x.nombres, x.apellidos].filter(Boolean).join(' ')) + est(x.estado) + '</td><td>' + (x.email ? '<a href="mailto:' + esc(x.email) + '">' + esc(x.email) + '</a>' : '') + '</td><td>' + esc(x.telefono || '') + '</td><td>' + esc(nomSede(x.sede_id)) + '</td></tr>').join('') + '</tbody></table>' : '<p class="peq">Sin contactos registrados. Se registran en el Portal IC y llegan con la sincronización.</p>') + '</div></div>';
    }
    const pintar = () => {
      const qq = sinTilde($('#cBuscar').value.trim()), inact = $('#cInact').checked;
      const f = E.filter((e) => (inact || e.estado === 'ACTIVO') && (!qq || sinTilde([e.id, e.razon_social, e.nit, e.codigo_cliente].join(' ')).includes(qq)));
      $('#cFilas').innerHTML = f.length ? f.map((e) => '<tr class="emp-fila' + (abierta === e.id ? ' abierta' : '') + '" data-emp="' + esc(e.id) + '" tabindex="0"><td><b>' + esc(e.id) + '</b>' + (e.codigo_cliente ? '<div class="peq">' + esc(e.codigo_cliente) + '</div>' : '') + '</td>' +
        '<td>' + esc(e.razon_social) + '</td><td>' + esc(e.nit || '') + '</td><td>' + tec(e.tecnico_default) + '</td>' +
        '<td>' + (nS[e.id] || 0) + '</td><td>' + (nC[e.id] ? nC[e.id] : '<span class="chip amb">0</span>') + '</td>' +
        '<td>' + (e.sincronizado_en ? 'Portal' : '<span class="peq">Manual</span>') + '</td>' +
        '<td>' + (e.estado === 'ACTIVO' ? 'Activa' : '<span class="chip gris">Inactiva</span>') + '</td></tr>' +
        (abierta === e.id ? '<tr class="emp-det"><td colspan="8">' + detalleEmpresa(e.id) + '</td></tr>' : '')).join('')
        : '<tr><td colspan="8" class="vacio">No hay empresas con ese filtro.</td></tr>';
      $('#cFilas').querySelectorAll('.emp-fila').forEach((tr) => {
        const abrir = () => { abierta = abierta === tr.dataset.emp ? null : tr.dataset.emp; pintar(); };
        tr.onclick = abrir; tr.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(); } };
      });
    };
    $('#cBuscar').oninput = pintar; $('#cInact').onchange = pintar;
    pintar();
    if ($('#cSinc')) $('#cSinc').onclick = (ev) => sincronizarPortal(ev.currentTarget);
  }

  // Lee las listas del Portal (SharePoint) con la cuenta Microsoft de quien sincroniza
  // silencioso = true (sincronización automática): nunca lleva a la pantalla de Microsoft; si falta la sesión o el consentimiento, falla con un mensaje.
  async function leerPortal(silencioso) {
    const P = window.MESA.portal;
    if (!window.msal || !window.IC || !IC.auth || !IC.graph) throw new Error('No se cargó el acceso a Microsoft. Recargue la página.');
    if (!A.msal) A.msal = { cuenta: await IC.auth.iniciar({ clientId: P.clientId, tenantId: P.tenantId, redirectPath: P.redirectPath, scopes: P.scopes }) };
    if (!A.msal.cuenta) {
      if (silencioso) throw new Error('No hay sesión de Microsoft abierta en este navegador: abra el Portal o use «Sincronizar con el Portal».');
      try { sessionStorage.setItem('ic_volver_url', location.href); } catch (e) { /* sin almacenamiento */ }
      await IC.auth.entrar();   // inicia sesión en el Portal y vuelve aquí
      throw new Error('Iniciando sesión en Microsoft…');
    }
    if (silencioso) await IC.auth.tokenSilencioso(P.scopes); else await IC.auth.tokenPara(P.scopes);
    await IC.graph.sitio(P.sitio.host, P.sitio.ruta);
    const [emp, suc, con, tec] = await Promise.all([
      IC.graph.items('MAE_Empresas', { top: 5000 }), IC.graph.items('MAE_Sucursales', { top: 5000 }),
      IC.graph.items('MAE_Contactos', { top: 5000 }), IC.graph.items('OPE_Tecnicos', { top: 500 })
    ]);
    const clientes = emp.filter((e) => e.estado_comercial === 'CLIENTE' && e.Title);
    const ids = new Set(clientes.map((e) => e.Title));
    return {
      origen: 'PORTAL', completo: true,
      empresas: clientes.map((e) => ({ id: e.Title, razon_social: e.razon_social, nit: e.nit, codigo_cliente: e.codigo_cliente, tecnico_default: e.tecnico_default, estado: e.estado })),
      sedes: suc.filter((s) => ids.has(s.empresa_id) && s.Title).map((s) => ({ id: s.Title, empresa_id: s.empresa_id, nombre: s.nombre, ciudad: s.ciudad, direccion: s.direccion, estado: s.estado })),
      contactos: con.filter((c) => ids.has(c.empresa_id)).map((c) => ({ empresa_id: c.empresa_id, sede_id: c.sucursal_id, nombres: c.nombres, apellidos: c.apellidos,
        email: c.email, telefono: c.celular || c.telefono, estado: c.estado })),
      tecnicos: tec.filter((t) => t.Title && t.email).map((t) => ({ tecnico_id: t.Title, email: t.email }))
    };
  }

  function resumenImport(r) {
    const n = (o, k) => (o && o[k]) || 0;
    const errores = [].concat(
      (r.empresas.errores || []).map((x) => 'Empresa ' + (x.id || '(sin código)') + ': ' + x.motivo),
      (r.sedes.errores || []).map((x) => 'Sede ' + (x.id || '(sin código)') + ': ' + x.motivo),
      (r.contactos.errores || []).map((x) => 'Contacto ' + (x.email || '(sin correo)') + ' (' + (x.empresa || '') + '): ' + x.motivo),
      (r.tecnicos.errores || []).map((x) => 'Técnico ' + x.tecnico_id + ': ' + x.motivo));
    const sinAg = r.avisos.empresas_con_tecnico_sin_agente || [];
    return '<div class="kpis">' +
      '<div class="kpi"><span class="kpi-t">Empresas</span><b>' + (n(r.empresas, 'nuevas') + n(r.empresas, 'actualizadas')) + '</b><span class="peq">' + n(r.empresas, 'nuevas') + ' nuevas · ' + n(r.empresas, 'actualizadas') + ' con cambios · ' + n(r.empresas, 'sin_cambio') + ' iguales · ' + n(r.empresas, 'desactivadas') + ' desactivadas</span></div>' +
      '<div class="kpi"><span class="kpi-t">Sedes</span><b>' + (n(r.sedes, 'nuevas') + n(r.sedes, 'actualizadas')) + '</b><span class="peq">' + n(r.sedes, 'nuevas') + ' nuevas · ' + n(r.sedes, 'actualizadas') + ' con cambios · ' + n(r.sedes, 'sin_cambio') + ' iguales</span></div>' +
      '<div class="kpi"><span class="kpi-t">Contactos</span><b>' + (n(r.contactos, 'nuevos') + n(r.contactos, 'actualizados')) + '</b><span class="peq">' + n(r.contactos, 'nuevos') + ' nuevos · ' + n(r.contactos, 'actualizados') + ' con cambios · ' + n(r.contactos, 'sin_cambio') + ' iguales</span></div>' +
      '<div class="kpi"><span class="kpi-t">Técnicos enlazados</span><b>' + n(r.tecnicos, 'enlazados') + '</b><span class="peq">código TEC en agentes existentes</span></div></div>' +
      (sinAg.length ? '<div class="aviso err-gen"><b>' + sinAg.length + ' empresa(s) con técnico por defecto que no es agente de la Mesa:</b> ' + sinAg.map((x) => esc(x.empresa) + ' (' + esc(x.tecnico) + ')').join(', ') + '. Sus casos nuevos quedan sin asignar.</div>' : '') +
      (r.avisos.empresas_activas_sin_contacto ? '<div class="aviso"><b>' + r.avisos.empresas_activas_sin_contacto + ' empresa(s) activas sin contactos.</b></div>' : '') +
      (errores.length ? '<div class="aviso err-gen"><b>' + errores.length + ' registro(s) no se importaron:</b><ul>' + errores.slice(0, 60).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' + (errores.length > 60 ? '<div>… y ' + (errores.length - 60) + ' más.</div>' : '') + '</div>' : '');
  }

  // Sincronización automática (opción B): al entrar un administrador, si la última sincronización tiene más de
  // MESA.portal.sincronizarCadaHoras, se aplica sola en segundo plano. El resultado queda en Configuración › Clientes.
  async function sincronizarAuto() {
    const horas = Number(window.MESA.portal.sincronizarCadaHoras) || 0;
    if (!horas || A.auto) return;
    try {
      const u = await A.sb.from('empresas').select('sincronizado_en').not('sincronizado_en', 'is', null).order('sincronizado_en', { ascending: false }).limit(1);
      if (u.error) throw new Error(u.error.message);
      const ult = u.data && u.data[0] ? new Date(u.data[0].sincronizado_en) : null;
      if (ult && Date.now() - ult.getTime() < horas * 3600000) return;
      A.auto = { fecha: new Date(), estado: 'leyendo' };
      const datos = await leerPortal(true);
      const r = await A.sb.rpc('importar_clientes', { p_datos: datos, p_simular: false });
      if (r.error) throw new Error(r.error.message);
      A.auto = { fecha: new Date(), estado: 'ok', resumen: r.data };
      const e = r.data.empresas, s2 = r.data.sedes, c = r.data.contactos;
      const cambios = e.nuevas + e.actualizadas + e.desactivadas + s2.nuevas + s2.actualizadas + c.nuevos + c.actualizados;
      if (cambios) alertar('Clientes actualizados desde el Portal: ' + cambios + ' cambio(s). Detalle en Administración › Empresas y contactos.');
      if (/^#\/clientes/.test(location.hash)) verClientes();
    } catch (e) {
      A.auto = { fecha: new Date(), estado: 'error', mensaje: e.message };
      if (/^#\/clientes/.test(location.hash)) verClientes();
    }
  }

  async function sincronizarPortal(btn) {
    const caja = $('#cRes');
    btn.disabled = true;
    caja.innerHTML = '<p class="cargando">Leyendo los clientes del Portal…</p>';
    let datos, r;
    try {
      datos = await leerPortal();
      r = await A.sb.rpc('importar_clientes', { p_datos: datos, p_simular: true });
      if (r.error) throw new Error(r.error.message);
    } catch (e) { caja.innerHTML = '<div class="aviso err-gen">' + esc(e.message) + '</div>'; btn.disabled = false; return; }
    caja.innerHTML = '<div class="card izq"><h2>Vista previa · todavía no se ha guardado nada</h2><p class="peq">Del Portal llegaron ' + datos.empresas.length + ' clientes, ' +
      datos.sedes.length + ' sedes y ' + datos.contactos.length + ' contactos. Las empresas que vinieron del Portal y ya no están como Cliente quedarán inactivas.</p>' +
      resumenImport(r.data) + '<div class="modal-pie"><button type="button" class="btn sec" id="cCancelar">Cancelar</button><button type="button" class="btn" id="cAplicar"><i class="ti ti-check"></i>Aplicar</button></div></div>';
    $('#cCancelar').onclick = () => { caja.innerHTML = ''; btn.disabled = false; };
    $('#cAplicar').onclick = async (ev) => {
      ev.currentTarget.disabled = true;
      const r2 = await A.sb.rpc('importar_clientes', { p_datos: datos, p_simular: false });
      if (r2.error) { caja.innerHTML = '<div class="aviso err-gen">' + esc(traducir(r2.error.message)) + '</div>'; btn.disabled = false; return; }
      await verClientes();
      $('#cRes').innerHTML = '<div class="card izq"><h2>Sincronización aplicada</h2>' + resumenImport(r2.data) + '</div>';
    };
  }

  // ---------- Nuevo ticket (lo registra el técnico cuando el cliente reporta por correo, teléfono o WhatsApp) ----------
  // Las reglas de la base aplican igual que en el formulario público: técnico por defecto del cliente, prioridad
  // por impacto × urgencia, SLA y bitácora. «Asignármelo» se aplica después de crear, como «Tomarlo yo».
  const CANALES = { CORREO: 'Correo', TELEFONO: 'Teléfono', WHATSAPP: 'WhatsApp' };
  async function abrirNuevo() {
    const f = document.createElement('div'); f.className = 'modal-fondo';
    f.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="modal-cab"><h2>Nuevo ticket</h2><button type="button" class="lnk" data-x>✕</button></div><p class="cargando">Cargando clientes…</p></div>';
    document.body.appendChild(f);
    const cerrar = () => f.remove();
    f.querySelectorAll('[data-x]').forEach((b) => { b.onclick = cerrar; });
    const [em, se, co] = await Promise.all([
      A.sb.from('empresas').select('id,razon_social').eq('estado', 'ACTIVO').order('razon_social'),
      A.sb.from('sedes').select('id,empresa_id,nombre').eq('estado', 'ACTIVO').order('nombre'),
      A.sb.from('contactos').select('id,empresa_id,nombres,apellidos,email,telefono').eq('estado', 'ACTIVO').order('nombres')
    ]);
    const er = em.error || se.error || co.error;
    if (er) { f.querySelector('.modal').innerHTML += '<div class="aviso err-gen">' + esc(er.message) + '</div>'; return; }
    const equipos = lista('EQUIPO_SERVICIO').length ? lista('EQUIPO_SERVICIO') : (window.MESA.equipos || []);
    f.querySelector('.modal').innerHTML = '<div class="modal-cab"><h2>Nuevo ticket</h2><button type="button" class="lnk" data-x>✕</button></div>' +
      '<fieldset><legend>Cliente</legend>' +
      '<label>Empresa<input type="text" id="kEmpQ" list="kEmpL" placeholder="Escribe el nombre de la empresa…" autocomplete="off"></label>' +
      '<datalist id="kEmpL">' + em.data.map((e) => '<option value="' + esc(e.razon_social) + '">').join('') + '</datalist>' +
      '<div class="g3"><label>Sede<select id="kSede"><option value="">Sin sede</option></select></label>' +
      '<label class="span2">Quién reporta<select id="kCont"><option value="">Elige la empresa primero</option></select></label></div>' +
      '<div id="kOtro" class="g3" hidden><label>Nombre<input type="text" id="kRNom"></label><label>Correo<input type="email" id="kRCor"></label><label>Teléfono<input type="tel" id="kRTel"></label></div>' +
      '</fieldset>' +
      '<fieldset><legend>Caso</legend>' +
      '<div class="g3"><label>Canal<select id="kCanal">' + ops(CANALES, 'CORREO') + '</select></label>' +
      '<label>Tipo<select id="kTipo">' + ops(TIPOS, 'INCIDENTE') + '</select></label>' +
      '<label>Equipo o servicio<select id="kEq"><option value="">—</option>' + equipos.map((x) => '<option>' + esc(x) + '</option>').join('') + '</select></label></div>' +
      '<label>Asunto<input type="text" id="kAsu" maxlength="200"></label>' +
      '<label>Descripción<textarea id="kDes" rows="4" placeholder="Lo que el cliente reportó, con los datos que dio"></textarea></label>' +
      '<div class="g3"><label>Impacto<select id="kImp">' + ops(IMPACTOS, '', 'Sin definir') + '</select></label>' +
      '<label>Urgencia<select id="kUrg">' + ops(URGENCIAS, '', 'Sin definir') + '</select></label>' +
      '<label class="chk-l"><span>&nbsp;</span><span><input type="checkbox" id="kYo"> Asignármelo</span></label></div>' +
      '<p class="peq">Con impacto y urgencia se calcula la prioridad y empieza el SLA. Si la empresa tiene técnico por defecto, el caso se le asigna solo.</p>' +
      '</fieldset><div class="err" id="kErr"></div>' +
      '<div class="modal-pie"><button type="button" class="btn sec" data-x>Cancelar</button><button type="button" class="btn" id="kOk"><i class="ti ti-check"></i>Crear ticket</button></div>';
    f.querySelectorAll('[data-x]').forEach((b) => { b.onclick = cerrar; });
    f.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
    const q = (x) => f.querySelector(x);
    let empresa = null;
    q('#kEmpQ').oninput = () => {
      const v = sinTilde(q('#kEmpQ').value.trim());
      empresa = em.data.find((e) => sinTilde(e.razon_social) === v) || null;
      q('#kSede').innerHTML = '<option value="">Sin sede</option>' + (empresa ? se.data.filter((x) => x.empresa_id === empresa.id).map((x) => '<option value="' + esc(x.id) + '">' + esc(x.nombre) + '</option>').join('') : '');
      q('#kCont').innerHTML = empresa ? '<option value="">Elige…</option>' + co.data.filter((x) => x.empresa_id === empresa.id).map((x) => '<option value="' + x.id + '">' + esc([x.nombres, x.apellidos].filter(Boolean).join(' ') + ' · ' + x.email) + '</option>').join('') +
        '<option value="__otro">Otra persona (no registrada)</option>' : '<option value="">Elige la empresa primero</option>';
      q('#kOtro').hidden = true;
    };
    q('#kCont').onchange = () => { q('#kOtro').hidden = q('#kCont').value !== '__otro'; };
    q('#kOk').onclick = async (ev) => {
      const err = q('#kErr'); err.textContent = '';
      const asunto = q('#kAsu').value.trim(), desc = q('#kDes').value.trim(), cont = q('#kCont').value;
      if (!empresa) { err.textContent = 'Elige una empresa de la lista. Si no aparece, créala en el Portal y sincroniza (Administración › Empresas y contactos).'; return; }
      if (!cont) { err.textContent = 'Indica quién reporta.'; return; }
      if (cont === '__otro' && (!q('#kRNom').value.trim() || !q('#kRCor').value.trim())) { err.textContent = 'Escribe el nombre y el correo de quien reporta.'; return; }
      if (!asunto || !desc) { err.textContent = 'El asunto y la descripción son obligatorios.'; return; }
      const fila = { empresa_id: empresa.id, sede_id: q('#kSede').value || null, canal: q('#kCanal').value, tipo: q('#kTipo').value, asunto, descripcion: desc,
        equipo_servicio: q('#kEq').value || null, impacto: q('#kImp').value || null, urgencia: q('#kUrg').value || null };
      if (cont === '__otro') Object.assign(fila, { contacto_no_registrado: true, reportante_nombre: q('#kRNom').value.trim(),
        reportante_correo: q('#kRCor').value.trim().toLowerCase(), reportante_telefono: q('#kRTel').value.trim() || null });
      else {
        const c = co.data.find((x) => x.id === cont);
        Object.assign(fila, { contacto_id: c.id, reportante_nombre: [c.nombres, c.apellidos].filter(Boolean).join(' '), reportante_correo: c.email, reportante_telefono: c.telefono || null });
      }
      ev.currentTarget.disabled = true;
      const r = await A.sb.from('tickets').insert(fila).select('id,asignado_a').single();
      if (r.error) { err.textContent = traducir(r.error.message); ev.currentTarget.disabled = false; return; }
      if (q('#kYo').checked && A.yo && r.data.asignado_a !== A.yo.id) {
        const u = await A.sb.from('tickets').update({ asignado_a: A.yo.id }).eq('id', r.data.id);
        if (u.error) alertar('El ticket N° ' + r.data.id + ' se creó, pero no se pudo asignar: ' + traducir(u.error.message));
      }
      cerrar();
      alertar('Ticket N° ' + r.data.id + ' creado.');
      location.hash = '#/caso/' + r.data.id;
    };
    q('#kEmpQ').focus();
  }

  function alertar(m) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; document.body.appendChild(d); setTimeout(() => d.remove(), 4000); }

  return { iniciar };
})();
