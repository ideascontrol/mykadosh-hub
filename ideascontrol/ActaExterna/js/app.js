/* =====================================================================
   Acta de entrega para proveedores (técnicos externos) — página pública, sin inicio de sesión
   El técnico de IC responsable envía el enlace desde la agenda (Programación › actividad › «📲 Acta del proveedor»):
     ?a=PRG-000123 &f=fecha &t=tipo &c=cliente &s=sitio &ci=ciudad &d=dirección &o=ticket/OS &oc=OC del cliente &p=proveedor &r=técnico IC &w=celular IC
   El proveedor la llena en el sitio, firman él y el cliente, y genera el PDF (mismo formato de Actas, número PROVISIONAL)
   con los datos del acta adjuntos dentro del PDF (acta_ic.json). Lo envía por WhatsApp al técnico de IC, que lo registra
   en Actas › «Registrar acta de proveedor»: ahí recibe su número oficial y se cierran agenda, tarea y proyecto.
   No se conecta a SharePoint ni guarda nada en servidores: el borrador queda solo en este celular.
   ===================================================================== */
(function () {
  const U = IC.ui, esc = U.esc;
  const PDFLIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
  const MAXF = 12;
  const Q = Object.fromEntries(new URLSearchParams(location.search));
  const CLAVE = 'ic_acta_ext_' + (Q.a || 'suelta');
  const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const tipos = (CFG.tiposIniciales || []).map((t) => t[0]);
  const tipoIni = tipos.find((t) => U.norm(t) === U.norm(Q.t || '')) || tipos.find((t) => Q.t && U.norm(Q.t).indexOf(U.norm(t).split(' ')[0]) === 0) || '';

  // ---------- Estado ----------
  let F = {
    fecha: Q.f && Q.f <= hoy() ? Q.f : hoy(), tipo_trabajo: tipoIni, oc: Q.oc || '', ticket_os: Q.o || '', cliente: Q.c || '', sede: Q.s || '', ciudad: Q.ci || '', direccion: Q.d || '',
    contacto_nombre: '', contacto_cargo: '', contacto_email: '', contacto_celular: '', motivo: '', resumen: '',
    actividades: [], equipos: [], resultado: '', recomendaciones: '', pendientes: [], obs_cliente: '', aceptacion: '',
    firma_ic: '', firma_ic_nombre: '', firma_ic_cargo: Q.p ? 'Técnico de ' + Q.p : '', firma_cli: '', firma_cli_nombre: '', firma_cli_cargo: '', firma_cli_documento: ''
  };
  let fotos = [];   // [{ data, w, h, desc }] solo en memoria (pesan mucho para guardarlas en el celular)
  try { const b = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (b) F = Object.assign(F, b); } catch (e) { /* sin borrador */ }
  const respaldar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(F)); } catch (e) { /* sin espacio */ } };

  const cargar = (src) => new Promise((ok, mal) => { if (window.PDFLib) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar la librería de PDF. Revisa la conexión.')); document.head.appendChild(s); });
  // Para el PDF: las fotos ya están en memoria como JPEG
  window.ACT = window.ACT || {};
  ACT.fotos = { dataUrl: async (f) => ({ url: f.data, w: f.w, h: f.h }) };

  // ---------- Pantalla ----------
  const c = document.getElementById('contenido');
  let firmaIC = null, firmaCli = null;
  function sec(n, t, html) { return '<section class="act-sec"><h2><span>' + n + '</span>' + esc(t) + '</h2>' + html + '</section>'; }
  function pintar() {
    c.innerHTML = '<div class="ext-info">' + (Q.a ? 'Actividad <b>' + esc(Q.a) + '</b> de la agenda de Ideas Control' + (Q.p ? ' · ejecuta <b>' + esc(Q.p) + '</b>' : '') + '<br>' : '') +
      (Q.r ? 'Responsable en Ideas Control: <b>' + esc(Q.r) + '</b>' + (Q.w ? ' · WhatsApp +' + esc(Q.w) : '') + '<br>' : '') +
      '<span class="ext-nota">Llena el acta en el sitio, pide la firma del cliente y al final envía el PDF por WhatsApp. Lo que escribes se guarda en este celular mientras terminas (las fotos no: agrégalas al final).</span></div>' +
      (!Q.a ? '<div class="ic-alerta chica">Este enlace no trae el código de la actividad. Pídele a Ideas Control el enlace desde su agenda.</div>' : '') +
      '<form class="ic-form" id="fE" novalidate autocomplete="off">' +
      sec(1, 'Servicio', '<div class="ic-campos">' +
        U.campo({ name: 'tipo_trabajo', label: 'Tipo de trabajo', t: 'select', op: tipos.map((x) => [x, x]), valor: F.tipo_trabajo, req: true, c: 'c6' }) +
        U.campo({ name: 'fecha', label: 'Fecha del servicio', t: 'date', valor: F.fecha, req: true, c: 'c6' }) +
        U.campo({ name: 'ticket_os', label: 'Ticket / OS', valor: F.ticket_os, c: 'c6' }) + U.campo({ name: 'oc', label: 'Orden de compra (OC)', valor: F.oc, c: 'c6' }) + '</div>') +
      sec(2, 'Cliente', '<div class="ic-campos">' +
        U.campo({ name: 'cliente', label: 'Cliente', valor: F.cliente, req: true, c: 'c6' }) + U.campo({ name: 'sede', label: 'Sitio / sede', valor: F.sede, c: 'c6' }) +
        U.campo({ name: 'ciudad', label: 'Ciudad', valor: F.ciudad, c: 'c6' }) + U.campo({ name: 'direccion', label: 'Dirección', valor: F.direccion, c: 'c6' }) +
        U.campo({ name: 'contacto_nombre', label: 'Contacto que recibe', valor: F.contacto_nombre, req: true, c: 'c6' }) + U.campo({ name: 'contacto_cargo', label: 'Cargo', valor: F.contacto_cargo, c: 'c6' }) +
        U.campo({ name: 'contacto_email', label: 'Correo', t: 'email', valor: F.contacto_email, c: 'c6' }) + U.campo({ name: 'contacto_celular', label: 'Celular', valor: F.contacto_celular, c: 'c6' }) + '</div>') +
      sec(3, 'Trabajo realizado', '<div class="ic-campos">' +
        U.campo({ name: 'motivo', label: 'Motivo / objeto', t: 'textarea', filas: 2, valor: F.motivo, c: 'c12' }) +
        U.campo({ name: 'resumen', label: 'Resumen del trabajo realizado', t: 'textarea', filas: 3, valor: F.resumen, req: true, c: 'c12' }) +
        '<div class="ic-campo c12 ext-acts"><label>Actividades realizadas</label>' + CFG.actividades.map((x, i) => '<label><input type="checkbox" data-act="' + i + '"' + (F.actividades.some((y) => y.actividad === x && y.marcada) ? ' checked' : '') + '> ' + esc(x) + '</label>').join('') + '</div></div>') +
      sec(4, 'Equipos', '<div id="eqs"></div><button type="button" class="ic-btn sec chico" id="eqMas">+ Equipo</button><p class="ext-nota">Un renglón por equipo, con su serial (cada serial es único).</p>') +
      sec(5, 'Resultado', '<div class="ic-campos">' +
        U.campo({ name: 'resultado', label: 'Estado general', t: 'select', op: CFG.resultados.map((x) => [x, x]), valor: F.resultado, c: 'c6' }) +
        U.campo({ name: 'recomendaciones', label: 'Recomendaciones', t: 'textarea', filas: 2, valor: F.recomendaciones, c: 'c12' }) + '</div>') +
      sec(6, 'Observaciones y pendientes', '<div id="pens"></div><button type="button" class="ic-btn sec chico" id="penMas">+ Pendiente</button>') +
      sec(7, 'Registro fotográfico', '<div class="act-fotos" id="fts"></div><label class="ic-btn sec chico act-foto-btn">📷 Agregar fotos<input type="file" accept="image/*" multiple hidden id="ftIn"></label><span class="ext-nota" id="ftEst"></span>') +
      sec(8, 'Aceptación', '<div class="ic-campos">' +
        U.campo({ name: 'aceptacion', label: 'Resultado de la aceptación', t: 'select', op: CFG.aceptaciones.map((x) => [x, x]), valor: F.aceptacion, req: true, c: 'c6' }) +
        U.campo({ name: 'obs_cliente', label: 'Observaciones del cliente', t: 'textarea', filas: 2, valor: F.obs_cliente, c: 'c12' }) + '</div>' +
        '<div class="act-firmas"><div class="act-firma-caja"><b>Técnico que ejecuta' + (Q.p ? ' (' + esc(Q.p) + ')' : '') + '</b><div id="fIC"></div>' +
          U.campo({ name: 'firma_ic_nombre', label: 'Nombre', valor: F.firma_ic_nombre, req: true }) + U.campo({ name: 'firma_ic_cargo', label: 'Cargo', valor: F.firma_ic_cargo }) + '</div>' +
        '<div class="act-firma-caja"><b>Cliente (recibe a satisfacción)</b><div id="fCli"></div>' +
          U.campo({ name: 'firma_cli_nombre', label: 'Nombre', valor: F.firma_cli_nombre, req: true }) + U.campo({ name: 'firma_cli_cargo', label: 'Cargo', valor: F.firma_cli_cargo }) +
          U.campo({ name: 'firma_cli_documento', label: 'Documento', valor: F.firma_cli_documento }) + '</div></div>') +
      '<div id="listo"></div></form><div class="ext-fin"><button type="button" class="ic-btn" id="bPdf">Generar acta (PDF)</button></div>';
    const f = c.querySelector('#fE');
    firmaIC = ACT.firma(c.querySelector('#fIC'), { valor: F.firma_ic }); firmaCli = ACT.firma(c.querySelector('#fCli'), { valor: F.firma_cli });
    pintarEquipos(); pintarPendientes(); pintarFotos();
    f.addEventListener('input', leer); f.addEventListener('change', leer);
    c.querySelector('#eqMas').onclick = () => { leer(); F.equipos.push({ equipo: '', modelo: '', serial: '', ubicacion: '', estado: CFG.estadosEquipo[0] }); pintarEquipos(); respaldar(); };
    c.querySelector('#penMas').onclick = () => { leer(); F.pendientes.push({ texto: '', responsable: '', fecha: '' }); pintarPendientes(); respaldar(); };
    c.querySelector('#ftIn').onchange = (e) => agregarFotos(Array.from(e.target.files || []));
    document.getElementById('bPdf').onclick = generar;
  }
  function pintarEquipos() {
    const caja = c.querySelector('#eqs');
    caja.innerHTML = F.equipos.map((e, i) => '<div class="ext-fila" data-eq="' + i + '"><input data-k="equipo" placeholder="Equipo" value="' + esc(e.equipo) + '"><input data-k="modelo" placeholder="Fabricante / modelo" value="' + esc(e.modelo) + '">' +
      '<input data-k="serial" placeholder="Serial" value="' + esc(e.serial) + '"><input data-k="ubicacion" placeholder="Ubicación" value="' + esc(e.ubicacion) + '">' +
      '<select data-k="estado">' + CFG.estadosEquipo.map((x) => '<option' + (x === e.estado ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select><button type="button" class="ext-quitar" title="Quitar">✕</button></div>').join('');
    caja.querySelectorAll('.ext-quitar').forEach((b) => { b.onclick = () => { leer(); F.equipos.splice(+b.parentNode.dataset.eq, 1); pintarEquipos(); respaldar(); }; });
  }
  function pintarPendientes() {
    const caja = c.querySelector('#pens');
    caja.innerHTML = F.pendientes.map((p, i) => '<div class="ext-fila pen" data-pen="' + i + '"><input data-k="texto" placeholder="Observación / pendiente" value="' + esc(p.texto) + '"><input data-k="responsable" placeholder="Responsable" value="' + esc(p.responsable) + '">' +
      '<input type="date" data-k="fecha" value="' + esc(p.fecha) + '"><button type="button" class="ext-quitar" title="Quitar">✕</button></div>').join('');
    caja.querySelectorAll('.ext-quitar').forEach((b) => { b.onclick = () => { leer(); F.pendientes.splice(+b.parentNode.dataset.pen, 1); pintarPendientes(); respaldar(); }; });
  }
  function pintarFotos() {
    const caja = c.querySelector('#fts');
    caja.innerHTML = fotos.map((x, i) => '<figure class="act-foto"><img src="' + x.data + '" alt="Foto ' + (i + 1) + '"><button type="button" class="act-quitar" data-q="' + i + '">✕</button><input type="text" data-d="' + i + '" maxlength="140" placeholder="Descripción (opcional)" value="' + esc(x.desc) + '"></figure>').join('');
    caja.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => { fotos.splice(+b.dataset.q, 1); pintarFotos(); }; });
    caja.querySelectorAll('[data-d]').forEach((t) => { t.oninput = () => { fotos[+t.dataset.d].desc = t.value; }; });
    c.querySelector('.act-foto-btn').hidden = fotos.length >= MAXF;
  }
  async function agregarFotos(files) {
    files = files.filter((x) => /^image\//.test(x.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(x.name)).slice(0, MAXF - fotos.length);
    const est = c.querySelector('#ftEst');
    for (let i = 0; i < files.length; i++) {
      est.textContent = 'Reduciendo ' + (i + 1) + ' de ' + files.length + '…';
      try {
        const r = await IC.comprimir(files[i], { formato: 'jpg', calidad: 0.68, maxAncho: 1280, maxAlto: 1280 });
        const data = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(r.file); });
        fotos.push({ data, w: r.ancho, h: r.alto, desc: '' });
      } catch (e) { U.aviso('No se pudo leer ' + files[i].name + '. Si es HEIC, toma la foto con la cámara en JPG.', 'warn', 7000); }
    }
    est.textContent = fotos.length ? fotos.length + ' foto(s)' : ''; pintarFotos();
  }
  function leer() {
    const f = c.querySelector('#fE'); if (!f) return;
    Object.assign(F, U.leerForm(f));
    F.actividades = CFG.actividades.map((x, i) => ({ actividad: x, marcada: !!c.querySelector('[data-act="' + i + '"]:checked') })).filter((x) => x.marcada);
    c.querySelectorAll('[data-eq]').forEach((r) => { const e = F.equipos[+r.dataset.eq]; r.querySelectorAll('[data-k]').forEach((x) => { e[x.dataset.k] = x.value.trim(); }); });
    c.querySelectorAll('[data-pen]').forEach((r) => { const p = F.pendientes[+r.dataset.pen]; r.querySelectorAll('[data-k]').forEach((x) => { p[x.dataset.k] = x.value.trim(); }); });
    respaldar();
  }

  // ---------- Generar el PDF con los datos adjuntos ----------
  async function generar() {
    leer();
    F.firma_ic = firmaIC.vacia() ? '' : firmaIC.png(); F.firma_cli = firmaCli.vacia() ? '' : firmaCli.png();
    const f = c.querySelector('#fE'), err = {};
    ['tipo_trabajo', 'fecha', 'cliente', 'contacto_nombre', 'resumen', 'aceptacion', 'firma_ic_nombre', 'firma_cli_nombre'].forEach((k) => { if (!String(F[k] || '').trim()) err[k] = 'Obligatorio'; });
    if (F.fecha > hoy()) err.fecha = 'No puede ser una fecha futura';
    if (F.contacto_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(F.contacto_email)) err.contacto_email = 'Correo no válido';
    if (!U.marcarErrores(f, err)) { U.aviso('Revisa los campos marcados.', 'warn'); return; }
    if (!F.firma_ic || !F.firma_cli) { U.aviso('Falta ' + [!F.firma_ic && 'la firma del técnico', !F.firma_cli && 'la firma del cliente'].filter(Boolean).join(' y ') + '.', 'warn', 6000); c.querySelector('.act-firmas').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const ser = F.equipos.map((e) => String(e.serial || '').trim().toUpperCase()).filter(Boolean), rep = ser.filter((x, i) => ser.indexOf(x) !== i);
    if (rep.length) { U.aviso('El serial ' + rep[0] + ' está repetido.', 'warn'); return; }
    if (F.aceptacion !== 'Aceptado' && !F.pendientes.some((p) => p.texto) && !F.obs_cliente) { U.aviso('Si no es «Aceptado», escribe las observaciones del cliente o los pendientes.', 'warn', 7000); return; }
    const b = document.getElementById('bPdf'); b.disabled = true; b.textContent = 'Generando…';
    try {
      const ahora = new Date().toISOString(), tipo = (CFG.tiposIniciales || []).find((t) => t[0] === F.tipo_trabajo);
      const datos = Object.assign({}, F, { v: 1, origen: 'proveedor', actividad_id: Q.a || '', proveedor: Q.p || '', responsable_ic: Q.r || '', firma_ic_fecha: ahora, firma_cli_fecha: ahora, generada_en: ahora,
        equipos: F.equipos.filter((e) => e.equipo || e.serial), pendientes: F.pendientes.filter((p) => p.texto), fotos: fotos.map((x) => ({ data: x.data, w: x.w, h: x.h, desc: x.desc })) });
      const r = Object.assign({}, datos, { Title: 'PROVISIONAL', estado: 'FIRMADA', formato: tipo ? tipo[1] : '', tecnico_nombre: Q.r || '', tar_id: '',
        actividades: JSON.stringify(datos.actividades), equipos: JSON.stringify(datos.equipos), pendientes: JSON.stringify(datos.pendientes), fotos: JSON.stringify(datos.fotos) });
      const doc = await ACT.pdf.generar(r);
      await cargar(PDFLIB);
      const pdf = await PDFLib.PDFDocument.load(doc.output('arraybuffer'));
      await pdf.attach(new TextEncoder().encode(JSON.stringify(datos)), 'acta_ic.json', { mimeType: 'application/json', description: 'Datos del acta para registrarla en Ideas Control', creationDate: new Date(), modificationDate: new Date() });
      pdf.setTitle('Acta de entrega ' + (Q.a || '') + ' · ' + F.cliente); pdf.setAuthor(Q.p || 'Proveedor de Ideas Control'); pdf.setSubject('Acta de entrega de proveedor · Ideas Control');
      const bytes = await pdf.save();
      const nombre = 'Acta_' + (Q.a || 'proveedor') + '_' + F.fecha + '_' + String(F.cliente).replace(/[^\wÁÉÍÓÚÑáéíóúñ]+/g, '_').slice(0, 40) + '.pdf';
      listo(new File([bytes], nombre, { type: 'application/pdf' }));
    } catch (e) { console.error(e); U.aviso('No se pudo generar el PDF: ' + (e.message || e), 'err', 10000); }
    finally { b.disabled = false; b.textContent = 'Generar acta (PDF)'; }
  }
  function listo(file) {
    const url = URL.createObjectURL(file), kb = Math.round(file.size / 1024);
    const txt = 'Acta de entrega ' + (Q.a || '') + ' · ' + F.cliente + (F.sede ? ' · ' + F.sede : '') + ' · ' + F.fecha + (Q.p ? ' · ' + Q.p : '');
    const puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const caja = c.querySelector('#listo');
    caja.innerHTML = '<div class="ext-listo"><b>✅ Acta generada</b> (' + (kb > 1024 ? (kb / 1024).toFixed(1).replace('.', ',') + ' MB' : kb + ' KB') + ').<br>' +
      'Envíala por WhatsApp a <b>' + esc(Q.r || 'su contacto de Ideas Control') + '</b>' + (Q.w ? ' (+' + esc(Q.w) + ')' : '') + '.' +
      (puedeCompartir ? ' Al tocar «Enviar», elige WhatsApp y luego ese contacto.' : ' Descarga el PDF y adjúntalo en el chat.') +
      '<div class="ic-acciones" style="margin-top:10px">' + (puedeCompartir ? '<button type="button" class="ic-btn" id="bComp">📲 Enviar por WhatsApp</button>' : '') +
      '<a class="ic-btn' + (puedeCompartir ? ' sec' : '') + '" href="' + url + '" download="' + esc(file.name) + '">⬇ Descargar PDF</a>' +
      (Q.w ? '<a class="ic-btn sec" target="_blank" rel="noopener" href="https://wa.me/' + esc(Q.w) + '?text=' + encodeURIComponent(txt + ' (adjunto el PDF)') + '">Abrir chat con ' + esc((Q.r || 'Ideas Control').split(' ')[0]) + '</a>' : '') +
      '</div><p class="ext-nota">Cuando Ideas Control la registre, el acta recibe su número oficial y el cliente la recibe por correo. Si corriges algo, vuelve a generarla y envíala otra vez.</p></div>';
    const bc = caja.querySelector('#bComp');
    if (bc) bc.onclick = async () => { try { await navigator.share({ files: [file], title: txt, text: txt }); } catch (e) { if (e.name !== 'AbortError') U.aviso('No se pudo compartir: descarga el PDF y adjúntalo en WhatsApp.', 'warn', 7000); } };
    caja.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  pintar();
})();
