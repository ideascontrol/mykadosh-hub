/* =====================================================================
   APP-109 · Seguimiento por cliente — tareas y pendientes por cliente
   Vistas: #  resumen · #tareas  listado con filtros · #reportes  reportes detallados · #importar  Excel · #categorias  (solo Dirección)
   Datos: TAR_Tareas (IC Apps) · categorías de TAR_Categorias (si la lista aún no existe, las de config.js) · clientes de MAE_Empresas (Comercial) · personal de OPE_Tecnicos
   Agenda: una tarea se puede agendar en la Programación de Operaciones (OPE_Actividades, origen TAREA, tar_id = ID de la tarea)
   Semáforo: Vencida · Próxima a vencer (≤ CFG.diasAviso) · A tiempo · Sin fecha · Cerrada
   ===================================================================== */
const App = { usuario: null, cats: [], catsLista: false, tareas: [], clientes: [], personal: [], acts: [], tipos: [], festivos: {}, filtro: { cliente: '', estado: 'ACTIVAS', prioridad: '', categoria: '', semaforo: '', responsable: '', q: '', fCampo: 'fecha_limite', fDesde: '', fHasta: '' }, repIncl: 'ACTIVAS' };

(function () {
  const U = IC.ui, esc = U.esc, G = IC.graph;
  const pad = (n, l) => String(n).padStart(l || 3, '0');
  const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); };
  const dia = (v) => (v ? String(v).slice(0, 10) : '');
  const difDias = (a, b) => Math.round((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5);
  const textoFecha = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const cerrada = (t) => CFG.cerrados.indexOf(t.estado) >= 0;
  const SEM = {
    VENCIDA: ['Vencida', 'rojo'], PROXIMA: ['Próxima a vencer', 'amarillo'], A_TIEMPO: ['A tiempo', 'verde'], SIN_FECHA: ['Sin fecha', 'gris'], CERRADA: ['Cerrada', 'azul']
  };
  function semaforo(t) {
    if (cerrada(t)) return 'CERRADA';
    if (!t.fecha_limite) return 'SIN_FECHA';
    const d = difDias(t.fecha_limite, hoy());
    return d < 0 ? 'VENCIDA' : d <= CFG.diasAviso ? 'PROXIMA' : 'A_TIEMPO';
  }
  const chipSem = (t) => { const s = SEM[semaforo(t)]; return '<span class="tar-sem ' + s[1] + '">' + s[0] + '</span>'; };
  const chipEstado = (e) => '<span class="tar-estado e-' + U.norm(e || '').replace(/[^a-z]/g, '') + '">' + esc(e || '—') + '</span>';
  function textoDias(t) {
    if (cerrada(t) || !t.fecha_limite) return '';
    const d = difDias(t.fecha_limite, hoy());
    return d < 0 ? Math.abs(d) + ' día' + (d === -1 ? '' : 's') + ' de atraso' : d === 0 ? 'Vence hoy' : 'Faltan ' + d + ' día' + (d === 1 ? '' : 's');
  }

  // ---------- Datos ----------
  function normal(t) {
    ['fecha_apertura', 'fecha_inicio', 'fecha_limite', 'fecha_cierre'].forEach((k) => { t[k] = dia(t[k]); });
    t.progreso = t.progreso === null || t.progreso === undefined || t.progreso === '' ? 0 : Number(t.progreso);
    return t;
  }
  async function cargar() {
    App.tareas = (await G.items('TAR_Tareas', { top: 5000 })).map(normal)
      .sort((a, b) => String(a.cliente_nombre).localeCompare(String(b.cliente_nombre)) || (Number(a.orden) || 0) - (Number(b.orden) || 0) || String(a.Title).localeCompare(b.Title));
  }
  // Pasa las categorías anteriores a la lista nueva (una sola vez por tarea)
  const equivalente = (c) => { if (!c || (App.cats.length && App.cats.some((x) => x.nombre === c))) return c; const k = Object.keys(CFG.equivalencias || {}).find((x) => U.norm(x) === U.norm(c)); return k ? CFG.equivalencias[k] : c; };
  const estadoEquiv = (e) => { if (!e) return e; const k = Object.keys(CFG.equivEstados || {}).find((x) => U.norm(x) === U.norm(e)); return k ? CFG.equivEstados[k] : e; };
  async function convertirCategorias() {
    const viejas = App.tareas.filter((t) => (t.categoria && equivalente(t.categoria) !== t.categoria) || (t.estado && estadoEquiv(t.estado) !== t.estado));
    if (!viejas.length) return;
    for (const t of viejas) {
      const c = {}; if (t.categoria && equivalente(t.categoria) !== t.categoria) c.categoria = equivalente(t.categoria); if (t.estado && estadoEquiv(t.estado) !== t.estado) c.estado = estadoEquiv(t.estado);
      try { await G.actualizar('TAR_Tareas', t._id, c); } catch (e) { console.warn(e); }
    }
    await cargar();
    U.aviso(viejas.length + ' tareas pasaron a las categorías y estados nuevos', 'ok', 6000);
  }
  // Categorías: lista TAR_Categorias (se administran en #categorias). Sin la lista, o vacía, se usan las de config.js
  async function cargarCategorias() {
    try { App.cats = (await G.items('TAR_Categorias', { top: 500 })).map((x) => ({ _id: x._id, nombre: x.Title, descripcion: x.descripcion || '', orden: Number(x.orden) || 0, estado: x.estado || 'ACTIVO' })); App.catsLista = true; }
    catch (e) { App.cats = []; App.catsLista = false; }
    App.cats.sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
  }
  const catsBase = () => (App.cats.length ? App.cats : CFG.categorias.map((c, i) => ({ nombre: c[0], descripcion: c[1], orden: (i + 1) * 10, estado: 'ACTIVO' })));
  const catsActivas = () => catsBase().filter((c) => c.estado !== 'INACTIVO');
  async function cargarClientes() {
    try { App.clientes = (await G.items('MAE_Empresas', { top: 5000 })).filter((e) => e.estado !== 'INACTIVO').map((e) => ({ id: e.Title, nombre: e.razon_social })); }
    catch (e) { App.clientes = []; }
    App.clientes.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  }
  // Personal de IC (OPE_Tecnicos: Ideas Control, administrativo y técnicos de campo)
    async function cargarPersonal() {
    try {
      const [tec, tip] = await Promise.all([G.items('OPE_Tecnicos', { top: 999 }), G.items('OPE_Tipos', { top: 999 }).catch(() => [])]);
      App.personal = tec.sort((a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99) || String(a.nombre).localeCompare(b.nombre));
      App.tipos = tip.filter((t) => t.estado !== 'INACTIVO').sort((a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99));
    } catch (e) { App.personal = []; App.tipos = []; }
    try { (await G.items('SYS_Festivos', { top: 999 })).forEach((f) => { App.festivos[dia(f.fecha || f.Title)] = f.descripcion || 'Festivo'; }); } catch (e) { /* sin festivos */ }
  }
  const persona = (id) => App.personal.find((p) => p.Title === id);
  const personaPorNombre = (n) => App.personal.find((p) => U.norm(p.nombre) === U.norm(n));
  const esTecnico = (p) => p && p.vinculacion !== 'ADMINISTRATIVO';
  // Agenda: actividades de la Programación enlazadas a tareas (desde hace CFG.agendaDias días)
  const ESTADOS_AG = { PROGRAMADO: 'Programada', CONFIRMADO: 'Confirmada', EJECUTADO: 'Ejecutada', REPROGRAMADO: 'Reprogramada', CANCELADO: 'Cancelada',
    ESPERA_CLIENTE: 'Espera cliente', ESPERA_INTERNA: 'Espera interna', ESPERA_PROVEEDOR: 'Espera proveedor', STANDBY: 'Stand By' };
  // Tarea ↔ actividad: mismos estados de espera en las dos
  const ESPERA_AG = { 'Espera cliente': 'ESPERA_CLIENTE', 'Espera interna': 'ESPERA_INTERNA', 'Espera proveedor': 'ESPERA_PROVEEDOR' };
  const esEsperaAg = (e) => /^ESPERA_|^STANDBY$/.test(e || '');
  const activaAg = (a) => ['CANCELADO', 'REPROGRAMADO'].indexOf(a.estado) < 0;
  async function cargarAgenda() {
    const desde = new Date(Date.now() - (CFG.agendaDias || 120) * 864e5).toISOString().slice(0, 10);
    try { App.acts = (await G.items('OPE_Actividades', { filtro: "fields/fecha ge '" + desde + "T00:00:00Z'", top: 5000 })).map((a) => Object.assign(a, { fecha: dia(a.fecha) })); }
    catch (e) { App.acts = []; }
  }
  const agendaDe = (t) => App.acts.filter((a) => a.tar_id === t.Title || String(t.agenda || '').split(/[;,\s]+/).indexOf(a.Title) >= 0).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const agendaVigente = (t) => { const L = agendaDe(t); return L.filter(activaAg).pop() || L[L.length - 1] || null; };
  const chipAgenda = (t) => { const a = agendaVigente(t); if (!a) return ''; return '<span class="tar-ag ' + (a.estado === 'EJECUTADO' ? 'ok' : esEsperaAg(a.estado) ? 'esp' : activaAg(a) ? '' : 'off') + '" title="Agenda (Programación): ' + esc(a.Title) + '">📅 ' + esc((ESTADOS_AG[a.estado] || a.estado) + ' ' + textoFecha(a.fecha)) + '</span>'; };
  const habil = (d) => { const w = new Date(d + 'T12:00:00').getDay(); return w !== 0 && w !== 6 && !App.festivos[d]; };
  const sigHabil = (d) => { let x = d; while (!habil(x)) x = new Date(new Date(x + 'T12:00:00').getTime() + 864e5).toISOString().slice(0, 10); return x; };
  const esAdmin = () => CFG.admins.indexOf(App.usuario.email) >= 0;
  // Lista de responsables: el personal agrupado por vinculación; el valor antiguo (p. ej. «Ideas Control») se conserva
  // Misma lista y presentación que en la Programación (IC.ui.opcionesPersonal, origen OPE_Tecnicos)
  function selResponsable(v0) {
    const actual = v0.responsable_id ? persona(v0.responsable_id) : personaPorNombre(v0.responsable);
    const op = U.opcionesPersonal(App.personal, actual ? actual.Title : '');
    if (!actual && v0.responsable) op.push(['__ANTES__', v0.responsable, 'Valor anterior']);
    return '<select id="f_responsable_id" name="responsable_id"><option value="">Seleccione…</option>' + U.opcionesHTML(op, actual ? actual.Title : (v0.responsable ? '__ANTES__' : '')) + '</select>';
  }

  // Clientes con tareas (incluye los que se escribieron a mano o el interno)
  function clientesConTareas() {
    const m = {}; App.tareas.forEach((t) => { if (!m[t.cliente_id]) m[t.cliente_id] = t.cliente_nombre || t.cliente_id; });
    return Object.keys(m).map((id) => ({ id, nombre: m[id] })).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  }
  const opcionesClientes = (sel) => {
    const vistos = new Set(), op = [['INTERNO', 'Ideas Control (interno)']];
    clientesConTareas().concat(App.clientes).forEach((c) => { if (!vistos.has(c.id) && c.id !== 'INTERNO') { vistos.add(c.id); op.push([c.id, c.nombre]); } });
    if (sel && !op.some((o) => o[0] === sel)) op.push([sel, sel]);
    return op.sort((a, b) => a[0] === 'INTERNO' ? -1 : b[0] === 'INTERNO' ? 1 : String(a[1]).localeCompare(String(b[1])));
  };
  const nombreCliente = (id) => (opcionesClientes(id).find((o) => o[0] === id) || [id, id])[1];

  // ---------- Encabezado ----------
  function pintarEncabezado() {
    const u = App.usuario;
    document.getElementById('encabezado').innerHTML =
      '<a href="#"><img class="logo" src="' + CFG.logo + '" alt="Ideas Control"></a>' +
      '<div class="app-nombre"><b>' + esc(CFG.app.nombre) + '</b><span>' + CFG.app.id + ' · v' + CFG.app.version + '</span></div><div class="espacio"></div>' +
      '<nav class="tar-nav"><a href="#" data-r="">Resumen</a><a href="#tareas" data-r="tareas">Tareas</a><a href="#pendientes" data-r="pendientes">Pendientes</a><a href="#reportes" data-r="reportes">Reportes detallados</a>' + (esAdmin() ? '<a href="#importar" data-r="importar">Importar</a><a href="#categorias" data-r="categorias">Categorías</a>' : '') + '</nav>' +
      '<div class="ic-user">' + IC.portal.boton() + '<div class="datos"><b>' + esc(u.nombre) + '</b><span>' + (esAdmin() ? 'Dirección de Operaciones' : 'Personal IC') + '</span></div>' +
      '<div class="ic-avatar" title="' + esc(u.email) + '">' + esc(u.iniciales) + '</div><button class="ic-btn sec chico" id="btnSalir">Salir</button></div>';
    document.getElementById('encabezado').hidden = false;
    document.getElementById('btnSalir').onclick = () => IC.auth.salir();
  }
  const marcarNav = (r) => document.querySelectorAll('.tar-nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === r));

  // =====================================================================
  // RESUMEN
  // =====================================================================
  function vistaResumen(c) {
    const T = App.tareas, act = T.filter((t) => !cerrada(t));
    const n = (f) => T.filter(f).length;
    const venc = n((t) => semaforo(t) === 'VENCIDA'), prox = n((t) => semaforo(t) === 'PROXIMA');
    const resueltas = n((t) => t.estado === 'Finalizada');
    const avance = T.length ? Math.round(resueltas * 100 / T.length) : 0;
    const kpi = (v, e, cls, ir) => '<a class="ic-kpi tar-kpi ' + (cls || '') + '" href="#tareas" data-ir="' + (ir || '') + '"><div class="valor">' + v + '</div><div class="etiqueta">' + e + '</div></a>';
    const barra = (v, max, cls) => '<div class="tar-barra"><i class="' + (cls || '') + '" style="width:' + (max ? Math.round(v * 100 / max) : 0) + '%"></i></div>';
    const porCliente = clientesConTareas().map((cl) => {
      const ts = T.filter((t) => t.cliente_id === cl.id), a = ts.filter((t) => !cerrada(t));
      const r = ts.filter((t) => t.estado === 'Finalizada').length;
      return { cl, total: ts.length, activas: a.length, venc: ts.filter((t) => semaforo(t) === 'VENCIDA').length, prox: ts.filter((t) => semaforo(t) === 'PROXIMA').length, av: ts.length ? Math.round(r * 100 / ts.length) : 0 };
    }).sort((a, b) => b.venc - a.venc || b.activas - a.activas);
    const urgentes = act.filter((t) => ['VENCIDA', 'PROXIMA'].indexOf(semaforo(t)) >= 0).sort((a, b) => a.fecha_limite.localeCompare(b.fecha_limite)).slice(0, 12);
    c.innerHTML = '<div class="ic-barra"><div><h1 class="ic-titulo">Resumen</h1><p class="ic-subtitulo" style="margin:0">Tareas y pendientes de todos los clientes, al ' + esc(textoFecha(hoy())) + '.</p></div><span class="espacio"></span><button class="ic-btn sec" id="bCorreo" title="Crear una tarea a partir de un correo de su Outlook">✉ Desde correo</button><button class="ic-btn" id="bNueva">+ Nueva tarea</button></div>' +
      '<div class="ic-kpis tar-kpis">' + kpi(T.length, 'Tareas registradas', '', 'TODAS') + kpi(act.length, 'Pendientes activas', '', 'ACTIVAS') + kpi(venc, 'Vencidas', 'rojo', 'VENCIDA') +
        kpi(prox, 'Vencen en ' + CFG.diasAviso + ' días o menos', 'amarillo', 'PROXIMA') + kpi(avance + ' %', 'Avance (finalizadas)', 'verde', 'CERRADAS') + '</div>' +
      '<div class="tar-dos"><section class="ic-bloque"><div class="cab"><h2>Por cliente</h2></div><div class="cuerpo">' +
        (porCliente.length ? '<table class="ic-tabla tar-tcli"><thead><tr><th>Cliente</th><th>Activas</th><th>Vencidas</th><th>Por vencer</th><th>Avance</th></tr></thead><tbody>' +
          porCliente.map((x) => '<tr data-cli="' + esc(x.cl.id) + '"><td><b>' + esc(x.cl.nombre) + '</b><span class="sec">' + x.total + ' tarea' + (x.total === 1 ? '' : 's') + '</span></td><td>' + x.activas + '</td><td>' + (x.venc ? '<span class="tar-num rojo">' + x.venc + '</span>' : '0') + '</td><td>' + (x.prox ? '<span class="tar-num amarillo">' + x.prox + '</span>' : '0') + '</td><td style="min-width:120px">' + barra(x.av, 100, 'verde') + '<small>' + x.av + ' %</small></td></tr>').join('') + '</tbody></table>'
          : '<p class="ic-conteo">Aún no hay tareas. Créelas con «+ Nueva tarea» o importe un plan de Excel.</p>') + '</div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Vencidas y por vencer</h2></div><div class="cuerpo">' +
        (urgentes.length ? urgentes.map((t) => '<div class="tar-urg" data-id="' + esc(t.Title) + '">' + chipSem(t) + '<div><b>' + esc(resumir(t.item, 90)) + '</b><span class="sec">' + esc(t.cliente_nombre) + ' · ' + esc(textoFecha(t.fecha_limite)) + ' · ' + esc(textoDias(t)) + '</span></div></div>').join('') : '<p class="ic-conteo">✔ Nada vencido ni por vencer.</p>') + '</div></section></div>' +
      '<p class="ic-conteo"><a href="#reportes">Ver reportes detallados: tareas por estado, prioridad, categoría y persona →</a></p>';
    c.querySelector('#bNueva').onclick = () => formTarea(null, () => vistaResumen(c));
    c.querySelector('#bCorreo').onclick = () => desdeCorreo(() => vistaResumen(c));
    c.querySelectorAll('[data-ir]').forEach((a) => { a.onclick = () => { const v = a.dataset.ir; Object.assign(App.filtro, { cliente: '', prioridad: '', categoria: '', responsable: '', q: '', estado: ['VENCIDA', 'PROXIMA'].indexOf(v) >= 0 ? 'ACTIVAS' : v, semaforo: ['VENCIDA', 'PROXIMA'].indexOf(v) >= 0 ? v : '' }); }; });
    c.querySelectorAll('tr[data-cli]').forEach((tr) => { tr.onclick = () => { Object.assign(App.filtro, { cliente: tr.dataset.cli, estado: 'ACTIVAS', semaforo: '', prioridad: '', categoria: '', responsable: '', q: '' }); location.hash = 'tareas'; }; });
    c.querySelectorAll('.tar-urg').forEach((d) => { d.onclick = () => formTarea(App.tareas.find((t) => t.Title === d.dataset.id), () => vistaResumen(c)); });
  }
  // =====================================================================
  // REPORTES DETALLADOS (tareas activas por estado, prioridad, categoría y persona)
  // =====================================================================
  const nombreResp = (t) => (t.responsable_id && persona(t.responsable_id) ? persona(t.responsable_id).nombre : t.responsable) || '';
  // Rango de fechas (Reportes y Tareas): sobre la fecha que se elija. Con rango, las tareas sin esa fecha no entran.
  const CAMPOS_FECHA = [['fecha_limite', 'Fecha límite'], ['fecha_apertura', 'Apertura'], ['fecha_inicio', 'Inicio'], ['fecha_cierre', 'Cierre']];
  const enRango = (t) => { const f = App.filtro, v = t[f.fCampo || 'fecha_limite'] || ''; if (!f.fDesde && !f.fHasta) return true; return !!v && (!f.fDesde || v >= f.fDesde) && (!f.fHasta || v <= f.fHasta); };
  const htmlRango = () => { const f = App.filtro; return '<span class="tar-rango"><select id="fFc" aria-label="Fecha a filtrar">' + U.opcionesHTML(CAMPOS_FECHA, f.fCampo) + '</select>' +
    '<label>Desde <input type="date" id="fFd" value="' + esc(f.fDesde) + '"></label><label>Hasta <input type="date" id="fFh" value="' + esc(f.fHasta) + '"></label>' +
    '<button type="button" class="ic-btn sec chico" data-rng="mes">Este mes</button><button type="button" class="ic-btn sec chico" data-rng="ant">Mes anterior</button>' +
    ((f.fDesde || f.fHasta) ? '<button type="button" class="ic-btn sec chico" data-rng="">Quitar fechas</button>' : '') + '</span>'; };
  function montarRango(c, alCambiar) {
    const f = App.filtro;
    c.querySelector('#fFc').onchange = (e) => { f.fCampo = e.target.value; alCambiar(); };
    c.querySelector('#fFd').onchange = (e) => { f.fDesde = e.target.value; alCambiar(); };
    c.querySelector('#fFh').onchange = (e) => { f.fHasta = e.target.value; alCambiar(); };
    c.querySelectorAll('[data-rng]').forEach((b) => { b.onclick = () => {
      const h = hoy(), y = +h.slice(0, 4), m = +h.slice(5, 7), p2 = (n) => String(n).padStart(2, '0'), fin = (yy, mm) => yy + '-' + p2(mm) + '-' + p2(new Date(yy, mm, 0).getDate());
      if (b.dataset.rng === 'mes') { f.fDesde = y + '-' + p2(m) + '-01'; f.fHasta = fin(y, m); }
      else if (b.dataset.rng === 'ant') { const yy = m === 1 ? y - 1 : y, mm = m === 1 ? 12 : m - 1; f.fDesde = yy + '-' + p2(mm) + '-01'; f.fHasta = fin(yy, mm); }
      else { f.fDesde = ''; f.fHasta = ''; }
      alCambiar();
    }; });
  }
  function vistaReportes(c) {
    const F = App.filtro;
    if (F.fDesde && F.fHasta && F.fHasta < F.fDesde) { const x = F.fDesde; F.fDesde = F.fHasta; F.fHasta = x; }
    const act = App.tareas.filter((t) => (App.repIncl === 'TODAS' || !cerrada(t)) && enRango(t));
    const nomCampo = (CAMPOS_FECHA.find((x) => x[0] === F.fCampo) || CAMPOS_FECHA[0])[1].toLowerCase();
    const barra = (v, max) => '<div class="tar-barra"><i style="width:' + (max ? Math.round(v * 100 / max) : 0) + '%"></i></div>';
    const grupo = (campo, valores, valorDe) => {
      const tot = act.length, de = valorDe || ((t) => t[campo] || '');
      const vals = valores.concat(Array.from(new Set(act.map(de))).filter((v) => v && valores.indexOf(v) < 0)).concat(['']);
      const filas = vals.map((v) => [v, act.filter((t) => de(t) === v)]).filter((x) => x[1].length);
      return filas.length ? filas.map(([v, L]) => {
        const venc = L.filter((t) => semaforo(t) === 'VENCIDA').length;
        return '<div class="tar-fila-b tar-rep" data-campo="' + campo + '" data-v="' + esc(v) + '"><span>' + esc(v || 'Sin definir') + (venc ? ' <span class="tar-num rojo" title="Vencidas">' + venc + '</span>' : '') + '</span>' + barra(L.length, tot) + '<b>' + L.length + '</b></div>';
      }).join('') : '<p class="ic-conteo">Sin datos.</p>';
    };
    const personas = App.personal.filter((p) => p.estado !== 'INACTIVO').map((p) => p.nombre);
    c.innerHTML = '<div class="ic-barra"><div><h1 class="ic-titulo">Reportes detallados</h1><p class="ic-subtitulo" style="margin:0">' + (App.repIncl === 'TODAS' ? 'Todas las tareas (incluye finalizadas y canceladas)' : 'Tareas activas (sin finalizadas ni canceladas)') + ': ' + act.length +
      ((F.fDesde || F.fHasta) ? ' · ' + esc(nomCampo) + ' ' + (F.fDesde ? 'desde ' + esc(textoFecha(F.fDesde)) : '') + (F.fHasta ? ' hasta ' + esc(textoFecha(F.fHasta)) : '') : '') + '. En rojo, las vencidas. Haga clic en una fila para ver esas tareas.</p></div></div>' +
      '<div class="ic-filtros"><select id="fInc" aria-label="Qué tareas">' + U.opcionesHTML([['ACTIVAS', 'Tareas activas'], ['TODAS', 'Todas, incluidas las cerradas']], App.repIncl) + '</select>' + htmlRango() + '</div>' +
      '<div class="tar-dos"><section class="ic-bloque"><div class="cab"><h2>Tareas por persona</h2></div><div class="cuerpo">' + grupo('responsable', personas, nombreResp) + '</div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Tareas por estado</h2></div><div class="cuerpo">' + grupo('estado', CFG.estados.filter((e) => CFG.cerrados.indexOf(e) < 0)) + '</div></section></div>' +
      '<div class="tar-dos"><section class="ic-bloque"><div class="cab"><h2>Tareas por categoría</h2></div><div class="cuerpo">' + grupo('categoria', categorias()) + '</div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Tareas por prioridad</h2></div><div class="cuerpo">' + grupo('prioridad', CFG.prioridades) + '</div></section></div>';
    c.querySelectorAll('.tar-rep').forEach((d) => { d.onclick = () => {
      Object.assign(App.filtro, { cliente: '', estado: App.repIncl === 'TODAS' ? 'TODAS' : 'ACTIVAS', semaforo: '', prioridad: '', categoria: '', responsable: '', q: '' });   // conserva el rango de fechas
      const k = d.dataset.campo, v = d.dataset.v;
      if (k === 'estado') App.filtro.estado = v || 'ACTIVAS'; else App.filtro[k] = v || '__SIN__';
      location.hash = 'tareas';
    }; });
    c.querySelector('#fInc').onchange = (e) => { App.repIncl = e.target.value; vistaReportes(c); };
    montarRango(c, () => vistaReportes(c));
  }
  const resumir = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const catNombres = () => catsActivas().map((c) => c.nombre);
  const ayudaCat = (n) => (catsBase().find((c) => c.nombre === n) || { descripcion: '' }).descripcion;
  // Las oficiales primero; luego las que ya traen tareas antiguas o importadas
  const categorias = () => { const s = new Set(catNombres()); App.tareas.forEach((t) => { if (t.categoria) s.add(t.categoria); }); return Array.from(s); };
  const otrasCategorias = () => { const k = catNombres(); return categorias().filter((c) => k.indexOf(c) < 0); };

  // =====================================================================
  // TAREAS (listado con filtros)
  // =====================================================================
  function filtradas() {
    const f = App.filtro, q = U.norm(f.q);
    return App.tareas.filter((t) => (!f.cliente || t.cliente_id === f.cliente) &&
      (f.estado === 'TODAS' || !f.estado ? true : f.estado === 'ACTIVAS' ? !cerrada(t) : f.estado === 'CERRADAS' ? cerrada(t) : t.estado === f.estado) &&
      (!f.prioridad || (f.prioridad === '__SIN__' ? !t.prioridad : t.prioridad === f.prioridad)) && (!f.categoria || (f.categoria === '__SIN__' ? !t.categoria : t.categoria === f.categoria)) && (!f.semaforo || semaforo(t) === f.semaforo) &&
      (!f.responsable || (f.responsable === '__SIN__' ? !nombreResp(t) : nombreResp(t) === f.responsable)) &&
      enRango(t) && (!q || U.norm([t.Title, t.item, t.responsable, t.bitacora, t.cliente_nombre, t.plan, t.oc].join(' ')).indexOf(q) >= 0));
  }
  // En PC (≥ 1024 px) el título, los filtros y los encabezados de tabla quedan fijos; solo se desplaza la lista.
  // Mide el encabezado de la app y el bloque fijo para ubicar debajo los títulos de columna.
  function fijarCabecera(c) {
    const fija = c.querySelector('.tar-fija'); if (!fija) return;
    const medir = () => { const h = document.getElementById('encabezado'), alto = h && !h.hidden ? h.offsetHeight : 0;
      c.style.setProperty('--tar-tope', alto + 'px'); c.style.setProperty('--tar-th', (alto + fija.offsetHeight) + 'px'); };
    medir();
    if (App._roFija) App._roFija.disconnect();
    if (window.ResizeObserver) { App._roFija = new ResizeObserver(medir); App._roFija.observe(fija); }
    window.removeEventListener('resize', App._medirFija || (() => {})); App._medirFija = medir; window.addEventListener('resize', medir);
  }
  function vistaTareas(c) {
    const f = App.filtro;
    const sel = (id, op, v) => '<select id="' + id + '">' + U.opcionesHTML(op, v) + '</select>';
    // Filtro de personas: misma lista agrupada que «Responsable» (el filtro compara por nombre) + nombres antiguos de las tareas
    const opsResponsables = () => {
      const ops = U.opcionesPersonal(App.personal).map((o) => [o[1].replace(/ — inactivo$/, ''), o[1], o[2]]);
      const otros = Array.from(new Set(App.tareas.map(nombreResp).filter((n) => n && !ops.some((o) => o[0] === n)))).sort();
      return ops.concat(otros.map((n) => [n, n, 'Valor anterior']));
    };
    c.innerHTML = '<div class="tar-fija"><div class="ic-barra"><div><h1 class="ic-titulo">Tareas</h1><p class="ic-subtitulo" style="margin:0">Haga clic en una tarea para actualizarla o agregar una anotación a la bitácora.</p></div><span class="espacio"></span>' +
      '<button class="ic-btn sec" id="bExcel">⬇ Excel</button><button class="ic-btn sec" id="bCorreo" title="Crear una tarea a partir de un correo de su Outlook">✉ Desde correo</button><button class="ic-btn" id="bNueva">+ Nueva tarea</button></div>' +
      '<div class="ic-filtros">' + sel('fCli', [['', 'Todos los clientes']].concat(clientesConTareas().map((x) => [x.id, x.nombre])), f.cliente) +
        sel('fEst', [['ACTIVAS', 'Pendientes activas'], ['TODAS', 'Todos los estados'], ['CERRADAS', 'Cerrada']].concat(CFG.estados.map((e) => [e, e])), f.estado) +
        sel('fSem', [['', 'Todo semáforo'], ['VENCIDA', 'Vencidas'], ['PROXIMA', 'Próximas a vencer'], ['A_TIEMPO', 'A tiempo'], ['SIN_FECHA', 'Sin fecha']], f.semaforo) +
        sel('fPri', [['', 'Toda prioridad']].concat(CFG.prioridades.map((p) => [p, p])), f.prioridad) +
        sel('fCat', [['', 'Toda categoría']].concat(categorias().map((p) => [p, p])), f.categoria) +
        sel('fRes', [['', 'Todas las personas']].concat(opsResponsables()).concat([['__SIN__', 'Sin responsable']]), f.responsable) +
        '<input type="search" id="fQ" placeholder="Buscar…" value="' + esc(f.q) + '" style="flex:1;min-width:160px">' + htmlRango() + '</div></div><div id="lista"></div>';
    fijarCabecera(c);
    const pintar = () => {
      const L = filtradas(), varios = !f.cliente;
      c.querySelector('#lista').innerHTML = '<p class="ic-conteo">' + L.length + ' tarea' + (L.length === 1 ? '' : 's') + '</p>' + (L.length ?
        '<div class="ic-tabla-caja tar-caja"><table class="ic-tabla tar-tabla"><thead><tr><th>ID</th>' + (varios ? '<th>Cliente</th>' : '') + '<th>Tarea</th><th>Categoría</th><th>Responsable</th><th>Prioridad</th><th>Estado</th><th>Límite y semáforo</th></tr></thead><tbody>' +
        L.map((t) => '<tr data-id="' + esc(t.Title) + '"><td class="nw">' + esc(t.Title) + '</td>' + (varios ? '<td class="tar-cli">' + esc(t.cliente_nombre) + '</td>' : '') +
          '<td><b>' + esc(resumir(t.item, 110)) + '</b>' + (t.bitacora ? '<span class="sec">' + esc(resumir(String(t.bitacora).split('\n')[0], 90)) + '</span>' : '') + '</td>' +
          '<td>' + esc(t.categoria || '') + '</td><td>' + esc(nombreResp(t)) + '</td><td>' + (t.prioridad ? '<span class="tar-pri p-' + U.norm(t.prioridad) + '">' + esc(t.prioridad) + '</span>' : '') + '</td>' +
          '<td>' + chipEstado(t.estado) + chipAgenda(t) + '</td><td class="nw">' + chipSem(t) + (t.fecha_limite ? '<span class="sec">' + esc(textoFecha(t.fecha_limite)) + (textoDias(t) ? ' · ' + esc(textoDias(t)) : '') + '</span>' : '') + '</td></tr>').join('') +
        '</tbody></table></div>' : '<div class="ic-vacio">No hay tareas con estos filtros.</div>');
      c.querySelectorAll('tr[data-id]').forEach((tr) => { tr.onclick = () => formTarea(App.tareas.find((t) => t.Title === tr.dataset.id), pintar); });
    };
    montarRango(c, () => vistaTareas(c));
    [['fCli', 'cliente'], ['fEst', 'estado'], ['fSem', 'semaforo'], ['fPri', 'prioridad'], ['fCat', 'categoria'], ['fRes', 'responsable']].forEach(([id, k]) => { c.querySelector('#' + id).onchange = (e) => { f[k] = e.target.value; pintar(); }; });
    c.querySelector('#fQ').oninput = (e) => { f.q = e.target.value; pintar(); };
    c.querySelector('#bNueva').onclick = () => formTarea(null, pintar);
    c.querySelector('#bCorreo').onclick = () => desdeCorreo(pintar);
    c.querySelector('#bExcel').onclick = () => exportar(filtradas()).catch((e) => U.aviso(e.message, 'err'));
    pintar();
    // #tareas/T-0003 abre la tarea (enlace desde la Programación) · #tareas/nueva abre una tarea nueva:
    // en la Programación «+ Nueva actividad» manda aquí cuando la tarea aún no existe (ninguna agenda sin tarea)
    const idUrl = decodeURIComponent((location.hash.split('/')[1] || ''));
    if (idUrl === 'nueva') { formTarea(null, pintar); history.replaceState(null, '', '#tareas'); }
    else if (idUrl) { const t = App.tareas.find((x) => x.Title === idUrl); if (t) formTarea(t, pintar); history.replaceState(null, '', '#tareas'); }
  }


  // =====================================================================
  // PENDIENTES (Programación + Gestión de Clientes, sin Proyectos)
  // Gestión de Clientes: tareas no finalizadas ni canceladas.
  // Programación: actividades Programadas, Confirmadas, en Espera o Stand By, que no son de un proyecto (pry_id),
  // ni ausencias ni turnos de oficina; las enlazadas a una tarea se muestran en la tarea (no se repiten).
  // =====================================================================
  const PEND_AG = ['PROGRAMADO', 'CONFIRMADO', 'STANDBY', 'ESPERA_CLIENTE', 'ESPERA_INTERNA', 'ESPERA_PROVEEDOR'];
  const ORIGEN = { TAR: 'Gestión Cliente', PRG: 'Programación' };
  const fp = App.filtroPend = { origen: '', selPer: null, selCli: null, q: '', por: 'persona', desde: '', hasta: '' };   // selPer/selCli: null = todas; lista = solo esas
  let actsPend = null;
  async function cargarActsPend() {
    if (actsPend) return actsPend;
    const desde = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    try { actsPend = (await G.items('OPE_Actividades', { filtro: "fields/fecha ge '" + desde + "T00:00:00Z'", top: 5000 })).map((a) => Object.assign(a, { fecha: dia(a.fecha) })); }
    catch (e) { actsPend = App.acts; }
    return actsPend;
  }
  function pendientes() {
    const L = [];
    App.tareas.filter((t) => !cerrada(t)).forEach((t) => {
      const ag = agendaVigente(t), d = t.fecha_limite ? difDias(t.fecha_limite, hoy()) : null;
      L.push({ origen: 'TAR', id: t.Title, persona: nombreResp(t), cliente: t.cliente_nombre || nombreCliente(t.cliente_id), texto: t.item || '',
        estado: t.estado || '', fecha: t.fecha_limite || '', etqFecha: 'Límite', atraso: d !== null && d < 0 ? -d : 0,
        extra: ag && activaAg(ag) && ag.estado !== 'EJECUTADO' ? 'Agenda: ' + (ESTADOS_AG[ag.estado] || ag.estado) + ' ' + textoFecha(ag.fecha) + (persona(ag.tecnico_id) ? ' (' + persona(ag.tecnico_id).nombre + ')' : '') : '', t });
    });
    (actsPend || []).filter((a) => PEND_AG.indexOf(a.estado) >= 0 && !a.pry_id && !a.tar_id && a.tipo !== 'AUS' && a.tipo !== 'OFI').forEach((a) => {
      const tipo = (App.tipos.find((x) => x.Title === a.tipo) || {}).nombre || a.tipo || 'Actividad', p = persona(a.tecnico_id);
      const det = [a.sede || a.sitio, a.equipos ? a.equipos + ' equipo' + (a.equipos == 1 ? '' : 's') : ''].filter(Boolean).join(' · ');   // sin observaciones: la bitácora no va en el reporte
      const d = a.fecha ? difDias(a.fecha, hoy()) : null;
      L.push({ origen: 'PRG', id: a.Title, persona: p ? p.nombre : (a.tecnico_id || ''), cliente: a.cliente || '', texto: tipo + (det ? ' — ' + det : ''),
        estado: ESTADOS_AG[a.estado] || a.estado, fecha: a.fecha, etqFecha: 'Agendada', atraso: d !== null && d < 0 && !esEsperaAg(a.estado) ? -d : 0, extra: '' });
    });
    return L;
  }
  function pendFiltrados() {
    const q = U.norm(fp.q);
    return pendientes().filter((x) => (!fp.origen || x.origen === fp.origen) && pendEnRango(x) &&
      (!fp.selPer || fp.selPer.indexOf(x.persona || '__SIN__') >= 0) &&
      (!fp.selCli || fp.selCli.indexOf(x.cliente || '__SIN__') >= 0) &&
      (!q || U.norm([x.id, x.texto, x.cliente, x.persona, x.estado, x.extra].join(' ')).indexOf(q) >= 0));
  }
  // Rango de fechas: sobre la fecha límite (tareas) o la fecha agendada (agenda). Con rango, lo que no tiene fecha queda por fuera.
  const pendEnRango = (x) => (!fp.desde && !fp.hasta) || (!!x.fecha && (!fp.desde || x.fecha >= fp.desde) && (!fp.hasta || x.fecha <= fp.hasta));
  function agrupar(L) {
    const k = fp.por === 'cliente' ? 'cliente' : 'persona', m = {};
    L.forEach((x) => { const g = x[k] || (k === 'cliente' ? 'Sin cliente' : 'Sin responsable'); (m[g] = m[g] || []).push(x); });
    return Object.keys(m).sort((a, b) => /^Sin /.test(a) - /^Sin /.test(b) || a.localeCompare(b, 'es'))
      .map((g) => [g, m[g].sort((a, b) => String(a.fecha || '9999').localeCompare(String(b.fecha || '9999')) || a.origen.localeCompare(b.origen))]);
  }
  const lineaFecha = (x) => x.fecha ? (x.origen === 'TAR' ? 'límite ' : '') + textoFecha(x.fecha) + (x.atraso ? ' · ' + x.atraso + ' día' + (x.atraso === 1 ? '' : 's') + ' de atraso' : '') : 'Sin fecha';
  function textoPend(G2) {
    const n = G2.reduce((s, g) => s + g[1].length, 0), otro = fp.por === 'cliente' ? 'persona' : 'cliente';
    return '*Pendientes · Programación y Gestión de Clientes*\n' + textoFecha(hoy()) + ' · ' + n + ' pendiente' + (n === 1 ? '' : 's') + '\n' +
      G2.map(([g, L]) => '\n*' + g + '* (' + L.length + ')\n' + L.map((x, i) => (i + 1) + '. ' + (x[otro] ? x[otro] + ' — ' : '') + resumir(x.texto, 100) +
        ' (' + ORIGEN[x.origen] + ' · ' + x.estado + ' · ' + lineaFecha(x) + ')').join('\n')).join('\n');
  }
  // ---------- PDF de pendientes (jsPDF + autotable, se cargan solo al usarlo) ----------
  function cargarJs(src) { return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar ' + src.split('/').pop() + ': revise la conexión')); document.head.appendChild(s); }); }
  async function logoPNG() {
    try {
      const im = new Image(); im.crossOrigin = 'anonymous'; im.src = '../assets/ideascontrol.webp';
      await im.decode(); const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      cv.getContext('2d').drawImage(im, 0, 0); return { url: cv.toDataURL('image/png'), r: im.naturalWidth / im.naturalHeight };
    } catch (e) { return null; }
  }
  async function pdfPendientes(G2) {
    if (!window.jspdf) await cargarJs('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js');
    if (!window.jspdf.jsPDF.API.autoTable) await cargarJs('https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js');
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
    const W = doc.internal.pageSize.getWidth(), AZUL = [14, 118, 188], GRIS = [91, 103, 112], ROJO = [179, 38, 30];
    const L = [].concat(...G2.map((g) => g[1])), nP = L.filter((x) => x.origen === 'PRG').length, nT = L.length - nP, nA = L.filter((x) => x.atraso).length;
    const logo = await logoPNG();
    if (logo) doc.addImage(logo.url, 'PNG', 14, 10, 12 * logo.r, 12);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(29, 43, 54);
    doc.text('Pendientes · ' + ({ '': 'Tareas y Agenda', TAR: 'Tareas (Gestión Cliente)', PRG: 'Agenda (Programación)' }[fp.origen || '']), W - 14, 16, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GRIS);
    const filtros = ['Agrupado por ' + (fp.por === 'cliente' ? 'cliente' : 'persona'),
      (fp.desde || fp.hasta) ? 'Fechas: ' + (fp.desde ? textoFecha(fp.desde) : 'inicio') + ' a ' + (fp.hasta ? textoFecha(fp.hasta) : 'sin límite') : 'Todas las fechas',
      fp.selPer ? 'Personas: ' + fp.selPer.map((x) => x === '__SIN__' ? 'sin responsable' : x).join(', ') : '', fp.selCli ? 'Empresas: ' + fp.selCli.map((x) => x === '__SIN__' ? 'sin cliente' : x).join(', ') : '',
      fp.q ? 'Búsqueda: ' + fp.q : ''].filter(Boolean).join(' · ');
    doc.text('Generado el ' + new Date().toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' }) + ' por ' + (App.usuario ? App.usuario.nombre : ''), W - 14, 22, { align: 'right' });
    doc.setDrawColor(201, 162, 39); doc.setLineWidth(0.8); doc.line(14, 27, W - 14, 27);
    const lf = doc.splitTextToSize('Filtros: ' + filtros, W - 28);   // las personas o empresas elegidas pueden ocupar varias líneas
    doc.text(lf, 14, 32);
    let y = 32 + lf.length * 4 + 3;
    doc.setFontSize(11); doc.setTextColor(29, 43, 54); doc.setFont('helvetica', 'bold');
    doc.text(L.length + ' pendiente' + (L.length === 1 ? '' : 's') + '   ·   Tareas ' + nT + '   ·   Agenda ' + nP + (nA ? '   ·   ' + nA + ' con atraso' : ''), 14, y);
    y += 5;
    if (!L.length) { doc.setFont('helvetica', 'normal'); doc.text('No hay pendientes con estos filtros.', 14, y + 4); }
    G2.forEach(([g, LL]) => {
      doc.autoTable({
        startY: y, margin: { left: 14, right: 14, top: 14 }, theme: 'grid',
        head: [[{ content: g + '  (' + LL.length + ')', colSpan: 6, styles: { fillColor: AZUL, textColor: 255, fontSize: 10.5, halign: 'left' } }],
          ['#', fp.por === 'cliente' ? 'Persona' : 'Cliente', 'Pendiente', 'Origen', 'Estado', 'Fecha']],
        body: LL.map((x, i) => [i + 1, (fp.por === 'cliente' ? x.persona : x.cliente) || '—', x.texto + '\n' + x.id + (x.extra ? ' · ' + x.extra : ''),
          x.origen === 'TAR' ? 'Tarea' : 'Agenda', x.estado || '', x.fecha ? x.etqFecha + ' ' + textoFecha(x.fecha) + (x.atraso ? '\n' + x.atraso + ' día' + (x.atraso === 1 ? '' : 's') + ' de atraso' : '') : 'Sin fecha']),
        styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.8, lineColor: [221, 229, 236], lineWidth: 0.2, textColor: [29, 43, 54], valign: 'top' },
        headStyles: { fillColor: [244, 248, 251], textColor: GRIS, fontStyle: 'bold' },
        columnStyles: { 0: { cellWidth: 8, halign: 'center' }, 1: { cellWidth: 48 }, 2: { cellWidth: 'auto' }, 3: { cellWidth: 18 }, 4: { cellWidth: 26 }, 5: { cellWidth: 42 } },
        didParseCell: (d) => { if (d.section === 'body' && d.column.index === 5 && LL[d.row.index] && LL[d.row.index].atraso) d.cell.styles.textColor = ROJO; },
        rowPageBreak: 'avoid'
      });
      y = doc.lastAutoTable.finalY + 6;
    });
    const n = doc.internal.getNumberOfPages();
    for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...GRIS);
      doc.text('Ideas Control · Seguimiento por cliente · Pendientes', 14, doc.internal.pageSize.getHeight() - 7);
      doc.text('Página ' + i + ' de ' + n, W - 14, doc.internal.pageSize.getHeight() - 7, { align: 'right' }); }
    const tag = { '': 'Tareas_y_Agenda', TAR: 'Tareas', PRG: 'Agenda' }[fp.origen || ''];
    doc.save('Pendientes_' + tag + '_' + (fp.desde || fp.hasta ? (fp.desde || 'inicio') + '_a_' + (fp.hasta || 'hoy') : hoy()) + '.pdf');
    U.aviso('PDF descargado', 'ok');
  }
  // Elegir qué personas o empresas salen en Pendientes (pantalla, PDF, Excel y texto). Lista con los pendientes que hay hoy.
  function elegirQuienes(campo, alAplicar) {
    const clave = campo === 'persona' ? 'selPer' : 'selCli', sinDato = campo === 'persona' ? 'Sin responsable' : 'Sin cliente';
    const base = pendientes().filter((x) => (!fp.origen || x.origen === fp.origen) && pendEnRango(x));
    const cuenta = {}; base.forEach((x) => { const k = x[campo] || '__SIN__'; cuenta[k] = (cuenta[k] || 0) + 1; });
    (fp[clave] || []).forEach((k) => { if (!(k in cuenta)) cuenta[k] = 0; });
    const vals = Object.keys(cuenta).sort((a, b) => (a === '__SIN__') - (b === '__SIN__') || a.localeCompare(b, 'es'));
    const marc = new Set(fp[clave] || vals);
    U.modal(campo === 'persona' ? 'Personas en el reporte' : 'Empresas en el reporte',
      '<div class="tar-quien"><input type="search" id="qQ" placeholder="Buscar…"><div class="tar-quien-bt"><button type="button" class="ic-btn sec chico" id="qTodas">Todas</button><button type="button" class="ic-btn sec chico" id="qNinguna">Ninguna</button></div>' +
      '<div class="tar-quien-lista">' + vals.map((v) => '<label data-n="' + esc(U.norm(v === '__SIN__' ? sinDato : v)) + '"><input type="checkbox" value="' + esc(v) + '"' + (marc.has(v) ? ' checked' : '') + '><span>' + esc(v === '__SIN__' ? sinDato : v) + '</span><small>' + cuenta[v] + '</small></label>').join('') + '</div>' +
      '<p class="sec" style="margin:8px 0 0">El número es cuántos pendientes tiene hoy con el tipo y las fechas elegidos.</p>' +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="qNo">Cancelar</button><button type="button" class="ic-btn" id="qOk">Aplicar</button></div></div>', (m) => {
      const cajas = () => Array.from(m.querySelectorAll('.tar-quien-lista input'));
      m.querySelector('#qQ').oninput = (e) => { const q = U.norm(e.target.value); m.querySelectorAll('.tar-quien-lista label').forEach((l) => { l.hidden = !!q && l.dataset.n.indexOf(q) < 0; }); };
      m.querySelector('#qTodas').onclick = () => cajas().forEach((x) => { if (!x.closest('label').hidden) x.checked = true; });
      m.querySelector('#qNinguna').onclick = () => cajas().forEach((x) => { if (!x.closest('label').hidden) x.checked = false; });
      m.querySelector('#qNo').onclick = U.cerrarModal;
      m.querySelector('#qOk').onclick = () => {
        const L2 = cajas().filter((x) => x.checked).map((x) => x.value);
        if (!L2.length) { U.aviso('Elige al menos una', 'warn'); return; }
        fp[clave] = L2.length === vals.length ? null : L2;
        U.cerrarModal(); alAplicar();
      };
    });
  }
  function vistaPendientes(c) {
    const sel = (id, op, v) => '<select id="' + id + '">' + U.opcionesHTML(op, v) + '</select>';
    const ops = U.opcionesPersonal(App.personal).map((o) => [o[1].replace(/ — inactivo$/, ''), o[1], o[2]]);
    const clientes = Array.from(new Set(App.tareas.map((t) => t.cliente_nombre).concat(App.clientes.map((x) => x.nombre)).filter(Boolean))).sort();
    c.innerHTML = '<div class="tar-fija"><div class="ic-barra"><div><h1 class="ic-titulo">Pendientes</h1><p class="ic-subtitulo" style="margin:0">Todo lo abierto de la Programación y de Gestión de Clientes, por persona o por cliente. No incluye Proyectos.</p></div><span class="espacio"></span>' +
      '<button class="ic-btn sec" id="bCopiar">Copiar texto</button><button class="ic-btn sec" id="bExcelP">⬇ Excel</button><button class="ic-btn" id="bPdfP">⬇ PDF</button></div>' +
      '<div class="ic-filtros"><div class="ic-chips" id="chPor"><button data-p="persona">Por persona</button><button data-p="cliente">Por cliente</button></div>' +
        sel('pOri', [['', 'Tareas y Agenda (combinado)'], ['TAR', 'Solo Tareas (Gestión Cliente)'], ['PRG', 'Solo Agenda (Programación)']], fp.origen) +
        '<button type="button" class="ic-btn sec" id="bSelPer"></button><button type="button" class="ic-btn sec" id="bSelCli"></button>' +
        '<input type="search" id="pQ" placeholder="Buscar…" value="' + esc(fp.q) + '" style="flex:1;min-width:160px">' +
        '<span class="tar-rango"><label>Desde <input type="date" id="pDesde" value="' + esc(fp.desde) + '"></label><label>Hasta <input type="date" id="pHasta" value="' + esc(fp.hasta) + '"></label>' +
        '<button type="button" class="ic-btn sec chico" data-prng="sem">Esta semana</button><button type="button" class="ic-btn sec chico" data-prng="mes">Este mes</button><button type="button" class="ic-btn sec chico" data-prng="">Quitar fechas</button></span>' +
        '</div></div><div id="lista"><div class="ic-vacio">Cargando…</div></div>';
    fijarCabecera(c);
    const pintar = () => {
      const todos = pendientes(), L = pendFiltrados(), G2 = agrupar(L);
      const txtSel = (L2, todas, una) => !L2 ? todas : L2.length === 1 ? una + ': ' + (L2[0] === '__SIN__' ? 'sin dato' : L2[0]) : una + ': ' + L2.length + ' elegidas';
      c.querySelector('#bSelPer').textContent = '👤 ' + txtSel(fp.selPer, 'Todas las personas', 'Personas') + ' ▾';
      c.querySelector('#bSelCli').textContent = '🏢 ' + txtSel(fp.selCli, 'Todas las empresas', 'Empresas') + ' ▾';
      c.querySelector('#bSelPer').classList.toggle('on', !!fp.selPer); c.querySelector('#bSelCli').classList.toggle('on', !!fp.selCli);
      c.querySelectorAll('#chPor button').forEach((b) => b.classList.toggle('activo', b.dataset.p === fp.por));
      const nP = L.filter((x) => x.origen === 'PRG').length, nT = L.length - nP, nA = L.filter((x) => x.atraso).length;
      const nSinF = (fp.desde || fp.hasta) ? todos.filter((x) => !x.fecha && (!fp.origen || x.origen === fp.origen)).length : 0;
      c.querySelector('#lista').innerHTML = '<p class="ic-conteo">' + L.length + ' pendiente' + (L.length === 1 ? '' : 's') + ' · Tareas ' + nT + ' · Agenda ' + nP + (nA ? ' · <b style="color:#b3261e">' + nA + ' con atraso</b>' : '') + (nSinF ? ' · ' + nSinF + ' sin fecha quedan por fuera del rango' : '') + '</p>' +
        (L.length ? G2.map(([g, LL]) => '<section class="ic-bloque tar-pend"><div class="cab"><h2>' + esc(g) + ' <span class="tar-num">' + LL.length + '</span></h2></div>' +
          '<div class="ic-tabla-caja"><table class="ic-tabla tar-tabla"><thead><tr><th style="width:34px">#</th><th>' + (fp.por === 'cliente' ? 'Persona' : 'Cliente') + '</th><th>Pendiente</th><th>Origen</th><th>Estado</th><th>Fecha</th></tr></thead><tbody>' +
          LL.map((x, i) => '<tr' + (x.origen === 'TAR' ? ' data-id="' + esc(x.id) + '"' : '') + '><td>' + (i + 1) + '</td><td class="tar-cli">' + esc((fp.por === 'cliente' ? x.persona : x.cliente) || '—') + '</td>' +
            '<td><b>' + esc(resumir(x.texto, 140)) + '</b><span class="sec">' + esc(x.id) + (x.extra ? ' · ' + esc(x.extra) : '') + '</span></td>' +
            '<td><span class="tar-ori o-' + x.origen.toLowerCase() + '">' + ORIGEN[x.origen] + '</span></td><td>' + chipEstado(x.estado) + '</td>' +
            '<td class="nw">' + (x.fecha ? esc(x.etqFecha + ' ' + textoFecha(x.fecha)) : '<span class="sec">Sin fecha</span>') + (x.atraso ? '<span class="sec" style="color:#b3261e">' + x.atraso + ' día' + (x.atraso === 1 ? '' : 's') + ' de atraso</span>' : '') + '</td></tr>').join('') +
          '</tbody></table></div></section>').join('') : '<div class="ic-vacio">No hay pendientes con estos filtros.</div>');
      c.querySelectorAll('tr[data-id]').forEach((tr) => { tr.onclick = () => formTarea(App.tareas.find((t) => t.Title === tr.dataset.id), pintar); });
    };
    c.querySelectorAll('#chPor button').forEach((b) => { b.onclick = () => { fp.por = b.dataset.p; pintar(); }; });
    c.querySelector('#pOri').onchange = (e) => { fp.origen = e.target.value; pintar(); };
    c.querySelector('#bSelPer').onclick = () => elegirQuienes('persona', pintar);
    c.querySelector('#bSelCli').onclick = () => elegirQuienes('cliente', pintar);
    c.querySelector('#pQ').oninput = (e) => { fp.q = e.target.value; pintar(); };
    c.querySelector('#pDesde').onchange = (e) => { fp.desde = e.target.value; pintar(); };
    c.querySelector('#pHasta').onchange = (e) => { fp.hasta = e.target.value; pintar(); };
    c.querySelectorAll('[data-prng]').forEach((b) => { b.onclick = () => {
      const h = hoy(), p2 = (n) => String(n).padStart(2, '0');
      if (b.dataset.prng === 'mes') { const y = +h.slice(0, 4), m = +h.slice(5, 7); fp.desde = h.slice(0, 8) + '01'; fp.hasta = y + '-' + p2(m) + '-' + p2(new Date(y, m, 0).getDate()); }
      else if (b.dataset.prng === 'sem') { const d = new Date(h + 'T12:00:00'), lu = new Date(d.getTime() - ((d.getDay() + 6) % 7) * 864e5); fp.desde = lu.toISOString().slice(0, 10); fp.hasta = new Date(lu.getTime() + 6 * 864e5).toISOString().slice(0, 10); }
      else { fp.desde = ''; fp.hasta = ''; }
      c.querySelector('#pDesde').value = fp.desde; c.querySelector('#pHasta').value = fp.hasta; pintar();
    }; });
    c.querySelector('#bPdfP').onclick = () => U.conCarga(c.querySelector('#bPdfP'), async () => {
      try { await pdfPendientes(agrupar(pendFiltrados())); } catch (e) { U.aviso('No se generó el PDF: ' + U.mensajeError(e), 'err', 9000); }
    });
    c.querySelector('#bCopiar').onclick = async () => {
      const txt = textoPend(agrupar(pendFiltrados()));
      try { await navigator.clipboard.writeText(txt); U.aviso('Texto copiado: péguelo en WhatsApp o en el correo', 'ok'); }
      catch (e) { U.modal('Copiar texto', '<div class="ic-form"><textarea style="width:100%;min-height:360px">' + esc(txt) + '</textarea></div>'); }
    };
    c.querySelector('#bExcelP').onclick = async () => {
      try {
        await cargarXLSX();
        const filas = []; agrupar(pendFiltrados()).forEach(([g, L]) => L.forEach((x) => filas.push({ Persona: x.persona, Cliente: x.cliente, Pendiente: x.texto, Origen: ORIGEN[x.origen], Estado: x.estado,
          'Tipo de fecha': x.fecha ? x.etqFecha : '', Fecha: serial(x.fecha), 'Días de atraso': x.atraso || '', ID: x.id, Nota: x.extra })));
        const ws = XLSX.utils.json_to_sheet(filas), rg = XLSX.utils.decode_range(ws['!ref']);
        for (let r = 1; r <= rg.e.r; r++) { const cel = ws['G' + (r + 1)]; if (cel && cel.v !== '') { cel.t = 'n'; cel.z = 'dd/mm/yyyy'; } }
        ws['!cols'] = [22, 30, 60, 16, 16, 12, 12, 10, 14, 40].map((w) => ({ wch: w }));
        const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Pendientes');
        XLSX.writeFile(wb, 'Pendientes_' + (fp.por === 'cliente' ? 'por_cliente' : 'por_persona') + '_' + hoy() + '.xlsx');
      } catch (e) { U.aviso(e.message, 'err'); }
    };
    pintar();
    cargarActsPend().then(pintar);
  }

  // =====================================================================
  // FORMULARIO DE TAREA (crear / actualizar / bitácora)
  // =====================================================================
  // ---------- Bitácora única de la tarea (librería común shared/js/bitacora.js) ----------
  // Cada comentario es una nota en OPE_Seguimiento (con la tarea, el autor, la fecha y desde dónde se escribió):
  // la misma bitácora se ve y se escribe desde la Programación (actividad de la tarea) y queda con el acta firmada.
  // El campo de texto «bitacora» de la tarea se sigue llenando como resumen (listado, búsqueda, Excel) y guarda
  // las notas anteriores y las anotaciones automáticas (reprogramada, agenda actualizada…).
  const TIPOS_NOTA = IC.bitacora.TIPOS;
  const lineaBit = (tipo, texto) => IC.bitacora.linea(tipo, texto);
  function bitacoraHtml(v0, nueva) {
    const ops = TIPOS_NOTA.map((x) => '<option>' + esc(x) + '</option>').join('');
    return '<div class="tb-panel" id="tbPanel"><div class="tb-titulo"><h3>Bitácora</h3><span class="tb-nota">Cada comentario queda con su nombre, la fecha y la hora.</span>' +
      (nueva ? '' : '<button type="button" class="ic-btn sec chico tb-ampliar" id="tbAmpliar" title="Ver la bitácora en pantalla completa">⤢ Ampliar</button>') + '</div>' +
      '<div class="tb-nuevo"><textarea name="nota" id="tbTexto" rows="4" placeholder="' + (nueva ? 'Primera anotación (opcional): se guarda con la tarea.' : 'Escriba el comentario (avance, novedad, llamada, pendiente…). Ctrl + Enter para agregarlo.') + '"></textarea>' +
      '<div class="tb-nuevo-pie"><label>Tipo de nota <select name="tipo_nota" id="tbTipo">' + ops + '</select></label>' +
      (nueva ? '' : '<button type="button" class="ic-btn sec" id="tbCorreo" title="Dejar en la bitácora un correo de su Outlook (remitente, asunto, fecha y enlace)">✉ Vincular correo</button><button type="button" class="ic-btn" id="tbAgregar">Agregar comentario</button>') + '</div>' +
      (nueva ? '' : '<div class="tb-correo" id="tbCorreoSel" hidden></div>') + '</div>' +
      (nueva ? '' : '<div class="tb-hist"><span id="tbCuenta" class="tb-cuenta"></span><select id="tbFiltro" aria-label="Filtrar por tipo"><option value="">Todos los tipos</option>' + ops + '<option value="__SIN">Sin tipo (anteriores y automáticas)</option></select></div>' +
        '<ul class="tb-lista" id="tbLista"></ul>') +
      '<details class="tb-editar"' + (nueva ? ' hidden' : '') + '><summary>Corregir el resumen de texto de la tarea (notas anteriores y automáticas)</summary><textarea name="bitacora" id="tbRaw" rows="8">' + esc(v0.bitacora || '') + '</textarea>' +
        '<span class="ayuda">Los cambios aquí se guardan con «Guardar». Las notas agregadas desde la Programación o con «Agregar comentario» quedan además en la bitácora única y no se borran desde aquí.</span></details></div>';
  }
  function montarBitacora(cu, f, t) {
    const panel = cu.querySelector('#tbPanel'); if (!panel || !t) return;
    const B = IC.bitacora;
    const lista = panel.querySelector('#tbLista'), filtro = panel.querySelector('#tbFiltro'), cuenta = panel.querySelector('#tbCuenta'), raw = panel.querySelector('#tbRaw'), texto = panel.querySelector('#tbTexto');
    // Bitácora única de la tarea: notas de la lista (escritas aquí, en la Programación o en el acta) + el texto de la tarea
    let notas = null, aviso = '';
    const actsTarea = () => agendaDe(t).map((a) => a.Title).concat(String(t.agenda || '').split(/[;,\s]+/));
    const pintar = () => {
      if (!notas) { lista.innerHTML = '<li class="ic-vacio">Cargando la bitácora…</li>'; return; }
      const todos = B.combinar(notas, raw.value), l = todos.filter((x) => !filtro.value || (filtro.value === '__SIN' ? !x.tipo : x.tipo === filtro.value));
      cuenta.textContent = todos.length ? todos.length + (todos.length === 1 ? ' anotación' : ' anotaciones') + (filtro.value ? ' · ' + l.length + ' con este filtro' : '') : '';
      lista.innerHTML = (aviso ? '<li class="ic-alerta chica">' + esc(aviso) + '</li>' : '') + (l.length ? l.map((x) => B.itemHtml(x, 'tb', { ocultarOrigen: (n) => n.origen === 'Tarea' })).join('')
        : '<li class="ic-vacio">' + (todos.length ? 'No hay anotaciones con ese filtro.' : 'Aún no hay anotaciones en esta tarea.') + '</li>');
    };
    async function cargarNotas() {
      try { const L = await B.leer(t.Title, { actividades: actsTarea() }); aviso = L.aviso || ''; notas = L; }
      catch (e) { aviso = 'No se pudieron leer las notas de la Programación: ' + B.explicar(e); notas = []; }
      pintar();
    }
    filtro.onchange = pintar; raw.addEventListener('input', pintar); pintar(); cargarNotas();
    const amp = panel.querySelector('#tbAmpliar');
    const esc2 = (e) => { if (e.key === 'Escape' && panel.classList.contains('grande')) { e.stopPropagation(); e.preventDefault(); alternar(); } };
    function alternar() {
      const g = panel.classList.toggle('grande');
      amp.textContent = g ? '✕ Volver a la tarea' : '⤢ Ampliar';
      if (g) { document.addEventListener('keydown', esc2, true); texto.focus(); } else document.removeEventListener('keydown', esc2, true);
    }
    amp.onclick = alternar;
    // «Agregar comentario» guarda de una vez (sin cerrar la ventana): una nota en la bitácora única y su línea en el resumen de la tarea.
    // Ya no se copia a las observaciones de la actividad: la Programación muestra esta misma bitácora.
    const bAdd = panel.querySelector('#tbAgregar');
    async function agregar() {
      const tx = texto.value.trim(); if (!tx) { texto.focus(); return; }
      const tipo = panel.querySelector('#tbTipo').value;
      await U.conCarga(bAdd, async () => {
        try {
          await B.agregar({ tarea_id: t.Title, tipo, texto: tx, origen: 'Tarea', cliente: t.cliente_nombre || '' });
          texto.value = ''; U.aviso('Comentario agregado', 'ok');
          try {
            const r = await B.anotarEnTarea(t.Title, B.linea(tipo, tx));
            // Si la persona no estaba corrigiendo el texto a mano, se muestra el texto actualizado
            if (r && raw.value === String(t.bitacora || '')) { raw.value = r.bitacora; }
            if (r) { t.bitacora = r.bitacora; t._etag = r.etag; }
          } catch (e) { U.aviso('El comentario quedó en la bitácora, pero no en el resumen de la tarea: ' + U.mensajeError(e), 'warn', 9000); }
          await cargarNotas();
        } catch (e) { U.aviso('No se agregó el comentario: ' + (e.message || U.mensajeError(e)), 'err', 9000); }
      });
    }
    // ✉ Vincular correo: elegir un correo de Outlook y dejarlo en la bitácora (nota «Correo» con el enlace al mensaje)
    const bCo = panel.querySelector('#tbCorreo'), selCo = panel.querySelector('#tbCorreoSel');
    if (bCo && selCo) bCo.onclick = () => {
      if (!selCo.hidden) { selCo.hidden = true; selCo.innerHTML = ''; bCo.textContent = '✉ Vincular correo'; return; }
      selCo.hidden = false; bCo.textContent = '✕ Cerrar correos';
      IC.outlook.selector(selCo, { boton: 'Vincular', alElegir: async (m, carpeta) => {
        const tx = IC.outlook.textoNota(m, carpeta);
        try {
          await IC.bitacora.agregar({ tarea_id: t.Title, texto: tx, origen: 'Correo', enlace: m.webLink || '', cliente: t.cliente_nombre || '' });
          try { const r = await IC.bitacora.anotarEnTarea(t.Title, lineaBit('', tx)); if (r && raw.value === String(t.bitacora || '')) raw.value = r.bitacora; if (r) { t.bitacora = r.bitacora; t._etag = r.etag; } } catch (e) { /* queda en la bitácora; el resumen se pone al día con el próximo comentario */ }
          selCo.hidden = true; selCo.innerHTML = ''; bCo.textContent = '✉ Vincular correo';
          U.aviso('Correo vinculado a ' + t.Title, 'ok'); await cargarNotas();
        } catch (e) { U.aviso('No se vinculó el correo: ' + e.message, 'err', 9000); }
      } });
    };
    bAdd.onclick = agregar;
    texto.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); agregar(); } });
  }
  // ✉ Desde correo: elegir un correo de Outlook y abrir una tarea nueva con su asunto. Si el remitente es un contacto
  // registrado en Comercial (MAE_Contactos), la tarea toma su empresa como cliente.
  function desdeCorreo(alGuardar) {
    U.modal('Crear tarea desde un correo', '<div id="olSel"></div>', (cu) => IC.outlook.selector(cu.querySelector('#olSel'), { boton: 'Crear tarea', alElegir: async (m, carpeta) => {
      const q = IC.outlook.quien(m, carpeta); let emp = '';
      if (q.email) { try { const ct = (await G.items('MAE_Contactos', { filtro: "fields/email eq '" + q.email.replace(/'/g, "''") + "'", top: 1 }))[0]; if (ct && ct.empresa_id) emp = ct.empresa_id; } catch (e) { /* sin contactos: se elige el cliente a mano */ } }
      U.cerrarModal();
      formTarea(null, alGuardar, { item: m.subject || '', cliente_id: emp, correo: { m, carpeta } });
    } }));
  }
  // pre (opcional, tarea nueva): { item, cliente_id, correo: { m, carpeta } } cuando la tarea nace de un correo de Outlook
  function formTarea(t, alGuardar, pre) {
    pre = (!t && pre) || {};
    const nueva = !t, v0 = t || { cliente_id: pre.cliente_id || App.filtro.cliente || '', item: pre.item || '', estado: 'Abierta', prioridad: 'Media', fecha_apertura: hoy(), progreso: 0 };
    const planes = Array.from(new Set(App.tareas.map((x) => x.plan).filter(Boolean)));
    U.modal(nueva ? 'Nueva tarea' : v0.Title + ' · ' + resumir(v0.cliente_nombre, 40), '<form class="ic-form" id="fTar" autocomplete="off"><div class="ic-campos">' +
      U.campo({ name: 'cliente_id', label: 'Cliente', t: 'select', op: opcionesClientes(v0.cliente_id), valor: v0.cliente_id, req: true, c: 'c6' }) +
      '<div class="ic-campo c6"><label for="f_plan">Plan / proyecto</label><input id="f_plan" name="plan" list="dlPlan" value="' + esc(v0.plan || '') + '" placeholder="Ej.: Implementación software T&A"><datalist id="dlPlan">' + planes.map((p) => '<option value="' + esc(p) + '">').join('') + '</datalist></div>' +
      U.campo({ name: 'item', label: 'Tarea', t: 'textarea', valor: v0.item, req: true, filas: 3, c: 'c12' }) +
      '<div class="ic-campo c4"><label for="f_categoria">Categoría</label><select id="f_categoria" name="categoria"><option value="">Seleccione…</option>' +
        catsActivas().map((c) => '<option value="' + esc(c.nombre) + '" title="' + esc(c.descripcion) + '"' + (c.nombre === v0.categoria ? ' selected' : '') + '>' + esc(c.nombre) + '</option>').join('') +
        (otrasCategorias().length ? '<optgroup label="Usadas antes">' + otrasCategorias().map((c) => '<option value="' + esc(c) + '"' + (c === v0.categoria ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</optgroup>' : '') +
        '</select><span class="ayuda" id="ayCat"></span></div>' +
      '<div class="ic-campo c4"><label for="f_responsable_id">Responsable</label>' + selResponsable(v0) + '</div>' +
      U.campo({ name: 'prioridad', label: 'Prioridad', t: 'select', op: CFG.prioridades.map((p) => [p, p]), valor: v0.prioridad, c: 'c4' }) +
      '<div class="ic-campo c4"><label for="f_estado">Estado</label><select id="f_estado" name="estado">' + CFG.estados.concat(CFG.estados.indexOf(v0.estado) < 0 && v0.estado ? [v0.estado] : [])
        .map((e) => '<option value="' + esc(e) + '" title="' + esc(CFG.ayudaEstados[e] || '') + '"' + (e === v0.estado ? ' selected' : '') + '>' + esc(e) + '</option>').join('') + '</select><span class="ayuda" id="ayEst"></span></div>' +
      U.campo({ name: 'progreso', label: '% de avance', t: 'number', valor: Math.round(v0.progreso || 0), c: 'c4' }) +
      '<div class="ic-campo c4"><label>&nbsp;</label><div class="tar-sem-form" id="semF"></div></div>' +
      U.campo({ name: 'fecha_apertura', label: 'Apertura', t: 'date', valor: v0.fecha_apertura, c: 'c3' }) +
      U.campo({ name: 'fecha_inicio', label: 'Inicio', t: 'date', valor: v0.fecha_inicio, c: 'c3' }) +
      U.campo({ name: 'fecha_limite', label: 'Fecha límite', t: 'date', valor: v0.fecha_limite, c: 'c3', ayuda: 'Para el semáforo y el correo diario' }) +
      U.campo({ name: 'fecha_cierre', label: 'Cierre', t: 'date', valor: v0.fecha_cierre, c: 'c3' }) +
      U.campo({ name: 'oc', label: 'OC del cliente', valor: v0.oc, c: 'c3', ph: 'Si aplica' }) +
      '</div>' + (pre.correo ? '<p class="ic-alerta chica tb-del-correo">✉ Al guardar, la bitácora de la tarea queda con el correo: <b>' + esc(IC.outlook.textoNota(pre.correo.m, pre.correo.carpeta)) + '</b></p>' : '') + bitacoraHtml(v0, nueva) + seccionAgenda(t) + '<div class="ic-acciones">' + (nueva || !esAdmin() ? '' : '<button type="button" class="ic-btn peligro" id="tDel" style="margin-right:auto">Eliminar</button>') +
      '<button type="button" class="ic-btn sec" id="tNo">Cancelar</button>' + (cerrada(v0) ? '' : '<button type="button" class="ic-btn sec" id="tAg">' + 'Guardar y agendar' + '</button>') + '<button class="ic-btn" id="tOk">Guardar</button></div></form>', (cu) => {
      const f = cu.querySelector('#fTar');
      const sem = () => { const v = U.leerForm(f); cu.querySelector('#semF').innerHTML = chipSem({ estado: v.estado, fecha_limite: v.fecha_limite }) + (textoDias({ estado: v.estado, fecha_limite: v.fecha_limite }) ? ' <small>' + esc(textoDias({ estado: v.estado, fecha_limite: v.fecha_limite })) + '</small>' : ''); };
      const verAyuda = () => { cu.querySelector('#ayCat').textContent = ayudaCat(f.categoria.value) || (f.categoria.value ? '' : 'Elija la categoría que mejor describe la tarea.'); };
      f.categoria.addEventListener('change', verAyuda); verAyuda();
      const verAyEst = () => { cu.querySelector('#ayEst').textContent = CFG.ayudaEstados[f.estado.value] || ''; };
      f.estado.addEventListener('change', verAyEst); verAyEst();
      f.addEventListener('input', sem); f.addEventListener('change', (e) => {
        if (e.target.name === 'estado' && CFG.cerrados.indexOf(e.target.value) >= 0) { if (!f.fecha_cierre.value) f.fecha_cierre.value = hoy(); if (e.target.value !== 'Cancelada') f.progreso.value = 100; }
        sem();
      });
      sem();
      montarBitacora(cu, f, t);
      cu.querySelector('#tNo').onclick = U.cerrarModal;
      const bDel = cu.querySelector('#tDel');
      if (bDel) bDel.onclick = async () => {
        U.cerrarModal();
        if (!(await U.confirmar('Eliminar tarea', '«' + resumir(t.item, 80) + '» se eliminará definitivamente. No se puede deshacer.', 'Eliminar', true))) { formTarea(t, alGuardar); return; }
        try { await G.eliminar('TAR_Tareas', t._id); U.aviso('Tarea eliminada', 'ok'); } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
        await cargar(); alGuardar();
      };
      let agendar = false;
      const bAg = cu.querySelector('#tAg'); if (bAg) bAg.onclick = () => { agendar = true; f.requestSubmit(); };
      const bRp = cu.querySelector('#tRep'); if (bRp) bRp.onclick = () => { U.cerrarModal(); formReprogramar(t, alGuardar); };
      f.onsubmit = async (e) => {
        e.preventDefault();
        const v = U.leerForm(f);
        const errores = {}; if (!v.cliente_id) errores.cliente_id = 'Elija el cliente'; if (!String(v.item || '').trim()) errores.item = 'Escriba la tarea';
        const agV = t ? agendaVigente(t) : null, enAgenda = agV && ['CANCELADO', 'REPROGRAMADO', 'EJECUTADO'].indexOf(agV.estado) < 0;
        if (enAgenda && v.fecha_inicio && v.fecha_inicio !== agV.fecha && App.festivos[v.fecha_inicio]) errores.fecha_inicio = 'Es festivo: la actividad agendada no se puede mover a ese día';
        if (Object.keys(errores).length) { U.marcarErrores(f, errores); return; }
        let bit = String(v.bitacora || '').trim();
        if (String(v.nota || '').trim()) bit = lineaBit(v.tipo_nota, v.nota) + (bit ? '\n' + bit : '');   // comentario escrito y no agregado: entra al guardar
        const notaCorreo = pre.correo ? IC.outlook.textoNota(pre.correo.m, pre.correo.carpeta) : '';
        if (notaCorreo) bit = lineaBit('', notaCorreo) + (bit ? '\n' + bit : '');
        const resp = v.responsable_id === '__ANTES__' ? { nombre: v0.responsable, Title: '' } : persona(v.responsable_id);
        const campos = { cliente_id: v.cliente_id, cliente_nombre: nombreCliente(v.cliente_id), plan: v.plan, item: v.item.trim(), categoria: v.categoria, responsable: resp ? resp.nombre : '', responsable_id: resp ? resp.Title : '',
          prioridad: v.prioridad, estado: v.estado, progreso: Math.max(0, Math.min(100, Number(v.progreso) || 0)), fecha_apertura: v.fecha_apertura, fecha_inicio: v.fecha_inicio,
          fecha_limite: v.fecha_limite, fecha_cierre: v.fecha_cierre, bitacora: bit, oc: String(v.oc || '').trim() };
        if (!campos.oc && !(t && t.oc)) delete campos.oc;   // sin OC: no se envía (la columna puede no existir aún)
        try {
          let id = t ? t.Title : '';
          await U.conCarga(cu.querySelector(agendar ? '#tAg' : '#tOk'), async () => {
            if (nueva) {
              const n = await G.siguiente('TAR');
              campos.Title = id = 'T-' + pad(n, 4); campos.orden = n;
              Object.keys(campos).forEach((k) => { if (campos[k] === '' || campos[k] === null) delete campos[k]; });
              await guardarSeguro(() => G.crear('TAR_Tareas', campos), campos);
            } else {
              // Tarea agendada: la persona y la fecha de inicio se llevan a la actividad de la Programación
              const cambiosAg = {}, notas = [];
              if (enAgenda && resp && resp.Title && resp.Title !== agV.tecnico_id) { cambiosAg.tecnico_id = resp.Title; notas.push('persona ' + ((persona(agV.tecnico_id) || {}).nombre || '—') + ' → ' + resp.nombre); }
              if (enAgenda && v.fecha_inicio && v.fecha_inicio !== agV.fecha) { cambiosAg.fecha = v.fecha_inicio; notas.push('fecha ' + textoFecha(agV.fecha) + ' → ' + textoFecha(v.fecha_inicio)); }
              // Estado: la actividad refleja el estado de la tarea
              if (enAgenda && v.estado !== t.estado) {
                const est = v.estado === 'Finalizada' ? 'EJECUTADO' : v.estado === 'Cancelada' ? 'CANCELADO' : ESPERA_AG[v.estado] ? ESPERA_AG[v.estado] : esEsperaAg(agV.estado) ? 'PROGRAMADO' : '';
                if (est && est !== agV.estado) { cambiosAg.estado = est; notas.push('estado ' + (ESTADOS_AG[agV.estado] || agV.estado) + ' → ' + ESTADOS_AG[est]); }
              }
              // La nota nueva ya no se copia a las observaciones de la actividad: la Programación muestra la bitácora de la tarea
              if (notas.length) {
                cambiosAg.motivo_cambio = 'Cambio desde la tarea ' + t.Title;
                try { await G.actualizar('OPE_Actividades', agV._id, cambiosAg); }
                catch (e) { throw new Error('No se pudo actualizar la actividad ' + agV.Title + ' de la Programación: ' + U.mensajeError(e)); }
                if (window.IC && IC.outlook) IC.outlook.publicar([agV.Title]);   // Outlook: la cita toma la nueva persona, fecha o estado
                const d = new Date();
                campos.bitacora = pad(d.getDate(), 2) + '/' + pad(d.getMonth() + 1, 2) + '/' + String(d.getFullYear()).slice(2) + '. Agenda ' + agV.Title + ' actualizada: ' + notas.join('; ') + '.' + (campos.bitacora ? '\n' + campos.bitacora : '');
              }
              await guardarSeguro(() => G.actualizar('TAR_Tareas', t._id, campos, t._etag), campos);
            }
            // Comentario escrito y no agregado: además de la línea del resumen, queda como nota en la bitácora única
            if (String(v.nota || '').trim()) {
              try { await IC.bitacora.agregar({ tarea_id: id, tipo: v.tipo_nota, texto: v.nota, origen: 'Tarea', cliente: campos.cliente_nombre || '' }); }
              catch (e) { U.aviso('La tarea se guardó y el comentario quedó en su resumen, pero no en la bitácora única: ' + e.message, 'warn', 9000); }
            }
            // Tarea creada desde un correo: nota «Correo» con el enlace que abre el mensaje en Outlook
            if (notaCorreo) {
              try { await IC.bitacora.agregar({ tarea_id: id, texto: notaCorreo, origen: 'Correo', enlace: pre.correo.m.webLink || '', cliente: campos.cliente_nombre || '' }); }
              catch (e) { U.aviso('La tarea se creó, pero el enlace al correo no quedó en la bitácora: ' + e.message, 'warn', 9000); }
            }
          });
          U.cerrarModal(); U.aviso(nueva ? 'Tarea creada' : 'Tarea actualizada', 'ok');
          await Promise.all([cargar(), cargarAgenda()]);
          if (agendar) { const tt = App.tareas.find((x) => x.Title === id); if (tt) { formAgenda(tt, alGuardar); return; } }
          alGuardar();
        } catch (err) { agendar = false; U.aviso(U.mensajeError(err), 'err', 8000); }
      };
    });
  }

  // Si la lista aún no tiene las columnas nuevas (responsable_id, agenda), guarda sin ellas y avisa
  async function guardarSeguro(fn, campos) {
    try { return await fn(); }
    catch (e) {
      const col = ['responsable_id', 'agenda', 'oc'].filter((k) => new RegExp('\\b' + k + '\\b', 'i').test(e.message) && k in campos);
      if (!col.length) throw e;
      col.forEach((k) => delete campos[k]);
      U.aviso('Falta actualizar la lista TAR_Tareas: abra el Instalador (Programacion/Instalador/) y haga clic en «Crear estructura». Se guardó sin ' + col.join(', ') + '.', 'warn', 9000);
      return await fn();
    }
  }

  // =====================================================================
  // AGENDA (Programación de Operaciones): de tarea a actividad y su estado
  // =====================================================================
  function seccionAgenda(t) {
    if (!t) return '';
    const L = agendaDe(t);
    return '<div class="tar-agenda"><b>Agenda (Programación de Operaciones)</b>' +
      (L.length ? '<table class="ic-tabla tar-mini"><tbody>' + L.map((a) => '<tr><td><a href="/ideascontrol/Programacion/" target="ic_programacion">' + esc(a.Title) + '</a></td><td>' + esc(textoFecha(a.fecha)) + (a.hora_inicio ? ' · ' + esc(a.hora_inicio) : '') + '</td><td>' + esc((persona(a.tecnico_id) || {}).nombre || a.tecnico_id || '') + '</td><td>' + esc(a.tipo || '') + '</td><td>' + esc(ESTADOS_AG[a.estado] || a.estado) + '</td></tr>').join('') + '</tbody></table>'
        + (agendaVigente(t) && ['EJECUTADO', 'CANCELADO', 'REPROGRAMADO'].indexOf(agendaVigente(t).estado) < 0 ? '<div style="margin-top:8px"><button type="button" class="ic-btn sec chico" id="tRep">↻ Reprogramar</button></div>' : '')
        : '<p class="sec" style="margin:4px 0 0">No está en la agenda. Ninguna agenda se crea sin una tarea: lo que requiere una fecha y una persona en la Programación (visitas, instalaciones, soporte…) se agenda desde aquí con «Guardar y agendar».</p>') + '</div>';
  }
  // Reprogramar: ventana pequeña con nueva fecha, persona y razón. La actividad queda «Reprogramado», se crea la nueva
  // (misma trazabilidad que en la Programación) y la tarea se actualiza con la razón en la bitácora.
  function formReprogramar(t, alGuardar) {
    const a = agendaVigente(t); if (!a) return;
    U.modal('Reprogramar ' + a.Title, '<form class="ic-form" id="fRp"><p class="sec" style="margin-top:0">' + esc(t.Title + ' · ' + (persona(a.tecnico_id) || {}).nombre + ' · ' + textoFecha(a.fecha)) + '</p><div class="ic-campos">' +
      U.campo({ name: 'fecha', label: 'Nueva fecha', t: 'date', valor: a.fecha >= hoy() ? a.fecha : sigHabil(hoy()), req: true, c: 'c5' }) +
      U.campo({ name: 'tecnico_id', label: 'Responsable', t: 'select', op: U.opcionesPersonal(App.personal, a.tecnico_id), valor: a.tecnico_id, req: true, c: 'c7' }) +
      U.campo({ name: 'razon', label: 'Razón (queda en la bitácora)', t: 'textarea', filas: 2, req: true, c: 'c12', ph: 'Ej.: el cliente pidió cambio de fecha' }) +
      '</div><div id="rpDisp"></div><div class="ic-acciones"><button type="button" class="ic-btn sec" id="rpNo">Volver</button><button class="ic-btn" id="rpOk">Reprogramar</button></div></form>', (cu) => {
      const f = cu.querySelector('#fRp');
      cu.querySelector('#rpNo').onclick = () => { U.cerrarModal(); formTarea(t, alGuardar); };
      const revisar = async () => {
        const v = U.leerForm(f), caja = cu.querySelector('#rpDisp');
        if (!v.fecha || !v.tecnico_id) { caja.innerHTML = ''; return; }
        if (App.festivos[v.fecha]) { caja.innerHTML = '<div class="ic-alerta chica">⛔ ' + esc(textoFecha(v.fecha)) + ' es festivo (' + esc(App.festivos[v.fecha]) + '): elija otra fecha.</div>'; return; }
        let suyas = [];
        try { suyas = (await G.items('OPE_Actividades', { filtro: "fields/fecha ge '" + v.fecha + "T00:00:00Z' and fields/fecha le '" + v.fecha + "T23:59:59Z'", top: 999 })).filter((x) => x.tecnico_id === v.tecnico_id && x.Title !== a.Title && activaAg(x) && !esEsperaAg(x.estado)); } catch (e) { /* sin conexión */ }
        const nom = (persona(v.tecnico_id) || {}).nombre || '';
        caja.innerHTML = (!habil(v.fecha) ? '<div class="ic-alerta chica">⚠ Fin de semana: requiere autorización del Director de Operaciones.</div>' : '') +
          (suyas.some((x) => x.tipo === 'AUS') ? '<div class="ic-alerta chica">⚠ ' + esc(nom) + ' tiene una ausencia ese día.</div>' : '') +
          (suyas.length ? '<div class="sec">Agenda de ' + esc(nom) + ' ese día:</div><ul class="tar-dia">' + suyas.map((x) => '<li>' + esc((x.hora_inicio || '—') + ' · ' + x.tipo + ' · ' + (x.cliente || '')) + '</li>').join('') + '</ul>' : '<div class="tar-disp-ok">✓ ' + esc(nom) + ' no tiene otras actividades ese día.</div>');
      };
      f.addEventListener('change', revisar); revisar();
      f.onsubmit = async (e) => {
        e.preventDefault();
        const v = U.leerForm(f), err = {};
        if (!v.fecha) err.fecha = 'Obligatorio'; else if (v.fecha < hoy()) err.fecha = 'No puede ser una fecha pasada'; else if (App.festivos[v.fecha]) err.fecha = 'Es festivo';
        if (!v.tecnico_id) err.tecnico_id = 'Obligatorio';
        if (!String(v.razon || '').trim()) err.razon = 'Escriba la razón';
        if (!U.marcarErrores(f, err)) return;
        const tc = persona(v.tecnico_id), razon = v.razon.trim();
        try {
          let nueva;
          await U.conCarga(cu.querySelector('#rpOk'), async () => {
            await G.actualizar('OPE_Actividades', a._id, { estado: 'REPROGRAMADO', motivo_cambio: razon + ' (desde la tarea ' + t.Title + ')' });
            const n = await G.siguiente('PRG');
            nueva = { Title: 'PRG-' + pad(n, 6), fecha: v.fecha, tecnico_id: v.tecnico_id, estado: 'PROGRAMADO', reprograma_de: a.Title, tar_id: t.Title };
            ['tipo', 'cliente', 'empresa_id', 'ciudad', 'equipos', 'hora_inicio', 'ticket_os', 'observaciones', 'origen', 'sitio', 'sede', 'pry_id', 'pry_tarea'].forEach((k) => { if (a[k] !== undefined && a[k] !== null && a[k] !== '') nueva[k] = a[k]; });
            await G.crear('OPE_Actividades', nueva);
            const d = new Date();
            const campos = { fecha_inicio: v.fecha, responsable: tc.nombre, responsable_id: tc.Title, agenda: [t.agenda, nueva.Title].filter(Boolean).join(';'),
              bitacora: pad(d.getDate(), 2) + '/' + pad(d.getMonth() + 1, 2) + '/' + String(d.getFullYear()).slice(2) + '. Reprogramada: ' + a.Title + ' → ' + nueva.Title + ' · ' + textoFecha(v.fecha) + ' · ' + tc.nombre + '. Razón: ' + razon + (t.bitacora ? '\n' + t.bitacora : '') };
            if (!cerrada(t)) campos.estado = 'Programada';
            await guardarSeguro(() => G.actualizar('TAR_Tareas', t._id, campos), campos);
          });
          U.cerrarModal(); U.aviso('Reprogramada: ' + nueva.Title + ' para ' + tc.nombre + ' el ' + textoFecha(v.fecha), 'ok', 7000);
          if (window.IC && IC.outlook) IC.outlook.publicar([a.Title, nueva.Title]);   // Outlook: se cancela la cita anterior y se invita a la nueva
          await Promise.all([cargar(), cargarAgenda()]); alGuardar();
        } catch (err2) { U.aviso(U.mensajeError(err2), 'err', 9000); }
      };
    });
  }
  async function formAgenda(t, alGuardar) {
    const tipos = App.tipos;
    if (!App.personal.length || !tipos.length) { U.aviso('No se pudo leer el personal o los tipos de actividad de la Programación.', 'err', 8000); alGuardar(); return; }
    const resp = persona(t.responsable_id) || personaPorNombre(t.responsable);
    const emp = await G.items('MAE_Empresas', { filtro: "fields/Title eq '" + String(t.cliente_id || '').replace(/'/g, "''") + "'" }).then((r) => r[0]).catch(() => null);
    const f0 = t.fecha_inicio && t.fecha_inicio >= hoy() ? t.fecha_inicio : sigHabil(hoy());
    U.modal('Agendar ' + t.Title + ' en la Programación', '<form class="ic-form" id="fAg"><p class="sec" style="margin-top:0">' + esc(t.cliente_nombre + ' · ' + resumir(t.item, 120)) + '</p><div class="ic-campos">' +
      U.campo({ name: 'tecnico_id', label: 'Persona', t: 'select', op: U.opcionesPersonal(App.personal, resp ? resp.Title : ''), valor: resp ? resp.Title : '', req: true, c: 'c6' }) +
      U.campo({ name: 'tipo', label: 'Tipo de actividad', t: 'select', op: tipos.map((x) => [x.Title, x.nombre + ' (' + x.Title + ')']), req: true, c: 'c6' }) +
      U.campo({ name: 'fecha', label: 'Fecha', t: 'date', valor: f0, req: true, c: 'c4' }) +
      U.campo({ name: 'hora_inicio', label: 'Hora inicio', t: 'time', c: 'c4' }) +
      U.campo({ name: 'ciudad', label: 'Ciudad', valor: emp && emp.ciudad ? emp.ciudad : '', req: true, c: 'c4' }) +
      U.campo({ name: 'observaciones', label: 'Observaciones para la persona', t: 'textarea', filas: 2, valor: 'Tarea ' + t.Title + ': ' + resumir(t.item, 300), c: 'c12' }) + '</div>' +
      '<div id="agDisp"></div><p class="sec">Queda en la Programación como «Programado» y enlazada con esta tarea. Desde allá se confirma, reprograma o marca ejecutada; su estado se ve en la tarea.</p>' +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="agNo">Ahora no</button><button class="ic-btn" id="agOk">Agendar</button></div></form>', (cu) => {
      const f = cu.querySelector('#fAg'); let avisos = [];
      cu.querySelector('#agNo').onclick = () => { U.cerrarModal(); alGuardar(); };
      // Disponibilidad: día hábil, habilidad, ausencias y lo que la persona ya tiene ese día
      const revisar = async () => {
        const v = U.leerForm(f), caja = cu.querySelector('#agDisp'); avisos = [];
        if (!v.fecha || !v.tecnico_id) { caja.innerHTML = ''; return; }
        const tc = persona(v.tecnico_id);
        if (App.festivos[v.fecha]) { caja.innerHTML = '<div class="ic-alerta chica">⛔ El ' + esc(textoFecha(v.fecha)) + ' es festivo (' + esc(App.festivos[v.fecha]) + '): no se puede agendar. Elija otra fecha.</div>'; avisos = ['FESTIVO']; return; }
        if (!habil(v.fecha)) avisos.push('El ' + textoFecha(v.fecha) + ' es fin de semana: requiere autorización del Director de Operaciones.');
        if (tc && v.tipo && String(tc.habilidades || '').toUpperCase().split(/[;,\s]+/).indexOf(v.tipo) < 0) avisos.push(tc.nombre + ' no tiene la habilidad ' + v.tipo + ' en la matriz.');
        let suyas = [];
        try {
          const d = await G.items('OPE_Actividades', { filtro: "fields/fecha ge '" + v.fecha + "T00:00:00Z' and fields/fecha le '" + v.fecha + "T23:59:59Z'", top: 999 });
          suyas = d.filter((a) => a.tecnico_id === v.tecnico_id && activaAg(a));
          if (suyas.some((a) => a.tipo === 'AUS')) avisos.push((tc ? tc.nombre : 'La persona') + ' tiene una ausencia ese día.');
          const otras = suyas.filter((a) => a.tipo !== 'AUS' && a.tipo !== 'OFI');
          if (otras.length) avisos.push((tc ? tc.nombre : 'La persona') + ' ya tiene ' + otras.length + ' actividad(es) ese día.');
        } catch (e) { avisos.push('No se pudo revisar la agenda de ese día: ' + U.mensajeError(e)); }
        caja.innerHTML = (avisos.length ? '<div class="ic-alerta chica">⚠ ' + avisos.map(esc).join('<br>⚠ ') + '</div>' : '<div class="tar-disp-ok">✓ Disponible: sin cruces en la agenda ese día.</div>') +
          (suyas.length ? '<div class="sec">Agenda de ' + esc(tc ? tc.nombre : '') + ' el ' + esc(textoFecha(v.fecha)) + ':</div><ul class="tar-dia">' + suyas.map((a) => '<li>' + esc((a.hora_inicio || '—') + ' · ' + a.tipo + ' · ' + (a.cliente || '') + ' (' + (ESTADOS_AG[a.estado] || a.estado) + ')') + '</li>').join('') + '</ul>' : '');
      };
      f.addEventListener('change', revisar); revisar();
      f.onsubmit = async (e) => {
        e.preventDefault();
        const v = U.leerForm(f), err = {};
        ['tecnico_id', 'tipo', 'fecha', 'ciudad'].forEach((k) => { if (!v[k]) err[k] = 'Obligatorio'; });
        if (v.fecha && v.fecha < hoy()) err.fecha = 'No puede ser una fecha pasada';
        if (v.fecha && App.festivos[v.fecha]) err.fecha = 'Es festivo (' + App.festivos[v.fecha] + '): no se puede agendar';
        if (!U.marcarErrores(f, err)) return;
        await revisar();
        if (avisos.length && !(await U.confirmar('Agendar con avisos', avisos.join('\n') + '\n\n¿Agendarla de todas formas?', 'Agendar'))) { formAgenda(t, alGuardar); return; }
        try {
          let fila;
          await U.conCarga(cu.querySelector('#agOk'), async () => {
            const n = await G.siguiente('PRG');
            fila = { Title: 'PRG-' + pad(n, 6), fecha: v.fecha, tecnico_id: v.tecnico_id, tipo: v.tipo, cliente: t.cliente_nombre, empresa_id: t.cliente_id === 'INTERNO' ? '' : t.cliente_id, ciudad: v.ciudad,
              hora_inicio: v.hora_inicio, estado: 'PROGRAMADO', observaciones: v.observaciones, origen: 'TAREA', tar_id: t.Title, oc: t.oc || '' };
            Object.keys(fila).forEach((k) => { if (fila[k] === '' || fila[k] == null) delete fila[k]; });
            try { await G.crear('OPE_Actividades', fila); }
            catch (e2) {
              if (fila.oc && /\boc\b/i.test(e2.message)) { delete fila.oc; await G.crear('OPE_Actividades', fila); U.aviso('La actividad se agendó sin la OC: falta la columna «oc» en la agenda (Instalador › «Crear estructura»).', 'warn', 9000); }
              else if (/tar_id/i.test(e2.message)) throw new Error('Falta actualizar las listas: abra el Instalador (Programacion/Instalador/) y haga clic en «Crear estructura».');
              else throw e2;
            }
            const d = new Date(), nota = pad(d.getDate(), 2) + '/' + pad(d.getMonth() + 1, 2) + '/' + String(d.getFullYear()).slice(2) + '. Agendada en la Programación: ' + fila.Title + ' · ' + v.tipo + ' · ' + persona(v.tecnico_id).nombre + ' · ' + textoFecha(v.fecha);
            const campos = { bitacora: nota + (t.bitacora ? '\n' + t.bitacora : ''), agenda: [t.agenda, fila.Title].filter(Boolean).join(';') };
            if (t.estado === 'Abierta') campos.estado = 'Programada';
            if (!t.fecha_inicio) campos.fecha_inicio = v.fecha;
            await guardarSeguro(() => G.actualizar('TAR_Tareas', t._id, campos), campos);
          });
          U.cerrarModal(); U.aviso(t.Title + ' agendada: ' + fila.Title + ' para ' + persona(v.tecnico_id).nombre + ' el ' + textoFecha(v.fecha), 'ok', 7000);
          if (window.IC && IC.outlook) IC.outlook.publicar([fila.Title]);   // Outlook: invitación al calendario de la persona
          await Promise.all([cargar(), cargarAgenda()]); alGuardar();
        } catch (err2) { U.aviso(U.mensajeError(err2), 'err', 9000); }
      };
    });
  }

  // =====================================================================
  // EXCEL: exportar e importar (formato del «Plan de Trabajo» por cliente)
  // =====================================================================
  function cargarXLSX() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar la librería de Excel.')); document.head.appendChild(s); });
  }
  const serial = (d) => d ? Math.round((new Date(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5) : '';
  async function exportar(L) {
    await cargarXLSX();
    const filas = L.map((t) => ({ ID: t.Title, Cliente: t.cliente_nombre, Plan: t.plan || '', Item: t.item, 'Categoría': t.categoria || '', Responsable: nombreResp(t), Prioridad: t.prioridad || '', Estado: t.estado || '',
      'Fecha Apertura': serial(t.fecha_apertura), 'Fecha Inicio': serial(t.fecha_inicio), 'Fecha Limite': serial(t.fecha_limite), 'Fecha Cierre': serial(t.fecha_cierre),
      'Dias Restantes / Atraso': cerrada(t) || !t.fecha_limite ? '' : difDias(t.fecha_limite, hoy()), '% Progreso': (t.progreso || 0) / 100, Semaforo: SEM[semaforo(t)][0], 'Comentarios / Bitacora': t.bitacora || '' }));
    const ws = XLSX.utils.json_to_sheet(filas);
    const rango = XLSX.utils.decode_range(ws['!ref']);
    for (let r = 1; r <= rango.e.r; r++) {
      ['I', 'J', 'K', 'L'].forEach((col) => { const cel = ws[col + (r + 1)]; if (cel && cel.v !== '') { cel.t = 'n'; cel.z = 'dd/mm/yyyy'; } });
      const p = ws['N' + (r + 1)]; if (p) p.z = '0%';
    }
    ws['!cols'] = [8, 30, 24, 60, 14, 18, 9, 18, 12, 12, 12, 12, 10, 9, 16, 60].map((w) => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Plan de Trabajo');
    const cli = App.filtro.cliente ? nombreCliente(App.filtro.cliente).replace(/[^\wÁÉÍÓÚÑáéíóúñ ]+/g, '').trim().replace(/\s+/g, '_') : 'Todos_los_clientes';
    XLSX.writeFile(wb, 'Plan_de_Trabajo_' + cli + '_' + hoy() + '.xlsx');
  }
  function fechaExcel(v) {
    if (v === '' || v === null || v === undefined) return '';
    if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 864e5)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1, 2) + '-' + pad(d.getUTCDate(), 2); }
    const s = String(v).trim(), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/), m2 = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m2) return m2[0]; if (m) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad(m[2], 2) + '-' + pad(m[1], 2);
    return '';
  }
  // =====================================================================
  // CATEGORÍAS (solo Dirección): crear, editar, ordenar y desactivar. No se borran: las tareas antiguas conservan su categoría.
  // =====================================================================
  function vistaCategorias(c) {
    const uso = {}; App.tareas.forEach((t) => { if (t.categoria) uso[t.categoria] = (uso[t.categoria] || 0) + 1; });
    const L = catsBase();
    let aviso = '';
    if (!App.catsLista) aviso = '<div class="ic-alerta" style="margin-bottom:14px"><b>Falta crear la lista de categorías.</b> Abra el <a href="/ideascontrol/Programacion/Instalador/" target="_blank">Instalador de Programación</a>, haga clic en «Crear estructura» y vuelva a esta pantalla. Mientras tanto se usan las categorías de siempre.</div>';
    else if (!App.cats.length) aviso = '<div class="ic-alerta" style="margin-bottom:14px">La lista de categorías está vacía. <button class="ic-btn chico" id="bSembrar">Cargar las ' + CFG.categorias.length + ' categorías actuales</button></div>';
    c.innerHTML = '<div class="ic-barra"><div><h1 class="ic-titulo">Categorías de tareas</h1><p class="ic-subtitulo" style="margin:0">Las categorías activas aparecen al crear o editar una tarea, con su descripción como ayuda. Una categoría desactivada ya no se ofrece, pero las tareas que la tienen la conservan.</p></div>' +
      (App.catsLista && App.cats.length ? '<button class="ic-btn" id="bNuevaCat">+ Nueva categoría</button>' : '') + '</div>' + aviso +
      '<div class="ic-tabla-caja"><table class="ic-tabla"><thead><tr><th style="width:70px">Orden</th><th>Categoría</th><th>Descripción (ayuda)</th><th style="width:90px">Tareas</th><th style="width:100px">Estado</th><th style="width:90px"></th></tr></thead><tbody>' +
      L.map((x, i) => '<tr' + (x.estado === 'INACTIVO' ? ' style="opacity:.55"' : '') + '><td>' + esc(x.orden) + '</td><td><b>' + esc(x.nombre) + '</b></td><td>' + esc(x.descripcion) + '</td><td>' + (uso[x.nombre] || 0) + '</td>' +
        '<td>' + (x.estado === 'INACTIVO' ? 'Inactiva' : 'Activa') + '</td><td>' + (x._id ? '<button class="ic-btn sec chico" data-cat="' + i + '">Editar</button>' : '') + '</td></tr>').join('') +
      '</tbody></table></div>';
    const bs = U.$('#bSembrar', c);
    if (bs) bs.onclick = () => U.conCarga(bs, async () => {
      try { for (const [i, k] of CFG.categorias.entries()) await G.crear('TAR_Categorias', { Title: k[0], descripcion: k[1], orden: (i + 1) * 10, estado: 'ACTIVO' }); await cargarCategorias(); U.aviso('Categorías cargadas', 'ok'); vistaCategorias(c); }
      catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
    });
    const bn = U.$('#bNuevaCat', c); if (bn) bn.onclick = () => formCategoria(c, null);
    c.querySelectorAll('[data-cat]').forEach((b) => { b.onclick = () => formCategoria(c, L[Number(b.dataset.cat)]); });
  }
  function formCategoria(c, x) {
    const nueva = !x, sig = (catsBase().reduce((m, k) => Math.max(m, k.orden), 0) || 0) + 10;
    x = x || { nombre: '', descripcion: '', orden: sig, estado: 'ACTIVO' };
    const usadas = App.tareas.filter((t) => t.categoria === x.nombre).length;
    U.modal(nueva ? 'Nueva categoría' : 'Editar categoría',
      '<form id="fCat" class="ic-form" autocomplete="off"><div class="ic-campos">' +
      U.campo({ name: 'nombre', label: 'Nombre', req: true, valor: x.nombre, c: 'c8', ph: 'Ej.: Terminación de contrato' }) +
      U.campo({ name: 'orden', label: 'Orden', modo: 'numeric', valor: String(x.orden), c: 'c4' }) +
      U.campo({ name: 'descripcion', label: 'Descripción (se muestra como ayuda al elegirla)', t: 'textarea', valor: x.descripcion, c: 'c12' }) +
      U.campo({ name: 'estado', label: 'Estado', t: 'select', op: [['ACTIVO', 'Activa'], ['INACTIVO', 'Inactiva (ya no se ofrece)']], valor: x.estado, vacio: false, c: 'c6' }) +
      (!nueva && usadas ? '<p class="ic-conteo c12" style="margin:0">' + usadas + ' tarea(s) usan esta categoría. Si cambia el nombre, también se actualizan.</p>' : '') +
      '</div><div class="ic-acciones"><button type="button" class="ic-btn sec" id="cCancel">Cancelar</button><button class="ic-btn" id="cGuardar">Guardar</button></div></form>', (cu) => {
    const f = cu.querySelector('#fCat');
    cu.querySelector('#cCancel').onclick = () => U.cerrarModal();
    f.onsubmit = (e) => { e.preventDefault(); U.conCarga(cu.querySelector('#cGuardar'), async () => {
      const nombre = f.nombre.value.trim().replace(/\s+/g, ' ');
      if (!nombre) { U.aviso('Escriba el nombre de la categoría', 'err'); return; }
      if (catsBase().some((k) => k !== x && U.norm(k.nombre) === U.norm(nombre))) { U.aviso('Ya existe una categoría con ese nombre', 'err'); return; }
      const campos = { Title: nombre, descripcion: f.descripcion.value.trim(), orden: Number(f.orden.value) || sig, estado: f.estado.value };
      try {
        if (nueva) await G.crear('TAR_Categorias', campos);
        else {
          await G.actualizar('TAR_Categorias', x._id, campos);
          if (nombre !== x.nombre) for (const t of App.tareas.filter((t) => t.categoria === x.nombre)) await G.actualizar('TAR_Tareas', t._id, { categoria: nombre });
        }
        await Promise.all([cargarCategorias(), nueva || nombre === x.nombre ? null : cargar()]);
        U.cerrarModal(); U.aviso(nueva ? 'Categoría creada: ' + nombre : 'Categoría guardada', 'ok'); vistaCategorias(c);
      } catch (e2) { U.aviso(U.mensajeError(e2), 'err', 8000); }
    }); };
    });
  }

  function vistaImportar(c) {
    c.innerHTML = '<h1 class="ic-titulo">Importar un plan de trabajo</h1><p class="ic-subtitulo">Suba un Excel con la hoja «Plan de Trabajo» (como el de Papeles Nacionales): una fila por tarea con Item, Categoría, Responsable, Prioridad, Estado, fechas, % de progreso y comentarios. Las columnas calculadas (ID, días, semáforo) se ignoran: la app las calcula.</p>' +
      '<form class="ic-form" id="fImp"><div class="ic-campos">' +
      U.campo({ name: 'cliente_id', label: 'Cliente al que pertenecen las tareas', t: 'select', op: opcionesClientes(''), req: true, c: 'c6' }) +
      U.campo({ name: 'plan', label: 'Plan / proyecto', c: 'c6', ph: 'Ej.: Implementación software T&A' }) +
      '<div class="ic-campo c12"><label for="fArch">Archivo de Excel</label><input type="file" id="fArch" accept=".xlsx,.xlsm,.xls"></div></div>' +
      '<div id="prev"></div><div class="ic-acciones"><button type="button" class="ic-btn" id="bImp" disabled>Importar tareas</button></div></form>';
    const f = c.querySelector('#fImp'); let filas = [];
    const leer = async () => {
      const file = c.querySelector('#fArch').files[0]; filas = []; c.querySelector('#bImp').disabled = true;
      if (!file) return;
      try {
        await cargarXLSX();
        const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
        const ws = wb.Sheets['Plan de Trabajo'] || wb.Sheets[wb.SheetNames.find((n) => /plan/i.test(n)) || wb.SheetNames[0]];
        const m = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        const iCab = m.findIndex((r) => r.some((x) => U.norm(x) === 'item'));
        if (iCab < 0) throw new Error('No se encontró la fila de encabezados (con la columna «Item»).');
        const cab = m[iCab].map((x) => U.norm(String(x)).replace(/[^a-z%]/g, ''));
        const col = (...n) => { for (const k of n) { const i = cab.findIndex((x) => x.indexOf(k) === 0); if (i >= 0) return i; } return -1; };
        const C = { item: col('item'), cat: col('categoria'), resp: col('responsable'), pri: col('prioridad'), est: col('estado'), ap: col('fechaapertura'), ini: col('fechainicio'), lim: col('fechalimite'), cie: col('fechacierre'), prog: col('%progreso', 'progreso', '%'), bit: col('comentarios', 'bitacora') };
        const val = (r, i) => (i >= 0 ? r[i] : '');
        const ya = new Set(App.tareas.filter((t) => t.cliente_id === f.cliente_id.value).map((t) => U.norm(t.item)));
        filas = m.slice(iCab + 1).filter((r) => String(val(r, C.item)).trim()).map((r) => {
          let est = String(val(r, C.est)).trim(); est = estadoEquiv(est); est = CFG.estados.find((e) => U.norm(e) === U.norm(est)) || (est ? est : 'Abierta');
          let pr = Number(val(r, C.prog)) || 0; if (pr > 0 && pr <= 1) pr = pr * 100;
          const pri = CFG.prioridades.find((p) => U.norm(p) === U.norm(val(r, C.pri))) || '';
          const o = { item: String(val(r, C.item)).trim(), categoria: equivalente(String(val(r, C.cat)).trim()), responsable: String(val(r, C.resp)).trim(), prioridad: pri, estado: est,
            fecha_apertura: fechaExcel(val(r, C.ap)), fecha_inicio: fechaExcel(val(r, C.ini)), fecha_limite: fechaExcel(val(r, C.lim)), fecha_cierre: fechaExcel(val(r, C.cie)), progreso: Math.round(pr), bitacora: String(val(r, C.bit)).trim() };
          o.repetida = ya.has(U.norm(o.item));
          return o;
        });
        const nuevas = filas.filter((x) => !x.repetida);
        c.querySelector('#prev').innerHTML = '<div class="ic-alerta chica">' + nuevas.length + ' tareas para importar' + (filas.length - nuevas.length ? ' · ' + (filas.length - nuevas.length) + ' ya existen para ese cliente y se omiten' : '') + '.</div>' +
          '<div class="ic-tabla-caja" style="max-height:320px;overflow:auto"><table class="ic-tabla"><thead><tr><th>Tarea</th><th>Categoría</th><th>Estado</th><th>Límite</th><th>Avance</th></tr></thead><tbody>' +
          filas.map((x) => '<tr' + (x.repetida ? ' style="opacity:.45"' : '') + '><td>' + esc(resumir(x.item, 90)) + (x.repetida ? ' <small>(ya existe)</small>' : '') + '</td><td>' + esc(x.categoria) + '</td><td>' + esc(x.estado) + '</td><td>' + esc(textoFecha(x.fecha_limite)) + '</td><td>' + x.progreso + ' %</td></tr>').join('') + '</tbody></table></div>';
        c.querySelector('#bImp').disabled = !nuevas.length || !f.cliente_id.value;
      } catch (e) { c.querySelector('#prev').innerHTML = '<p style="color:var(--ic-err)">No se pudo leer el archivo: ' + esc(e.message) + '</p>'; }
    };
    c.querySelector('#fArch').onchange = leer; f.cliente_id.onchange = leer;
    c.querySelector('#bImp').onclick = async () => {
      const nuevas = filas.filter((x) => !x.repetida), b = c.querySelector('#bImp');
      if (!f.cliente_id.value) { U.aviso('Elija el cliente', 'warn'); return; }
      try {
        await U.conCarga(b, async () => {
          let k = 0;
          for (const x of nuevas) {
            const n = await G.siguiente('TAR');
            const campos = Object.assign({ Title: 'T-' + pad(n, 4), orden: n, cliente_id: f.cliente_id.value, cliente_nombre: nombreCliente(f.cliente_id.value), plan: f.plan.value }, x);
            delete campos.repetida; Object.keys(campos).forEach((kk) => { if (campos[kk] === '' || campos[kk] === null) delete campos[kk]; });
            await G.crear('TAR_Tareas', campos); b.textContent = 'Importando ' + (++k) + ' de ' + nuevas.length + '…';
          }
        });
        U.aviso(nuevas.length + ' tareas importadas', 'ok', 6000);
        await cargar(); Object.assign(App.filtro, { cliente: f.cliente_id.value, estado: 'TODAS', semaforo: '', prioridad: '', categoria: '', q: '' }); location.hash = 'tareas';
      } catch (e) { U.aviso(U.mensajeError(e), 'err', 9000); }
    };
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
      App.usuario = { nombre: cuenta.name || email, email, iniciales: U.fmt.iniciales(cuenta.name || email) };
      await G.sitio(CFG.sitio.host, CFG.sitio.ruta);
      await Promise.all([cargar(), cargarClientes(), cargarPersonal(), cargarAgenda(), cargarCategorias()]);
      if (esAdmin()) await convertirCategorias();
      pintarEncabezado();
      U.enrutar({ '': () => vistaResumen(raiz), tareas: () => vistaTareas(raiz), pendientes: () => vistaPendientes(raiz), reportes: () => vistaReportes(raiz), importar: () => (esAdmin() ? vistaImportar(raiz) : vistaResumen(raiz)), categorias: () => (esAdmin() ? vistaCategorias(raiz) : vistaResumen(raiz)) }, marcarNav);
    } catch (e) {
      console.error(e);
      const falta = /No existe la lista TAR_/.test(e.message);
      U.pantalla(raiz, { logo: CFG.logo, titulo: falta ? 'Falta instalar la app' : 'No se pudo cargar la app',
        texto: falta ? 'La lista TAR_Tareas aún no existe en IC Apps. Abra el instalador (Programacion/Instalador/) y haga clic en «Crear estructura».' : U.mensajeError(e), boton: 'Reintentar', alClic: () => location.reload() });
    }
  }
  window.addEventListener('DOMContentLoaded', arrancar);
})();
