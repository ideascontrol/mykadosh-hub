/* =====================================================================
   APP-122 · Histórico de clientes
   Bitácora por cliente de todo lo registrado en las apps (operación, actas, Gestión de Clientes, proyectos y,
   para el área comercial, cotizaciones e interacciones) y su inventario instalado. Ver shared/js/historico.js.
   Rutas: #  (buscar cliente) · #EMP-0001 (histórico del cliente)
   Acceso: todo el personal de IC; con la Matriz activa, opción APP-122.abrir.
   Cotizaciones e interacciones: solo quien tiene Comercial (Matriz: alguna opción de APP-101; sin Matriz: usuario activo en SYS_Usuarios).
   ===================================================================== */
window.CFG = {
  app: { id: 'APP-122', nombre: 'Histórico de clientes', version: '0.1.0' },
  auth: { clientId: 'bfe1678b-5690-4aa5-8ce8-6c2522b2a7d0', tenantId: 'f947955a-8748-4cc4-a54b-61ad1d4b0ba7', redirectPath: '/ideascontrol/Portal/', scopes: ['User.Read', 'Sites.ReadWrite.All'] },
  sitio: { host: 'ideascontrolsas.sharepoint.com', ruta: '/sites/ICApps' },
  logo: '/ideascontrol/assets/ideascontrol.webp', dominio: '@ideascontrol.com'
};
(function () {
  const G = IC.graph, U = IC.ui, esc = U.esc, raiz = document.getElementById('contenido');
  const App = window.App = { usuario: null, empresas: [], comercial: false };
  let filtroTxt = '', filtroEst = 'CLIENTE';

  function encabezado() {
    const u = App.usuario;
    document.getElementById('encabezado').innerHTML =
      '<a href="#"><img class="logo" src="' + CFG.logo + '" alt="Ideas Control"></a>' +
      '<div class="app-nombre"><b>' + esc(CFG.app.nombre) + '</b><span>' + CFG.app.id + ' · v' + CFG.app.version + '</span></div><div class="espacio"></div>' +
      '<div class="ic-user">' + IC.portal.boton() + '<div class="datos"><b>' + esc(u.nombre) + '</b><span>' + esc(u.email) + '</span></div>' +
      '<div class="ic-avatar" title="' + esc(u.email) + '">' + esc(u.iniciales) + '</div><button class="ic-btn sec chico" id="btnSalir">Salir</button></div>';
    document.getElementById('encabezado').hidden = false;
    document.getElementById('btnSalir').onclick = () => IC.auth.salir();
  }

  function vistaLista() {
    raiz.innerHTML = '<h1 class="ic-titulo">Histórico de clientes</h1><p class="ic-subtitulo">Elige un cliente para ver su bitácora: instalaciones, mantenimientos, visitas, actas, tareas de Gestión de Clientes, proyectos' + (App.comercial ? ', cotizaciones' : '') + ' y su inventario instalado.</p>' +
      '<div class="hc-busca"><input type="search" id="q" placeholder="Buscar por razón social, NIT o código…" value="' + esc(filtroTxt) + '">' +
      '<select id="est"><option value="CLIENTE"' + (filtroEst === 'CLIENTE' ? ' selected' : '') + '>Clientes</option><option value=""' + (filtroEst === '' ? ' selected' : '') + '>Clientes y prospectos</option></select></div><div class="hc-lista" id="lst"></div>';
    const pintar = () => {
      const t = U.norm(filtroTxt);
      const l = App.empresas.filter((e) => (!filtroEst || e.estado_comercial === filtroEst) && (!t || U.norm([e.razon_social, e.nit, e.codigo_cliente, e.ciudad].join(' ')).indexOf(t) >= 0));
      raiz.querySelector('#lst').innerHTML = l.length ? '<div class="ic-tabla-caja"><table class="ic-tabla"><thead><tr><th>Cliente</th><th>NIT</th><th>Código</th><th>Ciudad</th></tr></thead><tbody>' +
        l.slice(0, 300).map((e) => '<tr data-id="' + esc(e.Title) + '"><td><b>' + esc(e.razon_social) + '</b>' + (e.estado_comercial !== 'CLIENTE' ? ' <span class="ic-tag">Prospecto</span>' : '') + '</td><td>' + esc(e.nit || '') + '</td><td>' + esc(e.codigo_cliente || '') + '</td><td>' + esc(e.ciudad || '') + '</td></tr>').join('') +
        '</tbody></table></div>' + (l.length > 300 ? '<p class="ic-vacio">Se muestran 300 de ' + l.length + '. Escribe para filtrar.</p>' : '') : '<div class="ic-vacio" style="padding:24px">Ningún cliente coincide.</div>';
      raiz.querySelectorAll('tr[data-id]').forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.id; }; });
    };
    const q = raiz.querySelector('#q'); q.oninput = () => { filtroTxt = q.value; pintar(); }; q.focus();
    raiz.querySelector('#est').onchange = (e) => { filtroEst = e.target.value; pintar(); };
    pintar();
  }

  function vistaCliente(id) {
    const e = App.empresas.find((x) => x.Title === id);
    if (!e) { raiz.innerHTML = '<a class="ic-volver" href="#">← Clientes</a><div class="ic-alerta">No se encontró el cliente ' + esc(id) + '.</div>'; return; }
    raiz.innerHTML = '<a class="ic-volver" href="#">← Clientes</a><div class="hc-cab"><div><h1 class="ic-titulo">' + esc(e.razon_social) + '</h1><div class="meta">' +
      [e.nit ? 'NIT ' + e.nit : '', e.codigo_cliente, e.ciudad, e.estado_comercial === 'CLIENTE' ? 'Cliente' : 'Prospecto'].filter(Boolean).map((x) => '<span>' + esc(x) + '</span>').join('') + '</div></div>' +
      (App.comercial ? '<a class="ic-btn sec" href="/ideascontrol/Clientes/#empresas/' + esc(e.Title) + '" target="_blank" rel="noopener">Ficha en Clientes</a>' : '') + '</div><div id="hst"></div>';
    IC.historico.render(raiz.querySelector('#hst'), e, { comercial: App.comercial });
  }

  async function esComercial(email) {
    if (email === IC.permisos.SIEMPRE) return true;
    if (IC.permisos.activa()) return IC.permisos.algunaDe('APP-101');
    try { const u = (await G.items('SYS_Usuarios', { top: 500 })).find((x) => String(x.email || '').toLowerCase() === email); return !!u && u.estado !== 'INACTIVO'; } catch (e) { return false; }
  }

  async function iniciar() {
    try { sessionStorage.setItem('ic_volver_url', location.href); } catch (e) { /* sin almacenamiento */ }
    try {
      const cuenta = await IC.auth.iniciar(CFG.auth);
      if (!cuenta) { U.pantalla(raiz, { logo: CFG.logo, titulo: CFG.app.nombre, texto: 'Ingresa con tu cuenta de Microsoft de Ideas Control.', boton: 'Iniciar sesión', alClic: () => IC.auth.entrar() }); return; }
      try { sessionStorage.removeItem('ic_volver_url'); } catch (e) { /* sin almacenamiento */ }
      const email = String(cuenta.username || '').toLowerCase();
      if (!email.endsWith(CFG.dominio)) { U.pantalla(raiz, { logo: CFG.logo, titulo: 'Sin acceso', texto: 'Esta app es para el personal de Ideas Control.', boton: 'Volver al portal', alClic: () => IC.portal.volver() }); return; }
      App.usuario = { nombre: cuenta.name || email, email, iniciales: U.fmt.iniciales(cuenta.name || email) };
      await G.sitio(CFG.sitio.host, CFG.sitio.ruta);
      await IC.permisos.cargar(email);
      if (IC.permisos.activa() && !IC.permisos.puede('APP-122.abrir')) { U.pantalla(raiz, { logo: CFG.logo, titulo: 'Sin acceso', texto: 'Tu cuenta no tiene acceso al Histórico de clientes. Pídelo a la Dirección de Operaciones.', boton: 'Volver al portal', alClic: () => IC.portal.volver() }); return; }
      const [emps, com] = await Promise.all([G.items('MAE_Empresas', { top: 5000 }), esComercial(email)]);
      App.empresas = emps.filter((e) => e.estado !== 'INACTIVO').sort((a, b) => String(a.razon_social).localeCompare(String(b.razon_social), 'es'));
      App.comercial = com;
      encabezado();
      const ruta = () => { const h = location.hash.replace(/^#/, ''); if (h) vistaCliente(decodeURIComponent(h)); else vistaLista(); window.scrollTo(0, 0); };
      window.addEventListener('hashchange', ruta); ruta();
    } catch (e) {
      console.error(e);
      U.pantalla(raiz, { logo: CFG.logo, titulo: 'No se pudo cargar la app', texto: U.mensajeError(e), boton: 'Reintentar', alClic: () => location.reload() });
    }
  }
  iniciar();
})();
