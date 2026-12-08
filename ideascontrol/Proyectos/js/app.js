/* =====================================================================
   APP-114 · Proyectos — arranque, permisos, portafolio y nuevo proyecto
   Vistas: #  portafolio · #nuevo  crear proyecto · #p/PRY-0001[/pestaña]  proyecto (proyecto.js) · #admin (admin.js)
   ===================================================================== */
const App = { usuario: null, rol: '', proyectos: [], tareasTodas: [], vistas: {}, filtro: { q: '', estado: 'ACTIVOS', salud: '', lider: '' } };

(function () {
  const U = IC.ui, G = IC.graph, esc = U.esc;

  // ---------- Permisos ----------
  App.esAdmin = () => App.rol === 'ADMIN';
  App.puedeCrear = () => App.rol === 'ADMIN' || App.rol === 'EDITOR';
  App.puedeEditar = (p) => App.rol === 'ADMIN' || (App.rol === 'EDITOR' && (!p || String(p.lider_email || '').toLowerCase() === App.usuario.email));
  App.aprobador = () => CFG.aprobadores.find((a) => a.email === App.usuario.email) || null;
  async function resolverRol(email) {
    const acc = await G.items('SYS_Accesos').catch(() => []);
    const a = acc.find((x) => String(x.email || '').toLowerCase() === email && x.app_id === CFG.app.id && x.estado !== 'INACTIVO');
    if (a) return a.rol;
    if (CFG.admins.indexOf(email) >= 0) return 'ADMIN';
    if (CFG.aprobadores.some((x) => x.email === email)) return 'CONSULTA';
    if (PRY.persona(email) && PRY.persona(email).tecnico) return 'TECNICO';
    if (PRY.persona(email)) return 'TECNICO';     // personal de IC: ve los proyectos donde tiene tareas
    return '';
  }
  const nombreRol = (r) => ({ ADMIN: 'Administrador', EDITOR: 'Líder de proyecto', CONSULTA: 'Consulta', TECNICO: 'Responsable de tareas' }[r] || r);

  // ---------- Datos ----------
  App.cargarProyectos = async function () {
    App.proyectos = (await G.items('PRY_Proyectos', { top: 2000 })).map((p) => Object.assign(p, { avance: Number(p.avance) || 0, inicio: PRY.dia(p.inicio), cierre_estimado: PRY.dia(p.cierre_estimado) }));
    if (App.rol === 'TECNICO') {
      const mias = await G.items('PRY_Tareas', { filtro: "fields/responsable_email eq '" + App.usuario.email + "'", top: 2000 });
      const ids = new Set(mias.map((t) => t.proyecto_id));
      App.proyectos = App.proyectos.filter((p) => ids.has(p.Title));
      App.tareasTodas = mias.map(PRY.normal);
    } else {
      App.tareasTodas = (await G.items('PRY_Tareas', { top: 5000 })).map(PRY.normal);
    }
    App.proyectos.sort((a, b) => String(b.Title).localeCompare(a.Title));
  };
  App.proyecto = (id) => App.proyectos.find((p) => p.Title === id) || null;
  App.tagEstado = (e) => '<span class="pry-tag ' + ({ 'Planeación': 'azul', 'En ejecución': 'teal', 'En pausa': 'dorado', 'Cerrado': 'verde', 'Cancelado': 'gris' }[e] || 'gris') + '">' + esc(e || '—') + '</span>';
  App.tagSalud = (s) => '<span class="pry-salud ' + ({ 'Normal': 'ok', 'En riesgo': 'warn', 'Bloqueada': 'err' }[s] || 'ok') + '">' + esc(s || 'Normal') + '</span>';
  App.barra = (v) => '<span class="pry-barra"><i style="width:' + Math.max(0, Math.min(100, v)) + '%"></i></span><small>' + v + ' %</small>';

  // ---------- Encabezado ----------
  function encabezado() {
    const u = App.usuario;
    document.getElementById('encabezado').innerHTML =
      '<a href="#"><img class="logo" src="' + CFG.logo + '" alt="Ideas Control"></a>' +
      '<div class="app-nombre"><b>' + esc(CFG.app.nombre) + '</b><span>' + CFG.app.id + ' · v' + CFG.app.version + '</span></div><div class="espacio"></div>' +
      '<nav class="pry-nav"><a href="#" data-r="">Portafolio</a>' + (App.puedeCrear() ? '<a href="#nuevo" data-r="nuevo">Nuevo proyecto</a>' : '') + (App.esAdmin() ? '<a href="#admin" data-r="admin">Administración</a>' : '') + '</nav>' +
      '<div class="ic-user">' + (App.ayuda ? App.ayuda.boton() : '') + IC.portal.boton() + '<div class="datos"><b>' + esc(u.nombre) + '</b><span>' + esc(nombreRol(App.rol)) + '</span></div>' +
      '<div class="ic-avatar" title="' + esc(u.email) + '">' + esc(u.iniciales) + '</div><button class="ic-btn sec chico" id="btnSalir">Salir</button></div>';
    document.getElementById('encabezado').hidden = false;
    document.getElementById('btnSalir').onclick = () => IC.auth.salir();
    const ba = document.getElementById('btnAyuda'); if (ba) ba.onclick = () => App.ayuda.abrir();
  }
  const marcarNav = (r) => document.querySelectorAll('.pry-nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === r));

  // =====================================================================
  // PORTAFOLIO
  // =====================================================================
  App.vistas.portafolio = async function (c) {
    const F = App.filtro;
    c.innerHTML = '<div class="ic-barra"><div style="flex:1"><h1 class="ic-titulo">Portafolio de proyectos</h1><p class="ic-subtitulo" style="margin:0">Implementaciones de T&A, TimeVision, biometría, puertas y torniquetes (manual ' + CFG.manual + ').</p></div>' +
      (App.puedeCrear() ? '<a class="ic-btn" href="#nuevo">+ Nuevo proyecto</a>' : '') + '</div><div id="pfK"></div>' +
      '<div class="ic-filtros"><div class="ic-buscar"><input type="search" id="fq" placeholder="Buscar proyecto, cliente, OS…" value="' + esc(F.q) + '"></div>' +
      '<select id="fe"><option value="ACTIVOS">Activos (sin cerrados ni cancelados)</option><option value="">Todos los estados</option>' + CFG.estadosProyecto.map((e) => '<option>' + esc(e) + '</option>').join('') + '</select>' +
      '<select id="fs"><option value="">Toda salud</option>' + CFG.salud.map((e) => '<option>' + esc(e) + '</option>').join('') + '</select>' +
      '<select id="fl"><option value="">Todos los líderes</option></select></div><div id="pfL"><div class="ic-vacio">Cargando…</div></div>';
    c.querySelector('#fe').value = F.estado; c.querySelector('#fs').value = F.salud;
    try { await App.cargarProyectos(); } catch (e) { c.querySelector('#pfL').innerHTML = '<div class="ic-alerta">' + esc(U.mensajeError(e)) + '</div>'; return; }
    const lideres = Array.from(new Set(App.proyectos.map((p) => p.lider).filter(Boolean))).sort();
    c.querySelector('#fl').innerHTML = '<option value="">Todos los líderes</option>' + lideres.map((l) => '<option>' + esc(l) + '</option>').join('');
    c.querySelector('#fl').value = F.lider;
    const venc = {}; App.tareasTodas.forEach((t) => { if (PRY.vencida(t)) venc[t.proyecto_id] = (venc[t.proyecto_id] || 0) + 1; });
    // El avance se calcula con las tareas (incluye lo completado desde la Programación de Operaciones)
    const tareasDe = {}; App.tareasTodas.forEach((t) => { (tareasDe[t.proyecto_id] = tareasDe[t.proyecto_id] || []).push(t); });
    const avanceDe = (p) => tareasDe[p.Title] ? PRY.avance(tareasDe[p.Title]) : p.avance;
    function pintar() {
      const q = U.norm(F.q);
      const L = App.proyectos.filter((p) => (F.estado === 'ACTIVOS' ? ['Cerrado', 'Cancelado'].indexOf(p.estado) < 0 : !F.estado || p.estado === F.estado) &&
        (!F.salud || (p.salud || 'Normal') === F.salud) && (!F.lider || p.lider === F.lider) &&
        (!q || U.norm([p.Title, p.nombre, p.cliente, p.os_numero, p.escenario, p.plantillas].join(' ')).indexOf(q) >= 0));
      const act = App.proyectos.filter((p) => ['Cerrado', 'Cancelado'].indexOf(p.estado) < 0);
      const k = (v, e, cls) => '<div class="ic-kpi pry-kpi ' + (cls || '') + '"><div class="valor">' + v + '</div><div class="etiqueta">' + e + '</div></div>';
      c.querySelector('#pfK').innerHTML = '<div class="ic-kpis">' + k(act.length, 'Proyectos activos') +
        CFG.estadosProyecto.slice(0, 3).map((e) => k(App.proyectos.filter((p) => p.estado === e).length, e)).join('') +
        k(act.filter((p) => p.salud === 'En riesgo').length, 'En riesgo', 'warn') + k(act.filter((p) => p.salud === 'Bloqueada').length, 'Bloqueados', 'err') +
        k(Object.keys(venc).filter((id) => act.some((p) => p.Title === id)).reduce((s, id) => s + venc[id], 0), 'Tareas vencidas', 'err') + '</div>';
      c.querySelector('#pfL').innerHTML = L.length ? '<div class="ic-tabla-caja pry-scroll"><table class="ic-tabla"><thead><tr><th>Proyecto</th><th>Cliente</th><th>Líder</th><th>Componentes</th><th>Avance</th><th>Estado</th><th>Salud</th><th>Inicio</th><th>Cierre estimado</th><th class="num">Vencidas</th></tr></thead><tbody>' +
        L.map((p) => '<tr data-id="' + esc(p.Title) + '"><td><b>' + esc(p.nombre) + '</b><span class="sec">' + esc(p.Title + (p.os_numero ? ' · OS ' + p.os_numero : '')) + '</span></td><td>' + esc(p.cliente) + '</td><td>' + esc(p.lider || '') + '</td>' +
          '<td>' + esc(p.escenario || '') + '<span class="sec">' + esc(p.plantillas || '') + '</span></td><td class="pry-av">' + App.barra(App.rol === 'TECNICO' ? p.avance : avanceDe(p)) + '</td><td>' + App.tagEstado(p.estado) + '</td><td>' + App.tagSalud(p.salud) + '</td>' +
          '<td>' + esc(PRY.textoFecha(p.inicio, true)) + '</td><td>' + esc(PRY.textoFecha(p.cierre_estimado, true)) + '</td><td class="num">' + (venc[p.Title] ? '<b class="err">' + venc[p.Title] + '</b>' : '') + '</td></tr>').join('') + '</tbody></table></div>'
        : '<div class="ic-tabla-caja"><div class="ic-vacio">' + (App.proyectos.length ? 'No hay proyectos con estos filtros.' : App.rol === 'TECNICO' ? 'No tiene tareas asignadas en ningún proyecto.' : 'Aún no hay proyectos. Cree el primero con «+ Nuevo proyecto».') + '</div></div>';
      c.querySelectorAll('tr[data-id]').forEach((tr) => { tr.onclick = () => { location.hash = '#p/' + tr.dataset.id; }; });
    }
    c.querySelector('#fq').oninput = (e) => { F.q = e.target.value; pintar(); };
    c.querySelector('#fe').onchange = (e) => { F.estado = e.target.value; pintar(); };
    c.querySelector('#fs').onchange = (e) => { F.salud = e.target.value; pintar(); };
    c.querySelector('#fl').onchange = (e) => { F.lider = e.target.value; pintar(); };
    pintar();
  };

  // =====================================================================
  // NUEVO PROYECTO
  // =====================================================================
  // Copia las plantillas elegidas en una sola lista de tareas, sin duplicar las tareas comunes
  App.combinar = function (plantillas, registrosPorCodigo) {
    const visto = {}, cambio = {}, tareas = [], unificadas = [];
    plantillas.forEach((pl, ip) => {
      registrosPorCodigo[pl.codigo].forEach((r) => {
        if (r.comun && visto[r.comun] && visto[r.comun].plantilla !== pl.codigo) { cambio[r.id_registro] = visto[r.comun].tarea_id; unificadas.push({ queda: visto[r.comun], sale: r, plantilla: pl.codigo }); return; }
        const t = { tarea_id: r.id_registro, plantilla: pl.codigo, plantilla_version: pl.version, id_padre: r.id_padre || '', fase: r.fase || '', actividad: r.actividad, tipo: r.tipo || 'Tarea',
          descripcion: r.descripcion || '', organizacion: r.organizacion || '', rol: r.rol || '', duracion: r.duracion === '' || r.duracion == null ? null : Number(r.duracion), estimada: r.estimada || 'No',
          predecesoras: r.predecesoras || '', criterio: r.criterio || '', obligatoria: r.obligatoria || 'No', comun: r.comun || '', orden: (ip + 1) * 1000 + (Number(r.orden) || 0),
          aplica: r.aplica !== 'No', condicion: r.condicion || '', estado: 'No iniciada', salud: 'Normal', porcentaje: 0, propia: 'No', visibilidad: 'Compartida' };
        if (r.comun && !visto[r.comun]) visto[r.comun] = t;
        tareas.push(t);
      });
    });
    tareas.forEach((t) => { t.predecesoras = Array.from(new Set(PRY.listaPred(t).map((p) => cambio[p] || p).filter((p) => p !== t.tarea_id))).join(';'); });
    return { tareas, unificadas };
  };

  // ---------- Cronograma propio en Excel ----------
  // Columnas: ID · Tipo (Fase, Tarea, Hito, Decisión) · Actividad · Días hábiles · Predecesoras · Organización · Rol · Criterio de cumplimiento · Descripción.
  // Cada Fase agrupa las filas que siguen hasta la próxima Fase. Las fechas se calculan con la fecha de inicio y las predecesoras.
  const COLS_CRONO = ['ID', 'Tipo', 'Actividad', 'Días hábiles', 'Predecesoras', 'Organización', 'Rol', 'Criterio de cumplimiento', 'Descripción'];
  function cargarXLSX() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar la librería de Excel. Revise la conexión.')); document.head.appendChild(s); });
  }
  const sinTilde = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  App.formatoCronograma = async function () {
    await cargarXLSX();
    const filas = [COLS_CRONO,
      ['F1', 'Fase', 'Preparación', '', '', '', '', '', ''],
      ['1.1', 'Tarea', 'Reunión de arranque', 1, '', 'IC', 'Líder IC', 'Acta firmada', ''],
      ['1.2', 'Tarea', 'Levantamiento de requisitos', 3, '1.1', 'IC + Cliente', 'Técnico IC', 'Documento aprobado', ''],
      ['H1', 'Hito', 'Requisitos aprobados', 0, '1.2', 'IC', 'Líder IC', '', '']];
    const ins = [['Cómo llenar el cronograma'], ['Una fila por fase, tarea o hito. Cada Fase agrupa las filas que siguen hasta la próxima Fase; la primera fila debe ser una Fase.'],
      ['ID: único y sin espacios (ej.: F1, 1.1, H1).'], ['Tipo: ' + CFG.tipos.join(', ') + '.'], ['Días hábiles: duración (0 para un hito). En las fases se deja vacío.'],
      ['Predecesoras: IDs separados por punto y coma (;). Vacío: empieza con el proyecto.'], ['Organización: ' + CFG.organizaciones.join(', ') + ' (vacío = IC).'],
      ['Las fechas se calculan al crear el proyecto con la fecha de inicio; el responsable de cada tarea se asigna después en la app.']];
    const wb = XLSX.utils.book_new(), h = XLSX.utils.aoa_to_sheet(filas);
    h['!cols'] = [8, 10, 46, 12, 14, 14, 16, 30, 30].map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, h, 'Cronograma'); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ins), 'Instrucciones');
    XLSX.writeFile(wb, 'Formato_Cronograma_Proyecto_IC.xlsx');
  };
  App.leerCronograma = async function (file) {
    await cargarXLSX();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const hoja = wb.Sheets[wb.SheetNames.find((n) => sinTilde(n) === 'cronograma') || wb.SheetNames[0]];
    const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '', raw: true });
    const errores = [], tareas = [];
    const iCab = filas.findIndex((r) => r.some((x) => sinTilde(x) === 'actividad'));
    if (iCab < 0) return { errores: ['No se encontró la fila de encabezados (debe tener la columna «Actividad»). Use el formato descargable.'], tareas };
    const cab = filas[iCab].map(sinTilde), col = (...nombres) => cab.findIndex((x) => nombres.indexOf(x) >= 0);
    const conRol = col('rol') >= 0;
    const C = { id: col('id'), tipo: col('tipo'), act: col('actividad'), dias: col('dias habiles', 'dias', 'duracion'), pred: col('predecesoras', 'predecesora'), org: col('organizacion'),
      rol: conRol ? col('rol') : col('responsable'), crit: col('criterio de cumplimiento', 'criterio'), desc: col('descripcion'),
      // Opcionales (plan de un cliente): fecha fija, responsable, estado y notas para la bitácora
      fijo: col('inicio fijado', 'fecha plan', 'fecha'), resp: conRol ? col('responsable') : -1, est: col('estado'), bit: col('bitacora') };
    const fechaDe = (v) => { if (v === '' || v == null) return ''; if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
      const x = String(v).trim(), m = x.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : (/^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : ''); };
    const estados = {}; CFG.estadosTarea.forEach((x) => { estados[sinTilde(x)] = x; });
    if (C.id < 0 || C.tipo < 0) return { errores: ['Faltan las columnas «ID» y/o «Tipo». Use el formato descargable.'], tareas };
    const val = (r, k) => (C[k] < 0 ? '' : String(r[C[k]] == null ? '' : r[C[k]]).replace(/\s+/g, ' ').trim());
    const tipos = {}; CFG.tipos.forEach((x) => { tipos[sinTilde(x)] = x; });
    const orgs = {}; CFG.organizaciones.forEach((x) => { orgs[sinTilde(x)] = x; });
    const vistos = {}; let fase = null;
    filas.slice(iCab + 1).forEach((r, k) => {
      const n = iCab + k + 2, act = val(r, 'act'); if (!act && !val(r, 'id')) return;
      const id = val(r, 'id'), tipo = tipos[sinTilde(val(r, 'tipo'))] || (val(r, 'tipo') ? null : 'Tarea');
      if (!act) { errores.push('Fila ' + n + ': falta la actividad.'); return; }
      if (!id || /\s/.test(id)) { errores.push('Fila ' + n + ': el ID es obligatorio y sin espacios.'); return; }
      if (id.length > 40) { errores.push('Fila ' + n + ': el ID es demasiado largo.'); return; }
      if (vistos[id]) { errores.push('Fila ' + n + ': el ID «' + id + '» está repetido (fila ' + vistos[id] + ').'); return; }
      vistos[id] = n;
      if (!tipo) { errores.push('Fila ' + n + ': tipo «' + val(r, 'tipo') + '» no válido (' + CFG.tipos.join(', ') + ').'); return; }
      const orgT = val(r, 'org'), org = orgT ? orgs[sinTilde(orgT)] : 'IC';
      if (!org) errores.push('Fila ' + n + ': organización «' + orgT + '» no válida (' + CFG.organizaciones.join(', ') + ').');
      const dT = val(r, 'dias').replace(',', '.'), d = dT === '' ? null : Number(dT);
      if (tipo !== 'Fase' && dT !== '' && !(d >= 0 && Number.isInteger(d))) errores.push('Fila ' + n + ': «Días hábiles» debe ser un número entero ≥ 0.');
      if (tipo === 'Fase') {
        fase = { tarea_id: id, actividad: act };
        tareas.push({ tarea_id: id, plantilla: '', plantilla_version: '', id_padre: '', fase: act, actividad: act, tipo: 'Fase', descripcion: val(r, 'desc'), organizacion: '', rol: '', duracion: null, estimada: 'No',
          predecesoras: '', criterio: '', obligatoria: 'No', comun: '', orden: (k + 1) * 10, aplica: true, condicion: '', estado: 'No iniciada', salud: 'Normal', porcentaje: 0, propia: 'No', visibilidad: 'Compartida' });
        return;
      }
      if (!fase) { errores.push('Fila ' + n + ': la primera fila debe ser una Fase.'); return; }
      const t = { tarea_id: id, plantilla: '', plantilla_version: '', id_padre: fase.tarea_id, fase: fase.actividad, actividad: act, tipo, descripcion: val(r, 'desc'), organizacion: org || 'IC', rol: val(r, 'rol'),
        duracion: d == null ? (tipo === 'Hito' ? 0 : 1) : d, estimada: 'No', predecesoras: val(r, 'pred').split(/[;,\s]+/).filter(Boolean).join(';'), criterio: val(r, 'crit'), obligatoria: 'No', comun: '',
        orden: (k + 1) * 10, aplica: true, condicion: '', estado: 'No iniciada', salud: 'Normal', porcentaje: 0, propia: 'No', visibilidad: 'Compartida' };
      const fx = C.fijo >= 0 ? fechaDe(r[C.fijo]) : '';
      if (fx) t.inicio_fijo = fx;
      const rn = val(r, 'resp');
      if (rn) { const pe = PRY.D.personas.find((x) => sinTilde(x.nombre) === sinTilde(rn)); t.responsable = pe ? pe.nombre : rn; t.responsable_email = pe ? pe.email : ''; }
      const eT = val(r, 'est');
      if (eT) { const e = estados[sinTilde(eT)]; if (e) t.estado = e; else errores.push('Fila ' + n + ': estado «' + eT + '» no válido (' + CFG.estadosTarea.join(', ') + ').'); }
      if (t.estado === 'Completada') { t.porcentaje = 100; if (fx) { t.inicio_real = fx; t.fin_real = fx; } }
      const bt = C.bit >= 0 ? String(r[C.bit] == null ? '' : r[C.bit]).trim() : '';
      if (bt) t._bitacora = bt;
      tareas.push(t);
    });
    if (!errores.length && !tareas.some((t) => !PRY.esFase(t))) errores.push('El archivo no tiene tareas.');
    if (tareas.length > 500) errores.push('Máximo 500 filas por cronograma.');
    if (!errores.length) PRY.validarDependencias(tareas).forEach((x) => errores.push(x));
    return { errores, tareas };
  };

  App.vistas.nuevo = async function (c) {
    if (!App.puedeCrear()) { location.hash = ''; return; }
    c.innerHTML = '<a class="ic-volver" href="#">← Portafolio</a><h1 class="ic-titulo">Nuevo proyecto</h1><div id="nv"><div class="ic-vacio">Cargando clientes y plantillas…</div></div>';
    let emp = [];
    try { [emp] = await Promise.all([PRY.empresas(), PRY.cargarPlantillas()]); } catch (e) { c.querySelector('#nv').innerHTML = '<div class="ic-alerta">' + esc(U.mensajeError(e)) + '</div>'; return; }
    const codigos = Array.from(new Set(PRY.D.plantillas.map((p) => p.codigo))).sort();
    const sinBiblioteca = !codigos.length;   // sin plantillas aún se puede crear un proyecto con cronograma propio
    const lider = PRY.D.personas.find((p) => p.email === App.usuario.email);
    c.querySelector('#nv').innerHTML = '<form class="ic-form pry-nuevo" id="fN">' +
      '<fieldset><legend>1. Cliente y datos generales</legend><div class="ic-campos">' +
      '<div class="ic-campo c6"><label for="f_cliente">Cliente <span class="req">*</span></label><input id="f_cliente" name="cliente" list="dlEmp" autocomplete="off" placeholder="Escriba para buscar en la base de Comercial"><datalist id="dlEmp">' +
        emp.map((e) => '<option value="' + esc(e.razon_social) + '">' + esc((e.nit ? 'NIT ' + e.nit : '') + (e.estado_comercial ? ' · ' + e.estado_comercial : '')) + '</option>').join('') + '</datalist>' +
        '<span class="ayuda">Si el cliente no existe, créelo primero en <a href="/ideascontrol/Comercial/" target="_blank">Comercial</a>: aquí no se crean clientes.</span></div>' +
      U.campo({ name: 'nombre', label: 'Nombre del proyecto', req: true, c: 'c6', ph: 'Ej.: Implementación T&A sede principal' }) +
      U.campo({ name: 'os_numero', label: 'N° Orden de Servicio', c: 'c3' }) + U.campo({ name: 'os_fecha', label: 'Fecha de la OS', t: 'date', c: 'c3' }) +
      U.campo({ name: 'inicio', label: 'Fecha de inicio', t: 'date', req: true, valor: PRY.sigHabil(PRY.hoy()), c: 'c3' }) +
      U.campo({ name: 'lider_email', label: 'Líder IC', t: 'select', op: PRY.D.personas.map((p) => [p.email, p.nombre]), valor: lider ? lider.email : '', req: true, c: 'c3' }) +
      '<div class="ic-campo c6"><label for="f_contacto_id">Contacto del cliente</label><select id="f_contacto_id" name="contacto_id"><option value="">Elija primero el cliente</option></select></div>' +
      '<div class="ic-campo c6"><label class="ic-check" style="margin-top:22px"><input type="checkbox" id="f_crearCarpeta" name="crear_carpeta" checked> <span>Crear la carpeta del proyecto en SharePoint</span></label>' +
        '<span class="ayuda" id="ayCarpeta">Ideas Control › 01_CLIENTES › [cliente] › 02_Proyectos › [ID y nombre del proyecto]. Si la carpeta del cliente ya existe, se usa esa.</span>' +
        '<input id="f_carpeta" name="carpeta" placeholder="Pegue el enlace de una carpeta existente" hidden></div>' +
      U.campo({ name: 'descripcion', label: 'Descripción / alcance contratado', t: 'textarea', filas: 2, c: 'c12' }) + '</div></fieldset>' +
      '<fieldset><legend>2. Escenario y plantillas</legend><div class="ic-campos" id="nvEsc">' +
      U.campo({ name: 'escenario', label: 'Escenario', t: 'select', op: CFG.escenarios.map((e) => [e.id, e.nombre]), req: true, c: 'c6' }) + '</div>' +
      (sinBiblioteca ? '<div class="ic-alerta chica">La biblioteca de plantillas está vacía. ' + (App.esAdmin() ? '<a href="#admin">Importe la Biblioteca Maestra</a>' : 'Pida al administrador que importe la Biblioteca Maestra') + ' o importe un cronograma propio.</div>' : '') +
      '<div class="pry-pls">' + codigos.map((cod) => { const v = PRY.vigente(cod);
        return '<label class="ic-check pry-pl"><input type="checkbox" name="pl_' + cod + '" data-pl="' + cod + '"> <span><b>' + esc(cod) + '</b> ' + esc(v.nombre) + ' <small>v' + esc(v.version) + ' · ' + esc(v.estado === 'PUBLICADA' ? 'publicada' : 'en validación') + '</small></span></label>'; }).join('') + '</div>' +
      '<p class="pry-nota">TimeVision es el módulo de reportes y análisis de T&A (no WFM). Al combinar plantillas, las tareas comunes (OS, kickoff, responsables, cronograma, acta de inicio, cierre) quedan una sola vez.</p>' +
      '<div class="pry-imp" id="nvImp"></div></fieldset>' +
      '<fieldset><legend>3. Tareas que aplican</legend><div id="nvT"><p class="pry-nota">Elija las plantillas para ver sus tareas.</p></div></fieldset>' +
      '<div class="ic-acciones"><span id="nvE" class="pry-nota" style="margin-right:auto"></span><a class="ic-btn sec" href="#">Cancelar</a><button class="ic-btn" id="nvOk">Crear proyecto</button></div></form>';
    const f = c.querySelector('#fN');
    f.crear_carpeta.onchange = () => { const si = f.crear_carpeta.checked; f.carpeta.hidden = si; f.querySelector('#ayCarpeta').hidden = !si; if (!si) f.carpeta.focus(); };
    let empresa = null, comb = null, base = null, extras = [], regs = {};
    f.querySelector('#f_cliente').onchange = async (e) => {
      empresa = emp.find((x) => U.norm(x.razon_social) === U.norm(e.target.value)) || null;
      const sel = f.querySelector('#f_contacto_id');
      if (!empresa) { sel.innerHTML = '<option value="">Elija primero el cliente</option>'; return; }
      const cs = await PRY.contactos(empresa.Title);
      sel.innerHTML = '<option value="">' + (cs.length ? 'Seleccione…' : 'El cliente no tiene contactos en Comercial') + '</option>' + cs.map((x) => '<option value="' + esc(x.Title) + '">' + esc([x.nombres, x.apellidos].filter(Boolean).join(' ') + (x.cargo ? ' · ' + x.cargo : '')) + '</option>').join('');
    };
    const marcadas = () => importado ? [] : codigos.filter((cod) => f.querySelector('[data-pl="' + cod + '"]').checked);
    // ---- Cronograma propio (Excel): el proyecto se crea solo con esas fases y tareas, sin plantillas ni escenario ----
    let importado = null;
    function pintarImport() {
      const caja = f.querySelector('#nvImp');
      caja.innerHTML = importado
        ? '<div class="ic-alerta chica ok">Cronograma propio: <b>' + esc(importado.archivo) + '</b> · ' + importado.tareas.filter((t) => !PRY.esFase(t)).length + ' tareas en ' + importado.tareas.filter(PRY.esFase).length + ' fases. Las plantillas y el escenario no se usan. <button type="button" class="pry-lnk" id="nvImpQ">Quitar y volver a las plantillas</button></div>'
        : '<p class="pry-nota" style="margin-bottom:6px">¿Ninguna plantilla corresponde? Importe un cronograma propio en Excel: el proyecto se crea solo con esas fases y tareas.</p>' +
          '<button type="button" class="ic-btn sec chico" id="nvImpB">Importar cronograma propio (Excel)</button> <button type="button" class="pry-lnk" id="nvFmt">Descargar formato</button><input type="file" id="nvFile" accept=".xlsx,.xls,.csv" hidden>';
      f.querySelector('#nvEsc').hidden = !!importado;
      f.querySelectorAll('[data-pl]').forEach((x) => { x.disabled = !!importado; if (importado) x.checked = false; });
      if (importado) { caja.querySelector('#nvImpQ').onclick = () => { importado = null; extras = []; pintarImport(); verTareas(); }; return; }
      caja.querySelector('#nvImpB').onclick = () => caja.querySelector('#nvFile').click();
      caja.querySelector('#nvFmt').onclick = () => App.formatoCronograma().catch((e) => U.aviso(U.mensajeError(e), 'err'));
      caja.querySelector('#nvFile').onchange = async (e) => {
        const file = e.target.files[0]; e.target.value = ''; if (!file) return;
        try {
          const r = await App.leerCronograma(file);
          if (r.errores.length) { U.modal('El cronograma tiene errores', '<div class="ic-form"><p style="margin-top:0">Corrija el archivo y vuelva a importarlo:</p><ul>' + r.errores.slice(0, 12).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' + (r.errores.length > 12 ? '<p class="pry-nota">… y ' + (r.errores.length - 12) + ' más.</p>' : '') + '<div class="ic-acciones"><button class="ic-btn" id="eOk">Entendido</button></div></div>', (cu) => { cu.querySelector('#eOk').onclick = U.cerrarModal; }); return; }
          importado = { archivo: file.name, tareas: r.tareas }; extras = []; pintarImport(); verTareas();
        } catch (er) { U.aviso(U.mensajeError(er), 'err', 8000); }
      };
    }
    pintarImport();
    f.querySelector('[name=escenario]').onchange = (e) => {
      const esc0 = CFG.escenarios.find((x) => x.id === e.target.value);
      if (esc0 && esc0.plantillas.length) codigos.forEach((cod) => { f.querySelector('[data-pl="' + cod + '"]').checked = esc0.plantillas.indexOf(cod) >= 0; });
      verTareas();
    };
    f.querySelectorAll('[data-pl]').forEach((x) => { x.onchange = verTareas; });
    async function verTareas() {
      const cods = marcadas(), caja = f.querySelector('#nvT');
      if (importado) { base = { tareas: importado.tareas.map((t) => Object.assign({}, t)), unificadas: [] }; pintarTareas(); return; }
      if (!cods.length) { comb = null; caja.innerHTML = '<p class="pry-nota">Elija las plantillas para ver sus tareas.</p>'; return; }
      caja.innerHTML = '<div class="ic-vacio">Cargando tareas…</div>';
      const pls = cods.map((cod) => PRY.vigente(cod));
      for (const p of pls) if (!regs[p.Title]) regs[p.Title] = await PRY.registrosDe(p.codigo, p.version);
      const porCod = {}; pls.forEach((p) => { porCod[p.codigo] = regs[p.Title]; });
      base = App.combinar(pls, porCod);
      pintarTareas();
    }
    // Lista final = plantillas combinadas + tareas propias agregadas aquí (cada una al final de su fase)
    function armar() {
      const L = base.tareas.slice();
      extras = extras.filter((x) => L.some((t) => PRY.esFase(t) && t.tarea_id === x.id_padre));
      extras.forEach((x) => {
        let i = -1; L.forEach((t, k) => { if (t.tarea_id === x.id_padre || t.id_padre === x.id_padre) i = k; });
        x.orden = L[i].orden + 0.01; L.splice(i + 1, 0, x);
      });
      comb = { tareas: L, unificadas: base.unificadas };
    }
    function pintarTareas() {
      armar();
      const caja = f.querySelector('#nvT');
      const fases = comb.tareas.filter(PRY.esFase);
      caja.innerHTML = (comb.unificadas.length ? '<div class="ic-alerta chica" style="margin-bottom:10px">Tareas comunes unificadas: ' + comb.unificadas.map((u) => esc(u.sale.actividad + ' (' + u.plantilla + ') → ' + u.queda.tarea_id)).join(' · ') + '</div>' : '') +
        '<p class="pry-nota">Desmarque lo que no está en el alcance: la tarea queda como «No aplica» con el motivo (no se borra). Las duraciones son referencias; el líder las ajusta antes de aprobar la línea base.</p>' +
        '<div class="pry-scroll" style="max-height:420px"><table class="ic-tabla pry-mini"><thead><tr><th></th><th>ID</th><th>Actividad</th><th>Tipo</th><th class="num">Días</th><th>Organización</th></tr></thead><tbody>' +
        comb.tareas.map((t, i) => t.propia === 'Sí' ? '<tr><td></td><td>' + esc(t.tarea_id) + '</td><td>' + esc(t.actividad) + ' <span class="pry-tag azul">propia</span> <button type="button" class="pry-lnk" data-x="' + esc(t.tarea_id) + '">Quitar</button></td><td>' + esc(t.tipo) + '</td><td class="num">' + esc(t.duracion == null ? '—' : t.duracion) + '</td><td>' + esc(t.organizacion) + '</td></tr>'
          : PRY.esFase(t) ? '<tr class="pry-fase"><td></td><td>' + esc(t.tarea_id) + '</td><td colspan="4"><b>' + esc(t.actividad) + '</b> <span class="sec">' + esc(t.plantilla) + '</span></td></tr>'
          : '<tr><td><input type="checkbox" data-t="' + i + '"' + (t.aplica ? ' checked' : '') + '></td><td>' + esc(t.tarea_id) + '</td><td>' + esc(t.actividad) + (t.obligatoria === 'Sí' ? ' <span class="pry-tag dorado">obligatoria</span>' : '') + (t.condicion ? '<span class="sec">' + esc(t.condicion) + '</span>' : '') +
            '<input class="pry-motivo" data-m="' + i + '" placeholder="Motivo de «No aplica»" ' + (t.aplica ? 'hidden' : '') + ' value="' + (t.aplica ? '' : 'No incluido por defecto en la plantilla') + '"></td><td>' + esc(t.tipo) + '</td><td class="num">' + esc(t.duracion == null ? '—' : t.duracion) + '</td><td>' + esc(t.organizacion) + '</td></tr>').join('') +
        '</tbody></table></div><p class="pry-nota">' + comb.tareas.filter((t) => !PRY.esFase(t)).length + ' tareas en ' + fases.length + ' fases.</p><button type="button" class="ic-btn sec chico" id="nvAdd">+ Agregar tarea propia</button>';
      caja.querySelectorAll('[data-t]').forEach((x) => { x.onchange = () => { const t = comb.tareas[+x.dataset.t]; t.aplica = x.checked; const m = caja.querySelector('[data-m="' + x.dataset.t + '"]'); m.hidden = x.checked; if (!x.checked && !m.value) m.focus(); }; });
      caja.querySelectorAll('[data-m]').forEach((x) => { x.oninput = () => { comb.tareas[+x.dataset.m].motivo = x.value.trim(); }; x.oninput(); });
      caja.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { extras = extras.filter((x) => x.tarea_id !== b.dataset.x); extras.forEach((x, k) => { x.tarea_id = 'PRO-' + PRY.pad(k + 1, 3); }); pintarTareas(); }; });
      caja.querySelector('#nvAdd').onclick = agregarExtra;
    }
    // Tarea propia agregada al crear el proyecto (queda marcada como «propia», código PRO-001…)
    function agregarExtra() {
      const fases = comb.tareas.filter(PRY.esFase);
      U.modal('Agregar tarea al proyecto', '<form class="ic-form" id="fX"><div class="ic-campos">' +
        U.campo({ name: 'id_padre', label: 'Fase', t: 'select', op: fases.map((x) => [x.tarea_id, x.tarea_id + ' · ' + x.actividad]), req: true, c: 'c6' }) +
        U.campo({ name: 'tipo', label: 'Tipo', t: 'select', op: CFG.tipos.filter((x) => x !== 'Fase').map((x) => [x, x]), valor: 'Tarea', vacio: false, c: 'c3' }) +
        U.campo({ name: 'duracion', label: 'Días hábiles', t: 'number', valor: 1, c: 'c3' }) +
        U.campo({ name: 'actividad', label: 'Actividad', req: true, c: 'c12' }) +
        U.campo({ name: 'organizacion', label: 'Organización', t: 'select', op: CFG.organizaciones.map((x) => [x, x]), valor: 'IC', c: 'c6' }) +
        U.campo({ name: 'predecesoras', label: 'Predecesoras (IDs separados por ;)', c: 'c6', ayuda: 'Vacío: empieza con el proyecto' }) +
        U.campo({ name: 'criterio', label: 'Criterio de cumplimiento', c: 'c12' }) + '</div>' +
        '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="xNo">Cancelar</button><button class="ic-btn" id="xOk">Agregar</button></div></form>', (cu) => {
        const fx = cu.querySelector('#fX'); cu.querySelector('#xNo').onclick = U.cerrarModal;
        fx.onsubmit = (e) => {
          e.preventDefault(); const v = U.leerForm(fx), err = {};
          if (!v.id_padre) err.id_padre = 'Elija la fase';
          if (!v.actividad) err.actividad = 'Obligatorio';
          const t = { tarea_id: 'PRO-' + PRY.pad(extras.length + 1, 3), id_padre: v.id_padre, fase: (fases.find((x) => x.tarea_id === v.id_padre) || {}).actividad || '', actividad: v.actividad, tipo: v.tipo,
            descripcion: '', organizacion: v.organizacion, rol: '', duracion: v.duracion === '' ? null : Number(v.duracion), estimada: 'Sí', predecesoras: String(v.predecesoras || '').split(/[;,\s]+/).filter(Boolean).join(';'),
            criterio: v.criterio, obligatoria: 'No', comun: '', aplica: true, condicion: '', estado: 'No iniciada', salud: 'Normal', porcentaje: 0, propia: 'Sí', visibilidad: 'Compartida', plantilla: '', plantilla_version: '' };
          const ed = PRY.validarDependencias(comb.tareas.concat([t]));
          if (ed.length) err.predecesoras = ed[0];
          if (!U.marcarErrores(fx, err)) return;
          extras.push(t); U.cerrarModal(); pintarTareas();
        };
      });
    }
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = U.leerForm(f), err = {};
      if (!empresa) err.cliente = 'Elija un cliente de la lista (base de Comercial)';
      if (!v.nombre) err.nombre = 'Obligatorio';
      if (!v.inicio) err.inicio = 'Obligatorio';
      if (!v.lider_email) err.lider_email = 'Elija el líder';
      if (!v.escenario && !importado) err.escenario = 'Elija el escenario';
      if (!U.marcarErrores(f, err)) return;
      if (!comb || !comb.tareas.length) { U.aviso('Elija al menos una plantilla o importe un cronograma propio.', 'warn'); return; }
      const sinMotivo = comb.tareas.filter((t) => !PRY.esFase(t) && !t.aplica && !t.motivo);
      if (sinMotivo.length) { U.aviso('Escriba el motivo de «No aplica» de ' + sinMotivo.length + ' tarea(s).', 'warn'); return; }
      const tareas = comb.tareas.map((t) => Object.assign({}, t, t.aplica || PRY.esFase(t) ? {} : { estado: 'No aplica', motivo_no_aplica: t.motivo }));
      const errDep = PRY.validarDependencias(tareas);
      if (errDep.length) { U.aviso('Revise las dependencias: ' + errDep.slice(0, 2).join('; '), 'err', 9000); return; }
      PRY.programar(tareas, v.inicio);
      const lid = PRY.persona(v.lider_email), cont = v.contacto_id ? (await PRY.contactos(empresa.Title)).find((x) => x.Title === v.contacto_id) : null;
      const est = f.querySelector('#nvE'), b = f.querySelector('#nvOk'); b.disabled = true;
      try {
        const n = await G.reservar('PRY', 1), id = 'PRY-' + PRY.pad(n, 4);
        const pls = marcadas().map((cod) => PRY.vigente(cod));
        const fin = tareas.filter((t) => !PRY.esNA(t) && t.fin_plan).map((t) => t.fin_plan).sort().pop() || '';
        const proyecto = { Title: id, empresa_id: empresa.Title, cliente: empresa.razon_social, nombre: v.nombre, descripcion: v.descripcion, os_numero: v.os_numero, os_fecha: v.os_fecha,
          escenario: importado ? 'Cronograma propio' : (CFG.escenarios.find((x) => x.id === v.escenario) || {}).nombre || '',
          plantillas: importado ? 'Cronograma propio: ' + importado.archivo : pls.map((p) => p.codigo + ' v' + p.version).join(', '),
          lider_email: v.lider_email, lider: lid ? lid.nombre : v.lider_email, contacto_id: cont ? cont.Title : '', contacto: cont ? [cont.nombres, cont.apellidos].filter(Boolean).join(' ') : '',
          inicio: PRY.sigHabil(v.inicio), cierre_estimado: fin, estado: 'Planeación', salud: 'Normal', avance: 0, alcance: v.descripcion, carpeta: v.carpeta, creado_por: App.usuario.nombre };
        Object.keys(proyecto).forEach((k) => { if (proyecto[k] === '' || proyecto[k] == null) delete proyecto[k]; });
        est.textContent = 'Creando el proyecto…';
        await G.crear('PRY_Proyectos', proyecto);
        let avisoCarpeta = '';
        if (f.crear_carpeta.checked) {
          est.textContent = 'Creando la carpeta en SharePoint…';
          try {
            const cp = await PRY_CARPETA.crear(proyecto, empresa);
            const reg = (await G.items('PRY_Proyectos', { filtro: "fields/Title eq '" + id + "'", top: 1 }))[0];
            if (reg) await G.actualizar('PRY_Proyectos', reg._id, { carpeta: cp.webUrl });
          } catch (e3) { console.warn(e3); avisoCarpeta = ' No se pudo crear la carpeta: ' + PRY_CARPETA.explicar(e3) + '. Puede crearla después desde la ficha del proyecto.'; }
        }
        await PRY.enParalelo(tareas, 4, (t) => G.crear('PRY_Tareas', App.filaTarea(id, t)), (h, tot) => { est.textContent = 'Copiando tareas: ' + h + ' de ' + tot + '…'; });
        await PRY.bitacora(id, '', [{ campo: 'Proyecto creado', antes: '', despues: proyecto.plantillas + ' · ' + tareas.length + ' registros' }], 'Escenario: ' + proyecto.escenario, '', App.usuario.nombre);
        // Notas del plan del cliente (columna «Bitácora» del cronograma propio): una entrada por tarea
        const conNotas = tareas.filter((t) => t._bitacora);
        for (let i = 0; i < conNotas.length; i++) {
          est.textContent = 'Guardando la bitácora: ' + (i + 1) + ' de ' + conNotas.length + '…';
          await PRY.bitacora(id, conNotas[i].tarea_id, [{ campo: 'Información del plan del cliente', antes: '', despues: conNotas[i]._bitacora }], 'Importado con el cronograma ' + (importado ? importado.archivo : ''), '', App.usuario.nombre);
        }
        U.aviso('Proyecto ' + id + ' creado. Revise duraciones y dependencias y apruebe la línea base.' + avisoCarpeta, avisoCarpeta ? 'warn' : 'ok', avisoCarpeta ? 12000 : 8000);
        location.hash = '#p/' + id + '/cronograma';
      } catch (e2) {
        b.disabled = false; est.textContent = '';
        U.aviso(/PRY_/.test(e2.message) ? 'Faltan las listas de Proyectos: abra el instalador (Programacion/Instalador/) y dé clic en «Crear estructura». ' + U.mensajeError(e2) : U.mensajeError(e2), 'err', 10000);
      }
    };
  };

  // Campos de una tarea para SharePoint (sin vacíos)
  App.filaTarea = function (proyectoId, t) {
    const f = { Title: proyectoId + '#' + t.tarea_id, proyecto_id: proyectoId };
    ['tarea_id', 'plantilla', 'plantilla_version', 'id_padre', 'fase', 'actividad', 'tipo', 'descripcion', 'organizacion', 'responsable_email', 'responsable', 'rol', 'estimada', 'predecesoras',
      'inicio_plan', 'fin_plan', 'inicio_real', 'fin_real', 'estado', 'salud', 'explicacion_salud', 'criterio', 'evidencia', 'observaciones', 'motivo_no_aplica', 'obligatoria', 'comun', 'propia', 'visibilidad']
      .forEach((k) => { if (t[k] !== '' && t[k] != null) f[k] = String(t[k]).slice(0, ['descripcion', 'criterio', 'evidencia', 'observaciones', 'motivo_no_aplica', 'explicacion_salud'].indexOf(k) >= 0 ? 8000 : 255); });
    if (t.duracion != null) f.duracion = Number(t.duracion);
    f.porcentaje = Number(t.porcentaje) || 0; f.orden = Number(t.orden) || 0;
    return f;
  };

  // =====================================================================
  // ARRANQUE
  // =====================================================================
  async function arrancar() {
    const raiz = document.getElementById('contenido');
    U.pantalla(raiz, { logo: CFG.logo, cargando: true, titulo: 'Cargando…', texto: 'Conectando con Microsoft 365' });
    try { sessionStorage.setItem('ic_volver_url', location.href); } catch (e) { /* sin almacenamiento */ }
    try {
      const cuenta = await IC.auth.iniciar(CFG.auth);
      if (!cuenta) { U.pantalla(raiz, { logo: CFG.logo, titulo: CFG.app.nombre, texto: 'Ingrese con su cuenta de Microsoft de Ideas Control.', boton: 'Iniciar sesión', alClic: () => IC.auth.entrar() }); return; }
      try { sessionStorage.removeItem('ic_volver_url'); } catch (e) { /* sin almacenamiento */ }
      const email = String(cuenta.username || '').toLowerCase();
      App.usuario = { nombre: cuenta.name || email, email, iniciales: U.fmt.iniciales(cuenta.name || email) };
      await G.sitio(CFG.sitio.host, CFG.sitio.ruta);
      await Promise.all([PRY.cargarPersonas(), PRY.cargarFestivos()]);
      App.rol = await resolverRol(email);
      if (!App.rol) { U.pantalla(raiz, { logo: CFG.logo, titulo: 'Sin acceso', texto: 'Su cuenta no tiene acceso a Proyectos. Pida acceso a la Dirección de Operaciones.', boton: 'Volver al portal', alClic: () => IC.portal.volver() }); return; }
      try { await G.listaId('PRY_Proyectos'); } catch (e) {
        U.pantalla(raiz, { logo: CFG.logo, titulo: 'Falta instalar la app', texto: 'Las listas de Proyectos (PRY_*) aún no existen en IC Apps. Abra el instalador de la Programación y haga clic en «Crear estructura» y luego en «Aplicar permisos».', boton: 'Abrir el instalador', alClic: () => { location.href = '/ideascontrol/Programacion/Instalador/'; } });
        return;
      }
      encabezado();
      U.enrutar({ '': () => App.vistas.portafolio(raiz), nuevo: () => App.vistas.nuevo(raiz), p: () => App.vistas.proyecto(raiz), admin: () => App.vistas.admin(raiz), ayuda: () => App.vistas.ayuda(raiz) }, marcarNav);
    } catch (e) {
      console.error(e);
      U.pantalla(raiz, { logo: CFG.logo, titulo: 'No se pudo cargar la app', texto: U.mensajeError(e), boton: 'Reintentar', alClic: () => location.reload() });
    }
  }
  window.addEventListener('DOMContentLoaded', arrancar);
})();
