/* =====================================================================
   APP-100 · Portal de Ideas Control — inicio de sesión único y menú principal
   Usa la misma app de Entra ID que Comercial y Programación: al entrar aquí,
   las demás microapps abren sin pedir de nuevo la cuenta (mismo dominio).
   ===================================================================== */
(function () {
  const U = IC.ui, esc = U.esc;
  const ICO = {
    bi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/><path d="M16 8h3v3"/></svg>',
    mkt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    calc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15v3M8 18h4"/></svg>',
    agenda: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M7 14h2M11 14h2M15 14h2M7 18h2M11 18h2"/></svg>',
    ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v12" stroke-dasharray="2 2"/></svg>',
    comercial: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15h6"/></svg>',
    docs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5M8 7h8M8 11h6"/></svg>',
    encuesta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3 6.5 7 .9-5.2 4.8 1.4 7L12 17.8 5.8 21.2l1.4-7L2 9.4l7-.9z"/></svg>',
    novedad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="7" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 11l2 2 4-4"/></svg>',
    tareas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/></svg>',
    libro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/></svg>',
    talento: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V18h6v-1.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/></svg>',
    checklist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 2.5h6v3H9z"/><path d="M8.5 11l1.5 1.5 3-3M8.5 16.5l1.5 1.5 3-3M15 11.5h1M15 17h1"/></svg>',
    historico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 7v5l3 2"/></svg>',
    bono: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/><path d="M9 14.5 7.5 22 12 19.5 16.5 22 15 14.5"/><path d="M12 6v6M10 7.5h3a1.2 1.2 0 0 1 0 2.4h-2a1.2 1.2 0 0 0 0 2.4h3"/></svg>',
    acta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7"/><path d="M14 3v5h5"/><path d="M19 8v4"/><path d="M8 13h5M8 9h3"/><path d="M15 20c1.2-1.6 2-2.8 3-2.8.8 0 .6 1.4 1.4 1.4.5 0 1-.6 1.6-1.4"/></svg>',
    sitio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
  };
  const DATOS = { SHAREPOINT: ['SharePoint', 'sp'], GITHUB: ['GitHub · público', 'gh'], POWERAPPS: ['Power Apps', 'pa'], EXTERNA: ['Sitio externo ↗', 'ex'] };

  let cuenta = null, acceso = {}, catalogo = {}, hoy = null;
  const ventanas = {};
  let pendientes = 0;

  function encabezado() {
    const nombre = cuenta.name || cuenta.username;
    document.getElementById('encabezado').innerHTML =
      '<a href="#"><img class="logo" src="' + CFG.logo + '" alt="Ideas Control"></a>' +
      '<div class="app-nombre"><b>Portal de Ideas Control</b><span>Ideas Control Equipos y Soluciones S.A.S.</span></div><div class="espacio"></div>' +
      '<div class="ic-user"><div class="datos"><b>' + esc(nombre) + '</b><span>' + esc(cuenta.username) + '</span></div>' +
      '<div class="ic-avatar">' + esc(U.fmt.iniciales(nombre)) + '</div><button class="ic-btn sec chico" id="btnSalir">Salir</button></div>';
    document.getElementById('encabezado').hidden = false;
    document.getElementById('btnSalir').onclick = () => { if (IC.portal && IC.portal.avisarSalida) IC.portal.avisarSalida(); IC.auth.salir(); };
  }
  function saludo() { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'; }

  // Apps que ya leen la Matriz de permisos (fase 1); las demás se conectan en la fase 2
  const CONECTADAS = ['APP-106', 'APP-107', 'APP-120', 'APP-121', 'APP-122'];
  function pintar(raiz) {
    const oficina = esOficina();
    const apps = APPS.map((a) => {
      const c = catalogo[a.id] || {};
      const url = a.fija ? a.url : (c.url || a.url);
      const datos = /sharepoint\.com/i.test(url || '') ? 'SHAREPOINT' : a.datos;   // p. ej. Gestión documental ya movida a SharePoint
      return Object.assign({}, a, { url, datos, nota: datos === a.datos ? a.nota : '', activa: !!url && !a.pronto });
    }).filter((a) => {
      const antes = !(a.acceso && acceso[a.acceso] === false) && !(a.soloOficina && !oficina) &&
        !(a.solo && a.solo.indexOf(String(cuenta.username || '').toLowerCase()) < 0);   // solo: apps de uso personal
      if (!IC.permisos.activa()) return antes;
      // Matriz activa: se ve la tarjeta si tiene al menos una opción de la app. Las apps que aún no leen la matriz
      // (fase 2) solo se pueden quitar desde la matriz, no dar: dentro de la app siguen sus reglas anteriores.
      return IC.permisos.algunaDe(a.id) && (CONECTADAS.indexOf(a.id) >= 0 || antes);
    });
    const grupos = [];
    apps.forEach((a) => { if (grupos.indexOf(a.grupo) < 0) grupos.push(a.grupo); });
    let html = '<h1 class="ic-titulo">' + saludo() + ', ' + esc(String(cuenta.name || '').split(' ')[0]) + '</h1>' +
      '<p class="ic-subtitulo">Un espacio centralizado para acceder a las herramientas, recursos y soluciones que apoyan nuestra operación.</p>' +
      '<div id="hoy" class="pt-hoy">' + (hoy ? hoy : '') + '</div>';
    grupos.forEach((g) => {
      html += '<div class="ic-seccion">' + esc(g) + '</div><div class="ic-grid">';
      apps.filter((a) => a.grupo === g).forEach((a) => {
        const d = DATOS[a.datos] || ['', ''];
        const acc = a.acceso ? acceso[a.acceso] : null;     // undefined = verificando · false = sin acceso · texto = rol
        const externa = a.datos === 'POWERAPPS' || /^https?:/.test(a.url || '') && !/mykadosh\.com/.test(a.url);
        html += '<a class="ic-card ' + (a.color || '') + (a.activa ? '' : ' deshabilitada') + '" ' + (a.activa ? 'href="' + esc(a.url) + '"' + (externa ? ' target="_blank" rel="noopener"' : ' data-app="' + esc(a.id) + '"') : '') + '>' +
          (a.pronto ? '<span class="ic-badge">Próximamente</span>' : !a.activa ? '<span class="ic-badge">Sin dirección</span>' : '') +
          '<div class="icono">' + ICO[a.icono] + '</div><h3>' + esc(a.nombre) + '</h3><p>' + esc(a.texto) + '</p>' +
          '<div class="pt-meta"><span class="pt-datos ' + d[1] + '">' + esc(d[0]) + '</span>' + (typeof acc === 'string' ? '<span class="pt-rol">' + esc(acc) + '</span>' : '') + (a.id === 'APP-107' && pendientes ? '<span class="pt-pend">' + pendientes + ' por aprobar</span>' : '') + '<span class="pt-id">' + esc(a.id) + '</span></div>' +
          (a.nota && (!a.activa || a.datos === 'GITHUB') ? '<p class="pt-nota">' + esc(a.nota) + '</p>' : '') +
          '</a>';
      });
      html += '</div>';
    });
    const duenoAntes = (CFG.verSitios || []).indexOf(String(cuenta.username || '').toLowerCase()) >= 0;   // solo la Dirección de Operaciones
    const dueno = IC.permisos.activa() ? IC.permisos.puede('PORTAL.otros') && duenoAntes : duenoAntes;
    // Con la matriz activa, cada tarjeta de «Otros Procesos» también se da o se quita por separado
    const sitioVisible = (s) => !IC.permisos.activa() || !s.permiso || IC.permisos.algunaDe(s.permiso);
    // Otros Procesos: lo de la Dirección de Operaciones (solo dueño) + el Centro de herramientas para clientes (personal de oficina)
    const otros = (dueno ? CFG.sitios.filter(sitioVisible).map((s, i) =>
      '<a class="ic-card' + (i === 0 ? ' dorado' : '') + '" href="' + esc(s.url) + '" target="_blank" rel="noopener"><div class="icono">' + (i === 0 ? ICO.checklist || ICO.sitio : /Reflexiones/.test(s.nombre) ? ICO.libro || ICO.sitio : ICO.sitio) + '</div><h3>' + esc(s.nombre) + '</h3><p>' + esc(s.texto) + '</p></a>').join('') : '') +
      (oficina ? '<a class="ic-card teal" href="/ideascontrol/Herramientas/" target="_blank" rel="noopener"><div class="icono">' + ICO.tareas + '</div><h3>Centro de herramientas empresariales ↗</h3>' +
        '<p>Diagnósticos, calculadoras y soluciones de Tiempo y Asistencia para compartir con clientes. Se abre en una ventana nueva.</p></a>' : '');
    if (otros) html += '<div class="ic-seccion">Otros Procesos</div><div class="ic-grid">' + otros + '</div>';
    html += '<div class="ic-pie">' + CFG.app.id + ' · v' + CFG.app.version + ' · Las apps internas guardan sus datos en SharePoint (IC Apps) con la cuenta de Microsoft 365 de cada usuario.</div>';
    raiz.innerHTML = html;
    // Cada app interna se abre en su propia pestaña; si ya está abierta, se vuelve a ella
    raiz.querySelectorAll('a[data-app]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button !== 0) return;
        ev.preventDefault();
        const id = el.dataset.app, v = ventanas[id];
        if (v && !v.closed) { try { v.focus(); return; } catch (e) { } }
        ventanas[id] = window.open(el.getAttribute('href'), 'ic_' + id);
        if (!ventanas[id]) location.href = el.getAttribute('href');   // bloqueador de ventanas: se abre aquí
      });
    });
  }
  // Personal de oficina = tiene acceso a Comercial o un rol distinto de Técnico en la Programación.
  // Mientras se verifican los accesos (undefined) se muestra todo.
  function esOficina() {
    if (acceso.APP101 === undefined && acceso.APP106 === undefined && acceso.APP107 === undefined) return true;
    return !!acceso.APP101 || (!!acceso.APP106 && acceso.APP106 !== 'Técnico') || (!!acceso.APP107 && acceso.APP107 !== 'Técnico');
  }

  // Lecturas opcionales: si alguna falla, el portal igual muestra el menú
  async function complementar(raiz) {
    const email = String(cuenta.username || '').toLowerCase();
    try { await IC.graph.sitio(CFG.sitio.host, CFG.sitio.ruta); } catch (e) { U.aviso('No se pudo conectar con IC Apps: ' + U.mensajeError(e), 'warn', 7000); acceso = {}; return; }
    await IC.permisos.cargar(email);   // Matriz de permisos (si está activa, decide qué tarjetas se ven)
    const tareas = [
      IC.graph.items('SYS_Microapps').then((r) => { r.forEach((x) => { catalogo[x.Title] = x; }); }).catch(() => {}),
      IC.graph.items('SYS_Usuarios').then((r) => {
        const u = r.find((x) => String(x.email || '').toLowerCase() === email && x.estado === 'ACTIVO');
        acceso.APP101 = u ? (u.rol === 'ADMIN' ? 'Administrador' : 'Comercial') : false;
        // Calculadora de costos: Dirección de Operaciones, o en Comercial administrador / «Gestiona productos»
        acceso.APP110 = ['operaciones@ideascontrol.com', 'patricia@ideascontrol.com', 'margarita@ideascontrol.com'].indexOf(email) >= 0 ? 'Gestiona precios' : u && (u.rol === 'ADMIN' || u.gestiona_productos === true) ? 'Gestiona precios' : false;
      }).catch(() => { acceso.APP101 = false; acceso.APP110 = ['operaciones@ideascontrol.com', 'patricia@ideascontrol.com', 'margarita@ideascontrol.com'].indexOf(email) >= 0 ? 'Gestiona precios' : false; }),   // sin permiso sobre la lista = sin acceso a Comercial
      Promise.all([
        IC.graph.items('SYS_Accesos').catch(() => []),
        IC.graph.items('OPE_Tecnicos').catch(() => [])
      ]).then(([acc, tec]) => {
        const mios = acc.filter((x) => String(x.email || '').toLowerCase() === email && x.estado !== 'INACTIVO');
        const a = mios.find((x) => x.app_id === 'APP-106'), a7 = mios.find((x) => x.app_id === 'APP-107') || a;
        const t = tec.find((x) => String(x.email || '').toLowerCase() === email && x.estado !== 'INACTIVO');
        acceso.APP106 = a ? ({ ADMIN: 'Director de Operaciones', EDITOR: 'Programador', CONSULTA: 'Consulta' }[a.rol] || a.rol) : t ? 'Técnico' : false;
        // Novedades: Dirección (ADMIN) aprueba; los demás roles consultan; los técnicos solicitan
        acceso.APP107 = a7 ? (a7.rol === 'ADMIN' ? 'Dirección' : 'Consulta') : t ? 'Técnico' : false;
        // Proyectos: rol en SYS_Accesos (APP-114) o la Dirección de Operaciones; el resto del personal ve solo los proyectos donde tiene tareas
        const a14 = mios.find((x) => x.app_id === 'APP-114');
        acceso.APP114 = a14 ? ({ ADMIN: 'Administrador', EDITOR: 'Líder de proyecto', CONSULTA: 'Consulta' }[a14.rol] || a14.rol)
          : email === 'operaciones@ideascontrol.com' ? 'Administrador' : email === 'patricia@ideascontrol.com' ? 'Consulta' : t ? 'Responsable de tareas' : false;
        const a8 = mios.find((x) => x.app_id === 'APP-108') || a;
        acceso.APP108 = a8 && a8.rol === 'ADMIN' ? 'Administrador' : 'Personal IC';   // Talento: todo el personal la ve
        const extra = [];
        if (acceso.APP107 === 'Dirección') extra.push(IC.graph.items('NOV_Solicitudes', { filtro: "fields/estado eq 'SOLICITADA'" }).then((r) => { pendientes = r.length; }).catch(() => {}));
        if (acceso.APP106) extra.push(hoyEnOperacion(tec));
        return Promise.all(extra);
      }).catch(() => {})
    ];
    await Promise.all(tareas);
    pintar(raiz);
  }

  // Franja «Hoy en operación» (solo si el usuario tiene acceso a la Programación)
  async function hoyEnOperacion(tecnicos) {
    const d = new Date(), f = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const acts = (await IC.graph.items('OPE_Actividades', { filtro: "fields/fecha ge '" + f + "T00:00:00Z' and fields/fecha le '" + f + "T23:59:59Z'" }))
      .filter((a) => a.estado !== 'CANCELADO' && a.estado !== 'REPROGRAMADO');
    const nom = (id) => (tecnicos.find((t) => t.Title === id) || {}).nombre || id;
    const ofi = acts.filter((a) => a.tipo === 'OFI' && a.tecnico_id).map((a) => nom(a.tecnico_id));
    const vacio = acts.some((a) => a.tipo === 'OFI' && !a.tecnico_id);
    const campo = acts.filter((a) => a.tipo !== 'OFI' && a.tipo !== 'AUS');
    const habil = d.getDay() >= 1 && d.getDay() <= 5;
    hoy = '<div class="pt-hoy-caja"><b>Hoy en operación</b>' +
      '<span>Oficina: ' + (ofi.length ? esc(ofi.join(', ')) : vacio ? 'sin técnico (definido)' : habil ? '<em>⚠ sin técnico de turno</em>' : 'día no hábil') + '</span>' +
      '<span>En campo: ' + campo.length + ' actividad' + (campo.length === 1 ? '' : 'es') + '</span>' +
      '<a href="/ideascontrol/Programacion/#semana">Ver programación →</a></div>';
  }

  async function arrancar() {
    const raiz = document.getElementById('contenido');
    U.pantalla(raiz, { logo: CFG.logo, cargando: true, titulo: 'Cargando…', texto: 'Conectando con Microsoft 365' });
    try {
      cuenta = await IC.auth.iniciar(CFG.auth);
      // Apps que inician sesión a través del Portal (p. ej. Gestión documental): volver a ellas
      let volverUrl = null; try { volverUrl = sessionStorage.getItem('ic_volver_url'); } catch (e) { /* sin almacenamiento */ }
      if (cuenta && volverUrl && volverUrl.indexOf(location.origin + '/ideascontrol/') === 0) { sessionStorage.removeItem('ic_volver_url'); location.replace(volverUrl); return; }
      if (!cuenta) {
        U.pantalla(raiz, { logo: CFG.logo, titulo: 'Portal de Ideas Control', texto: 'Ingrese una sola vez con su cuenta de Microsoft de Ideas Control y abra desde aquí todas las microapps.', boton: 'Iniciar sesión', alClic: () => IC.auth.entrar() });
        return;
      }
      encabezado();
      pintar(raiz);
      complementar(raiz);
    } catch (e) {
      console.error(e);
      U.pantalla(raiz, { logo: CFG.logo, titulo: 'No se pudo cargar el portal', texto: U.mensajeError(e), boton: 'Reintentar', alClic: () => location.reload() });
    }
  }
  window.addEventListener('DOMContentLoaded', arrancar);
})();
