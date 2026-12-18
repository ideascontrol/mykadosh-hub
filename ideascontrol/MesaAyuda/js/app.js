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
  const VISTAS = { activos: 'Activos', mios: 'Míos', 'por-asignar': 'Por asignar', cerrados: 'Cerrados y cancelados' };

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
    if (window.IC && IC.dictado) IC.dictado.auto(['#cTexto', '#xSol', '#xCau', '#xDet']);
    window.addEventListener('hashchange', ruta);
    if (!location.hash) location.hash = '#/tickets'; else ruta();
  }

  function pintarMarco() {
    const p = A.perfil;
    const ini = String(p.nombre || '?').split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
    document.body.className = 'conapp';
    document.body.innerHTML =
      '<div class="marco">' +
      '<aside class="nav">' +
      '<div class="nav-logo"><img src="../assets/ideascontrol.webp" alt="Ideas Control"><div><b>Mesa de Ayuda</b><span>SOPORTE TÉCNICO</span></div></div>' +
      '<div class="nav-sec">OPERACIÓN</div>' +
      '<a href="#/tickets" data-n="activos"><i class="ti ti-ticket"></i>Tickets<em id="nActivos"></em></a>' +
      '<a href="#/tickets/mios" data-n="mios"><i class="ti ti-user-check"></i>Míos<em id="nMios"></em></a>' +
      '<a href="#/tickets/por-asignar" data-n="por-asignar"><i class="ti ti-inbox"></i>Por asignar<em id="nPorAsignar" class="alerta"></em></a>' +
      '<a href="#/tickets/cerrados" data-n="cerrados"><i class="ti ti-archive"></i>Cerrados</a>' +
      '<div class="nav-sec">CONFIGURACIÓN</div>' +
      '<a href="#/tipologias" data-n="tipologias"><i class="ti ti-category"></i>Tipologías</a>' +
      '<div class="nav-pie"><span class="avatar">' + esc(ini) + '</span><div><b>' + esc(p.nombre) + '</b><span>' + esc(rolTxt(p)) + '</span></div></div>' +
      '<div class="nav-bot">' + (window.IC && IC.portal ? IC.portal.boton('nbtn') : '') + '<button type="button" class="nbtn" id="btnSalir">Salir</button></div>' +
      '</aside>' +
      '<section class="cuerpo"><div class="top"><div class="migas" id="migas"></div>' +
      '<label class="buscar"><i class="ti ti-search"></i><input id="buscar" type="search" placeholder="Buscar N°, cliente, asunto o quien reporta…"></label></div>' +
      '<div id="pagina" class="pagina"></div></section></div>';
    $('#btnSalir').onclick = A.salir;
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
    if (/^#\/tipologias/.test(h)) { const t = document.querySelector('.nav a[data-n="tipologias"]'); if (t) t.classList.add('act'); return verTipologias(); }
    const v = (h.match(/^#\/tickets\/([a-z-]+)/) || [])[1] || 'activos';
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
    A.filas = A.todas.filter((t) => vista === 'mios' ? A.yo && t.asignado_a === A.yo.id : vista === 'por-asignar' ? !t.asignado_a : true);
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
      sb.from('tickets').select('*, empresas(razon_social,nit), sedes(nombre,ciudad), contactos(nombres,apellidos,email,telefono)').eq('id', id).maybeSingle(),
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
      '<div class="err" id="gAsigErr"></div></div>' +

      '<div class="card gest"><h2>Estado</h2>' +
      '<div class="fila"><select id="gEst"><option value="">Cambiar a…</option>' + sigue.map((e) => '<option value="' + e + '">' + ESTADOS[e] + '</option>').join('') + '</select></div>' +
      '<div id="gEstCampos"></div>' +
      '<button type="button" class="btn" id="gEstOk" disabled>Cambiar estado</button><div class="err" id="gEstErr"></div></div>' +

      '<div class="card gest"><h2>Clasificación</h2>' +
      '<div class="g2"><label>Tipo<select id="kTipo">' + ops(TIPOS, t.tipo) + '</select></label>' +
      '<label>Nivel<select id="kNivel">' + ops({ N1: 'N1', N2: 'N2', N3: 'N3 · fabricante' }, t.nivel) + '</select></label></div>' +
      '<label>Categoría<select id="kCat"><option value="">Elige…</option>' + A.cats.map((x) => '<option value="' + esc(x.codigo) + '"' + (x.codigo === t.categoria ? ' selected' : '') + '>' + esc(x.nombre) + '</option>').join('') + '</select></label>' +
      '<label><span class="lbl-fila">Subcategoría' + (esAdmin() ? '<button type="button" class="lnk chico" data-nueva="sub">+ Nueva</button>' : '') + '</span><select id="kSub"><option value="">Elige…</option>' + subs.map((x) => '<option value="' + esc(x.codigo) + '"' + (x.codigo === t.subcategoria ? ' selected' : '') + '>' + esc(x.codigo + ' · ' + x.nombre) + '</option>').join('') + '</select></label>' +
      '<label><span class="lbl-fila">Tipología' + (esAdmin() ? '<button type="button" class="lnk chico" data-nueva="tip">+ Nueva</button>' : '') + '</span><select id="kTip"><option value="">Elige…</option>' + tips.map((x) => '<option value="' + x.id + '"' + (x.id === t.tipologia_id ? ' selected' : '') + '>' + esc(x.nombre) + '</option>').join('') + '</select></label>' +
      '<div class="g2"><label>Impacto<select id="kImp">' + ops(IMPACTOS, t.impacto, 'Elige…') + '</select></label>' +
      '<label>Urgencia<select id="kUrg">' + ops(URGENCIAS, t.urgencia, 'Elige…') + '</select></label></div>' +
      '<p class="peq" id="kPrio"></p>' +
      '<label id="kFabC">Caso del fabricante<input type="text" id="kFab" value="' + esc(t.caso_fabricante || '') + '" placeholder="Obligatorio en N3"></label>' +
      '<label class="chk"><input type="checkbox" id="kMayor"' + (t.incidente_mayor ? ' checked' : '') + '>Incidente mayor</label>' +
      '<button type="button" class="btn sec" id="kOk">Guardar clasificación</button><div class="err" id="kErr"></div></div>';
  }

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
    $('#gAsigOk').onclick = (ev) => guardar({ asignado_a: $('#gAsig').value || null }, '#gAsigErr', ev.currentTarget);
    if ($('#gTomar')) $('#gTomar').onclick = (ev) => guardar({ asignado_a: A.yo.id }, '#gAsigErr', ev.currentTarget);

    const gEst = $('#gEst'), ok = $('#gEstOk');
    gEst.onchange = () => {
      $('#gEstCampos').innerHTML = camposEstado(gEst.value, t);
      ok.disabled = !gEst.value; $('#gEstErr').textContent = '';
      const mot = $('#xMot');
      if (mot) { const f = () => { $('#xFabC').hidden = mot.value !== 'FABRICANTE'; }; mot.onchange = f; f(); }
    };
    ok.onclick = () => {
      const d = gEst.value, c = { estado: d }, err = $('#gEstErr');
      err.textContent = '';
      if (d === 'EN_ESPERA_INTERNA') {
        c.espera_motivo = $('#xMot').value; c.espera_responsable = $('#xResp').value.trim(); c.espera_detalle = $('#xDet').value.trim() || null;
        if (!c.espera_motivo || !c.espera_responsable) { err.textContent = 'Indica el motivo y el responsable de la espera.'; return; }
        if (c.espera_motivo === 'FABRICANTE') { c.caso_fabricante = $('#xFab').value.trim(); if (!c.caso_fabricante) { err.textContent = 'Indica el número del caso del fabricante.'; return; } }
        if ($('#xEta').value) c.eta = new Date($('#xEta').value).toISOString();
      }
      if (d === 'RESUELTO') { c.solucion = $('#xSol').value.trim(); c.causa = $('#xCau').value.trim() || null; if (!c.solucion) { err.textContent = 'Registra la solución.'; return; } }
      if (d === 'CERRADO') { c.razon_cierre = $('#xRaz').value; if (!c.razon_cierre) { err.textContent = 'Elige la razón de cierre.'; return; } }
      if (d === 'CANCELADO') { c.razon_cancelacion = $('#xRaz').value; if (!c.razon_cancelacion) { err.textContent = 'Elige la razón de cancelación.'; return; } }
      if ((d === 'CERRADO' || d === 'CANCELADO') && !confirm('El ticket quedará ' + ESTADOS[d].toLowerCase() + ' y en solo lectura. ¿Continuar?')) return;
      guardar(c, '#gEstErr', ok);
    };

    const kCat = $('#kCat'), kSub = $('#kSub'), kTip = $('#kTip');
    kCat.onchange = () => {
      kSub.innerHTML = '<option value="">Elige…</option>' + A.subs.filter((x) => x.categoria === kCat.value).map((x) => '<option value="' + esc(x.codigo) + '">' + esc(x.codigo + ' · ' + x.nombre) + '</option>').join('');
      kTip.innerHTML = '<option value="">Elige…</option>';
    };
    kSub.onchange = () => {
      kTip.innerHTML = '<option value="">Elige…</option>' + A.tips.filter((x) => x.subcategoria === kSub.value).map((x) => '<option value="' + x.id + '">' + esc(x.nombre) + '</option>').join('');
    };
    document.querySelectorAll('[data-nueva]').forEach((b) => {
      b.onclick = (ev) => {
        ev.preventDefault();
        abrirClasif({ cat: kCat.value, sub: kSub.value }, (r) => {
          kCat.innerHTML = '<option value="">Elige…</option>' + A.cats.map((x) => '<option value="' + esc(x.codigo) + '">' + esc(x.nombre) + '</option>').join('');
          kCat.value = r.cat; kCat.onchange(); kSub.value = r.sub; kSub.onchange(); kTip.value = String(r.tip);
          $('#kErr').textContent = ''; alertar('Quedó elegida en la clasificación: falta «Guardar clasificación».');
        });
      };
    });
    const prio = () => {
      const i = $('#kImp').value, u = $('#kUrg').value;
      $('#kPrio').innerHTML = i && u ? 'La prioridad la calcula la matriz de 2300-MAN-OPE al guardar.' : 'Con impacto y urgencia se calcula la prioridad y empieza a correr el SLA.';
      $('#kFabC').classList.toggle('obl', $('#kNivel').value === 'N3');
    };
    $('#kImp').onchange = prio; $('#kUrg').onchange = prio; $('#kNivel').onchange = prio; prio();
    $('#kOk').onclick = (ev) => guardar({
      tipo: $('#kTipo').value, nivel: $('#kNivel').value,
      categoria: kCat.value || null, subcategoria: kSub.value || null, tipologia_id: kTip.value ? Number(kTip.value) : null,
      impacto: $('#kImp').value || null, urgencia: $('#kUrg').value || null,
      caso_fabricante: $('#kFab').value.trim() || null, incidente_mayor: $('#kMayor').checked
    }, '#kErr', ev.currentTarget);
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
  function alertar(m) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; document.body.appendChild(d); setTimeout(() => d.remove(), 4000); }

  return { iniciar };
})();
