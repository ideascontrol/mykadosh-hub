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
      '<div class="card"><h2>Historial</h2>' + (edita ? compositor() : '') + '<ol class="hist" id="hist">' + historial(ev.data || []) + '</ol></div>' +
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

  function historial(evs) {
    if (!evs.length) return '<li class="vacio">Sin movimientos.</li>';
    return evs.slice().reverse().map((x) => {
      const txt = x.tipo === 'ESTADO' ? (ESTADOS[x.de] || x.de || '') + ' → ' + (ESTADOS[x.a] || x.a) + (x.texto ? ' · ' + x.texto : '')
        : x.tipo === 'PRIORIDAD' ? (PRIORIDADES[x.de] || 'Sin prioridad') + ' → ' + (PRIORIDADES[x.a] || x.a)
        : x.tipo === 'ASIGNACION' ? (x.de ? x.de + ' → ' : '') + (x.a || '') + (x.texto ? ' · ' + x.texto : '')
        : x.tipo === 'ESCALAMIENTO' ? x.de + ' → ' + x.a
        : x.tipo === 'CREADO' ? (x.texto || 'Ticket creado') : (x.texto || '');
      return '<li class="ev ev-' + esc(x.tipo) + (x.interno ? ' interno' : '') + '"><div class="ev-cab"><b>' + esc(EVENTOS[x.tipo] || x.tipo) + '</b>' +
        (x.interno ? ' <span class="chip gris"><i class="ti ti-lock"></i>Interno</span>' : '') +
        '<span>' + esc(x.autor_nombre || '') + ' · ' + esc(fecha(x.creado_en)) + '</span></div><div class="ev-txt">' + esc(txt) + '</div></li>';
    }).join('');
  }
  function compositor() {
    return '<div class="comp"><div class="comp-tabs"><label><input type="radio" name="cTipo" value="NOTA_INTERNA" checked><i class="ti ti-lock"></i>Nota interna</label>' +
      '<label><input type="radio" name="cTipo" value="COMENTARIO"><i class="ti ti-message"></i>Respuesta al cliente</label></div>' +
      '<textarea id="cTexto" rows="3" placeholder="Escribe la nota…"></textarea>' +
      '<div class="comp-pie"><span class="peq" id="cAyuda">Solo la ve el personal de IC.</span><button type="button" class="btn" id="cEnviar">Agregar</button></div>' +
      '<div class="err" id="cErr"></div></div>';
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
      '<label>Subcategoría<select id="kSub"><option value="">Elige…</option>' + subs.map((x) => '<option value="' + esc(x.codigo) + '"' + (x.codigo === t.subcategoria ? ' selected' : '') + '>' + esc(x.codigo + ' · ' + x.nombre) + '</option>').join('') + '</select></label>' +
      '<label>Tipología<select id="kTip"><option value="">Elige…</option>' + tips.map((x) => '<option value="' + x.id + '"' + (x.id === t.tipologia_id ? ' selected' : '') + '>' + esc(x.nombre) + '</option>').join('') + '</select></label>' +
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
    document.querySelectorAll('.adj [data-ruta]').forEach((b) => {
      b.onclick = async () => {
        const { data, error } = await A.sb.storage.from('adjuntos').createSignedUrl(b.dataset.ruta, 300);
        if (error) { alertar('No se pudo abrir el adjunto: ' + error.message); return; }
        window.open(data.signedUrl, '_blank', 'noopener');
      };
    });
    const env = $('#cEnviar');
    if (env) {
      document.querySelectorAll('input[name=cTipo]').forEach((r) => {
        r.onchange = () => {
          const cli = r.value === 'COMENTARIO' && r.checked;
          $('#cAyuda').textContent = cli ? 'La verá el cliente. El aviso por correo llega con el paso de notificaciones.' : 'Solo la ve el personal de IC.';
          $('#cTexto').placeholder = cli ? 'Escribe la respuesta para el cliente…' : 'Escribe la nota…';
        };
      });
      env.onclick = async () => {
        const txt = $('#cTexto').value.trim(), tipo = document.querySelector('input[name=cTipo]:checked').value;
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
  function alertar(m) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; document.body.appendChild(d); setTimeout(() => d.remove(), 4000); }

  return { iniciar };
})();
