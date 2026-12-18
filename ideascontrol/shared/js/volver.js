/* =====================================================================
   IDEAS CONTROL · Volver al portal
   shared/js/volver.js — las microapps se abren desde el Portal en una pestaña
   nueva (window.name = "ic_<APP>"). Botón «← Portal» (regla del 18-dic-2026):
   1. Cierra la pestaña.
   2. Si el Portal está abierto en otra pestaña, el usuario queda en él.
   3. Si no está abierto, solo se cierra (no abre nada).
   Si el navegador no deja cerrar la pestaña (abierta a mano, no desde el Portal),
   muestra un aviso para cerrarla con la X, con un enlace al Portal por si lo necesita.
   ===================================================================== */
window.IC = window.IC || {};
IC.portal = (function () {
  const URL_PORTAL = '/ideascontrol/Portal/';
  const desdePortal = () => /^ic_/.test(window.name || '');
  function portalAbierto() {
    try { return !!(window.opener && !window.opener.closed && window.opener.location.pathname.indexOf(URL_PORTAL) === 0); }
    catch (e) { return false; }
  }
  // ¿Hay una pestaña del Portal abierta? Se pregunta por BroadcastChannel (mismo sitio); el Portal responde «aqui».
  const CANAL_PORTAL = 'ic_portal';
  function buscarPortal() {
    return new Promise((fin) => {
      if (portalAbierto()) { fin(true); return; }
      let c; try { c = new BroadcastChannel(CANAL_PORTAL); } catch (e) { fin(false); return; }
      const t = setTimeout(() => { c.close(); fin(false); }, 300);
      c.onmessage = (ev) => { if (ev.data === 'aqui') { clearTimeout(t); c.close(); fin(true); } };
      c.postMessage('hola');
    });
  }
  function avisoCerrar(hayPortal) {
    if (document.getElementById('icAvisoCerrar')) return;
    const d = document.createElement('div'); d.id = 'icAvisoCerrar';
    d.setAttribute('style', 'position:fixed;inset:0;z-index:99999;background:rgba(20,35,50,.45);display:flex;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif');
    d.innerHTML = '<div style="background:#fff;border-radius:14px;padding:24px 26px;max-width:400px;text-align:center;color:#1D2B36;box-shadow:0 18px 50px rgba(0,0,0,.25)">' +
      '<h3 style="margin:0 0 8px">Cierra esta pestaña</h3><p style="margin:0 0 16px;color:#5B6770;font-size:14px">El navegador no deja cerrarla automáticamente porque no se abrió desde el Portal. Ciérrala con la ✕ de la pestaña' +
      (hayPortal ? '; el Portal sigue abierto en otra pestaña.' : '.') + '</p>' +
      '<div style="display:flex;gap:8px;justify-content:center"><button type="button" id="icAvNo" style="font:inherit;font-weight:600;border:1px solid #DCE4EA;background:#fff;color:#0E76BC;border-radius:9px;padding:8px 14px;cursor:pointer">Seguir aquí</button>' +
      (hayPortal ? '' : '<a href="' + URL_PORTAL + '" style="font-weight:600;background:#0E76BC;color:#fff;border-radius:9px;padding:8px 14px;text-decoration:none">Ir al Portal aquí</a>') + '</div></div>';
    document.body.appendChild(d);
    d.querySelector('#icAvNo').onclick = () => d.remove();
  }
  async function volver() {
    const hay = await buscarPortal();
    if (hay) {
      try { const c = new BroadcastChannel(CANAL_PORTAL); c.postMessage('enfocar'); c.close(); } catch (e) { /* sin BroadcastChannel */ }
      try { if (portalAbierto()) window.opener.focus(); } catch (e) { /* algunos navegadores no lo permiten */ }
    }
    window.close();   // al cerrarse, el navegador vuelve a la pestaña que la abrió (el Portal)
    setTimeout(() => { if (!window.closed) avisoCerrar(hay); }, 350);
  }
  function boton(clase) {
    return '<button type="button" class="' + (clase || 'ic-btn sec chico') + '" onclick="IC.portal.volver()" title="Cerrar esta pestaña y volver al Portal de Ideas Control">← Portal</button>';
  }
  // «Salir» en el Portal: avisa a todas las pestañas de IC abiertas (mismo sitio) para que se cierren.
  // Las que el navegador no deja cerrar (abiertas a mano) muestran «Sesión cerrada» y van al Portal.
  const CANAL = 'ic_sesion';
  function cerrarPorSalida() {
    window.close();
    setTimeout(() => {
      if (window.closed) return;
      document.body.innerHTML = '<div style="font-family:Inter,system-ui,sans-serif;max-width:420px;margin:15vh auto;text-align:center;color:#1D2B36"><h2>Sesión cerrada</h2><p>Se cerró la sesión desde el Portal de Ideas Control.</p></div>';
      setTimeout(() => { location.href = URL_PORTAL; }, 1200);
    }, 300);
  }
  function avisarSalida() {
    try { const c = new BroadcastChannel(CANAL); c.postMessage('salir'); c.close(); } catch (e) { /* navegador sin BroadcastChannel */ }
    try { localStorage.setItem('ic_salir', String(Date.now())); } catch (e) { /* sin almacenamiento */ }
  }
  // En el Portal: responde que está abierto y trata de ponerse al frente cuando una app se cierra
  if (location.pathname.indexOf(URL_PORTAL) === 0) {
    try { new BroadcastChannel(CANAL_PORTAL).onmessage = (ev) => { if (ev.data === 'hola') { try { const r = new BroadcastChannel(CANAL_PORTAL); r.postMessage('aqui'); r.close(); } catch (e) { /* nada */ } } else if (ev.data === 'enfocar') { try { window.focus(); } catch (e) { /* nada */ } } }; } catch (e) { /* sin BroadcastChannel */ }
  }
  if (location.pathname.indexOf(URL_PORTAL) !== 0) {
    try { new BroadcastChannel(CANAL).onmessage = (ev) => { if (ev.data === 'salir') cerrarPorSalida(); }; } catch (e) { /* sin BroadcastChannel */ }
    window.addEventListener('storage', (ev) => { if (ev.key === 'ic_salir' && ev.newValue) cerrarPorSalida(); });
  }
  return { URL_PORTAL, desdePortal, volver, boton, avisarSalida };
})();
