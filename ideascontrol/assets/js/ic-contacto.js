/* =====================================================================
   Ideas Control · Bloque «Contáctenos» común de las landings del centro
   Usa el formulario estándar de IC (ic-formulario.js: mismos campos, validaciones,
   dominios bloqueados, campo trampa y autorización que PilotoTyA) y la API central
   de microapps: crear_lead → Leads · registrar_consentimiento → Consentimientos.
   La confirmación solo aparece si los dos pasos responden ok.

   Uso:
     <section class="ic-contacto" id="contacto"></section>
     <script src="/ideascontrol/assets/js/ic-paises.js"> · ic-validacion.js · ic-formulario.js · ic-contacto.js
     IC_CONTACTO.montar('contacto', { microapp: 'APP-004', landing: 'LAN-007', fuente: 'Centro de herramientas' });
   ===================================================================== */
window.IC_CONTACTO = (function () {
  'use strict';
  var API_URL = 'https://script.google.com/macros/s/AKfycbwGt0M2Uk2DiwVphpiPgTutLdjUGhw2N7yvQ6nc9s2IrbxQY1qCDLrAn3-i5WXm3R1u/exec';
  var VERSION_POLITICA = '1.1', POLICY_URL = '/ideascontrol/Privacidad/';
  /* Texto exacto de la autorización (se guarda con el consentimiento como evidencia). */
  var TEXTO_AUTORIZACION = 'Autorizo de manera previa, expresa e informada a Ideas Control Equipos y Soluciones S.A.S. para tratar mis datos personales con la finalidad de atender mi solicitud, contactarme y compartirme información sobre sus soluciones, conforme a su Política de Tratamiento de Datos Personales.';
  var DATOS = '<div class="ic-contacto__datos">\n      <div class="ic-dato"><span class="ic-dato__icono" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg></span>\n        <div><p class="ic-dato__label">Correo</p><a href="mailto:info@ideascontrol.com">info@ideascontrol.com</a></div></div>\n      <div class="ic-dato"><span class="ic-dato__icono" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/></svg></span>\n        <div><p class="ic-dato__label">PBX</p><a href="tel:+573228506363">+57 322 850 6363</a></div></div>\n      <div class="ic-dato"><span class="ic-dato__icono" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg></span>\n        <div><p class="ic-dato__label">Móviles</p><a href="tel:+573213184853">+57 321 318 4853</a><a href="tel:+573108626973">+57 310 862 6973</a><a href="tel:+573142089877">+57 314 208 9877</a></div></div>\n      <div class="ic-dato"><span class="ic-dato__icono" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg></span>\n        <div><p class="ic-dato__label">Web y redes</p><a href="https://www.ideascontrol.com" target="_blank" rel="noopener">www.ideascontrol.com</a><div class="ic-redes"><a href="https://www.facebook.com/BiometricosenColombia" target="_blank" rel="noopener">Facebook</a><a href="https://www.instagram.com/ideascontrol.co" target="_blank" rel="noopener">Instagram</a><a href="https://www.youtube.com/@ideascontrooficial" target="_blank" rel="noopener">YouTube</a></div></div></div>\n    </div>';

  function apiPost(p) {
    return fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(p), redirect: 'follow', credentials: 'omit' })
      .then(function (r) { return r.text(); })
      .then(function (t) { var d; try { d = JSON.parse(t); } catch (e) { throw new Error('Respuesta no válida'); } if (!d || d.ok !== true) throw new Error('API'); return d; });
  }

  function montar(id, o) {
    var sec = document.getElementById(id); if (!sec) return;
    var p = o.prefijo || 'icc';
    sec.setAttribute('aria-labelledby', p + '_titulo');
    sec.innerHTML = '<div class="ic-contacto__caja"><div>' +
      '<p class="ic-contacto__kicker">Contáctenos</p><h2 id="' + p + '_titulo">¿Hablamos de su operación?</h2>' +
      '<p class="ic-contacto__texto">' + (o.texto || 'Si una herramienta o un artículo le dejó preguntas, déjenos sus datos y nuestro equipo le ayuda a aterrizarlas en su empresa: control de acceso, biometría y Tiempo y Asistencia.') + '</p>' +
      '<form id="' + p + '_form" novalidate><div id="' + p + '_cont"></div><button type="submit" class="enviar" id="' + p + '_btn">Quiero que me contacten</button><div class="alerta" id="' + p + '_err" role="alert"></div></form>' +
      '<div class="gracias" id="' + p + '_ok" tabindex="-1"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="3"/><path d="M14 25l7 7 13-15" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<h3>¡Gracias por tu interés!</h3><p>Hemos recibido tus datos. El equipo de Ideas Control se comunicará contigo para conocer tus necesidades y compartirte información sobre nuestra solución.</p></div>' +
      '</div>' + DATOS + '</div>';
    var form = document.getElementById(p + '_form'), error = document.getElementById(p + '_err'), btn = document.getElementById(p + '_btn');
    var formulario = IC_FORM.crear(document.getElementById(p + '_cont'), { prefijo: p, textoAutorizacion: TEXTO_AUTORIZACION, politicaUrl: POLICY_URL });
    var leadId = null, aceptadoEn = '';
    form.addEventListener('change', function (e) { if (e.target.id === p + '_acepta') aceptadoEn = e.target.checked ? new Date().toISOString() : ''; });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      error.style.display = 'none';
      var d = formulario.validar();
      if (!d) { error.textContent = 'Revisa los campos marcados.'; error.style.display = 'block'; return; }
      btn.disabled = true; btn.textContent = 'Enviando…';
      var fecha = aceptadoEn || new Date().toISOString(), u = d.utm || {};
      var paso1 = leadId ? Promise.resolve({ lead_id: leadId }) : apiPost({
        action: 'crear_lead', nombre: d.nombre, apellido: d.apellido, email: d.email, codigo_pais: d.codigo_pais, telefono: d.telefono,
        empresa: d.empresa, pais: d.pais, hp: d.hp, fuente: o.fuente, landing_id: o.landing, microapp_id: o.microapp,
        utm_source: u.utm_source || '', utm_medium: u.utm_medium || '', utm_campaign: u.utm_campaign || '', utm_content: u.utm_content || '', utm_term: u.utm_term || '' });
      paso1.then(function (r) {
        leadId = r.lead_id; if (!leadId) throw new Error('Sin identificador');
        return apiPost({ action: 'registrar_consentimiento', lead_id: leadId, tipo: 'tratamiento_datos', version_politica: VERSION_POLITICA, aceptado: true,
          fecha_aceptacion: fecha, texto_autorizacion: TEXTO_AUTORIZACION, url_pagina: location.href.split('#')[0], fuente: o.fuente });
      }).then(function () {
        form.style.display = 'none';
        var g = document.getElementById(p + '_ok'); g.style.display = 'block'; g.focus();
      }).catch(function () {
        error.textContent = 'No pudimos guardar tus datos en este momento. Tus datos siguen aquí: inténtalo de nuevo en unos minutos.';
        error.style.display = 'block'; btn.disabled = false; btn.textContent = 'Quiero que me contacten';
      });
    });
  }
  return { montar: montar };
})();
