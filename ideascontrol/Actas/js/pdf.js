/* =====================================================================
   APP-121 · Actas — PDF del acta y archivo en SharePoint
   El PDF se arma siempre desde el registro (ACT_Actas): quien tenga acceso a la app lo descarga igual
   aunque no tenga permiso en la carpeta del cliente. Secciones de 2105-FOR-OPE / 2408-FOR-OPE.
   Anexo final: registro fotográfico (fotos de ACT_Fotos, 2 por fila, reducidas a 1200 px).
   Archivo: 01_CLIENTES › [código o NIT] [RAZÓN SOCIAL] › [carpeta del tipo] › Actas de entrega › ACT-000001_AAAA-MM-DD_Cliente.pdf
   ===================================================================== */
window.ACT = window.ACT || {};
(function () {
  const G = IC.graph, U = IC.ui;
  const LIBS = ['https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js', 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js'];
  const AZUL = [14, 118, 188], TEAL = [21, 144, 144], CLARO = [227, 239, 249], TINTA = [34, 34, 34], GRIS = [110, 120, 130], NOTA = [251, 245, 227], NOTAT = [90, 74, 18];
  const cargarScript = (src) => new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar la librería de PDF. Revise la conexión.')); document.head.appendChild(s); });
  async function libs() { if (!(window.jspdf && window.jspdf.jsPDF)) await cargarScript(LIBS[0]); if (!window.jspdf.jsPDF.API.autoTable) await cargarScript(LIBS[1]); }
  let logoPng = null;
  async function logo() {
    if (logoPng) return logoPng;
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = CFG.logo;
    await new Promise((ok) => { img.onload = ok; img.onerror = ok; });
    if (!img.naturalWidth) return null;
    const h = Math.min(160, img.naturalHeight), w = Math.round(img.naturalWidth * h / img.naturalHeight);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h);
    logoPng = { url: cv.toDataURL('image/png'), r: img.naturalWidth / img.naturalHeight };
    return logoPng;
  }
  const limpio = (v) => String(v == null ? '' : v).replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[☐☒✔✓]/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ–—•…€›‹]/g, '');
  const fecha = (d) => (d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const fechaHora = (d) => (d ? new Date(d).toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
  const json = (v) => { try { const x = typeof v === 'string' ? JSON.parse(v || '[]') : v; return Array.isArray(x) ? x : []; } catch (e) { return []; } };

  async function generar(a) {
    await libs();
    const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'letter', compress: true });
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 15;
    const cod = a.formato || '', nombreFmt = (cod && CFG.formatos[cod]) || 'Acta de entrega y recibido a satisfacción';
    const lg = await logo(); let y = 12;
    if (lg) { doc.addImage(lg.url, 'PNG', M, y, 12 * lg.r, 12); }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...AZUL);
    doc.text('ACTA DE ENTREGA Y RECIBIDO A SATISFACCIÓN', W - M, y + 5, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GRIS);
    doc.text(limpio(a.Title + ' · ' + a.tipo_trabajo + (cod ? ' · ' + cod : '')), W - M, y + 10.5, { align: 'right' });
    y += 18;
    const T = (opc) => { doc.autoTable(Object.assign({ startY: y, margin: { left: M, right: M, top: 16, bottom: 16 }, theme: 'grid',
      styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.7, textColor: TINTA, lineColor: [200, 210, 220], lineWidth: 0.2, valign: 'middle', overflow: 'linebreak' },
      headStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold' } }, opc)); y = doc.lastAutoTable.finalY + 4; };
    const sec = (t) => { if (y > H - 40) { doc.addPage(); y = 18; } doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...TEAL); doc.text(limpio(t), M, y + 3.5); y += 6; };
    const pares = (L) => { const f = []; for (let i = 0; i < L.length; i += 2) { const p = L[i], q = L[i + 1] || ['', '']; f.push([p[0], limpio(p[1]), q[0], limpio(q[1])]); }
      T({ body: f, columnStyles: { 0: { fillColor: CLARO, fontStyle: 'bold', cellWidth: 34 }, 1: { cellWidth: (W - 2 * M - 68) / 2 }, 2: { fillColor: CLARO, fontStyle: 'bold', cellWidth: 34 } } }); };
    const texto = (t) => T({ body: [[limpio(t || '—')]] });

    T({ head: [['Código', 'Formato', 'N.° de acta', 'Fecha']], body: [[cod || '—', limpio(nombreFmt), a.Title, fecha(a.fecha)]], bodyStyles: { fontStyle: 'bold' } });
    sec('1. Identificación del servicio');
    pares([['Tipo de trabajo', a.tipo_trabajo], ['Fecha del servicio', fecha(a.fecha)], ['Ticket / OS', a.ticket_os || '—'], ['Orden de compra (OC)', a.oc || '—'],
      ['Agenda', a.actividad_id || '—'], ['Gestión de Clientes', a.tar_id || '—']]);
    sec('2. Información del cliente');
    pares([['Razón social', a.cliente], ['NIT', a.nit || '—'], ['Sede', a.sede || '—'], ['Ciudad', a.ciudad || '—'], ['Dirección', a.direccion || '—'], ['Contacto', a.contacto_nombre || '—'],
      ['Cargo', a.contacto_cargo || '—'], ['Correo / celular', [a.contacto_email, a.contacto_celular].filter(Boolean).join(' · ') || '—']]);
    sec('3. Información del servicio');
    pares([['Técnico responsable', a.tecnico_nombre || '—'], ['Tipo de trabajo', a.tipo_trabajo]].concat(a.proveedor ? [['Ejecutado por (proveedor)', a.proveedor], ['Registro', a.Title === 'PROVISIONAL' ? 'Pendiente de registro en Ideas Control' : 'Registrada en Ideas Control']] : []));
    T({ body: [['Motivo / objeto', limpio(a.motivo || '—')], ['Resumen del trabajo realizado', limpio(a.resumen || '—')]], columnStyles: { 0: { fillColor: CLARO, fontStyle: 'bold', cellWidth: 48 } } });
    const eq = json(a.equipos).filter((e) => e.equipo || e.serial);
    if (eq.length) {
      sec('4. Equipos entregados');
      T({ head: [['Equipo', 'Fabricante / modelo', 'Serial / ID', 'Ubicación', 'Estado final']], body: eq.map((e) => [e.equipo, e.modelo, e.serial, e.ubicacion, e.estado].map(limpio)),
        columnStyles: { 4: { cellWidth: 28 } } });
    }
    sec((eq.length ? '5' : '4') + '. Actividades realizadas');
    const act = json(a.actividades), marcadas = act.filter((x) => x.marcada && !x.libre).map((x) => x.actividad), libres = act.filter((x) => x.libre && x.actividad);
    if (marcadas.length) texto('• ' + marcadas.join('    • '));
    if (libres.length) T({ head: [['Actividad', 'Resultado', 'Observación']], body: libres.map((x) => [x.actividad, x.resultado, x.observacion].map(limpio)), columnStyles: { 1: { cellWidth: 32 } } });
    if (!marcadas.length && !libres.length) texto('—');
    let n = eq.length ? 6 : 5;
    sec(n++ + '. Resultado de la entrega');
    T({ body: [['Estado general', limpio(a.resultado || '—')], ['Recomendaciones', limpio(a.recomendaciones || '—')]], columnStyles: { 0: { fillColor: CLARO, fontStyle: 'bold', cellWidth: 48 } } });
    const pen = json(a.pendientes).filter((p) => p.texto);
    sec(n++ + '. Observaciones y pendientes');
    if (pen.length) T({ head: [['N.°', 'Observación / pendiente', 'Responsable', 'Fecha compromiso']], body: pen.map((p, i) => [String(i + 1), limpio(p.texto), limpio(p.responsable), fecha(p.fecha)]), columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 2: { cellWidth: 36 }, 3: { cellWidth: 30 } } });
    else texto('Sin observaciones ni pendientes.');
    sec(n++ + '. Observaciones del cliente'); texto(a.obs_cliente || 'Sin observaciones.');

    // Aceptación y firmas
    if (y > H - 95) { doc.addPage(); y = 18; }
    sec(n++ + '. Aceptación');
    T({ body: [['Resultado de la aceptación', limpio(a.aceptacion || '—')]], columnStyles: { 0: { fillColor: CLARO, fontStyle: 'bold', cellWidth: 48 } }, bodyStyles: { fontStyle: 'bold' } });
    doc.setFontSize(8); doc.setFont('helvetica', 'normal');
    const dec = doc.splitTextToSize(limpio(CFG.declaracion.join(' ')), W - 2 * M - 6), hd = dec.length * 3.5 + 4;
    doc.setFillColor(...NOTA); doc.rect(M, y, W - 2 * M, hd, 'F'); doc.setTextColor(...NOTAT); doc.text(dec, M + 3, y + 4.3); y += hd + 4;
    const bw = (W - 2 * M - 8) / 2, bh = 46;
    if (y + bh > H - 16) { doc.addPage(); y = 18; }
    [[M, 'Por Ideas Control', a.firma_ic, a.firma_ic_nombre, a.firma_ic_cargo, '', a.firma_ic_fecha], [M + bw + 8, 'Por el cliente (recibe a satisfacción)', a.firma_cli, a.firma_cli_nombre, a.firma_cli_cargo, a.firma_cli_documento, a.firma_cli_fecha]]
      .forEach(([x, tit, img, nom, cargo, docu, f]) => {
        doc.setDrawColor(200, 210, 220); doc.setLineWidth(0.2); doc.rect(x, y, bw, bh);
        doc.setFillColor(...CLARO); doc.rect(x, y, bw, 6, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...TINTA); doc.text(limpio(tit), x + 2, y + 4.2);
        if (img) { try { const p = doc.getImageProperties(img), k = Math.min((bw - 8) / p.width, 20 / p.height); doc.addImage(img, 'PNG', x + (bw - p.width * k) / 2, y + 8, p.width * k, p.height * k); } catch (e) { /* firma ilegible */ } }
        doc.setDrawColor(150, 160, 170); doc.line(x + 4, y + 30, x + bw - 4, y + 30);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
        doc.text(limpio('Nombre: ' + (nom || '')), x + 3, y + 34.5); doc.text(limpio('Cargo: ' + (cargo || '') + (docu ? '   ·   Documento: ' + docu : '')), x + 3, y + 38.5);
        doc.text(limpio('Firmado: ' + fechaHora(f)), x + 3, y + 42.5);
      });
    y += bh + 4;
    if (a.estado === 'ANULADA') { doc.setTextColor(192, 57, 43); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(limpio('ACTA ANULADA' + (a.anulada_motivo ? ': ' + a.anulada_motivo : '')), M, y + 4); y += 8; }

    // Anexo: registro fotográfico (2 fotos por fila, 6 por página; reducidas a 1200 px para que el PDF pese poco)
    const fotos = json(a.fotos);
    if (fotos.length && ACT.fotos) {
      doc.addPage(); y = 18;
      sec('Anexo. Registro fotográfico (' + fotos.length + (fotos.length === 1 ? ' foto)' : ' fotos)'));
      const gap = 6, cw = (W - 2 * M - gap) / 2, ch = 68, cap = 9;
      for (let i = 0; i < fotos.length; i++) {
        const col = i % 2;
        if (col === 0 && i > 0) y += ch + cap + 5;
        if (col === 0 && y + ch + cap > H - 16) { doc.addPage(); y = 18; }
        const x = M + col * (cw + gap), f = fotos[i];
        doc.setDrawColor(200, 210, 220); doc.setLineWidth(0.2); doc.setFillColor(244, 247, 250); doc.rect(x, y, cw, ch, 'FD');
        try {
          const im = await ACT.fotos.dataUrl(f, 1200), k = Math.min((cw - 2) / im.w, (ch - 2) / im.h), w = im.w * k, h = im.h * k;
          doc.addImage(im.url, 'JPEG', x + (cw - w) / 2, y + (ch - h) / 2, w, h, undefined, 'FAST');
        } catch (e) { doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(...GRIS); doc.text('No se pudo cargar la foto', x + cw / 2, y + ch / 2, { align: 'center' }); }
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...TINTA);
        const pie = doc.splitTextToSize(limpio('Foto ' + (i + 1) + (f.desc ? '. ' + f.desc : '')), cw);
        doc.text(pie.slice(0, 2), x, y + ch + 4);
      }
    }
    const pags = doc.getNumberOfPages();
    for (let i = 1; i <= pags; i++) {
      doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GRIS);
      doc.text(limpio('Ideas Control Equipos y Soluciones S.A.S.  |  ' + a.Title + (cod ? '  |  ' + cod : '') + '  |  Página ' + i + ' de ' + pags), W / 2, H - 8, { align: 'center' });
    }
    return doc;
  }
  const nombreCarpeta = (s) => String(s || '').replace(/["*:<>?\/\\|#%{}~]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '').slice(0, 80);
  const nombreArchivo = (a) => nombreCarpeta(a.Title + '_' + String(a.fecha || '').slice(0, 10) + '_' + a.cliente).slice(0, 90) + '.pdf';

  // ---------- Carpeta del cliente en el sitio Ideas Control (misma regla de Proyectos y Comercial) ----------
  const clave = (s) => U.norm(String(s || '')).replace(/[^a-z0-9]/g, '');
  const ruta = (partes) => partes.map(encodeURIComponent).join('/');
  let drive = null;
  async function biblioteca() {
    if (drive) return drive;
    const d = CFG.docs, sitio = await G.llamar('GET', '/sites/' + d.host + ':' + d.ruta + '?$select=id');
    const drives = (await G.llamar('GET', '/sites/' + sitio.id + '/drives?$select=id,name,webUrl')).value || [];
    drive = drives.find((x) => clave(x.name) === clave(d.biblioteca) || clave(decodeURIComponent(String(x.webUrl || '').split('/').pop())) === clave(d.biblioteca));
    if (!drive) throw new Error('No se encontró la biblioteca ' + d.biblioteca + ' en el sitio Ideas Control.');
    return drive;
  }
  async function carpetas(padre) {
    return (await G.todas('/drives/' + drive.id + (padre.length ? '/root:/' + ruta(padre) + ':' : '/root') + '/children?$select=name,folder,webUrl&$top=999')).filter((x) => x.folder);
  }
  async function asegurar(padre, nombre) {
    try { return await G.llamar('POST', '/drives/' + drive.id + (padre.length ? '/root:/' + ruta(padre) + ':' : '/root') + '/children', { name: nombre, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }); }
    catch (e) { if (e.status !== 409) throw e; return await G.llamar('GET', '/drives/' + drive.id + '/root:/' + ruta(padre.concat([nombre])) + '?$select=id,name,webUrl'); }
  }
  function buscarCliente(L, emp) {
    const cod = clave(emp.codigo_cliente), cod2 = clave(emp.codigo_cliente_anterior), nit = clave(String(emp.nit || '').split('-')[0]), raz = clave(emp.razon_social);
    return L.find((x) => { const k = clave(x.name); return (cod && k.indexOf(cod) === 0) || (cod2 && k.indexOf(cod2) === 0) || (nit && nit.length >= 6 && k.indexOf(nit) >= 0) || (raz && raz.length >= 4 && k.indexOf(raz) >= 0); }) || null;
  }
  // Sube un archivo a la carpeta del cliente y devuelve { webUrl, ruta }. emp = registro de MAE_Empresas (o { razon_social, nit })
  // o = { carpeta: '03_Instalaciones', sub: 'Actas de entrega' (o '' para dejarlo en la carpeta del tipo), nombre, tipo }
  async function subirArchivo(a, emp, o, blob) {
    try { return await subirArchivo0(a, emp, o, blob); }
    catch (e) {
      if (e && (e.status === 401 || e.status === 403)) {   // el permiso que falta es del sitio Ideas Control, no de las listas de IC Apps
        const x = new Error('No tiene permiso para guardar en la carpeta del cliente (sitio Ideas Control › biblioteca ' + CFG.docs.biblioteca + '). Pida a la Dirección de Operaciones permiso de edición en esa biblioteca, o que alguien con ese permiso abra esta acta y dé «Reintentar».');
        x.status = e.status; x.propio = true; throw x;
      }
      throw e;
    }
  }
  async function subirArchivo0(a, emp, o, blob) {
    await biblioteca();
    emp = emp || { razon_social: a.cliente, nit: a.nit };
    const ex = buscarCliente(await carpetas([]), emp);
    const cli = ex ? ex.name : nombreCarpeta(((emp.codigo_cliente || emp.nit || '') + ' ' + (emp.razon_social || a.cliente)).trim());
    if (!ex) await asegurar([], cli);
    const tipo = o.carpeta || '04_Mantenimiento';
    await asegurar([cli], tipo);
    const dir = [cli, tipo];
    if (o.sub) { await asegurar(dir, o.sub); dir.push(o.sub); }
    const partes = dir.concat([o.nombre]);
    const res = await fetch('https://graph.microsoft.com/v1.0/drives/' + drive.id + '/root:/' + ruta(partes) + ':/content',
      { method: 'PUT', headers: { Authorization: 'Bearer ' + await IC.auth.token(), 'Content-Type': o.tipo || 'application/octet-stream' }, body: blob });
    if (!res.ok) { const e = new Error(res.status === 401 || res.status === 403 ? 'No tiene permiso para guardar en la carpeta del cliente (sitio Ideas Control › 01_CLIENTES).' : res.status === 423 ? 'El archivo está abierto y bloqueado por otra persona; ciérrelo y use «Reintentar».' : 'SharePoint respondió ' + res.status); e.status = res.status; throw e; }
    const it = await res.json();
    return { webUrl: it.webUrl, ruta: [CFG.docs.biblioteca].concat(partes).join(' › ') };
  }
  // Sube el PDF del acta a [cliente] › [carpeta del tipo] › Actas de entrega
  const subir = (a, emp, carpetaTipo, blob) => subirArchivo(a, emp, { carpeta: carpetaTipo, sub: CFG.docs.subcarpeta, nombre: nombreArchivo(a), tipo: 'application/pdf' }, blob);
  ACT.pdf = { generar, subir, subirArchivo, nombreArchivo };
})();
