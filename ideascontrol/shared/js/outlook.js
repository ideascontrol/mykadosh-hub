/* =====================================================================
   Integración con Outlook (librería común) · permisos delegados de Microsoft Graph
   Solo actúa como la persona que inició sesión, sobre su propio calendario y su propio buzón.

   1) Agenda → calendario de Outlook (Calendars.ReadWrite)
      La cita se crea en el calendario de quien agenda (organizador) con el técnico como invitado: al técnico
      le llega la invitación y le queda en su calendario y en el celular. El portal es la fuente de verdad.
      Reglas (definidas por la Dirección de Operaciones, dic. 2026):
        · Se publican todas las actividades menos los turnos de oficina (OFI) y las ausencias (AUS).
        · Con hora de inicio: cita de 2 horas. Sin hora: evento de todo el día.
        · Programado o Confirmado: cita vigente. En espera (cliente, interna, proveedor, stand by), Cancelado o
          Reprogramado: la cita se cancela (al reactivarse se envía otra invitación). Ejecutado: la cita se deja.
      La actividad guarda outlook_evento_id, outlook_organizador y outlook_huella (resumen de lo publicado).
      Solo el organizador puede cambiar su cita: si otra persona cambia la actividad, la cita se pone al día
      cuando el organizador abre la Programación (revisar).

   2) Correo → tarea (Mail.ReadBasic)
      Lista los correos de la Bandeja de entrada o de Enviados (remitente, asunto, fecha y enlace; sin el cuerpo
      ni los adjuntos) para crear una tarea o vincularlo a una tarea: queda una nota «Correo» en la bitácora
      única de la tarea con el enlace que abre el correo en Outlook.
   ===================================================================== */
window.IC = window.IC || {};
IC.outlook = (function () {
  const BASE = 'https://graph.microsoft.com/v1.0';
  const ZONA = 'SA Pacific Standard Time';            // Bogotá (UTC-5, sin horario de verano)
  const SIN_CALENDARIO = ['OFI', 'AUS'];
  const VIGENTES = ['PROGRAMADO', 'CONFIRMADO'];
  const DEJAR = ['EJECUTADO'];
  const HORAS = 2;
  const MSG_COLS = 'Falta actualizar la lista OPE_Actividades (columnas de Outlook): abra el Instalador (Programacion/Instalador/) y haga clic en «Crear estructura».';
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const p2 = (n) => String(n).padStart(2, '0');
  const lit = (s) => String(s == null ? '' : s).replace(/'/g, "''");

  // Sin el consentimiento de administrador (Entra ID) para Calendars.ReadWrite / Mail.ReadBasic, Outlook queda apagado
  // en esta sesión y se avisa una sola vez: nunca se manda a la persona a la pantalla de aprobación de Microsoft.
  const MSG_CONSENT = 'Outlook aún no está autorizado para el portal: un administrador de Microsoft 365 debe abrir la aplicación del portal en Entra ID › Permisos de API y «Conceder consentimiento de administrador» para Calendars.ReadWrite y Mail.ReadBasic. El portal sigue funcionando; solo no se publican citas ni se leen correos.';
  const apagado = {};
  async function token(scopes) {
    const k = scopes.join(',');
    if (apagado[k]) throw apagado[k];
    try { return IC.auth.tokenSilencioso ? await IC.auth.tokenSilencioso(scopes) : await IC.auth.tokenPara(scopes); }
    catch (e) {
      if (e.sinConsentimiento) { const er = new Error(MSG_CONSENT); er.sinConsentimiento = true; apagado[k] = er; throw er; }
      throw e;
    }
  }
  async function llamar(method, path, body, scopes) {
    for (let i = 1; i <= 5; i++) {
      const tk = await token(scopes);
      const res = await fetch(path.startsWith('http') ? path : BASE + path, { method, headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json', Prefer: 'outlook.timezone="' + ZONA + '"' }, body: body ? JSON.stringify(body) : undefined });
      if (res.status === 429 || res.status === 503 || res.status === 504) { await espera(1000 * Number(res.headers.get('Retry-After') || i * 2)); continue; }
      const txt = await res.text(); const data = txt ? JSON.parse(txt) : {};
      if (!res.ok) { const e = new Error((data.error && data.error.message) || ('Error ' + res.status)); e.status = res.status; e.code = data.error && data.error.code; throw e; }
      return data;
    }
    throw new Error('Outlook no respondió a tiempo. Intente de nuevo.');
  }
  const yo = () => { const c = IC.auth.cuenta && IC.auth.cuenta(); return String((c && c.username) || (window.App && App.usuario && App.usuario.email) || '').toLowerCase(); };

  // ---------- Catálogos (técnicos y tipos), leídos una vez ----------
  let cat = null;
  async function catalogos() {
    if (cat) return cat;
    const G = IC.graph;
    const [tec, tip] = await Promise.all([G.items('OPE_Tecnicos', { top: 999 }).catch(() => []), G.items('OPE_Tipos', { top: 999 }).catch(() => [])]);
    cat = { tec: {}, tipo: {} };
    tec.forEach((t) => { cat.tec[t.Title] = { nombre: t.nombre || t.Title, email: String(t.email || '').trim().toLowerCase() }; });
    tip.forEach((t) => { cat.tipo[t.Title] = t.nombre || t.Title; });
    return cat;
  }
  const dia = (v) => String(v || '').slice(0, 10);
  const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const mas1 = (f) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + 1); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const horaValida = (h) => { const m = String(h || '').match(/^(\d{1,2}):(\d{2})/); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? p2(m[1]) + ':' + m[2] : ''; };

  // ¿Qué debería estar publicado? null = ninguna cita
  function deseado(a, c) {
    if (!a || SIN_CALENDARIO.indexOf(a.tipo) >= 0 || VIGENTES.indexOf(a.estado) < 0 || !dia(a.fecha)) return null;
    const t = c.tec[a.tecnico_id]; if (!t || !t.email) return null;    // sin persona o sin correo: nadie a quien invitar
    const f = dia(a.fecha), h = horaValida(a.hora_inicio);
    let ini, fin;
    if (h) { const d = new Date(f + 'T' + h + ':00'); const e = new Date(d.getTime() + HORAS * 3600e3);
      ini = f + 'T' + h + ':00'; fin = e.getFullYear() + '-' + p2(e.getMonth() + 1) + '-' + p2(e.getDate()) + 'T' + p2(e.getHours()) + ':' + p2(e.getMinutes()) + ':00'; }
    else { ini = f + 'T00:00:00'; fin = mas1(f) + 'T00:00:00'; }
    const tipo = c.tipo[a.tipo] || a.tipo || '';
    const donde = [a.direccion, a.sede || a.sitio, a.ciudad].filter(Boolean).join(', ');
    const asunto = [a.Title, tipo, [a.cliente, a.sitio].filter(Boolean).join(' / ')].filter(Boolean).join(' · ');
    const lineas = [
      a.tar_id ? 'Tarea: ' + a.tar_id : a.pry_tarea ? 'Tarea de proyecto: ' + a.pry_tarea : '',
      'Cliente: ' + (a.cliente || '—'), a.sitio ? 'Sitio / cliente final: ' + a.sitio : '', a.sede ? 'Sede: ' + a.sede : '',
      a.direccion ? 'Dirección: ' + a.direccion : '', a.ciudad ? 'Ciudad: ' + a.ciudad : '', a.equipos ? 'Equipos: ' + a.equipos : '',
      a.ticket_os ? 'Ticket / OS: ' + a.ticket_os : '', a.oc ? 'OC: ' + a.oc : '', a.observaciones ? '\nObservaciones:\n' + a.observaciones : '',
      '\nPersona: ' + t.nombre, 'Programación de Operaciones: ' + location.origin + '/ideascontrol/Programacion/',
      'Esta cita la publica el Portal de Ideas Control: los cambios se hacen en la Programación, no en Outlook.'].filter(Boolean);
    return { t, h, ini, fin, asunto, donde, cuerpo: lineas.join('\n'), huella: [f, h, t.email, a.tipo, asunto, donde, a.observaciones || ''].join('|') };
  }
  function evento(a, d, organizador) {
    return { subject: d.asunto, body: { contentType: 'text', content: d.cuerpo }, isAllDay: !d.h,
      start: { dateTime: d.ini, timeZone: ZONA }, end: { dateTime: d.fin, timeZone: ZONA },
      location: { displayName: d.donde }, showAs: 'busy', allowNewTimeProposals: false, responseRequested: true,
      attendees: d.t.email === organizador ? [] : [{ emailAddress: { address: d.t.email, name: d.t.nombre }, type: 'required' }] };
  }
  async function guardar(a, campos) {
    try { await IC.graph.actualizar('OPE_Actividades', a._id, campos); Object.assign(a, campos); }
    catch (e) { if (/outlook_/i.test(e.message)) { sinColumnas = true; const er = new Error(MSG_COLS); er.columnas = true; throw er; } throw e; }
  }
  async function cancelar(a, motivo) {
    try { await llamar('POST', '/me/events/' + encodeURIComponent(a.outlook_evento_id) + '/cancel', { comment: motivo }, ['Calendars.ReadWrite']); }
    catch (e) {
      if (e.status === 404) return;
      // Sin invitados (el técnico es el mismo organizador) no se puede «cancelar»: se borra la cita
      await llamar('DELETE', '/me/events/' + encodeURIComponent(a.outlook_evento_id), null, ['Calendars.ReadWrite']).catch((e2) => { if (e2.status !== 404) throw e2; });
    }
  }

  /**
   * Pone al día la cita de Outlook de una actividad. Devuelve qué hizo:
   * 'creada' · 'actualizada' · 'cancelada' · 'igual' · 'no aplica' · 'pasada' · 'otro organizador'
   */
  let sinColumnas = false;     // la lista aún no tiene las columnas de Outlook: no se intenta más en esta sesión
  async function sincronizar(a) {
    if (sinColumnas) { const er = new Error(MSG_COLS); er.columnas = true; throw er; }
    const c = await catalogos(), me = yo(), d = deseado(a, c);
    if (a.outlook_evento_id) {
      if (a.outlook_organizador && a.outlook_organizador !== me) return 'otro organizador';
      if (!d) {
        if (DEJAR.indexOf(a.estado) >= 0) return 'igual';                    // ejecutada: la cita queda como registro
        const motivo = 'Actividad ' + a.Title + ' ' + ({ CANCELADO: 'cancelada', REPROGRAMADO: 'reprogramada' }[a.estado] || (SIN_CALENDARIO.indexOf(a.tipo) >= 0 ? 'sin cita' : 'en espera')) + ' en la Programación de Ideas Control.';
        await cancelar(a, motivo);
        await guardar(a, { outlook_evento_id: null, outlook_organizador: null, outlook_huella: null });
        return 'cancelada';
      }
      if (a.outlook_huella === d.huella) return 'igual';
      try {
        await llamar('PATCH', '/me/events/' + encodeURIComponent(a.outlook_evento_id), evento(a, d, me), ['Calendars.ReadWrite']);
        await guardar(a, { outlook_huella: d.huella });
        return 'actualizada';
      } catch (e) { if (e.status !== 404) throw e; /* la borraron en Outlook: se crea otra */ }
    }
    if (!d) return 'no aplica';
    if (dia(a.fecha) < hoy()) return 'pasada';
    const ev = await llamar('POST', '/me/events', evento(a, d, me), ['Calendars.ReadWrite']);
    try { await guardar(a, { outlook_evento_id: ev.id, outlook_organizador: me, outlook_huella: d.huella }); }
    catch (e) { await llamar('DELETE', '/me/events/' + encodeURIComponent(ev.id), null, ['Calendars.ReadWrite']).catch(() => {}); throw e; }   // sin dejar citas huérfanas
    return 'creada';
  }

  async function leerActividad(id) { return (await IC.graph.items('OPE_Actividades', { filtro: "fields/Title eq '" + lit(id) + "'", top: 1 }))[0] || null; }

  // Después de guardar en el portal: pone al día las citas de esas actividades sin detener a la persona.
  // Avisa solo lo que vale la pena saber (invitación enviada, cancelada o un error).
  let avisoColumnas = false, avisoConsent = false;
  function publicar(ids) {
    const lista = Array.from(new Set([].concat(ids || []).filter(Boolean)));
    if (!lista.length || !IC.auth || !IC.auth.tokenPara) return Promise.resolve([]);
    return (async () => {
      const out = [];
      for (const id of lista) {
        try {
          const a = await leerActividad(id); if (!a) continue;
          const r = await sincronizar(a); out.push([id, r]);
          const c = await catalogos(), t = c.tec[a.tecnico_id];
          if (r === 'creada') IC.ui.aviso('Invitación de Outlook enviada' + (t ? ' a ' + t.nombre : '') + ' (' + id + ')', 'ok', 5000);
          else if (r === 'actualizada') IC.ui.aviso('Cita de Outlook actualizada (' + id + ')', 'ok', 4000);
          else if (r === 'cancelada') IC.ui.aviso('Cita de Outlook cancelada (' + id + ')', 'ok', 4000);
          else if (r === 'otro organizador') IC.ui.aviso('La cita de Outlook de ' + id + ' la envió ' + a.outlook_organizador + ': se pondrá al día cuando esa persona abra la Programación.', 'info', 7000);
        } catch (e) {
          out.push([id, 'error']);
          if (e.columnas) { if (!avisoColumnas) { avisoColumnas = true; IC.ui.aviso(MSG_COLS, 'warn', 10000); } }
          else if (e.sinConsentimiento) { if (!avisoConsent) { avisoConsent = true; IC.ui.aviso(MSG_CONSENT, 'warn', 12000); } break; }
          else IC.ui.aviso('No se pudo actualizar Outlook para ' + id + ': ' + (IC.ui.mensajeError ? IC.ui.mensajeError(e) : e.message), 'warn', 9000);
        }
      }
      return out;
    })();
  }

  // Al abrir la Programación: pone al día las citas que organiza esta persona (cambios hechos por otros)
  // y publica las actividades que ella creó y aún no tienen cita (p. ej. creadas desde otra app).
  async function revisar(actividades) {
    const me = yo(); if (!me || sinColumnas) return { hechas: 0, cambiadas: [] };
    let c; try { c = await catalogos(); } catch (e) { return { hechas: 0, cambiadas: [] }; }
    const h = hoy();
    const pendientes = (actividades || []).filter((a) => {
      if (a.outlook_evento_id) { if (a.outlook_organizador !== me) return false; const d = deseado(a, c); return d ? d.huella !== a.outlook_huella : DEJAR.indexOf(a.estado) < 0; }
      return dia(a.fecha) >= h && String(a._autor_email || '').toLowerCase() === me && !!deseado(a, c);
    });
    const cambiadas = [];
    for (const a of pendientes) {
      try { const r = await sincronizar(a); if (['creada', 'actualizada', 'cancelada'].indexOf(r) >= 0) cambiadas.push(a.Title); }
      catch (e) {
        if (e.columnas) { if (!avisoColumnas) { avisoColumnas = true; IC.ui.aviso(MSG_COLS, 'warn', 10000); } break; }
        if (e.sinConsentimiento) { if (!avisoConsent) { avisoConsent = true; IC.ui.aviso(MSG_CONSENT, 'warn', 12000); } break; }
        console.warn('Outlook', a.Title, e);
      }
    }
    const hechas = cambiadas.length;
    if (hechas) IC.ui.aviso(hechas + ' cita' + (hechas === 1 ? '' : 's') + ' de Outlook puesta' + (hechas === 1 ? '' : 's') + ' al día', 'ok', 5000);
    return { hechas, cambiadas };
  }

  // =====================================================================
  // CORREO → TAREA
  // =====================================================================
  const CARPETAS = [['inbox', 'Bandeja de entrada'], ['sentitems', 'Enviados']];
  async function correos(carpeta, siguiente) {
    const url = siguiente || ('/me/mailFolders/' + (carpeta || 'inbox') + '/messages?$select=id,subject,from,toRecipients,receivedDateTime,sentDateTime,webLink,hasAttachments,conversationId&$orderby=receivedDateTime desc&$top=40');
    const r = await llamar('GET', url, null, ['Mail.ReadBasic']);
    return { mensajes: r.value || [], siguiente: r['@odata.nextLink'] || null };
  }
  const quien = (m, carpeta) => {
    const x = carpeta === 'sentitems' ? (m.toRecipients || [])[0] : m.from;
    const e = x && x.emailAddress; return e ? { nombre: e.name || e.address || '', email: String(e.address || '').toLowerCase() } : { nombre: '', email: '' };
  };
  // Texto de la nota de la bitácora para un correo
  function textoNota(m, carpeta) {
    const q = quien(m, carpeta), f = new Date(m.receivedDateTime || m.sentDateTime);
    const fecha = isNaN(f) ? '' : p2(f.getDate()) + '/' + p2(f.getMonth() + 1) + '/' + f.getFullYear() + ' ' + p2(f.getHours()) + ':' + p2(f.getMinutes());
    return (carpeta === 'sentitems' ? 'Correo enviado a ' : 'Correo de ') + (q.nombre || q.email) + (q.email && q.nombre !== q.email ? ' <' + q.email + '>' : '') + (fecha ? ' · ' + fecha : '') +
      ': ' + (m.subject || '(sin asunto)') + (m.hasAttachments ? ' (con adjuntos)' : '');
  }
  // Correos ya vinculados (nota «Correo» en la bitácora): enlace → tarea
  async function vinculados() {
    try { const L = await IC.graph.items('OPE_Seguimiento', { filtro: "fields/origen eq 'Correo'", top: 2000 }); const m = {}; L.forEach((x) => { if (x.enlace) m[x.enlace] = x.tarea_id; }); return m; }
    catch (e) { return {}; }
  }

  /**
   * Selector de correos dentro de un contenedor (en la ventana de la tarea o en una ventana propia).
   * op: { alElegir(m, carpeta), boton: 'Vincular' }
   */
  function selector(cont, op) {
    const U = IC.ui, esc = U.esc;
    cont.innerHTML = '<div class="ol-sel"><div class="ol-filtros"><select class="ol-carpeta" aria-label="Carpeta">' + CARPETAS.map((c) => '<option value="' + c[0] + '">' + c[1] + '</option>').join('') + '</select>' +
      '<input type="search" class="ol-buscar" placeholder="Filtrar por asunto o remitente…"></div><ul class="ol-lista"><li class="ic-vacio">Cargando correos…</li></ul>' +
      '<div class="ol-pie"><button type="button" class="ic-btn sec chico ol-mas" hidden>Cargar más</button><span class="ol-nota">Solo se leen remitente, asunto, fecha y enlace: el portal no lee el contenido ni los adjuntos.</span></div></div>';
    const sel = cont.querySelector('.ol-carpeta'), bus = cont.querySelector('.ol-buscar'), ul = cont.querySelector('.ol-lista'), mas = cont.querySelector('.ol-mas');
    let L = [], sig = null, ya = {};
    const pintar = () => {
      const q = U.norm(bus.value), V = L.filter((m) => !q || U.norm([m.subject, quien(m, sel.value).nombre, quien(m, sel.value).email].join(' ')).indexOf(q) >= 0);
      ul.innerHTML = V.length ? V.map((m) => { const p = quien(m, sel.value), f = new Date(m.receivedDateTime || m.sentDateTime), v = ya[m.webLink];
        return '<li class="ol-item" data-id="' + esc(m.id) + '"><div class="ol-txt"><b>' + esc(m.subject || '(sin asunto)') + '</b><span>' + esc((sel.value === 'sentitems' ? 'Para: ' : '') + (p.nombre || p.email)) + ' · ' + esc(isNaN(f) ? '' : f.toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })) + (m.hasAttachments ? ' · 📎' : '') + '</span>' +
          (v ? '<span class="ol-ya">Ya vinculado a ' + esc(v) + '</span>' : '') + '</div><button type="button" class="ic-btn chico">' + esc(op.boton || 'Elegir') + '</button></li>'; }).join('')
        : '<li class="ic-vacio">' + (L.length ? 'Ningún correo cargado coincide. Pruebe «Cargar más».' : 'No hay correos en esta carpeta.') + '</li>';
      mas.hidden = !sig;
    };
    async function cargar(reiniciar) {
      if (reiniciar) { L = []; sig = null; ul.innerHTML = '<li class="ic-vacio">Cargando correos…</li>'; }
      try { const r = await correos(sel.value, reiniciar ? null : sig); L = L.concat(r.mensajes); sig = r.siguiente; pintar(); }
      catch (e) { ul.innerHTML = '<li class="ic-alerta chica">' + (e.sinConsentimiento ? esc(MSG_CONSENT) : 'No se pudieron leer los correos: ' + esc(U.mensajeError ? U.mensajeError(e) : e.message) + (/consent|AADSTS65001|Access is denied|403/i.test(e.message || '') ? ' Falta el permiso Mail.ReadBasic aprobado para la aplicación del portal.' : '')) + '</li>'; }
    }
    sel.onchange = () => cargar(true); bus.oninput = pintar; mas.onclick = () => cargar(false);
    ul.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const li = b.closest('.ol-item'); const m = L.find((x) => x.id === li.dataset.id); if (m) op.alElegir(m, sel.value); });
    vinculados().then((v) => { ya = v; if (L.length) pintar(); });
    cargar(true);
  }

  return { sincronizar, publicar, revisar, deseado, correos, textoNota, selector, quien, CARPETAS, _cat: (c) => { cat = c; } };
})();
