/* Mesa de Ayuda IC · ingreso del personal (Paso 3, 2312-MAN-OPE)
   El personal de IC entra con su cuenta Microsoft (Entra ID, solo inquilino IDEAS CONTROL SAS) a través de Supabase.
   Quién es agente y con qué rol lo dice la tabla public.agentes; la base lo vincula al primer ingreso (0007_ingreso_personal.sql).
   Aquí solo va la llave pública (publishable). Nunca la llave de servicio ni el secreto de Azure. */
(function () {
  const M = window.MESA;
  const vista = document.getElementById('vista');
  const cabDer = document.getElementById('cabDer');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const portal = () => (window.IC && IC.portal ? IC.portal.boton('btn sec') : '');

  if (!window.supabase || !window.supabase.createClient) {
    vista.innerHTML = '<div class="card"><h1>No se pudo cargar la Mesa</h1><p class="gris">Revisa tu conexión a internet y recarga la página (Ctrl + F5).</p></div>';
    return;
  }
  const sb = window.supabase.createClient(M.supabaseUrl, M.supabaseKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
  });

  // Error que devuelve Microsoft o Supabase en la dirección (por ejemplo, si la persona no acepta los permisos)
  function errorEnUrl() {
    const p = new URLSearchParams(location.search + '&' + location.hash.replace(/^#/, ''));
    const e = p.get('error_description') || p.get('error');
    if (e) history.replaceState(null, '', location.pathname);
    return e;
  }

  function nombreRol(p) {
    const r = [];
    if (p.rol === 'ADMIN') r.push('Administrador');
    if (p.es_director) r.push('Director de Operaciones');
    if (p.es_gerencia) r.push('Gerencia');
    if (!r.length) r.push('Técnico ' + (p.nivel || 'N1'));
    return r.join(' · ');
  }

  function pintarIngreso(msg) {
    cabDer.innerHTML = portal();
    vista.innerHTML =
      '<div class="card">' +
      '<h1>Ingreso del personal de IC</h1>' +
      '<p class="gris">Entra con tu cuenta de Microsoft de Ideas Control (@ideascontrol.com).</p>' +
      '<button type="button" class="btn" id="btnMs"><span class="ms"><i></i><i></i><i></i><i></i></span>Ingresar con Microsoft</button>' +
      (msg ? '<div class="aviso err-gen">' + esc(msg) + '</div>' : '') +
      '</div>' +
      '<p class="pie">¿Eres cliente? Reporta tu caso en <a href="reportar/">Reportar un caso</a>.</p>';
    document.getElementById('btnMs').onclick = async (ev) => {
      ev.currentTarget.disabled = true;
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'azure',
        options: { scopes: 'email', redirectTo: location.origin + location.pathname }
      });
      if (error) pintarIngreso('No se pudo abrir el ingreso de Microsoft: ' + error.message);
    };
  }

  function botonSalir() {
    const b = document.getElementById('btnSalir');
    if (b) b.onclick = async () => { b.disabled = true; await sb.auth.signOut(); pintarIngreso(); };
  }

  async function salirTodo() { await sb.auth.signOut(); location.replace(location.pathname); }

  function pintarAgente(p) {
    if (window.MesaApp) {
      return MesaApp.iniciar(sb, p, salirTodo).catch((e) => pintarSinAcceso(p, 'No se pudo abrir la Mesa: ' + esc(e && e.message ? e.message : e)));
    }
    cabDer.innerHTML = '<span><b>' + esc(p.nombre) + '</b> · ' + esc(nombreRol(p)) + '</span>' + portal() +
      '<button type="button" class="btn sec" id="btnSalir">Salir</button>';
    vista.innerHTML =
      '<div class="card">' +
      '<h1>Hola, ' + esc(String(p.nombre).split(' ')[0]) + '</h1>' +
      '<p class="gris">Entraste a la Mesa de Ayuda con tu cuenta de IC.</p>' +
      '<dl class="datos"><dt>Correo</dt><dd>' + esc(p.email) + '</dd><dt>Perfil</dt><dd>' + esc(nombreRol(p)) + '</dd></dl>' +
      '<p class="pie">La bandeja de casos se habilita en el siguiente paso.</p>' +
      '</div>';
    botonSalir();
  }

  function pintarSinAcceso(p, texto) {
    cabDer.innerHTML = portal() + '<button type="button" class="btn sec" id="btnSalir">Salir</button>';
    vista.innerHTML =
      '<div class="card">' +
      '<h1>Sin acceso a la Mesa</h1>' +
      '<p class="gris">' + texto + '</p>' +
      (p && p.email ? '<dl class="datos"><dt>Cuenta</dt><dd>' + esc(p.email) + '</dd></dl>' : '') +
      '</div>';
    botonSalir();
  }

  async function iniciar() {
    const errUrl = errorEnUrl();
    const { data } = await sb.auth.getSession();
    if (!data || !data.session) { pintarIngreso(errUrl ? 'Microsoft no completó el ingreso: ' + errUrl : ''); return; }
    const { data: p, error } = await sb.rpc('mi_perfil');
    if (error) { pintarIngreso('No se pudo leer tu perfil: ' + error.message); return; }
    if (p && p.tipo === 'AGENTE') return pintarAgente(p);
    if (p && p.tipo === 'CONTACTO') return pintarSinAcceso(p, 'Esta pantalla es para el personal de Ideas Control. Para reportar un caso usa <a href="reportar/">Reportar un caso</a>.');
    pintarSinAcceso(p, 'Tu cuenta no está registrada como personal de la Mesa. Pídele acceso al administrador (Director de Operaciones).');
  }

  iniciar().catch((e) => pintarIngreso('Ocurrió un error: ' + (e && e.message ? e.message : e)));
})();
