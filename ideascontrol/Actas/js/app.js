/* =====================================================================
   APP-121 · Actas de entrega y recibido a satisfacción
   Vistas: #  lista · #nueva  elegir la actividad de la agenda (o sin agenda) · #acta/ACT-000001  diligenciar, firmar o consultar
           #tipos  tipos de trabajo (administración)
   Al firmar (técnico y cliente, en sitio):
     1) el acta queda FIRMADA y bloqueada · 2) PDF en 01_CLIENTES › cliente › carpeta del tipo › Actas de entrega
     3) la actividad de la agenda (Programación) queda EJECUTADO · 4) la tarea de Gestión de Clientes queda Finalizada,
        con fecha de cierre = día de la firma y la nota «Acta firmada» en su bitácora (si no hay tarea, se crea ya finalizada)
     5) nota «Acta firmada» en el seguimiento del caso de la agenda (OPE_Seguimiento)
   Fotos: sección 8 «Registro fotográfico» (fotos.js) · se comprimen a JPG, se guardan en la biblioteca ACT_Fotos y van como anexo del PDF.
   Permisos (Matriz): APP-121.abrir · .crear · .todas (consultar y descargar todas) · .anular · .admin (tipos de trabajo)
   ===================================================================== */
window.App = { usuario: null, empresas: [], personal: [], tipos: [], tiposLista: false, actas: [], yo: null };

(function () {
  const U = IC.ui, G = IC.graph, esc = U.esc;
  const pad = (n, l) => String(n).padStart(l || 2, '0');
  const dia = (v) => (v ? String(v).slice(0, 10) : '');
  const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const sumar = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const textoFecha = (d) => (d ? new Date(dia(d) + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const json = (v) => { try { const x = typeof v === 'string' ? JSON.parse(v || '[]') : v; return Array.isArray(x) ? x : []; } catch (e) { return []; } };
  const lit = (s) => String(s || '').replace(/'/g, "''");
  const ESTADO = { BORRADOR: ['Borrador', 'gris'], FIRMADA: ['Firmada', 'verde'], ANULADA: ['Anulada', 'rojo'] };
  const chip = (e) => { const x = ESTADO[e] || [e, 'gris']; return '<span class="act-chip ' + x[1] + '">' + esc(x[0]) + '</span>'; };

  // ---------- Permisos ----------
  const esAdmin = () => CFG.admins.indexOf(App.usuario.email) >= 0;
  function puede(op) {
    const m = IC.permisos.puede('APP-121.' + op);
    if (m !== null) return m;
    // Matriz inactiva: todo el personal de IC crea; los técnicos ven solo sus actas; anular y tipos solo la Dirección
    if (op === 'abrir' || op === 'crear') return true;
    if (op === 'todas') return esAdmin() || !(App.yo && App.yo.vinculacion !== 'ADMINISTRATIVO');
    return esAdmin();
  }
  const mia = (a) => [a.creado_por_email, a.tecnico_email].map((x) => String(x || '').toLowerCase()).indexOf(App.usuario.email) >= 0;
  const visible = (a) => puede('todas') || mia(a);
  const editable = (a) => a.estado === 'BORRADOR' && puede('crear') && (mia(a) || esAdmin() || puede('todas'));

  // ---------- Datos ----------
  const normal = (a) => { a.fecha = dia(a.fecha); return a; };
  async function cargarActas() { App.actas = (await G.items('ACT_Actas', { top: 5000 })).map(normal).sort((a, b) => String(b.Title).localeCompare(String(a.Title))); }
  async function cargarTipos() {
    try { App.tipos = (await G.items('ACT_Tipos', { top: 200 })).map((x) => ({ _id: x._id, nombre: x.Title, formato: x.formato || '', carpeta: x.carpeta || '', categoria: x.categoria_tarea || '', orden: Number(x.orden) || 0, estado: x.estado || 'ACTIVO' })); App.tiposLista = true; }
    catch (e) { App.tipos = []; App.tiposLista = false; }
    if (!App.tipos.length) App.tipos = CFG.tiposIniciales.map((t, i) => ({ nombre: t[0], formato: t[1], carpeta: t[2], categoria: t[3], orden: (i + 1) * 10, estado: 'ACTIVO', inicial: true }));
    App.tipos.sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
  }
  const tipoDe = (n) => App.tipos.find((t) => t.nombre === n) || App.tipos.find((t) => U.norm(t.nombre) === U.norm(n)) || null;
  async function cargarEmpresas() {
    try { App.empresas = (await G.items('MAE_Empresas', { top: 5000 })).filter((e) => e.estado !== 'INACTIVO').sort((a, b) => String(a.razon_social).localeCompare(String(b.razon_social))); }
    catch (e) { App.empresas = []; }
  }
  // Catálogo de productos (solo nombre y código; los precios están en otra lista y no se leen aquí)
  async function cargarProductos() {
    try { App.productos = (await G.items('MAE_Productos', { top: 5000 })).filter((p) => p.estado !== 'INACTIVO' && p.nombre).map((p) => ({ id: p.Title, codigo: p.codigo || '', nombre: String(p.nombre).trim(), tipo: p.tipo || '' }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')); }
    catch (e) { App.productos = []; }
  }
  const productoPorNombre = (n) => (App.productos || []).find((p) => U.norm(p.nombre) === U.norm(n)) || null;
  const instalacion = (tipo) => { const t = tipoDe(tipo); return !!t && t.carpeta === '03_Instalaciones'; };
  const empresa = (id) => App.empresas.find((e) => e.Title === id) || null;
  const empresaPorNombre = (n) => App.empresas.find((e) => U.norm(e.razon_social) === U.norm(n)) || null;
  const persona = (id) => App.personal.find((p) => p.Title === id) || null;
  const cache = {};
  async function deEmpresa(lista, id) {
    if (!id) return [];
    const k = lista + '|' + id; if (cache[k]) return cache[k];
    try { cache[k] = (await G.items(lista, { filtro: "fields/empresa_id eq '" + lit(id) + "'", top: 500 })).filter((x) => x.estado !== 'INACTIVO'); } catch (e) { cache[k] = []; }
    return cache[k];
  }
  async function tareasCliente(id) {
    if (!id) return [];
    try { return (await G.items('TAR_Tareas', { filtro: "fields/cliente_id eq '" + lit(id) + "'", top: 999 })); } catch (e) { return []; }
  }

  // ---------- Encabezado ----------
  function encabezado() {
    const u = App.usuario;
    document.getElementById('encabezado').innerHTML =
      '<a href="#"><img class="logo" src="' + CFG.logo + '" alt="Ideas Control"></a>' +
      '<div class="app-nombre"><b>' + esc(CFG.app.nombre) + '</b><span>' + CFG.app.id + ' · v' + CFG.app.version + '</span></div><div class="espacio"></div>' +
      '<nav class="act-nav">' + (puede('crear') ? '<a href="#nueva" data-r="nueva">+ Nueva acta</a>' : '') + '<a href="#" data-r="">Actas firmadas</a>' + (puede('admin') ? '<a href="#tipos" data-r="tipos">Tipos de trabajo</a>' : '') + '</nav>' +
      '<div class="ic-user">' + IC.portal.boton() + '<div class="datos"><b>' + esc(u.nombre) + '</b><span>' + esc(u.email) + '</span></div>' +
      '<div class="ic-avatar" title="' + esc(u.email) + '">' + esc(u.iniciales) + '</div><button class="ic-btn sec chico" id="btnSalir">Salir</button></div>';
    document.getElementById('encabezado').hidden = false;
    document.getElementById('btnSalir').onclick = () => IC.auth.salir();
  }
  const marcar = (r) => document.querySelectorAll('.act-nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === r));

  // =====================================================================
  // LISTA
  // =====================================================================
  const filtro = { q: '', estado: '', tipo: '', desde: '', hasta: '', extra: '' };   // extra: PEND | PROV | OC (clic en el resumen)
  // Resumen estadístico de las actas que dejan ver los filtros (estado, tipo, fechas, búsqueda)
  const pendienteSinc = (a) => { if (a.estado !== 'FIRMADA') return false; const S = json('[' + (a.sincronizacion || '') + ']')[0]; return !!S && ['pdf', 'inv', 'agenda', 'tarea', 'seg'].some((k) => S[k] && !S[k].ok); };
  const NOM_PASO = { pdf: 'PDF en SharePoint', inv: 'inventario', agenda: 'agenda', tarea: 'tarea', seg: 'seguimiento' };
  const pasosPend = (a) => { const S = json('[' + (a.sincronizacion || '') + ']')[0] || {}; return Object.keys(NOM_PASO).filter((k) => S[k] && !S[k].ok).map((k) => NOM_PASO[k]).join(', '); };
  function resumenHtml(L) {
    const fir = L.filter((a) => a.estado === 'FIRMADA'), cnt = (f) => L.filter(f).length;
    // Cada tarjeta es un botón: filtra la lista de abajo (otro clic en la misma la quita)
    const kpi = (v, t, cls, clave) => '<button type="button" class="act-kpi' + (cls ? ' ' + cls : '') + (clave && (filtro.extra === clave || filtro.estado === clave) ? ' on' : '') + '" data-k="' + (clave || '') + '" title="Ver estas actas en la lista"><b>' + v + '</b><span>' + esc(t) + '</span></button>';
    const grupo = (lista, clave) => { const g = {}; lista.forEach((a) => { const k = clave(a) || 'Sin dato'; g[k] = (g[k] || 0) + 1; }); return Object.keys(g).map((k) => [k, g[k]]).sort((x, y) => y[1] - x[1]); };
    const tabla = (titulo, filas, max) => { const m = Math.max(1, ...filas.map((f) => f[1])); return '<div class="act-res-tab"><h3>' + esc(titulo) + '</h3>' + (filas.length ? filas.slice(0, max || 10).map((f) =>
      '<div class="act-res-fila"><span>' + esc(f[0]) + '</span><i><u style="width:' + Math.max(4, Math.round(100 * f[1] / m)) + '%"></u></i><b>' + f[1] + '</b></div>').join('') + (filas.length > (max || 10) ? '<p class="act-res-mas">y ' + (filas.length - (max || 10)) + ' más</p>' : '') : '<p class="act-res-mas">Sin actas firmadas.</p>') + '</div>'; };
    const pend = cnt(pendienteSinc);
    return '<details class="act-res" open><summary>Resumen de las actas filtradas</summary>' +
      '<div class="act-kpis">' + kpi(L.length, 'Actas', '', 'TODAS') + kpi(fir.length, 'Firmadas', 'verde', 'FIRMADA') + kpi(cnt((a) => a.estado === 'BORRADOR'), 'Borradores', '', 'BORRADOR') + kpi(cnt((a) => a.estado === 'ANULADA'), 'Anuladas', 'rojo', 'ANULADA') +
      kpi(pend, 'Firmadas con pasos pendientes (PDF, agenda o tarea)', pend ? 'alerta' : '', 'PEND') + kpi(cnt((a) => a.origen_acta === 'PROVEEDOR'), 'De proveedor', '', 'PROV') + kpi(cnt((a) => !!a.oc), 'Con OC', '', 'OC') + '</div>' +
      '<div class="act-res-tabs">' + tabla('Firmadas por tipo de trabajo', grupo(fir, (a) => a.tipo_trabajo)) + tabla('Firmadas por técnico', grupo(fir, (a) => a.tecnico_nombre)) +
      tabla('Firmadas por cliente', grupo(fir, (a) => a.cliente)) + tabla('Recibido del cliente', grupo(fir, (a) => a.aceptacion)) + '</div>' +
      '<p class="act-res-mas">Cambie los filtros de arriba (estado, tipo, fechas o búsqueda) y el resumen se recalcula.</p></details>';
  }
  function vistaLista(c) {
    const L0 = App.actas.filter(visible);
    c.innerHTML = '<div class="ic-barra"><div><h1 class="ic-titulo">Actas de entrega</h1><p class="ic-subtitulo">Constancia de entrega y recibido a satisfacción de cada instalación, mantenimiento, reparación o servicio. ' +
      (puede('todas') ? 'Se muestran todas las actas.' : 'Se muestran las actas que usted creó o donde es el técnico.') + '</p></div></div>' +
      '<div class="ic-filtros act-filtros"><input type="search" id="fq" placeholder="Buscar cliente, número, técnico, OC, ticket…" value="' + esc(filtro.q) + '">' +
      '<select id="fe"><option value="">Todos los estados</option>' + Object.keys(ESTADO).map((k) => '<option value="' + k + '"' + (filtro.estado === k ? ' selected' : '') + '>' + ESTADO[k][0] + '</option>').join('') + '</select>' +
      '<select id="ft"><option value="">Todos los tipos</option>' + App.tipos.map((t) => '<option' + (filtro.tipo === t.nombre ? ' selected' : '') + '>' + esc(t.nombre) + '</option>').join('') + '</select>' +
      '<label class="act-lbl">Desde <input type="date" id="fd" value="' + filtro.desde + '"></label><label class="act-lbl">Hasta <input type="date" id="fh" value="' + filtro.hasta + '"></label></div><div id="resumen"></div><div id="lista"></div>';
    const pintar = () => {
      const q = U.norm(filtro.q);
      let L = L0.filter((a) => (!filtro.estado || a.estado === filtro.estado) && (!filtro.tipo || a.tipo_trabajo === filtro.tipo) && (!filtro.desde || a.fecha >= filtro.desde) && (!filtro.hasta || a.fecha <= filtro.hasta) &&
        (!q || U.norm([a.Title, a.cliente, a.sede, a.tecnico_nombre, a.oc, a.ticket_os, a.actividad_id, a.tar_id, a.contacto_nombre, a.tipo_trabajo].join(' ')).indexOf(q) >= 0));
      const base = L0.filter((a) => (!filtro.tipo || a.tipo_trabajo === filtro.tipo) && (!filtro.desde || a.fecha >= filtro.desde) && (!filtro.hasta || a.fecha <= filtro.hasta) &&
        (!q || U.norm([a.Title, a.cliente, a.sede, a.tecnico_nombre, a.oc, a.ticket_os, a.actividad_id, a.tar_id, a.contacto_nombre, a.tipo_trabajo].join(' ')).indexOf(q) >= 0));
      const res = c.querySelector('#resumen');
      res.innerHTML = base.length ? resumenHtml(base) : '';   // el resumen no depende del estado ni de la tarjeta elegida
      res.querySelectorAll('.act-kpi').forEach((b) => { b.onclick = () => {
        const k = b.dataset.k, est = ['FIRMADA', 'BORRADOR', 'ANULADA'].indexOf(k) >= 0, ya = est ? filtro.estado === k && !filtro.extra : filtro.extra === k;
        filtro.extra = ''; filtro.estado = '';
        if (!ya && k !== 'TODAS') { if (est) filtro.estado = k; else filtro.extra = k; }
        c.querySelector('#fe').value = filtro.estado; pintar();
        const li = c.querySelector('#lista'); if (li && li.getBoundingClientRect().top > innerHeight * 0.8) li.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }; });
      const EXTRA = { PEND: ['Firmadas con pasos pendientes', pendienteSinc], PROV: ['De proveedor', (a) => a.origen_acta === 'PROVEEDOR'], OC: ['Con OC', (a) => !!a.oc] }[filtro.extra];
      if (EXTRA) L = L.filter(EXTRA[1]);
      c.querySelector('#lista').innerHTML = L.length ? '<p class="act-cuenta">' + L.length + ' acta(s)' + (EXTRA ? ' · ' + esc(EXTRA[0]) + ' <button type="button" class="ic-btn sec chico" id="qExtra">Ver todas</button>' : '') + '</p><div class="act-tarjetas">' + L.map((a) =>
        '<a class="act-tarjeta" href="#acta/' + esc(a.Title) + '"><div class="act-t-cab"><b>' + esc(a.Title) + '</b>' + chip(a.estado) + '<span class="act-t-fecha">' + esc(textoFecha(a.fecha)) + '</span></div>' +
        '<div class="act-t-cli">' + esc(a.cliente || '—') + (a.sede ? ' · ' + esc(a.sede) : '') + '</div>' +
        '<div class="act-t-det">' + esc(a.tipo_trabajo || '') + (a.tecnico_nombre ? ' · ' + esc(a.tecnico_nombre) : '') + (a.oc ? ' · OC ' + esc(a.oc) : '') + (a.ticket_os ? ' · ' + esc(a.ticket_os) : '') + '</div>' +
        (pendienteSinc(a) ? '<div class="act-t-pend">⚠ Pendiente: ' + esc(pasosPend(a)) + ' · abrir y «Reintentar»</div>' : '') +
        (a.estado === 'FIRMADA' ? '<div class="act-t-pie">Recibió: ' + esc(a.firma_cli_nombre || '—') + ' · ' + esc(a.aceptacion || '') + '</div>' : '') + '</a>').join('') + '</div>'
        : '<div class="ic-vacio">' + (L0.length ? 'Ninguna acta coincide con los filtros.' : 'Aún no hay actas.' + (puede('crear') ? ' Cree la primera con «+ Nueva acta».' : '')) + '</div>';
      const qx = c.querySelector('#qExtra'); if (qx) qx.onclick = () => { filtro.extra = ''; pintar(); };
    };
    c.querySelector('#fq').oninput = (e) => { filtro.q = e.target.value; pintar(); };
    [['#fe', 'estado'], ['#ft', 'tipo'], ['#fd', 'desde'], ['#fh', 'hasta']].forEach(([s, k]) => { c.querySelector(s).onchange = (e) => { filtro[k] = e.target.value; pintar(); }; });
    pintar();
  }

  // =====================================================================
  // NUEVA: desde una actividad de la agenda o sin agenda
  // =====================================================================
  async function vistaNueva(c) {
    if (!puede('crear')) { location.hash = ''; return; }
    c.innerHTML = '<a class="ic-volver" href="#">← Actas</a><h1 class="ic-titulo">Nueva acta</h1><p class="ic-subtitulo">Elija la visita de la agenda: el acta toma el cliente, la sede, el técnico, el ticket y la tarea de Gestión de Clientes. Al firmar, la visita queda <b>Ejecutada</b>.</p>' +
      '<div class="ic-filtros"><input type="search" id="aq" placeholder="Buscar cliente, sitio o técnico…"><button class="ic-btn sec" id="sinAg">Acta sin agenda</button>' +
      '<label class="ic-btn sec" title="El PDF que el proveedor envió por WhatsApp">📲 Registrar acta de proveedor<input type="file" accept="application/pdf,.pdf" hidden id="provPdf"></label></div><div id="ag"><div class="ic-vacio">Cargando la agenda…</div></div>';
    c.querySelector('#sinAg').onclick = () => abrirNueva(c, null);
    c.querySelector('#provPdf').onchange = (e) => { const fl = e.target.files[0]; e.target.value = ''; if (fl) registrarProveedor(fl); };
    let acts = [];
    try {
      const desde = sumar(hoy(), -CFG.agendaDiasAtras), hasta = sumar(hoy(), CFG.agendaDiasAdelante);
      acts = (await G.items('OPE_Actividades', { filtro: "fields/fecha ge '" + desde + "T00:00:00Z' and fields/fecha le '" + hasta + "T23:59:59Z'", top: 2000 })).map(normal)
        .filter((a) => a.tipo !== 'OFI' && a.tipo !== 'AUS' && ['CANCELADO', 'REPROGRAMADO'].indexOf(a.estado) < 0);
    } catch (e) { c.querySelector('#ag').innerHTML = '<div class="ic-alerta">No se pudo leer la agenda: ' + esc(U.mensajeError(e)) + '. Puede crear el acta sin agenda.</div>'; return; }
    const conActa = new Set(App.actas.filter((a) => a.estado !== 'ANULADA' && a.actividad_id).map((a) => a.actividad_id));
    if (!puede('todas')) acts = acts.filter((a) => App.yo && a.tecnico_id === App.yo.Title);
    acts.sort((a, b) => Math.abs(new Date(a.fecha) - new Date(hoy())) - Math.abs(new Date(b.fecha) - new Date(hoy())) || a.fecha.localeCompare(b.fecha));
    const pintar = (q) => {
      q = U.norm(q || '');
      const L = acts.filter((a) => !q || U.norm([a.cliente, a.sitio, a.sede, a.ticket_os, a.Title, Ope.nombreTec(a.tecnico_id)].join(' ')).indexOf(q) >= 0);
      c.querySelector('#ag').innerHTML = L.length ? '<div class="act-tarjetas">' + L.map((a) => {
        const ya = conActa.has(a.Title), borr = App.actas.find((x) => x.actividad_id === a.Title && x.estado === 'BORRADOR');
        return '<button type="button" class="act-tarjeta act-ag' + (ya && !borr ? ' hecha' : '') + '" data-ag="' + esc(a.Title) + '"><div class="act-t-cab"><b>' + esc(textoFecha(a.fecha)) + '</b><span class="act-tipo">' + esc(Ope.nombreTipo(a.tipo)) + '</span>' +
          (a.estado === 'EJECUTADO' ? '<span class="act-chip verde">Ejecutado</span>' : '') + '</div>' +
          '<div class="act-t-cli">' + esc(a.sitio || a.cliente || '—') + (a.sitio && a.cliente ? ' <span class="sec">(' + esc(a.cliente) + ')</span>' : '') + '</div>' +
          '<div class="act-t-det">' + esc(Ope.nombreTec(a.tecnico_id)) + ' · ' + esc(a.Title) + (a.ticket_os ? ' · ' + esc(a.ticket_os) : '') + (a.sede ? ' · ' + esc(a.sede) : '') + '</div>' +
          (borr ? '<div class="act-t-pie">Tiene el borrador ' + esc(borr.Title) + ': continuar</div>' : ya ? '<div class="act-t-pie">Ya tiene acta firmada</div>' : '') + '</button>';
      }).join('') + '</div>' : '<div class="ic-vacio">No hay visitas en la agenda entre hace ' + CFG.agendaDiasAtras + ' días y dentro de ' + CFG.agendaDiasAdelante + ' días' + (puede('todas') ? '' : ' a su nombre') + '. Use «Acta sin agenda».</div>';
      c.querySelectorAll('[data-ag]').forEach((b) => { b.onclick = () => {
        const a = acts.find((x) => x.Title === b.dataset.ag), borr = App.actas.find((x) => x.actividad_id === a.Title && x.estado === 'BORRADOR');
        if (borr) { location.hash = 'acta/' + borr.Title; return; }
        abrirNueva(c, a);
      }; });
    };
    c.querySelector('#aq').oninput = (e) => pintar(e.target.value);
    pintar('');
  }

  // =====================================================================
  // ACTA DE PROVEEDOR: el PDF generado en /ideascontrol/ActaExterna/ (firmado por el proveedor y el cliente)
  // trae adentro sus datos (acta_ic.json). Al registrarlo: número oficial, fotos a ACT_Fotos, PDF oficial y
  // el original en la carpeta del cliente, y los mismos pasos de una acta firmada (agenda, tarea, proyecto, inventario).
  // =====================================================================
  async function leerAdjunto(file) {
    if (!window.PDFLib) await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js'; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar la librería de PDF')); document.head.appendChild(s); });
    const { PDFDocument, PDFName, PDFDict, PDFArray, decodePDFRawStream } = PDFLib;
    const pdf = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
    const nombres = pdf.catalog.lookupMaybe(PDFName.of('Names'), PDFDict), ef = nombres && nombres.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
    const buscar = (nodo) => {
      const arr = nodo.lookupMaybe(PDFName.of('Names'), PDFArray);
      if (arr) for (let i = 0; i + 1 < arr.size(); i += 2) {
        const fs = arr.lookup(i + 1, PDFDict), efd = fs.lookupMaybe(PDFName.of('EF'), PDFDict), st = efd && efd.lookup(PDFName.of('F'));
        if (st && /acta_ic\.json/i.test(arr.lookup(i).decodeText ? arr.lookup(i).decodeText() : String(arr.lookup(i)))) return new TextDecoder().decode(decodePDFRawStream(st).decode());
      }
      const kids = nodo.lookupMaybe(PDFName.of('Kids'), PDFArray);
      if (kids) for (let i = 0; i < kids.size(); i++) { const r = buscar(kids.lookup(i, PDFDict)); if (r) return r; }
      return null;
    };
    const txt = ef ? buscar(ef) : null;
    if (!txt) throw new Error('Este PDF no es un acta de proveedor de Ideas Control (no trae los datos adjuntos). Pídale al proveedor que la genere con el enlace de la agenda.');
    return JSON.parse(txt);
  }
  async function registrarProveedor(file) {
    let d, act = null;
    try {
      d = await leerAdjunto(file);
      if (d.actividad_id) act = (await G.items('OPE_Actividades', { filtro: "fields/Title eq '" + lit(d.actividad_id) + "'" }))[0] || null;
    } catch (e) { U.aviso(U.mensajeError(e), 'err', 10000); return; }
    if (act) normal(act);
    const ya = App.actas.find((x) => x.actividad_id && x.actividad_id === d.actividad_id && x.estado !== 'ANULADA');
    const emp = (act && empresa(act.empresa_id)) || empresaPorNombre(d.cliente) || (act && empresaPorNombre(act.cliente));
    const avisos = [];
    if (!d.actividad_id) avisos.push('El acta no trae código de actividad: se registra sin agenda (no cierra ninguna visita ni tarea).');
    else if (!act) avisos.push('No se encontró la actividad ' + d.actividad_id + ' en la agenda: se registra sin cerrar la visita.');
    if (ya) avisos.push('La actividad ' + d.actividad_id + ' ya tiene el acta ' + ya.Title + ' (' + ya.estado + '). Si registra esta, quedan dos.');
    if (!emp) avisos.push('El cliente «' + d.cliente + '» no está en Comercial › Empresas: el PDF no se podrá guardar en su carpeta hasta que exista.');
    const fueraCat = (App.productos || []).length ? (d.equipos || []).filter((e) => e.equipo && !productoPorNombre(e.equipo)) : [];
    if (fueraCat.length) avisos.push('Equipos que no coinciden con el catálogo de productos (entran así al inventario): ' + fueraCat.map((e) => e.equipo).join(', ') + '.');
    const tec = act ? persona(act.tecnico_id) : App.yo;
    U.modal('Registrar acta de proveedor', '<div class="ic-form"><p style="margin-top:0">' + esc(file.name) + '</p>' +
      '<table class="ic-tabla"><tbody>' + [['Actividad', (d.actividad_id || '—') + (act ? ' · ' + Ope.nombreTipo(act.tipo) + ' · ' + textoFecha(act.fecha) : '')], ['Cliente', d.cliente + (d.sede ? ' · ' + d.sede : '') + (d.ciudad ? ' · ' + d.ciudad : '')],
        ['Tipo de trabajo', d.tipo_trabajo], ['Fecha', textoFecha(d.fecha)], ['Ejecutó', (d.proveedor || '—') + ' · ' + (d.firma_ic_nombre || '')], ['Responsable IC', tec ? tec.nombre : '—'],
        ['Recibió', d.firma_cli_nombre + (d.firma_cli_cargo ? ' (' + d.firma_cli_cargo + ')' : '') + ' · ' + d.aceptacion], ['Equipos', String((d.equipos || []).length)], ['Fotos', String((d.fotos || []).length)], ['Resumen', d.resumen]]
        .map((x) => '<tr><th style="width:130px">' + esc(x[0]) + '</th><td>' + esc(x[1]) + '</td></tr>').join('') + '</tbody></table>' +
      (avisos.length ? '<div class="ic-alerta chica" style="margin-top:10px">' + avisos.map(esc).join('<br>') + '</div>' : '') +
      '<p class="act-nota">Al registrar, el acta recibe su número oficial y queda firmada' + (act ? '; la visita ' + esc(act.Title) + ' queda Ejecutada y se cierra su tarea o proyecto' : '') + '. El PDF original del proveedor también se guarda en la carpeta del cliente.</p>' +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="rpNo">Cancelar</button><button type="button" class="ic-btn" id="rpOk">Registrar acta</button></div></div>', (cu) => {
      cu.querySelector('#rpNo').onclick = U.cerrarModal;
      cu.querySelector('#rpOk').onclick = () => U.conCarga(cu.querySelector('#rpOk'), () => registrar(d, act, emp, tec, file));
    });
  }
  async function registrar(d, act, emp, tec, file) {
    const F = { Title: '', estado: 'BORRADOR', fecha: d.fecha, tipo_trabajo: d.tipo_trabajo, empresa_id: emp ? emp.Title : (act && act.empresa_id) || '', cliente: emp ? emp.razon_social : d.cliente, nit: emp ? emp.nit || '' : '',
      sede: d.sede || '', ciudad: d.ciudad || '', direccion: d.direccion || '', contacto_id: '', contacto_nombre: d.contacto_nombre || '', contacto_cargo: d.contacto_cargo || '', contacto_email: d.contacto_email || '', contacto_celular: d.contacto_celular || '',
      oc: d.oc || (act && act.oc) || '', ticket_os: d.ticket_os || (act && act.ticket_os) || '', actividad_id: act ? act.Title : '', tar_id: (act && act.tar_id) || '', tecnico_id: tec ? tec.Title : '',
      motivo: d.motivo || '', resumen: d.resumen || '', actividades: d.actividades || [], equipos: (d.equipos || []).map((e) => { const p = productoPorNombre(e.equipo); return Object.assign({}, e, p ? { producto_id: p.Title, codigo: p.codigo || '' } : {}); }),
      resultado: d.resultado || '', recomendaciones: d.recomendaciones || '', pendientes: d.pendientes || [], obs_cliente: d.obs_cliente || '', aceptacion: d.aceptacion || '', fotos: [],
      firma_ic: d.firma_ic, firma_ic_nombre: d.firma_ic_nombre, firma_ic_cargo: d.firma_ic_cargo || ('Técnico de ' + (d.proveedor || 'proveedor')), firma_ic_fecha: d.firma_ic_fecha,
      firma_cli: d.firma_cli, firma_cli_nombre: d.firma_cli_nombre, firma_cli_cargo: d.firma_cli_cargo, firma_cli_documento: d.firma_cli_documento, firma_cli_fecha: d.firma_cli_fecha };
    const extra = { proveedor: d.proveedor || '', origen_acta: 'PROVEEDOR' };
    const conExtra = async (estado) => { try { await guardar(F, Object.assign({ estado }, estado === 'FIRMADA' ? { firmada_en: d.firma_cli_fecha || new Date().toISOString() } : {}, extra)); }
      catch (e) { if (/proveedor|origen_acta/i.test(e.message || '')) { await guardar(F, Object.assign({ estado }, estado === 'FIRMADA' ? { firmada_en: d.firma_cli_fecha || new Date().toISOString() } : {})); U.aviso('Falta actualizar ACT_Actas (Instalador IC Apps › Crear estructura): no se guardó el nombre del proveedor.', 'warn', 9000); } else throw e; } };
    try {
      await conExtra('BORRADOR');
      // Fotos → ACT_Fotos (carpeta del acta)
      for (const ft of d.fotos || []) {
        try {
          const blob = await (await fetch(ft.data)).blob();
          const it = await ACT.fotos.subir(F.Title, blob);
          F.fotos.push({ id: it.id, nombre: it.name, desc: ft.desc || '', w: ft.w, h: ft.h, kb: Math.round(blob.size / 1024), en: new Date().toISOString(), por: App.usuario.email });
        } catch (e) { U.aviso('Una foto no se pudo guardar: ' + U.mensajeError(e), 'warn', 7000); }
      }
      F.proveedor = extra.proveedor;
      await conExtra('FIRMADA'); F.estado = 'FIRMADA'; F.firmada_en = d.firma_cli_fecha;
    } catch (e) { U.aviso(U.mensajeError(e), 'err', 10000); return; }
    // Original del proveedor en la carpeta del cliente (junto al PDF oficial)
    let orig = '';
    try { const t = tipoDe(F.tipo_trabajo); const up = await ACT.pdf.subirArchivo(F, empresa(F.empresa_id), { carpeta: t ? t.carpeta : '', sub: CFG.docs.subcarpeta, nombre: F.Title + '_original_proveedor.pdf', tipo: 'application/pdf' }, file); orig = up.ruta; }
    catch (e) { console.warn(e); }
    const pasos = [['acta', 'Acta registrada'], ['pdf', 'PDF oficial en la carpeta del cliente'], ['inv', 'Inventario instalado del cliente'], ['agenda', 'Agenda: visita Ejecutada'], ['tarea', 'Gestión de Clientes: tarea Finalizada'], ['seg', 'Nota «' + CFG.notaFirma + '» en el seguimiento']];
    U.modal('Registrando el acta del proveedor', '<ul class="act-pasos">' + pasos.map((p) => '<li data-p="' + p[0] + '"><span class="act-p-ic">…</span>' + esc(p[1]) + '<small></small></li>').join('') + '</ul>' +
      '<p class="act-nota">' + (orig ? 'Original del proveedor: ' + esc(orig) : 'No se pudo guardar el PDF original del proveedor en la carpeta del cliente.') + '</p><div class="ic-acciones"><button class="ic-btn" id="pOk" disabled>Ver el acta</button></div>', (cu) => {
      cu.querySelector('#pOk').onclick = () => { U.cerrarModal(); location.hash = 'acta/' + F.Title; vistaActa(document.getElementById('contenido')); };
    });
    const paso = (k, est, msg) => { const li = document.querySelector('#ic-modal [data-p="' + k + '"]'); if (!li) return; li.className = est; li.querySelector('.act-p-ic').textContent = est === 'ok' ? '✓' : est === 'na' ? '—' : est === 'err' ? '!' : '…'; li.querySelector('small').textContent = msg || ''; };
    paso('acta', 'ok', F.Title + ' · ejecutó ' + (extra.proveedor || 'proveedor'));
    await sincronizar(F, paso);
    const b = document.querySelector('#pOk'); if (b) b.disabled = false;
  }
  // Tipo de trabajo según el tipo de la agenda (por nombre)
  // (Mantenimiento queda por elegir: preventivo o correctivo)
  const DE_AGENDA = { INS: 'Instalación', SPR: 'Soporte en sitio', CAP: 'Capacitación' };
  function tipoDesdeAgenda(cod) {
    const n = U.norm(Ope.nombreTipo(cod)), t = App.tipos.find((x) => U.norm(x.nombre) === n && x.estado !== 'INACTIVO');
    return t ? t.nombre : (DE_AGENDA[cod] && tipoDe(DE_AGENDA[cod]) ? DE_AGENDA[cod] : '');
  }
  function abrirNueva(c, a) {
    const yo = App.yo;
    const F = { Title: '', estado: 'BORRADOR', fecha: hoy(), tipo_trabajo: '', empresa_id: '', cliente: '', nit: '', sede: '', ciudad: '', direccion: '', contacto_id: '', contacto_nombre: '', contacto_cargo: '', contacto_email: '', contacto_celular: '',
      oc: '', ticket_os: '', actividad_id: '', tar_id: '', tecnico_id: yo ? yo.Title : '', motivo: '', resumen: '', actividades: [], equipos: [], resultado: '', recomendaciones: '', pendientes: [], obs_cliente: '', aceptacion: '', fotos: [],
      firma_ic: '', firma_ic_nombre: yo ? yo.nombre : App.usuario.nombre, firma_ic_cargo: '', firma_cli: '', firma_cli_nombre: '', firma_cli_cargo: '', firma_cli_documento: '' };
    if (a) {
      const emp = empresa(a.empresa_id) || empresaPorNombre(a.cliente);
      Object.assign(F, { fecha: a.fecha > hoy() ? hoy() : a.fecha, actividad_id: a.Title, tar_id: a.tar_id || '', ticket_os: a.ticket_os || '', oc: a.oc || '', tecnico_id: a.tecnico_id || F.tecnico_id, sede: a.sede || a.sitio || '',
        ciudad: a.ciudad || '', direccion: a.direccion || '', tipo_trabajo: tipoDesdeAgenda(a.tipo), empresa_id: emp ? emp.Title : (a.empresa_id || ''), cliente: emp ? emp.razon_social : (a.cliente || ''), nit: emp ? emp.nit || '' : '',
        motivo: a.observaciones || '' });
      const t = persona(F.tecnico_id); if (t) F.firma_ic_nombre = t.nombre;
    }
    App.F = F; App.Fnueva = true;
    location.hash = 'acta/nueva';
  }

  // =====================================================================
  // ACTA: formulario (borrador) o consulta (firmada / anulada)
  // =====================================================================
  let firmaIC = null, firmaCli = null;
  async function vistaActa(c) {
    const id = decodeURIComponent((location.hash.split('/')[1] || ''));
    let F;
    if (id === 'nueva') { if (!App.F || !App.Fnueva) { location.hash = 'nueva'; return; } F = App.F; }
    else {
      const a = App.actas.find((x) => x.Title === id);
      if (!a || !visible(a)) { c.innerHTML = '<a class="ic-volver" href="#">← Actas</a><div class="ic-vacio">No se encontró el acta ' + esc(id) + ' o no tiene acceso a ella.</div>'; return; }
      F = Object.assign({}, a, { actividades: json(a.actividades), equipos: json(a.equipos), pendientes: json(a.pendientes), fotos: json(a.fotos) });
      App.F = F; App.Fnueva = false;
    }
    if (F.Title && !editable(F)) return consulta(c, F);
    formulario(c, F);
  }

  function seccion(n, t, html, extra) { return '<section class="act-sec"><h2><span>' + n + '</span>' + esc(t) + (extra || '') + '</h2>' + html + '</section>'; }
  function formulario(c, F) {
    const tipo = tipoDe(F.tipo_trabajo);
    const opTipos = App.tipos.filter((t) => t.estado !== 'INACTIVO' || t.nombre === F.tipo_trabajo).map((t) => [t.nombre, t.nombre]);
    if (F.tipo_trabajo && !opTipos.some((o) => o[0] === F.tipo_trabajo)) opTipos.push([F.tipo_trabajo, F.tipo_trabajo]);
    const acts = CFG.actividades.map((x) => { const v = F.actividades.find((y) => !y.libre && y.actividad === x); return { actividad: x, marcada: !!(v && v.marcada) }; });
    const libres = F.actividades.filter((y) => y.libre);
    c.innerHTML = '<a class="ic-volver" href="#">← Actas</a>' +
      '<div class="act-cab"><div><h1 class="ic-titulo">' + (F.Title ? esc(F.Title) : 'Nueva acta') + ' ' + chip('BORRADOR') + '</h1><p class="ic-subtitulo">Acta de entrega y recibido a satisfacción' + (tipo && tipo.formato ? ' · ' + esc(tipo.formato) : '') + '. Llénela en sitio y fírmenla el técnico y el cliente.</p></div></div>' +
      '<form id="fA" class="ic-form act-form" novalidate>' +
      seccion(1, 'Identificación del servicio', '<div class="ic-campos">' +
        U.campo({ name: 'tipo_trabajo', label: 'Tipo de trabajo realizado', t: 'select', op: opTipos, valor: F.tipo_trabajo, req: true, c: 'c6' }) +
        U.campo({ name: 'fecha', label: 'Fecha del servicio', t: 'date', valor: F.fecha, req: true, c: 'c6' }) +
        U.campo({ name: 'oc', label: 'Orden de compra (OC) del cliente', valor: F.oc, c: 'c6', ph: 'Número de la OC, si aplica' }) +
        U.campo({ name: 'ticket_os', label: 'Ticket / Orden de servicio', valor: F.ticket_os, c: 'c6' }) +
        U.campo({ name: 'tecnico_id', label: 'Técnico responsable', t: 'select', op: U.opcionesPersonal(App.personal, F.tecnico_id), valor: F.tecnico_id, req: true, c: 'c6' }) +
        '<div class="ic-campo c6"><label>Agenda (Programación)</label><div class="act-ref">' + (F.actividad_id ? '<b>' + esc(F.actividad_id) + '</b> · al firmar queda <b>Ejecutada</b>' : 'Sin agenda') + '</div></div>' +
        '</div>') +
      seccion(2, 'Cliente y contacto', '<div class="ic-campos">' +
        '<div class="ic-campo c12"><label for="f_cliente">Cliente <span class="req">*</span></label><input id="f_cliente" name="cliente" list="dlEmp" value="' + esc(F.cliente) + '" autocomplete="off" placeholder="Escriba parte del nombre"><datalist id="dlEmp">' + App.empresas.map((e) => '<option value="' + esc(e.razon_social) + '">').join('') + '</datalist><span class="ayuda" id="ayCli"></span></div>' +
        '<div class="ic-campo c6"><label for="f_sede">Sede</label><input id="f_sede" name="sede" list="dlSede" value="' + esc(F.sede) + '" autocomplete="off"><datalist id="dlSede"></datalist></div>' +
        U.campo({ name: 'ciudad', label: 'Ciudad', valor: F.ciudad, c: 'c6' }) + U.campo({ name: 'direccion', label: 'Dirección', valor: F.direccion, c: 'c12' }) +
        '<div class="ic-campo c12"><label for="f_contacto_id">Contacto del cliente <span class="req">*</span></label><select id="f_contacto_id" name="contacto_id"><option value="">Otra persona (escriba sus datos)</option></select></div>' +
        U.campo({ name: 'contacto_nombre', label: 'Nombre del contacto', valor: F.contacto_nombre, c: 'c6' }) + U.campo({ name: 'contacto_cargo', label: 'Cargo', valor: F.contacto_cargo, c: 'c6' }) +
        U.campo({ name: 'contacto_email', label: 'Correo', t: 'email', valor: F.contacto_email, c: 'c6' }) + U.campo({ name: 'contacto_celular', label: 'Celular', t: 'tel', valor: F.contacto_celular, c: 'c6' }) +
        '<div class="ic-campo c12"><label for="f_tar_id">Caso en Gestión de Clientes</label><select id="f_tar_id" name="tar_id"></select><span class="ayuda">Al firmar, la tarea queda <b>Finalizada</b> con la fecha de la firma y la nota «Acta firmada».</span></div>' +
        '</div>') +
      seccion(3, 'Información del servicio', '<div class="ic-campos">' +
        U.campo({ name: 'motivo', label: 'Motivo / objeto del servicio', t: 'textarea', filas: 2, valor: F.motivo, c: 'c12' }) +
        U.campo({ name: 'resumen', label: 'Resumen del trabajo realizado', t: 'textarea', filas: 3, valor: F.resumen, req: true, c: 'c12' }) + '</div>') +
      seccion(4, 'Equipos entregados', '<div id="eqs"></div><datalist id="dlProd">' + (App.productos || []).map((p) => '<option value="' + esc(p.nombre) + '">' + esc(p.codigo) + '</option>').join('') + '</datalist>' +
        '<button type="button" class="ic-btn sec chico" id="eqMas">+ Agregar equipo</button><p class="act-nota">Un renglón por equipo: el serial es único. Elija el equipo de la lista de productos (escriba parte del nombre). ' +
        'En las actas de instalación, los equipos pasan al inventario instalado del cliente al firmar.</p>') +
      seccion(5, 'Actividades realizadas', '<div class="act-checks">' + acts.map((x, i) => '<label class="ic-check"><input type="checkbox" data-chk="' + i + '"' + (x.marcada ? ' checked' : '') + '> <span>' + esc(x.actividad) + '</span></label>').join('') + '</div>' +
        '<div id="lbs"></div><button type="button" class="ic-btn sec chico" id="lbMas">+ Otra actividad</button>') +
      seccion(6, 'Resultado de la entrega', '<div class="ic-campos">' +
        U.campo({ name: 'resultado', label: 'Estado general', t: 'select', op: CFG.resultados.map((x) => [x, x]), valor: F.resultado, c: 'c6' }) +
        U.campo({ name: 'recomendaciones', label: 'Recomendaciones', t: 'textarea', filas: 2, valor: F.recomendaciones, c: 'c12' }) + '</div>') +
      seccion(7, 'Observaciones y pendientes', '<div id="pds"></div><button type="button" class="ic-btn sec chico" id="pdMas">+ Agregar pendiente</button><p class="act-nota">Permite un «aceptado con pendientes» sin ocultar problemas.</p>' +
        '<div class="ic-campos">' + U.campo({ name: 'obs_cliente', label: 'Observaciones del cliente', t: 'textarea', filas: 2, valor: F.obs_cliente, c: 'c12' }) + '</div>') +
      seccion(8, 'Registro fotográfico', '<div id="fotos"></div>') +
      seccion(9, 'Aceptación y firmas', '<div class="ic-campos">' + U.campo({ name: 'aceptacion', label: 'Resultado de la aceptación', t: 'select', op: CFG.aceptaciones.map((x) => [x, x]), valor: F.aceptacion, req: true, c: 'c12' }) + '</div>' +
        '<div class="act-declara">' + CFG.declaracion.map((p) => '<p>' + esc(p) + '</p>').join('') + '</div>' +
        '<div class="act-firmas"><div class="act-firma-caja"><h3>Por Ideas Control</h3><div class="ic-campos">' + U.campo({ name: 'firma_ic_nombre', label: 'Nombre', valor: F.firma_ic_nombre, req: true, c: 'c12' }) + U.campo({ name: 'firma_ic_cargo', label: 'Cargo', valor: F.firma_ic_cargo, c: 'c12', ph: 'Ej.: Técnico de soporte' }) + '</div><div id="fIC"></div></div>' +
        '<div class="act-firma-caja"><h3>Por el cliente (recibe a satisfacción)</h3><div class="ic-campos">' + U.campo({ name: 'firma_cli_nombre', label: 'Nombre', valor: F.firma_cli_nombre, req: true, c: 'c12' }) + U.campo({ name: 'firma_cli_cargo', label: 'Cargo', valor: F.firma_cli_cargo, c: 'c6' }) +
        U.campo({ name: 'firma_cli_documento', label: 'Documento (opcional)', valor: F.firma_cli_documento, c: 'c6' }) + '</div><div id="fCli"></div></div></div>') +
      '<div class="act-acciones"><button type="button" class="ic-btn sec" id="bPrev">Vista previa PDF</button><button type="button" class="ic-btn sec" id="bGuardar">Guardar borrador</button><button type="submit" class="ic-btn" id="bFirmar">Firmar y cerrar</button></div>' +
      '</form>';
    const f = c.querySelector('#fA');
    U.autocompletar(f.querySelector('#f_cliente'));
    firmaIC = ACT.firma(c.querySelector('#fIC'), { valor: F.firma_ic, alCambiar: () => respaldar(F) });
    firmaCli = ACT.firma(c.querySelector('#fCli'), { valor: F.firma_cli, alCambiar: () => respaldar(F) });
    // Fotos: se suben al elegirlas; si el acta es nueva, primero se guarda el borrador (necesita su número)
    ACT.fotos.panel(c.querySelector('#fotos'), F, { guardarAntes: () => guardar(App.leerActa()), alCambiar: () => respaldar(F) });

    // ----- Filas dinámicas -----
    const filas = (caja, lista, cols, nueva) => {
      const pintarF = () => {
        caja.innerHTML = lista.length ? '<div class="act-filas">' + lista.map((r, i) => '<div class="act-fila">' + cols.map((k) => {
          const v = r[k[0]] == null ? '' : r[k[0]];
          const inp = k[2] === 'select' ? '<select data-i="' + i + '" data-k="' + k[0] + '"><option value=""></option>' + k[3].map((o) => '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>'
            : '<input data-i="' + i + '" data-k="' + k[0] + '" type="' + (k[2] || 'text') + '" value="' + esc(v) + '"' + (k[2] === 'number' ? ' inputmode="numeric" min="1"' : '') + (k[2] === 'text' && k[3] ? ' list="' + k[3] + '" autocomplete="off"' : '') + '>';
          return '<label class="' + (k[4] || '') + '"><span>' + esc(k[1]) + '</span>' + inp + '</label>';
        }).join('') + '<button type="button" class="act-quitar" data-q="' + i + '" title="Quitar">✕</button></div>').join('') + '</div>' : '';
        caja.querySelectorAll('[data-k]').forEach((x) => { x.oninput = x.onchange = () => { const r = lista[Number(x.dataset.i)]; r[x.dataset.k] = x.value;
          if (x.dataset.k === 'equipo' && 'producto_id' in r) { const p = productoPorNombre(x.value); r.producto_id = p ? p.id : ''; r.codigo = p ? p.codigo : ''; r.cantidad = '1'; x.classList.toggle('act-noprod', !!x.value && !p && (App.productos || []).length > 0); }
          respaldar(F); }; });
        caja.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => { lista.splice(Number(b.dataset.q), 1); pintarF(); respaldar(F); }; });
      };
      pintarF();
      return () => { lista.push(nueva()); pintarF(); const ins = caja.querySelectorAll('.act-fila'); const u = ins[ins.length - 1]; if (u) { const x = u.querySelector('input,select'); if (x) x.focus(); } };
    };
    const eq = F.equipos, lb = libres, pd = F.pendientes;
    c.querySelector('#eqMas').onclick = filas(c.querySelector('#eqs'), eq, [['equipo', 'Equipo (producto)', 'text', 'dlProd', 'w2'], ['modelo', 'Fabricante / modelo'], ['serial', 'Serial / ID'], ['ubicacion', 'Ubicación'], ['estado', 'Estado final', 'select', CFG.estadosEquipo]],
      () => ({ equipo: '', producto_id: '', codigo: '', modelo: '', serial: '', cantidad: '1', ubicacion: '', estado: 'Operativo' }));
    c.querySelector('#lbMas').onclick = filas(c.querySelector('#lbs'), lb, [['actividad', 'Actividad', 'text', null, 'w2'], ['resultado', 'Resultado', 'select', ['Positivo', 'Con observaciones', 'Negativo']], ['observacion', 'Observación', 'text', null, 'w2']],
      () => ({ libre: true, actividad: '', resultado: 'Positivo', observacion: '' }));
    c.querySelector('#pdMas').onclick = filas(c.querySelector('#pds'), pd, [['texto', 'Observación / pendiente', 'text', null, 'w3'], ['responsable', 'Responsable'], ['fecha', 'Fecha compromiso', 'date']],
      () => ({ texto: '', responsable: '', fecha: '' }));

    // ----- Cliente → sedes, contactos y tareas -----
    const selCon = f.querySelector('#f_contacto_id'), selTar = f.querySelector('#f_tar_id'), dlSede = f.querySelector('#dlSede'), ayCli = f.querySelector('#ayCli');
    let contactos = [];
    async function alCliente(inicial) {
      const e = empresaPorNombre(f.cliente.value) || (inicial ? empresa(F.empresa_id) : null);
      F.empresa_id = e ? e.Title : ''; F.cliente = e ? e.razon_social : f.cliente.value.trim().toUpperCase(); F.nit = e ? e.nit || '' : '';
      ayCli.textContent = e ? 'NIT ' + (e.nit || '—') + (e.estado_comercial === 'CLIENTE' ? ' · Cliente' : ' · Prospecto') : (f.cliente.value ? 'No está en Clientes: el acta se guarda con el nombre escrito.' : '');
      const [con, suc, tars] = await Promise.all([deEmpresa('MAE_Contactos', F.empresa_id), deEmpresa('MAE_Sucursales', F.empresa_id), tareasCliente(F.empresa_id)]);
      contactos = con;
      selCon.innerHTML = '<option value="">Otra persona (escriba sus datos)</option>' + con.map((k) => '<option value="' + esc(k.Title) + '"' + (k.Title === F.contacto_id ? ' selected' : '') + '>' + esc([k.nombres, k.apellidos].filter(Boolean).join(' ') + (k.cargo ? ' · ' + k.cargo : '')) + '</option>').join('');
      dlSede.innerHTML = suc.map((s) => '<option value="' + esc(s.nombre || s.codigo_sucursal) + '">').join('');
      // Contacto: al cambiar de cliente se limpia el anterior; se propone el contacto principal (si no hay, queda en blanco para diligenciar)
      if (!inicial && F.contacto_id && !con.some((k) => k.Title === F.contacto_id)) {
        F.contacto_id = ''; ['contacto_nombre', 'contacto_cargo', 'contacto_email', 'contacto_celular'].forEach((k) => { f[k].value = ''; });
      }
      const pri = con.find((k) => k.principal === true || k.principal === 'true' || k.principal === 1);
      if (pri && !selCon.value && !f.contacto_nombre.value) { selCon.value = pri.Title; selCon.onchange(); }
      const abiertas = tars.filter((t) => ['Finalizada', 'Cancelada'].indexOf(t.estado) < 0 || t.Title === F.tar_id).sort((a, b) => String(b.Title).localeCompare(String(a.Title)));
      selTar.innerHTML = '<option value="">Crear una tarea nueva al firmar (queda Finalizada)</option>' + abiertas.map((t) => '<option value="' + esc(t.Title) + '"' + (t.Title === F.tar_id ? ' selected' : '') + '>' + esc(t.Title + ' · ' + String(t.item || '').slice(0, 70) + ' · ' + (t.estado || '')) + '</option>').join('') +
        (F.tar_id && !abiertas.some((t) => t.Title === F.tar_id) ? '<option value="' + esc(F.tar_id) + '" selected>' + esc(F.tar_id) + '</option>' : '');
      if (!F.empresa_id) selTar.disabled = !f.cliente.value; else selTar.disabled = false;
    }
    f.cliente.addEventListener('change', () => alCliente(false));
    selCon.onchange = () => { const k = contactos.find((x) => x.Title === selCon.value); F.contacto_id = selCon.value;
      if (k) { f.contacto_nombre.value = [k.nombres, k.apellidos].filter(Boolean).join(' '); f.contacto_cargo.value = k.cargo || ''; f.contacto_email.value = k.email || ''; f.contacto_celular.value = k.celular || k.telefono || '';
        if (!f.firma_cli_nombre.value) { f.firma_cli_nombre.value = f.contacto_nombre.value; f.firma_cli_cargo.value = f.contacto_cargo.value; } } };
    f.tecnico_id.onchange = () => { const t = persona(f.tecnico_id.value); if (t && (!f.firma_ic_nombre.value || App.personal.some((p) => p.nombre === f.firma_ic_nombre.value))) f.firma_ic_nombre.value = t.nombre; };
    f.contacto_nombre.addEventListener('change', () => { if (!f.firma_cli_nombre.value) f.firma_cli_nombre.value = f.contacto_nombre.value; });
    f.addEventListener('input', () => respaldar(F));
    alCliente(true);

    // ----- Leer el formulario -----
    const leer = () => {
      const v = U.leerForm(f);
      ['tipo_trabajo', 'fecha', 'oc', 'ticket_os', 'tecnico_id', 'sede', 'ciudad', 'direccion', 'contacto_nombre', 'contacto_cargo', 'contacto_email', 'contacto_celular', 'motivo', 'resumen', 'resultado', 'recomendaciones', 'obs_cliente', 'aceptacion',
        'firma_ic_nombre', 'firma_ic_cargo', 'firma_cli_nombre', 'firma_cli_cargo', 'firma_cli_documento'].forEach((k) => { F[k] = String(v[k] == null ? '' : v[k]).trim(); });
      F.contacto_id = selCon.value; F.tar_id = selTar.value;
      if (!F.empresa_id) F.cliente = String(f.cliente.value || '').trim().toUpperCase();
      F.actividades = CFG.actividades.map((x, i) => ({ actividad: x, marcada: f.querySelector('[data-chk="' + i + '"]').checked })).filter((x) => x.marcada).concat(lb.filter((x) => x.actividad));
      F.equipos = eq.filter((x) => x.equipo || x.serial || x.modelo); F.pendientes = pd.filter((x) => x.texto);
      if (firmaIC.cambiada()) F.firma_ic = firmaIC.png(); else if (firmaIC.vacia()) F.firma_ic = '';
      if (firmaCli.cambiada()) F.firma_cli = firmaCli.png(); else if (firmaCli.vacia()) F.firma_cli = '';
      return F;
    };
    App.leerActa = leer;
    c.querySelector('#bPrev').onclick = (e) => U.conCarga(e.currentTarget, async () => { const r = registro(leer()); r.Title = r.Title || 'ACT-BORRADOR'; const doc = await ACT.pdf.generar(r); window.open(doc.output('bloburl'), '_blank'); }).catch((er) => U.aviso(U.mensajeError(er), 'err', 8000));
    c.querySelector('#bGuardar').onclick = (e) => U.conCarga(e.currentTarget, async () => { await guardar(leer()); U.aviso('Borrador ' + F.Title + ' guardado', 'ok'); }).catch((er) => U.aviso(U.mensajeError(er), 'err', 9000));
    f.onsubmit = (e) => { e.preventDefault(); firmar(c, leer()); };
    ofrecerRespaldo(F, c);
  }

  // ----- Respaldo local (si se cierra la pestaña o se cae la conexión antes de guardar) -----
  const claveResp = (F) => 'ic_act_' + (F.Title || 'nueva_' + (F.actividad_id || 'suelta'));
  let tResp = null;
  function respaldar(F) {
    clearTimeout(tResp);
    tResp = setTimeout(() => { try { const x = App.leerActa ? App.leerActa() : F; localStorage.setItem(claveResp(F), JSON.stringify({ en: Date.now(), F: x })); } catch (e) { /* sin almacenamiento */ } }, 800);
  }
  function borrarRespaldo(F) { try { localStorage.removeItem(claveResp(F)); localStorage.removeItem('ic_act_nueva_' + (F.actividad_id || 'suelta')); } catch (e) { /* nada */ } }
  function ofrecerRespaldo(F, c) {
    let r = null; try { r = JSON.parse(localStorage.getItem(claveResp(F)) || 'null'); } catch (e) { r = null; }
    if (!r || !r.F) return;
    const guardado = F.Modified ? new Date(F.Modified).getTime() : 0;
    if (r.en <= guardado + 2000) return;
    const b = document.createElement('div'); b.className = 'ic-alerta act-resp';
    b.innerHTML = 'Hay cambios de este equipo sin guardar (' + esc(new Date(r.en).toLocaleString('es-CO')) + '). <button type="button" class="ic-btn chico">Recuperarlos</button> <button type="button" class="ic-btn sec chico">Descartar</button>';
    c.querySelector('.act-cab').after(b);
    const [si, no] = b.querySelectorAll('button');
    si.onclick = () => { Object.assign(F, r.F, { Title: F.Title, estado: F.estado }); formulario(c, F); };
    no.onclick = () => { try { localStorage.removeItem(claveResp(F)); } catch (e) { /* nada */ } b.remove(); };
  }

  // ----- Guardar -----
  function registro(F) {
    const t = tipoDe(F.tipo_trabajo), tec = persona(F.tecnico_id);
    return { Title: F.Title, estado: F.estado, fecha: F.fecha, tipo_trabajo: F.tipo_trabajo, formato: t ? t.formato : '', empresa_id: F.empresa_id, cliente: F.cliente, nit: F.nit, sede: F.sede, ciudad: F.ciudad, direccion: F.direccion,
      contacto_id: F.contacto_id, contacto_nombre: F.contacto_nombre, contacto_cargo: F.contacto_cargo, contacto_email: F.contacto_email, contacto_celular: F.contacto_celular, oc: F.oc, ticket_os: F.ticket_os,
      actividad_id: F.actividad_id, tar_id: F.tar_id, tecnico_id: F.tecnico_id, tecnico_nombre: tec ? tec.nombre : '', tecnico_email: tec ? String(tec.email || '').toLowerCase() : '',
      motivo: F.motivo, resumen: F.resumen, actividades: JSON.stringify(F.actividades || []), equipos: JSON.stringify(F.equipos || []), resultado: F.resultado, recomendaciones: F.recomendaciones,
      pendientes: JSON.stringify(F.pendientes || []), obs_cliente: F.obs_cliente, aceptacion: F.aceptacion, fotos: JSON.stringify(F.fotos || []),
      firma_ic: F.firma_ic, firma_ic_nombre: F.firma_ic_nombre, firma_ic_cargo: F.firma_ic_cargo, firma_ic_fecha: F.firma_ic_fecha || null,
      firma_cli: F.firma_cli, firma_cli_nombre: F.firma_cli_nombre, firma_cli_cargo: F.firma_cli_cargo, firma_cli_documento: F.firma_cli_documento, firma_cli_fecha: F.firma_cli_fecha || null };
  }
  async function guardar(F, extra) {
    const r = Object.assign(registro(F), extra || {});
    try {
      if (!F._id) {
        const n = await G.siguiente('ACT');
        F.Title = r.Title = 'ACT-' + pad(n, 6);
        Object.assign(r, { creado_por: App.usuario.nombre, creado_por_email: App.usuario.email });
        const it = await G.crear('ACT_Actas', r);
        F._id = it._id; Object.assign(F, { creado_por: r.creado_por, creado_por_email: r.creado_por_email });
        borrarRespaldo(Object.assign({}, F, { Title: '' }));
      } else { delete r.Title; await G.actualizar('ACT_Actas', F._id, r); }
    } catch (e) { if (/ACT_Actas/.test(e.message || '') || e.status === 404) throw new Error('Falta la lista ACT_Actas en SharePoint: un administrador debe abrir el Instalador IC Apps y dar clic en «Crear estructura».'); throw e; }
    Object.assign(F, extra || {});
    const i = App.actas.findIndex((x) => x.Title === F.Title), plano = Object.assign({}, F, registro(F), extra || {}, { _id: F._id, Modified: new Date().toISOString() });
    if (i >= 0) App.actas[i] = Object.assign(App.actas[i], plano); else App.actas.unshift(plano);
    App.Fnueva = false;
    if (location.hash !== '#acta/' + F.Title) history.replaceState(null, '', '#acta/' + F.Title);
    try { localStorage.removeItem(claveResp(F)); } catch (e) { /* nada */ }
    return F;
  }

  // =====================================================================
  // FIRMAR Y CERRAR
  // =====================================================================
  async function firmar(c, F) {
    const f = c.querySelector('#fA'), err = {};
    if (!F.tipo_trabajo) err.tipo_trabajo = 'Obligatorio';
    if (!F.fecha) err.fecha = 'Obligatorio'; else if (F.fecha > hoy()) err.fecha = 'No puede ser una fecha futura';
    if (!F.tecnico_id) err.tecnico_id = 'Obligatorio';
    if (!F.cliente) err.cliente = 'Obligatorio';
    if (!F.contacto_nombre) err.contacto_nombre = 'Obligatorio';
    if (F.contacto_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(F.contacto_email)) err.contacto_email = 'Correo no válido';
    if (!F.resumen) err.resumen = 'Describa el trabajo realizado';
    if (!F.aceptacion) err.aceptacion = 'Obligatorio';
    if (!F.firma_ic_nombre) err.firma_ic_nombre = 'Obligatorio';
    if (!F.firma_cli_nombre) err.firma_cli_nombre = 'Obligatorio';
    const faltan = [];
    if (!F.firma_ic) faltan.push('la firma de Ideas Control'); if (!F.firma_cli) faltan.push('la firma del cliente');
    if (!U.marcarErrores(f, err)) { U.aviso('Revise los campos marcados.', 'warn'); return; }
    if (faltan.length) { U.aviso('Falta ' + faltan.join(' y ') + '.', 'warn', 6000); c.querySelector('.act-firmas').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    // Equipos: nombre del catálogo de productos y serial sin repetir (cada renglón es un equipo)
    if ((App.productos || []).length) {
      const fuera = F.equipos.filter((e) => e.equipo && !productoPorNombre(e.equipo));
      if (fuera.length) { U.aviso('Elige de la lista de productos: ' + fuera.map((e) => '«' + e.equipo + '»').join(', ') + ' no coincide con ningún producto. Si el producto no existe, pide que lo creen en Productos.', 'warn', 10000); c.querySelector('#eqs').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    }
    const seriales = F.equipos.map((e) => String(e.serial || '').trim().toUpperCase()).filter(Boolean), rep = seriales.filter((x, i) => seriales.indexOf(x) !== i);
    if (rep.length) { U.aviso('El serial ' + rep[0] + ' está repetido: cada equipo tiene un serial único.', 'warn', 8000); return; }
    if (F.aceptacion !== 'Aceptado' && !F.pendientes.length && !F.obs_cliente) { U.aviso('Si no es «Aceptado», registre las observaciones del cliente o los pendientes.', 'warn', 7000); return; }
    const ok = await U.confirmar('Firmar y cerrar el acta', 'Al confirmar, el acta queda firmada y ya no se puede modificar.\n\n' +
      '• Se guarda el PDF en la carpeta del cliente (01_CLIENTES).\n' + (instalacion(F.tipo_trabajo) && F.equipos.length ? '• Los ' + F.equipos.length + ' equipo(s) pasan al inventario instalado del cliente.\n' : '') + (F.actividad_id ? '• La visita ' + F.actividad_id + ' de la agenda queda Ejecutada.\n' : '') +
      '• ' + (F.tar_id ? 'La tarea ' + F.tar_id : 'Se crea una tarea') + ' en Gestión de Clientes, Finalizada con la nota «' + CFG.notaFirma + '».', 'Firmar y cerrar');
    if (!ok) return;
    const ahora = new Date().toISOString();
    const pasos = [['acta', 'Acta firmada y guardada'], ['pdf', 'PDF en la carpeta del cliente'], ['inv', 'Inventario instalado del cliente'], ['agenda', 'Agenda: visita Ejecutada'], ['tarea', 'Gestión de Clientes: tarea Finalizada'], ['seg', 'Nota «' + CFG.notaFirma + '» en el seguimiento']];
    U.modal('Cerrando el acta', '<ul class="act-pasos">' + pasos.map((p) => '<li data-p="' + p[0] + '"><span class="act-p-ic">…</span>' + esc(p[1]) + '<small></small></li>').join('') + '</ul><div class="ic-acciones"><button class="ic-btn" id="pOk" disabled>Ver el acta</button></div>', (cu) => {
      cu.querySelector('#pOk').onclick = () => { U.cerrarModal(); location.hash = 'acta/' + F.Title; vistaActa(document.getElementById('contenido')); };
    });
    const paso = (k, est, msg) => { const li = document.querySelector('#ic-modal [data-p="' + k + '"]'); if (!li) return; li.className = est; li.querySelector('.act-p-ic').textContent = est === 'ok' ? '✓' : est === 'na' ? '—' : est === 'err' ? '!' : '…'; li.querySelector('small').textContent = msg || ''; };
    try {
      await guardar(F, { estado: 'FIRMADA', firmada_en: ahora, firma_ic_fecha: F.firma_ic_fecha || ahora, firma_cli_fecha: F.firma_cli_fecha || ahora });
      F.estado = 'FIRMADA'; paso('acta', 'ok', F.Title);
    } catch (e) { paso('acta', 'err', U.mensajeError(e)); document.querySelector('#pOk').disabled = false; document.querySelector('#pOk').textContent = 'Cerrar'; document.querySelector('#pOk').onclick = U.cerrarModal; return; }
    await sincronizar(F, paso);
    borrarRespaldo(F);
    const b = document.querySelector('#pOk');
    if (b) {
      b.disabled = false; b.textContent = 'Ahora no, ver el acta';
      b.insertAdjacentHTML('afterend', '<button class="ic-btn" id="pMail">✉ Enviar por correo…</button>');
      b.parentNode.insertAdjacentHTML('beforebegin', '<div class="act-correo-preg"><b>¿Enviamos el acta por correo?</b> Al cliente, a contabilidad y al técnico, con el PDF adjunto.</div>');
      document.querySelector('#pMail').onclick = () => ACT.correo.dialogo(F, { textoNo: 'Ahora no', alTerminar: () => { location.hash = 'acta/' + F.Title; vistaActa(document.getElementById('contenido')); } });
    }
  }

  // Pasos después de firmar (también «Reintentar» desde la consulta). Guarda el resultado en «sincronizacion».
  async function sincronizar(F, paso) {
    paso = paso || (() => {});
    const S = json('[' + (F.sincronizacion || '') + ']')[0] || {};
    const reg = App.actas.find((x) => x.Title === F.Title) || F;
    const fechaFirma = dia(new Date(F.firmada_en || Date.now()).toISOString());
    const ddmmaa = (() => { const d = new Date(); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2); })();
    // 1) PDF
    if (!S.pdf || !S.pdf.ok) {
      try {
        const r = Object.assign({}, reg, registro(F), { estado: 'FIRMADA', firmada_en: F.firmada_en, firma_ic_fecha: F.firma_ic_fecha, firma_cli_fecha: F.firma_cli_fecha, Title: F.Title });
        const doc = await ACT.pdf.generar(r), t = tipoDe(F.tipo_trabajo);
        const up = await ACT.pdf.subir(r, empresa(F.empresa_id), t ? t.carpeta : '', doc.output('blob'));
        F.pdf_url = up.webUrl; F.pdf_ruta = up.ruta; S.pdf = { ok: true };
        await G.actualizar('ACT_Actas', F._id, { pdf_url: up.webUrl, pdf_ruta: up.ruta });
        paso('pdf', 'ok', up.ruta);
      } catch (e) { S.pdf = { ok: false, msg: U.mensajeError(e) }; paso('pdf', 'err', S.pdf.msg); }
    } else paso('pdf', 'ok', F.pdf_ruta || '');
    // 1b) Inventario instalado del cliente (solo actas de instalación con equipos): lista ACT_Inventario + Excel único en la carpeta del cliente
    if (instalacion(F.tipo_trabajo) && (F.equipos || []).some((e) => e.equipo || e.serial)) {
      if (!S.inv || !S.inv.ok) {
        try {
          const r = Object.assign({}, registro(F), { Title: F.Title, fecha: F.fecha });
          const res = await IC.inventario.agregar(r, F.equipos, { por: App.usuario.email });
          const filas = await IC.inventario.cargar(F.empresa_id, F.cliente);
          const emp = empresa(F.empresa_id) || { razon_social: F.cliente, nit: F.nit };
          const up = await ACT.pdf.subirArchivo(r, empresa(F.empresa_id), { carpeta: '03_Instalaciones', sub: '', nombre: IC.inventario.nombreArchivo(emp), tipo: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }, await IC.inventario.excel(emp, filas));
          S.inv = { ok: true, url: up.webUrl };
          paso('inv', 'ok', (res.creados ? res.creados + ' equipo(s) agregado(s) · ' : '') + filas.filter((x) => x.estado !== 'RETIRADO').length + ' en el inventario · ' + up.ruta);
        } catch (e) { S.inv = { ok: false, msg: /ACT_Inventario|No existe la lista/i.test(e.message || '') ? 'Falta la lista ACT_Inventario: corra «Crear estructura» en el Instalador IC Apps.' : U.mensajeError(e) }; paso('inv', 'err', S.inv.msg); }
      } else paso('inv', 'ok', 'Ya estaba en el inventario');
    } else { S.inv = { ok: true, na: true }; paso('inv', 'na', instalacion(F.tipo_trabajo) ? 'El acta no tiene equipos' : 'Solo para actas de instalación'); }
    const enlacePdf = F.pdf_url ? ' PDF: ' + F.pdf_url : '';
    const nota = CFG.notaFirma + ' ' + F.Title + ' · ' + F.tipo_trabajo + ' · recibió ' + F.firma_cli_nombre + (F.firma_cli_cargo ? ' (' + F.firma_cli_cargo + ')' : '') + ' · ' + F.aceptacion + (F.oc ? ' · OC ' + F.oc : '') + '.';
    // 2) Agenda → EJECUTADO (la Programación sincroniza su tarea y el proyecto, si los tiene)
    let act = null;
    if (F.actividad_id) {
      if (!S.agenda || !S.agenda.ok) {
        try {
          act = (await G.items('OPE_Actividades', { filtro: "fields/Title eq '" + lit(F.actividad_id) + "'" }))[0];
          if (!act) throw new Error('No se encontró ' + F.actividad_id + ' en la agenda');
          if (act.estado !== 'EJECUTADO') { await Ope.actualizarActividad(normal(act), { estado: 'EJECUTADO', motivo_cambio: nota }, 'ACTA_FIRMADA'); paso('agenda', 'ok', F.actividad_id + ' quedó Ejecutada'); }
          else paso('agenda', 'ok', F.actividad_id + ' ya estaba Ejecutada');
          S.agenda = { ok: true };
          if (!F.tar_id && act.tar_id) F.tar_id = act.tar_id;
        } catch (e) { S.agenda = { ok: false, msg: U.mensajeError(e) }; paso('agenda', 'err', S.agenda.msg); }
      } else paso('agenda', 'ok', F.actividad_id);
    } else { S.agenda = { ok: true, na: true }; paso('agenda', 'na', 'El acta no viene de la agenda'); }
    // 3) Gestión de Clientes: tarea Finalizada, fecha de cierre = día de la firma, nota «Acta firmada»
    if (!S.tarea || !S.tarea.ok) {
      try {
        const linea = ddmmaa + '. ' + nota + enlacePdf;
        if (F.tar_id) {
          const t = (await G.items('TAR_Tareas', { filtro: "fields/Title eq '" + lit(F.tar_id) + "'" }))[0];
          if (!t) throw new Error('No se encontró la tarea ' + F.tar_id);
          const campos = { estado: CFG.tareaFinal, progreso: 100, fecha_cierre: fechaFirma, bitacora: linea + (t.bitacora ? '\n' + t.bitacora : '') };
          if (F.actividad_id) { const ids = String(t.agenda || '').split(/[;,\s]+/).filter(Boolean); if (ids.indexOf(F.actividad_id) < 0) campos.agenda = ids.concat([F.actividad_id]).join(';'); }
          try { await G.actualizar('TAR_Tareas', t._id, campos); } catch (e2) { if (/agenda/i.test(e2.message)) { delete campos.agenda; await G.actualizar('TAR_Tareas', t._id, campos); } else throw e2; }
          paso('tarea', 'ok', F.tar_id + ' Finalizada');
        } else {
          const tec = persona(F.tecnico_id), t = tipoDe(F.tipo_trabajo), n = await G.siguiente('TAR');
          const nueva = { Title: 'T-' + pad(n, 4), orden: n, cliente_id: F.empresa_id || 'INTERNO', cliente_nombre: F.cliente, item: F.tipo_trabajo + (F.sede ? ' · ' + F.sede : '') + ' (acta ' + F.Title + ')', categoria: t ? t.categoria : '',
            responsable: tec ? tec.nombre : '', responsable_id: tec ? tec.Title : '', prioridad: 'Media', estado: CFG.tareaFinal, fecha_apertura: F.fecha, fecha_inicio: F.fecha, fecha_cierre: fechaFirma, progreso: 100, bitacora: linea, agenda: F.actividad_id || '' };
          Object.keys(nueva).forEach((k) => { if (nueva[k] === '') delete nueva[k]; });
          await G.crear('TAR_Tareas', nueva); F.tar_id = nueva.Title;
          paso('tarea', 'ok', 'Se creó ' + nueva.Title + ' Finalizada');
        }
        await G.actualizar('ACT_Actas', F._id, { tar_id: F.tar_id });
        S.tarea = { ok: true };
      } catch (e) { S.tarea = { ok: false, msg: U.mensajeError(e) }; paso('tarea', 'err', S.tarea.msg); }
    } else paso('tarea', 'ok', F.tar_id || '');
    // 4) Seguimiento del caso en la Programación
    if (F.actividad_id) {
      if (!S.seg || !S.seg.ok) {
        try {
          act = act || (await G.items('OPE_Actividades', { filtro: "fields/Title eq '" + lit(F.actividad_id) + "'" }))[0];
          const caso = String((act && act.ticket_os) || '').trim().toUpperCase().replace(/\s+/g, ' ') || F.actividad_id;
          const n = await G.siguiente('SEG', 1);
          const reg = { Title: 'SEG-' + pad(n, 6), caso, actividad_id: F.actividad_id, fecha_hora: new Date().toISOString(), autor: App.usuario.nombre, autor_email: App.usuario.email,
            tipo_nota: 'Cierre', texto: nota + enlacePdf, cliente: [F.cliente, F.sede].filter(Boolean).join(' · ') };
          // Bitácora única: la nota queda en la tarea de la actividad (Gestión de Clientes o Proyectos)
          const tareaId = F.tar_id || (act && (act.tar_id || act.pry_tarea)) || '';
          const extra = tareaId ? { tarea_id: tareaId, proyecto_id: tareaId.indexOf('#') > 0 ? tareaId.split('#')[0] : '', origen: 'Acta ' + F.Title } : {};
          try { await G.crear('OPE_Seguimiento', Object.assign({}, reg, extra)); }
          catch (e3) { if (tareaId && /tarea_id|proyecto_id|origen/i.test(e3.message)) await G.crear('OPE_Seguimiento', reg); else throw e3; }   // lista sin las columnas nuevas
          S.seg = { ok: true }; paso('seg', 'ok', 'Caso ' + caso);
        } catch (e) { S.seg = { ok: false, msg: U.mensajeError(e) }; paso('seg', 'err', S.seg.msg); }
      } else paso('seg', 'ok', '');
    } else { S.seg = { ok: true, na: true }; paso('seg', 'na', ''); }
    F.sincronizacion = JSON.stringify(S);
    try { await G.actualizar('ACT_Actas', F._id, { sincronizacion: F.sincronizacion }); } catch (e) { console.warn(e); }
    const i = App.actas.findIndex((x) => x.Title === F.Title); if (i >= 0) Object.assign(App.actas[i], { sincronizacion: F.sincronizacion, pdf_url: F.pdf_url, pdf_ruta: F.pdf_ruta, tar_id: F.tar_id, estado: F.estado });
    return S;
  }

  // =====================================================================
  // CONSULTA (firmada o anulada)
  // =====================================================================
  function consulta(c, F) {
    const S = json('[' + (F.sincronizacion || '') + ']')[0] || {};
    const fallas = ['pdf', 'inv', 'agenda', 'tarea', 'seg'].filter((k) => S[k] && !S[k].ok);
    const envio = json('[' + (F.correo || '') + ']')[0];
    const filaV = (k, v) => (v ? '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>' : '');
    c.innerHTML = '<a class="ic-volver" href="#">← Actas</a>' +
      '<div class="act-cab"><div><h1 class="ic-titulo">' + esc(F.Title) + ' ' + chip(F.estado) + '</h1><p class="ic-subtitulo">' + esc(F.tipo_trabajo) + ' · ' + esc(F.cliente) + (F.sede ? ' · ' + esc(F.sede) : '') + ' · ' + esc(textoFecha(F.fecha)) + '</p></div>' +
      '<div class="act-cab-acc"><button class="ic-btn" id="bPdf">⬇ Descargar PDF</button>' + (navigator.share ? '<button class="ic-btn sec" id="bComp">Compartir PDF</button>' : '') +
      (F.estado === 'FIRMADA' ? '<button class="ic-btn sec" id="bMail">✉ Enviar por correo</button>' : '') +
      (F.pdf_url ? '<a class="ic-btn sec" href="' + esc(F.pdf_url) + '" target="_blank" rel="noopener">Abrir en SharePoint</a>' : '') + (F.estado === 'FIRMADA' && puede('anular') ? '<button class="ic-btn sec peligro" id="bAnular">Anular</button>' : '') + '</div></div>' +
      (F.estado === 'FIRMADA' ? '<div class="ic-alerta ok">Acta firmada por ambas partes el ' + esc(U.fmt.fechaHora(F.firmada_en)) + ' y bloqueada para edición.</div>' : '') +
      (F.estado === 'ANULADA' ? '<div class="ic-alerta">Acta anulada' + (F.anulada_motivo ? ': ' + esc(F.anulada_motivo) : '') + '.</div>' : '') +
      (fallas.length && F.estado === 'FIRMADA' ? '<div class="ic-alerta">Quedó pendiente: ' + fallas.map((k) => ({ pdf: 'guardar el PDF en SharePoint', inv: 'actualizar el inventario instalado', agenda: 'marcar la visita como Ejecutada', tarea: 'cerrar la tarea en Gestión de Clientes', seg: 'la nota en el seguimiento' }[k] + ' (' + esc(S[k].msg || '') + ')')).join('; ') +
        '. <button class="ic-btn chico" id="bReint">Reintentar</button></div>' : '') +
      '<div class="act-consulta"><dl class="act-dl">' + filaV('Tipo de trabajo', F.tipo_trabajo) + filaV('Formato', F.formato) + filaV('Fecha', textoFecha(F.fecha)) + filaV('Orden de compra (OC)', F.oc) + filaV('Ticket / OS', F.ticket_os) +
      filaV('Agenda', F.actividad_id) + filaV('Gestión de Clientes', F.tar_id) + filaV('Técnico', F.tecnico_nombre) + filaV('Cliente', F.cliente) + filaV('NIT', F.nit) + filaV('Sede', F.sede) + filaV('Ciudad', F.ciudad) + filaV('Dirección', F.direccion) +
      filaV('Contacto', [F.contacto_nombre, F.contacto_cargo].filter(Boolean).join(' · ')) + filaV('Correo / celular', [F.contacto_email, F.contacto_celular].filter(Boolean).join(' · ')) +
      filaV('Motivo', F.motivo) + filaV('Resumen', F.resumen) + filaV('Equipos', F.equipos.map((e) => [e.equipo, e.modelo, e.serial, e.estado].filter(Boolean).join(' · ')).join('\n')) +
      filaV('Actividades', F.actividades.map((x) => x.libre ? x.actividad + ' (' + (x.resultado || '') + ')' : x.actividad).join(' · ')) + filaV('Estado general', F.resultado) + filaV('Recomendaciones', F.recomendaciones) +
      filaV('Pendientes', F.pendientes.map((p) => p.texto + (p.responsable ? ' · ' + p.responsable : '') + (p.fecha ? ' · ' + textoFecha(p.fecha) : '')).join('\n')) + filaV('Observaciones del cliente', F.obs_cliente) +
      filaV('Aceptación', F.aceptacion) + filaV('Archivo', F.pdf_ruta) + (envio ? filaV('Enviada por correo', U.fmt.fechaHora(envio.en) + ' · ' + (envio.por || '') + ' → ' + (envio.para || []).join(', ')) : '') + filaV('Creada por', F.creado_por) + '</dl>' +
      '<div class="act-firmas lectura">' + [['Por Ideas Control', F.firma_ic, F.firma_ic_nombre, F.firma_ic_cargo, F.firma_ic_fecha], ['Por el cliente', F.firma_cli, F.firma_cli_nombre, [F.firma_cli_cargo, F.firma_cli_documento].filter(Boolean).join(' · '), F.firma_cli_fecha]]
        .map((x) => '<div class="act-firma-caja"><h3>' + x[0] + '</h3>' + (x[1] ? '<img class="act-firma-img" src="' + esc(x[1]) + '" alt="Firma">' : '<div class="ic-vacio">Sin firma</div>') + '<p><b>' + esc(x[2] || '') + '</b><br>' + esc(x[3] || '') + '<br><small>' + esc(U.fmt.fechaHora(x[4])) + '</small></p></div>').join('') + '</div><div id="galeria"></div></div>';
    ACT.fotos.galeria(c.querySelector('#galeria'), F.fotos);
    const pdf = async () => { const doc = await ACT.pdf.generar(F); return { doc, nombre: ACT.pdf.nombreArchivo(F) }; };
    c.querySelector('#bPdf').onclick = (e) => U.conCarga(e.currentTarget, async () => { const r = await pdf(); r.doc.save(r.nombre); }).catch((er) => U.aviso(U.mensajeError(er), 'err', 8000));
    const bc = c.querySelector('#bComp');
    if (bc) bc.onclick = async () => { try { const r = await pdf(); const file = new File([r.doc.output('blob')], r.nombre, { type: 'application/pdf' });
      if (navigator.canShare && !navigator.canShare({ files: [file] })) { r.doc.save(r.nombre); return; }
      await navigator.share({ files: [file], title: 'Acta ' + F.Title, text: 'Acta de entrega ' + F.Title + ' · ' + F.cliente }); } catch (er) { if (er && er.name !== 'AbortError') U.aviso(U.mensajeError(er), 'err', 8000); } };
    const bm = c.querySelector('#bMail'); if (bm) bm.onclick = () => ACT.correo.dialogo(F, { alTerminar: (ok) => { if (ok) consulta(c, F); } });
    const br = c.querySelector('#bReint');
    if (br) br.onclick = () => {
      U.modal('Reintentar', '<ul class="act-pasos">' + [['pdf', 'PDF en la carpeta del cliente'], ['inv', 'Inventario instalado del cliente'], ['agenda', 'Agenda: visita Ejecutada'], ['tarea', 'Gestión de Clientes: tarea Finalizada'], ['seg', 'Nota en el seguimiento']].map((p) => '<li data-p="' + p[0] + '"><span class="act-p-ic">…</span>' + esc(p[1]) + '<small></small></li>').join('') + '</ul><div class="ic-acciones"><button class="ic-btn" id="pOk" disabled>Listo</button></div>', (cu) => {
        cu.querySelector('#pOk').onclick = () => { U.cerrarModal(); consulta(c, F); };
      });
      const paso = (k, est, msg) => { const li = document.querySelector('#ic-modal [data-p="' + k + '"]'); if (!li) return; li.className = est; li.querySelector('.act-p-ic').textContent = est === 'ok' ? '✓' : est === 'na' ? '—' : '!'; li.querySelector('small').textContent = msg || ''; };
      sincronizar(F, paso).then(() => { const b = document.querySelector('#pOk'); if (b) b.disabled = false; });
    };
    const ba = c.querySelector('#bAnular');
    if (ba) ba.onclick = () => {
      U.modal('Anular ' + F.Title, '<form class="ic-form" id="fN"><p style="margin-top:0">El acta queda anulada (no se borra). La agenda y la tarea de Gestión de Clientes no cambian: si hace falta, ajústelas en sus apps.</p><div class="ic-campos">' +
        U.campo({ name: 'motivo', label: 'Motivo de la anulación', t: 'textarea', filas: 2, req: true, c: 'c12' }) + '</div><div class="ic-acciones"><button type="button" class="ic-btn sec" id="nNo">Cancelar</button><button class="ic-btn peligro" id="nOk">Anular</button></div></form>', (cu) => {
        const f = cu.querySelector('#fN'); cu.querySelector('#nNo').onclick = U.cerrarModal;
        f.onsubmit = async (e) => { e.preventDefault(); const v = U.leerForm(f); if (!U.marcarErrores(f, v.motivo ? {} : { motivo: 'Obligatorio' })) return;
          try { await U.conCarga(cu.querySelector('#nOk'), () => G.actualizar('ACT_Actas', F._id, { estado: 'ANULADA', anulada_motivo: v.motivo + ' (' + App.usuario.nombre + ', ' + new Date().toLocaleDateString('es-CO') + ')' }));
            F.estado = 'ANULADA'; F.anulada_motivo = v.motivo; const i = App.actas.findIndex((x) => x.Title === F.Title); if (i >= 0) Object.assign(App.actas[i], { estado: 'ANULADA', anulada_motivo: v.motivo });
            U.cerrarModal(); U.aviso(F.Title + ' anulada', 'ok'); consulta(c, F); } catch (er) { U.aviso(U.mensajeError(er), 'err', 8000); } };
      });
    };
  }

  // =====================================================================
  // TIPOS DE TRABAJO (administración)
  // =====================================================================
  function vistaTipos(c) {
    if (!puede('admin')) { location.hash = ''; return; }
    c.innerHTML = '<a class="ic-volver" href="#">← Actas</a><div class="ic-barra"><div><h1 class="ic-titulo">Tipos de trabajo</h1><p class="ic-subtitulo">Lista «Tipo de trabajo realizado» de las actas. Cada tipo define el formato del PDF, la carpeta del cliente donde se guarda y la categoría de la tarea que se crea en Gestión de Clientes.</p></div>' +
      (App.tiposLista ? '<button class="ic-btn" id="tNu">+ Nuevo tipo</button>' : '') + '</div>' +
      (!App.tiposLista ? '<div class="ic-alerta">Falta la lista ACT_Tipos: abra el Instalador IC Apps y dé clic en «Crear estructura». Mientras tanto se usan los tipos iniciales.</div>' : '') +
      (App.tiposLista && App.tipos.some((t) => t.inicial) ? '<div class="ic-alerta chica">La lista está vacía: se muestran los tipos iniciales. <button class="ic-btn chico" id="tCargar">Guardarlos en la lista</button></div>' : '') +
      '<div class="ic-tabla-caja"><table class="ic-tabla"><thead><tr><th>Tipo de trabajo</th><th>Formato del PDF</th><th>Carpeta del cliente</th><th>Categoría en Gestión de Clientes</th><th>Orden</th><th>Estado</th><th></th></tr></thead><tbody>' +
      App.tipos.map((t, i) => '<tr' + (t.estado === 'INACTIVO' ? ' style="opacity:.55"' : '') + '><td><b>' + esc(t.nombre) + '</b></td><td>' + esc(t.formato || 'Genérico') + '</td><td>' + esc(t.carpeta) + '</td><td>' + esc(t.categoria) + '</td><td>' + t.orden + '</td><td>' + (t.estado === 'INACTIVO' ? 'Inactivo' : 'Activo') + '</td><td>' +
        (App.tiposLista && !t.inicial ? '<button class="ic-btn sec chico" data-t="' + i + '">Editar</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>';
    const bc = c.querySelector('#tCargar');
    if (bc) bc.onclick = (e) => U.conCarga(e.currentTarget, async () => { for (const t of App.tipos) await G.crear('ACT_Tipos', { Title: t.nombre, formato: t.formato, carpeta: t.carpeta, categoria_tarea: t.categoria, orden: t.orden, estado: 'ACTIVO' }); await cargarTipos(); vistaTipos(c); }).catch((er) => U.aviso(U.mensajeError(er), 'err', 8000));
    const bn = c.querySelector('#tNu'); if (bn) bn.onclick = () => editarTipo(c, null);
    c.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => editarTipo(c, App.tipos[Number(b.dataset.t)]); });
  }
  async function categoriasTareas() { try { return (await G.items('TAR_Categorias', { top: 500 })).filter((x) => x.estado !== 'INACTIVO').map((x) => x.Title); } catch (e) { return []; } }
  async function editarTipo(c, t) {
    const nuevo = !t; t = t || { nombre: '', formato: '', carpeta: '04_Mantenimiento', categoria: '', orden: (App.tipos.length + 1) * 10, estado: 'ACTIVO' };
    const cats = await categoriasTareas(); if (t.categoria && cats.indexOf(t.categoria) < 0) cats.push(t.categoria);
    U.modal(nuevo ? 'Nuevo tipo de trabajo' : 'Editar ' + t.nombre, '<form class="ic-form" id="fT"><div class="ic-campos">' +
      U.campo({ name: 'nombre', label: 'Tipo de trabajo', valor: t.nombre, req: true, c: 'c12' }) +
      U.campo({ name: 'formato', label: 'Formato del PDF', t: 'select', op: Object.keys(CFG.formatos).map((k) => [k, k + ' · ' + CFG.formatos[k]]), valor: t.formato, vacio: 'Genérico (sin código)', c: 'c12' }) +
      U.campo({ name: 'carpeta', label: 'Carpeta del cliente', t: 'select', op: CFG.carpetas.map((x) => [x, x]), valor: t.carpeta, vacio: false, c: 'c6' }) +
      U.campo({ name: 'categoria', label: 'Categoría en Gestión de Clientes', t: 'select', op: cats.map((x) => [x, x]), valor: t.categoria, vacio: '— sin categoría —', c: 'c6' }) +
      U.campo({ name: 'orden', label: 'Orden', t: 'number', valor: t.orden, c: 'c6' }) +
      U.campo({ name: 'estado', label: 'Estado', t: 'select', op: [['ACTIVO', 'Activo'], ['INACTIVO', 'Inactivo (no se ofrece en actas nuevas)']], valor: t.estado, vacio: false, c: 'c6' }) + '</div>' +
      (nuevo ? '' : '<p class="act-nota">Cambiar el nombre no modifica las actas ya creadas.</p>') +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="tNo">Cancelar</button><button class="ic-btn" id="tOk">Guardar</button></div></form>', (cu) => {
      const f = cu.querySelector('#fT'); cu.querySelector('#tNo').onclick = U.cerrarModal;
      f.onsubmit = async (e) => {
        e.preventDefault(); const v = U.leerForm(f), err = {};
        if (!v.nombre) err.nombre = 'Obligatorio'; else if (App.tipos.some((x) => x !== t && U.norm(x.nombre) === U.norm(v.nombre))) err.nombre = 'Ya existe';
        if (!U.marcarErrores(f, err)) return;
        const campos = { Title: v.nombre.trim(), formato: v.formato, carpeta: v.carpeta, categoria_tarea: v.categoria, orden: Number(v.orden) || 0, estado: v.estado };
        try { await U.conCarga(cu.querySelector('#tOk'), () => (nuevo ? G.crear('ACT_Tipos', campos) : G.actualizar('ACT_Tipos', t._id, campos))); U.cerrarModal(); await cargarTipos(); vistaTipos(c); U.aviso('Tipo guardado', 'ok'); }
        catch (er) { U.aviso(U.mensajeError(er), 'err', 8000); }
      };
    });
  }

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
      if (!email.endsWith(CFG.dominio)) { U.pantalla(raiz, { logo: CFG.logo, titulo: 'Sin acceso', texto: 'Esta app es para el personal de Ideas Control: ingrese con su cuenta ' + CFG.dominio + '.', boton: 'Volver al portal', alClic: () => IC.portal.volver() }); return; }
      App.usuario = { nombre: cuenta.name || email, email, iniciales: U.fmt.iniciales(cuenta.name || email), usuario_id: email };
      await G.sitio(CFG.sitio.host, CFG.sitio.ruta);
      await IC.permisos.cargar(email);
      if (!puede('abrir')) { U.pantalla(raiz, { logo: CFG.logo, titulo: 'Sin acceso', texto: 'Su cuenta no tiene acceso a Actas de entrega. Pida a la Dirección de Operaciones que se lo dé en la Matriz de permisos.', boton: 'Volver al portal', alClic: () => IC.portal.volver() }); return; }
      await Promise.all([Ope.cargarCatalogos().catch(() => {}), cargarEmpresas(), cargarTipos(), cargarProductos()]);
      App.personal = Ope.D.personal || [];
      App.yo = App.personal.find((p) => String(p.email || '').toLowerCase() === email) || null;
      try { await cargarActas(); }
      catch (e) { if (/ACT_Actas|No existe la lista/i.test(e.message || '')) { U.pantalla(raiz, { logo: CFG.logo, titulo: 'Falta instalar la app', texto: 'La lista ACT_Actas aún no existe en IC Apps. Un administrador debe abrir el Instalador IC Apps (Administrativos › Instaladores) y hacer clic en «Crear estructura».', boton: 'Reintentar', alClic: () => location.reload() }); return; } throw e; }
      encabezado();
      if ((location.hash === '' || location.hash === '#') && puede('crear')) history.replaceState(null, '', '#nueva');   // al abrir, empieza en «+ Nueva acta»
      U.enrutar({ '': () => vistaLista(raiz), nueva: () => vistaNueva(raiz), acta: () => vistaActa(raiz), tipos: () => vistaTipos(raiz) }, marcar);
    } catch (e) {
      console.error(e);
      U.pantalla(raiz, { logo: CFG.logo, titulo: 'No se pudo cargar la app', texto: U.mensajeError(e), boton: 'Reintentar', alClic: () => location.reload() });
    }
  }
  window.addEventListener('DOMContentLoaded', arrancar);
  App._sincronizar = sincronizar; App._registro = registro;
})();
