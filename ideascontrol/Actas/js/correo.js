/* =====================================================================
   APP-121 · Actas — envío del acta por correo con el PDF adjunto
   Sale del buzón de Microsoft 365 de quien envía (Microsoft Graph /me/sendMail, permiso delegado Mail.Send).
   Destinatarios propuestos: el contacto del cliente (correo registrado en el acta), contabilidad (CFG.correo.contabilidad)
   y el técnico responsable (correo de su ficha). Todos se pueden desmarcar o corregir antes de enviar.
   El último envío queda en ACT_Actas.correo (JSON { en, por, para[] }).
   ACT.correo.dialogo(F, { alTerminar })
   ===================================================================== */
window.ACT = window.ACT || {};
(function () {
  const U = IC.ui, G = IC.graph, esc = U.esc;
  const valido = (m) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(m || '').trim());
  const fechaLarga = (d) => { try { return new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return d; } };

  function base64(buf) {
    const b = new Uint8Array(buf); let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function cuerpo(F, nota, quien) {
    const saludo = F.contacto_nombre ? 'Hola, ' + esc(F.contacto_nombre.split(' ')[0]) + ':' : 'Hola:';
    return '<div style="font-family:Calibri,Arial,sans-serif;font-size:14px;color:#222">' +
      '<p>' + saludo + '</p>' +
      '<p>Te compartimos el acta de entrega y recibido a satisfacción <b>' + esc(F.Title) + '</b> del servicio de <b>' + esc(String(F.tipo_trabajo || '').toLowerCase()) + '</b> realizado el ' + esc(fechaLarga(F.fecha)) +
      ' en <b>' + esc(F.cliente) + '</b>' + (F.sede ? ' (' + esc(F.sede) + ')' : '') + '. El PDF va adjunto.</p>' +
      (nota ? '<p>' + esc(nota).replace(/\n/g, '<br>') + '</p>' : '') +
      '<p>Si tienes alguna inquietud, responde este correo o escríbenos a info@ideascontrol.com.</p>' +
      '<p>Saludos,<br><b>' + esc(quien) + '</b><br>Ideas Control Equipos y Soluciones S.A.S.<br>www.ideascontrol.com</p></div>';
  }

  function dialogo(F, o) {
    o = o || {};
    const tec = (App.personal || []).find((p) => p.Title === F.tecnico_id);
    const filas = [
      ['cli', 'Cliente', F.contacto_email || '', F.contacto_nombre || ''],
      ['con', 'Contabilidad', (CFG.correo && CFG.correo.contabilidad) || '', 'Asistente administrativa'],
      ['tec', 'Técnico', F.tecnico_email || (tec && tec.email) || '', F.tecnico_nombre || '']
    ];
    U.modal('Enviar ' + F.Title + ' por correo',
      '<form class="ic-form" id="fM" novalidate><p style="margin-top:0">Se envía desde tu correo de Ideas Control, con el PDF del acta adjunto.</p>' +
      '<div class="act-dest">' + filas.map((r) => '<label class="act-dest-f"><input type="checkbox" data-c="' + r[0] + '"' + (valido(r[2]) ? ' checked' : '') + '><span><b>' + r[1] + '</b>' + (r[3] ? ' · ' + esc(r[3]) : '') + '</span>' +
        '<input type="email" data-m="' + r[0] + '" value="' + esc(r[2]) + '" placeholder="correo@empresa.com"></label>').join('') + '</div>' +
      '<div class="ic-campos">' + U.campo({ name: 'nota', label: 'Mensaje adicional (opcional)', t: 'textarea', filas: 2, c: 'c12' }) + '</div>' +
      '<p class="act-nota" id="mEst"></p><div class="ic-acciones"><button type="button" class="ic-btn sec" id="mNo">' + (o.textoNo || 'Cancelar') + '</button><button class="ic-btn" id="mOk">✉ Enviar</button></div></form>', (cu) => {
      const f = cu.querySelector('#fM'), est = cu.querySelector('#mEst');
      cu.querySelectorAll('[data-m]').forEach((i) => { i.oninput = () => { cu.querySelector('[data-c="' + i.dataset.m + '"]').checked = valido(i.value); }; });
      cu.querySelector('#mNo').onclick = () => { U.cerrarModal(); if (o.alTerminar) o.alTerminar(false); };
      f.onsubmit = async (e) => {
        e.preventDefault();
        const sel = filas.filter((r) => cu.querySelector('[data-c="' + r[0] + '"]').checked).map((r) => ({ k: r[0], tipo: r[1], email: cu.querySelector('[data-m="' + r[0] + '"]').value.trim().toLowerCase() }));
        const malos = sel.filter((x) => !valido(x.email));
        if (!sel.length) { est.textContent = 'Marca al menos un destinatario.'; return; }
        if (malos.length) { est.textContent = 'Revisa el correo de: ' + malos.map((x) => x.tipo).join(', ') + '.'; return; }
        const nota = U.leerForm(f).nota || '';
        try {
          await U.conCarga(cu.querySelector('#mOk'), async () => {
            est.textContent = 'Preparando el PDF…';
            const doc = await ACT.pdf.generar(F), buf = doc.output('arraybuffer');
            if (buf.byteLength > 3 * 1024 * 1024) throw new Error('El PDF pesa ' + (buf.byteLength / 1048576).toFixed(1).replace('.', ',') + ' MB y supera el límite de 3 MB para adjuntar. Usa «Compartir PDF» o quita algunas fotos.');
            est.textContent = 'Enviando…';
            const token = await IC.auth.tokenPara(['Mail.Send']);
            const para = sel.filter((x) => x.k === 'cli'), copia = sel.filter((x) => x.k !== 'cli');
            const destino = (para.length ? para : copia.slice(0, 1)), cc = para.length ? copia : copia.slice(1);
            const msg = { message: {
              subject: 'Acta de entrega ' + F.Title + ' · ' + F.tipo_trabajo + ' · ' + F.cliente,
              body: { contentType: 'HTML', content: cuerpo(F, nota, App.usuario.nombre) },
              toRecipients: destino.map((x) => ({ emailAddress: { address: x.email } })),
              ccRecipients: cc.map((x) => ({ emailAddress: { address: x.email } })),
              attachments: [{ '@odata.type': '#microsoft.graph.fileAttachment', name: ACT.pdf.nombreArchivo(F), contentType: 'application/pdf', contentBytes: base64(buf) }]
            }, saveToSentItems: true };
            const r = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(msg) });
            if (!r.ok) {
              let det = ''; try { const j = await r.json(); det = (j.error && (j.error.code + ' ' + j.error.message)) || ''; } catch (x) { /* sin detalle */ }
              if (/MailboxNotEnabled|MailboxNotFound|ResourceNotFound/i.test(det)) throw new Error('Tu cuenta no tiene buzón de correo de Microsoft 365. Pide a otra persona de Ideas Control que envíe el acta, o usa «Compartir PDF».');
              if (r.status === 401 || r.status === 403 || /AccessDenied/i.test(det)) throw new Error('Falta el permiso «Mail.Send» de la aplicación en Microsoft Entra ID. Avisa a la Dirección de Operaciones.');
              throw new Error('Microsoft respondió ' + r.status + (det ? ': ' + det : ''));
            }
            const reg = { en: new Date().toISOString(), por: App.usuario.nombre, para: sel.map((x) => x.email) };
            F.correo = JSON.stringify(reg);
            try { await G.actualizar('ACT_Actas', F._id, { correo: F.correo }); } catch (x) { console.warn('No se guardó el registro del envío', x); }
            const i = (App.actas || []).findIndex((a) => a.Title === F.Title); if (i >= 0) App.actas[i].correo = F.correo;
          });
          U.cerrarModal(); U.aviso('Acta enviada a ' + sel.map((x) => x.email).join(', '), 'ok', 7000);
          if (o.alTerminar) o.alTerminar(true);
        } catch (er) { est.textContent = ''; U.aviso(U.mensajeError(er), 'err', 12000); }
      };
    });
  }
  ACT.correo = { dialogo };
})();
