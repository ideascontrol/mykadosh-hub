/* =====================================================================
   APP-121 · Actas — registro fotográfico de los trabajos
   · Al elegir las fotos (cámara o galería del celular) se comprimen en el navegador a JPG
     (máx. 1600 px por lado, calidad 0,72: de 3-6 MB a unos 200-400 KB) y se suben de inmediato a la
     biblioteca ACT_Fotos del sitio IC Apps, carpeta del acta (ACT-000001/…). Así no se pierden si se cierra la app.
   · El acta guarda la lista en el campo «fotos» (JSON): [{ id, nombre, desc, w, h, kb, en, por }]
   · El PDF las incluye como anexo (ver pdf.js), de nuevo reducidas (máx. 1200 px) para que pese poco al enviarlo.
   ACT.fotos.panel(caja, F, { guardarAntes, alCambiar })  · formulario (borrador)
   ACT.fotos.galeria(caja, fotos)                           · consulta (firmada / anulada)
   ACT.fotos.dataUrl(foto, maxLado)                         · imagen JPEG para el PDF
   ===================================================================== */
window.ACT = window.ACT || {};
(function () {
  const G = IC.graph, U = IC.ui, esc = U.esc;
  const MAX = 12, LADO = 1600, CALIDAD = 0.72;
  let drive = null;
  const urls = {};   // id → blob URL (miniaturas ya descargadas)

  async function biblioteca() {
    if (drive) return drive;
    try {
      const sid = await G.sitio(CFG.sitio.host, CFG.sitio.ruta), lid = await G.listaId('ACT_Fotos');
      drive = await G.llamar('GET', '/sites/' + sid + '/lists/' + lid + '/drive?$select=id,webUrl');
    } catch (e) {
      if (/ACT_Fotos/.test(e.message || '') || e.status === 404) throw new Error('Falta la biblioteca ACT_Fotos en SharePoint: un administrador debe abrir el Instalador IC Apps y dar clic en «Crear estructura» (y luego «Aplicar permisos» de los técnicos).');
      throw e;
    }
    return drive;
  }
  async function subir(acta, file) {
    const d = await biblioteca();
    const nombre = acta + '_' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '_' + Math.random().toString(36).slice(2, 6) + '.jpg';
    const res = await fetch('https://graph.microsoft.com/v1.0/drives/' + d.id + '/root:/' + encodeURIComponent(acta) + '/' + encodeURIComponent(nombre) + ':/content',
      { method: 'PUT', headers: { Authorization: 'Bearer ' + await IC.auth.token(), 'Content-Type': 'image/jpeg' }, body: file });
    if (!res.ok) { const e = new Error(res.status === 401 || res.status === 403 ? 'No tiene permiso para guardar fotos (biblioteca ACT_Fotos de IC Apps). Avise a la Dirección de Operaciones.' : 'SharePoint respondió ' + res.status + ' al subir la foto'); e.status = res.status; throw e; }
    return res.json();
  }
  async function blob(f) {
    const d = await biblioteca();
    const res = await fetch('https://graph.microsoft.com/v1.0/drives/' + d.id + '/items/' + encodeURIComponent(f.id) + '/content', { headers: { Authorization: 'Bearer ' + await IC.auth.token() } });
    if (!res.ok) throw new Error('No se pudo leer la foto ' + (f.nombre || f.id) + ' (' + res.status + ')');
    return res.blob();
  }
  async function urlDe(f) { if (!urls[f.id]) urls[f.id] = URL.createObjectURL(await blob(f)); return urls[f.id]; }
  async function borrar(f) { try { const d = await biblioteca(); await G.llamar('DELETE', '/drives/' + d.id + '/items/' + encodeURIComponent(f.id)); } catch (e) { /* si no se puede borrar, solo se quita del acta */ } }

  // JPEG reducido (para el PDF): { url, w, h }
  async function dataUrl(f, maxLado) {
    const b = await blob(f), u = URL.createObjectURL(b);
    try {
      const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('Foto ilegible')); i.src = u; });
      const k = Math.min(1, (maxLado || 1200) / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
      return { url: cv.toDataURL('image/jpeg', 0.7), w, h };
    } finally { URL.revokeObjectURL(u); }
  }

  const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.round(n / 1024) + ' KB');
  function miniaturas(caja, fotos, editable, alCambiar, quitar) {
    caja.querySelectorAll('[data-foto]').forEach((fig) => {
      const f = fotos.find((x) => x.id === fig.dataset.foto); if (!f) return;
      const img = fig.querySelector('img');
      urlDe(f).then((u) => { img.src = u; img.classList.remove('cargando'); }).catch(() => { img.alt = 'No se pudo cargar'; img.classList.add('error'); });
      img.onclick = () => { if (urls[f.id]) window.open(urls[f.id], '_blank'); };
      if (editable) {
        const d = fig.querySelector('input'); d.oninput = () => { f.desc = d.value; alCambiar(); };
        fig.querySelector('.act-quitar').onclick = () => quitar(f);
      }
    });
  }
  const tarjeta = (f, i, editable) => '<figure class="act-foto" data-foto="' + esc(f.id) + '"><img class="cargando" alt="Foto ' + (i + 1) + '">' +
    (editable ? '<button type="button" class="act-quitar" title="Quitar foto">✕</button><input type="text" maxlength="140" placeholder="Descripción (opcional)" value="' + esc(f.desc || '') + '">'
      : '<figcaption>' + esc(f.desc || 'Foto ' + (i + 1)) + '</figcaption>') + '</figure>';

  // ---------- Formulario (borrador) ----------
  function panel(caja, F, o) {
    F.fotos = F.fotos || [];
    const pintar = () => {
      caja.innerHTML = (F.fotos.length ? '<div class="act-fotos">' + F.fotos.map((f, i) => tarjeta(f, i, true)).join('') + '</div>' : '') +
        '<label class="ic-btn sec chico act-foto-btn"' + (F.fotos.length >= MAX ? ' hidden' : '') + '>📷 Agregar fotos<input type="file" accept="image/*" multiple hidden></label>' +
        '<span class="act-foto-est"></span><p class="act-nota">Opcional. Fotos del trabajo terminado como testimonio (máximo ' + MAX + '). Se reducen a JPG liviano antes de subirlas, quedan guardadas con el acta y salen en el PDF.</p>';
      miniaturas(caja, F.fotos, true, o.alCambiar, quitar);
      caja.querySelector('input[type=file]').onchange = (e) => agregar(Array.from(e.target.files || []));
    };
    const est = (t) => { const s = caja.querySelector('.act-foto-est'); if (s) s.textContent = t || ''; };
    async function guardarLista() { if (F._id) await G.actualizar('ACT_Actas', F._id, { fotos: JSON.stringify(F.fotos) }); }
    async function agregar(files) {
      files = files.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name));
      if (!files.length) return;
      const cupo = MAX - F.fotos.length;
      if (files.length > cupo) { U.aviso('Solo caben ' + cupo + ' foto(s) más (máximo ' + MAX + ').', 'warn', 6000); files = files.slice(0, cupo); }
      const btn = caja.querySelector('.act-foto-btn'); btn.classList.add('ic-cargando'); btn.style.pointerEvents = 'none';
      let antes = 0, despues = 0, malas = [];
      try {
        if (!F._id) { est('Guardando el borrador…'); await o.guardarAntes(); }
        for (let i = 0; i < files.length; i++) {
          est('Reduciendo y subiendo ' + (i + 1) + ' de ' + files.length + '…');
          try {
            const r = await IC.comprimir(files[i], { formato: 'jpg', calidad: CALIDAD, maxAncho: LADO, maxAlto: LADO });
            const it = await subir(F.Title, r.file);
            antes += r.antes; despues += r.despues;
            F.fotos.push({ id: it.id, nombre: it.name, desc: '', w: r.ancho, h: r.alto, kb: Math.round(r.despues / 1024), en: new Date().toISOString(), por: App.usuario.email });
            await guardarLista();
          } catch (e) { malas.push(files[i].name + ': ' + U.mensajeError(e)); if (e.status === 401 || e.status === 403 || /ACT_Fotos/.test(e.message || '')) break; }
        }
      } catch (e) { malas.push(U.mensajeError(e)); }
      pintar();
      if (despues) est(files.length - malas.length + ' foto(s) guardada(s): ' + kb(antes) + ' → ' + kb(despues));
      if (malas.length) U.aviso('No se pudo subir: ' + malas.join(' · '), 'err', 10000);
      o.alCambiar();
    }
    async function quitar(f) {
      if (!(await U.confirmar('Quitar foto', '¿Quitar esta foto del acta?', 'Quitar'))) return;
      F.fotos = F.fotos.filter((x) => x.id !== f.id); pintar();
      try { await guardarLista(); } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
      borrar(f); o.alCambiar();
    }
    pintar();
  }

  // ---------- Consulta ----------
  function galeria(caja, fotos) {
    if (!fotos || !fotos.length) { caja.innerHTML = ''; return; }
    caja.innerHTML = '<h2 class="act-sub">Registro fotográfico <span>(' + fotos.length + ')</span></h2><div class="act-fotos">' + fotos.map((f, i) => tarjeta(f, i, false)).join('') + '</div>';
    miniaturas(caja, fotos, false);
  }

  ACT.fotos = { panel, galeria, dataUrl, MAX, subir };   // subir(acta, blobJPEG): también lo usa el registro de actas de proveedores
})();
