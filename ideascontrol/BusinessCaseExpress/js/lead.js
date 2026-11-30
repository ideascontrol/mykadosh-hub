/* =====================================================================
   Business Case Express — FORMULARIO COMERCIAL REUTILIZABLE (opcional: se ofrece después de los resultados)
   Un solo componente para todos los CTA. Usa el formulario estándar de IC
   (assets/js/ic-formulario.js: mismos campos, validaciones, dominios bloqueados,
   campo trampa y autorización que PilotoTyA) y la API central de microapps:
     1) crear_lead  → hoja Leads (con el contexto comercial en «comentario»)
     2) registrar_consentimiento → hoja Consentimientos (texto exacto aceptado)
   La confirmación solo aparece si los dos pasos responden ok.
   ===================================================================== */
window.BCE = window.BCE || {};
BCE.lead = (function () {
  'use strict';
  const C = window.BCE_CFG;
  let modal = null, estado = null;

  function nuevoId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function post(cuerpo, signal) {
    return fetch(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cuerpo), redirect: 'follow', credentials: 'omit', signal })
      .then((r) => r.text().then((t) => {
        let d = null; try { d = JSON.parse(t); } catch (e) { /* no JSON */ }
        if (r.status !== 200 || !d || d.ok !== true) { const e = new Error((d && (d.error || d.mensaje)) || 'API'); e.datos = d; throw e; }
        return d;
      }));
  }

  /* Contexto comercial que se registra internamente (sin campos visibles adicionales) */
  function contexto(o) {
    const s = BCE.app ? BCE.app.sesion() : {};
    return {
      modalidad: o.modalidad || s.modalidad || 'Presentación',
      cta: o.ctaTexto || (C.CTAS[o.cta] || {}).titulo || o.cta,
      origen: o.origen || '',
      interes: (C.CTAS[o.cta] || {}).interes || 'Contacto comercial',
      sesion: s.id || '',
      solicitud: estado.solicitudId,
      negocio: BCE.app ? BCE.app.contextoNegocio() : ''
    };
  }
  function comentario(ctx, aceptadoEn) {
    return '[Business Case Express] Interés: ' + ctx.interes + ' · CTA: ' + ctx.cta + (ctx.origen ? ' (' + ctx.origen + ')' : '') +
      ' · Modalidad: ' + ctx.modalidad + (ctx.negocio ? ' · ' + ctx.negocio : '') + ' · Sesión: ' + ctx.sesion + ' · Solicitud: ' + ctx.solicitud +
      ' · Fecha: ' + new Date().toISOString() + ' · Consentimiento: aceptado ' + aceptadoEn;
  }

  /* o = { cta: clave de BCE_CFG.CTAS, origen: 'dashboard'|'informe'|…, modalidad, alExito: fn } */
  function abrir(o) {
    o = o || {};
    const cta = C.CTAS[o.cta] || C.CTAS.contacto;
    estado = { o, solicitudId: nuevoId(), leadId: null, enviando: false, hecho: false };
    cerrar(true);
    modal = document.createElement('div');
    modal.className = 'au-modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-labelledby', 'auLeadT');
    modal.innerHTML = '<div class="au-modal__caja au-lead"><button type="button" class="au-modal__x" aria-label="Cerrar">×</button>' +
      '<p class="au-kicker">' + esc(cta.interes) + '</p><h2 id="auLeadT">' + esc(cta.titulo) + '</h2>' +
      '<p class="au-muted">' + esc(o.texto || 'Déjanos tus datos. El equipo de Ideas Control se comunicará contigo para conocer tus necesidades.') + ' Tus resultados siguen abiertos detrás de esta ventana.</p>' +
      '<form novalidate id="auLeadF"><div id="auLeadC"></div>' +
      '<div class="au-alerta err" id="auLeadE" role="alert" hidden></div>' +
      '<button type="submit" class="au-btn au-btn--pri au-btn--lg au-btn--block" id="auLeadB"><span class="au-spin" aria-hidden="true"></span><span class="t">' + esc(cta.boton) + '</span></button>' +
      '<p class="au-nota">Con tu solicitud enviamos solo un resumen: número de trabajadores, escenario elegido y resultado estimado. El resto de tu análisis no se envía.</p></form>' +
      '<div class="au-hecho" id="auLeadOk" hidden tabindex="-1"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="3"/><path d="M14 25l7 7 13-15" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<h3>¡Gracias por tu interés!</h3><p>Hemos recibido tus datos. El equipo de Ideas Control se comunicará contigo para ' + esc(o.mensajeExito || 'conocer tus necesidades y compartirte información sobre nuestra solución.') + '</p>' +
      '<button type="button" class="au-btn au-btn--pri" id="auLeadSeguir">' + esc(o.alExito ? 'Continuar' : 'Volver a mis resultados') + '</button></div></div>';
    document.body.appendChild(modal);
    document.body.classList.add('au-sin-scroll');
    const form = IC_FORM.crear(modal.querySelector('#auLeadC'), { prefijo: 'aul', textoAutorizacion: C.TEXTO_AUTORIZACION, politicaUrl: C.POLITICA_URL });
    let aceptadoEn = '';
    modal.addEventListener('change', (e) => { if (e.target && e.target.id === 'aul_acepta') aceptadoEn = e.target.checked ? new Date().toISOString() : ''; });
    modal.querySelector('.au-modal__x').onclick = () => cerrar();
    modal.addEventListener('click', (e) => { if (e.target === modal && !estado.enviando) cerrar(); });
    document.addEventListener('keydown', esc_cerrar);
    modal.querySelector('#auLeadSeguir').onclick = () => { const f = o.alExito; cerrar(); if (f) f(); };
    setTimeout(() => { const n = modal && modal.querySelector('#aul_nombre'); if (n) n.focus(); }, 50);

    modal.querySelector('#auLeadF').addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (estado.enviando || estado.hecho) return;
      const alerta = modal.querySelector('#auLeadE'); alerta.hidden = true;
      const d = form.validar();
      if (!d) { alerta.textContent = 'Revisa los campos marcados para continuar.'; alerta.hidden = false; return; }
      const ctx = contexto(o), fecha = aceptadoEn || new Date().toISOString();
      cargando(true);
      const ctrl = 'AbortController' in window ? new AbortController() : null;
      const t = setTimeout(() => { if (ctrl) ctrl.abort(); }, C.TIMEOUT_MS);
      const u = d.utm || {};
      const paso1 = estado.leadId ? Promise.resolve({ lead_id: estado.leadId }) : post({
        action: 'crear_lead', nombre: d.nombre, apellido: d.apellido, email: d.email, codigo_pais: d.codigo_pais, telefono: d.telefono,
        empresa: d.empresa, pais: d.pais, hp: d.hp, fuente: C.FUENTE, landing_id: C.LANDING_ID, microapp_id: C.MICROAPP_ID,
        comentario: comentario(ctx, fecha),
        utm_source: u.utm_source || '', utm_medium: u.utm_medium || '', utm_campaign: u.utm_campaign || '', utm_content: u.utm_content || '', utm_term: u.utm_term || ''
      }, ctrl && ctrl.signal);
      paso1.then((r) => {
        if (!r.lead_id) throw new Error('SIN_ID');
        estado.leadId = r.lead_id;
        return post({ action: 'registrar_consentimiento', lead_id: estado.leadId, tipo: 'tratamiento_datos', version_politica: C.VERSION_POLITICA, aceptado: true,
          fecha_aceptacion: fecha, texto_autorizacion: C.TEXTO_AUTORIZACION, url_pagina: location.href.split('#')[0], fuente: C.FUENTE }, ctrl && ctrl.signal);
      }).then(() => {
        clearTimeout(t); estado.hecho = true; cargando(false);
        if (BCE.app) BCE.app.registrarLead(ctx);
        modal.querySelector('#auLeadF').hidden = true;
        const ok = modal.querySelector('#auLeadOk'); ok.hidden = false; ok.focus();
      }).catch((e) => {
        clearTimeout(t); cargando(false);
        const m = e && e.name === 'AbortError' ? 'El servidor tardó demasiado en responder. Tus datos siguen aquí: inténtalo de nuevo.'
          : /empresarial/i.test(e && e.message) ? 'Usa un correo de tu empresa; no aceptamos correos personales.'
          : /antispam/i.test(e && e.message) ? 'No pudimos procesar el envío.'
          : /demasiad|límite|limite/i.test(e && e.message) ? 'Recibimos demasiadas solicitudes con este correo. Espera unos minutos e inténtalo de nuevo.'
          : 'No pudimos guardar tu solicitud en este momento. Tus datos siguen aquí: inténtalo de nuevo en unos minutos.';
        alerta.textContent = m; alerta.hidden = false;
      });
    });
  }
  function cargando(on) {
    estado.enviando = on;
    const b = modal && modal.querySelector('#auLeadB'); if (!b) return;
    b.disabled = on; b.classList.toggle('cargando', on); b.setAttribute('aria-busy', on ? 'true' : 'false');
    b.querySelector('.t').textContent = on ? 'Enviando…' : (C.CTAS[estado.o.cta] || C.CTAS.contacto).boton;
  }
  function esc_cerrar(e) { if (e.key === 'Escape' && modal && !estado.enviando) cerrar(); }
  function cerrar(silencio) {
    if (!modal) return;
    if (estado && estado.enviando && !silencio) return;
    modal.remove(); modal = null;
    document.body.classList.remove('au-sin-scroll');
    document.removeEventListener('keydown', esc_cerrar);
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return { abrir, cerrar };
})();
