/* ==========================================================================
   APP-105 · Herramientas de Gestión documental — control de acceso
   Las herramientas (ruta del técnico, estructura de carpetas, mantenimiento,
   generador, evaluación e infografías) se abren desde Gestión documental
   (/ideascontrol/Documentacion/), que inicia sesión con la cuenta de Microsoft
   de Ideas Control y deja la marca «ic_doc_m365» por 12 horas.
   Sin esa marca, la página vuelve a Gestión documental y, al entrar, regresa aquí.
   Ya no existe usuario ni clave compartidos (el portal anterior se retiró el 2 dic 2026).
   ========================================================================== */
window.GDAuth = (function () {
  const CLAVE_M365 = 'ic_doc_m365', APP_DOCS = '/ideascontrol/Documentacion/';
  function sesionM365() {
    try { const s = JSON.parse(localStorage.getItem(CLAVE_M365) || 'null'); return s && s.vence > Date.now() ? s : null; } catch { return null; }
  }
  function cerrarSesion(redirigir = true) {
    try { localStorage.removeItem(CLAVE_M365); localStorage.removeItem('gd_sesion'); sessionStorage.removeItem('gd_sesion'); } catch { }
    if (redirigir) location.href = APP_DOCS;
  }
  function usuarioActual() {
    const m = sesionM365();
    return m ? { nombre: m.nombre || 'Personal IC', email: m.email, rol: 'consulta', areas: '*', m365: true } : null;
  }
  function proteger() {
    const u = usuarioActual();
    if (!u) {
      try { sessionStorage.setItem('ic_doc_volver', location.href); } catch { }
      location.replace(APP_DOCS);
      return null;
    }
    document.documentElement.classList.add('gd-auth-ok');
    return u;
  }
  function puedeVerArea(areaId) {
    const u = usuarioActual();
    return !!u && (u.areas === '*' || (u.areas || []).includes(areaId));
  }
  return { proteger, usuarioActual, puedeVerArea, cerrarSesion, MODO_DESARROLLO: false };
})();
