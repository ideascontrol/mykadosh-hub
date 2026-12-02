/* =====================================================================
   APP-121 · Actas — captura de firma con el dedo (celular) o el mouse
   firma = ACT.firma(contenedor, { valor: dataURL previa, soloLectura })
   firma.vacia() · firma.limpiar() · firma.png() → dataURL PNG recortada y liviana (≤ 480 × 170 px)
   ===================================================================== */
window.ACT = window.ACT || {};
ACT.firma = function (caja, o) {
  o = o || {};
  caja.innerHTML = '<div class="act-firma' + (o.soloLectura ? ' lectura' : '') + '"><canvas></canvas>' +
    (o.soloLectura ? '' : '<span class="act-firma-guia">Firme aquí</span><button type="button" class="act-firma-borrar">Borrar</button>') + '</div>';
  const cv = caja.querySelector('canvas'), ctx = cv.getContext('2d'), guia = caja.querySelector('.act-firma-guia');
  let trazos = [], actual = null, previa = o.valor || '', dibujo = false;

  function medir() {
    const r = cv.getBoundingClientRect(), dpr = Math.max(1, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); pintar();
  }
  function pintar() {
    const r = cv.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    if (previa && !trazos.length) {
      const img = new Image(); img.onload = () => { const k = Math.min(r.width / img.width, r.height / img.height); const w = img.width * k, h = img.height * k; ctx.drawImage(img, (r.width - w) / 2, (r.height - h) / 2, w, h); }; img.src = previa;
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#10243a'; ctx.lineWidth = 2.2;
    trazos.forEach((t) => { ctx.beginPath(); t.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (t.length === 1) ctx.lineTo(t[0][0] + 0.1, t[0][1] + 0.1); ctx.stroke(); });
    if (guia) guia.style.display = trazos.length || previa ? 'none' : '';
  }
  const punto = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  if (!o.soloLectura) {
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); if (previa) { previa = ''; } actual = [punto(e)]; trazos.push(actual); dibujo = true; pintar(); });
    cv.addEventListener('pointermove', (e) => { if (!actual) return; e.preventDefault(); actual.push(punto(e)); pintar(); });
    const fin = () => { actual = null; if (dibujo && o.alCambiar) o.alCambiar(); };
    cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    caja.querySelector('.act-firma-borrar').onclick = () => { trazos = []; previa = ''; dibujo = false; pintar(); if (o.alCambiar) o.alCambiar(); };
  }
  const ro = window.ResizeObserver ? new ResizeObserver(medir) : null; if (ro) ro.observe(cv); setTimeout(medir, 0);

  return {
    vacia: () => !trazos.length && !previa,
    cambiada: () => trazos.length > 0,
    limpiar: () => { trazos = []; previa = ''; pintar(); },
    // PNG recortada a lo dibujado, fondo blanco, máximo 480 × 170 px (unos 5-15 KB)
    png() {
      if (!trazos.length) return previa || '';
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      trazos.forEach((t) => t.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
      const m = 6; x0 -= m; y0 -= m; x1 += m; y1 += m;
      const w = Math.max(20, x1 - x0), h = Math.max(20, y1 - y0);
      let k = Math.min(1.6, 480 / w, 170 / h), url = '';
      for (let intento = 0; intento < 4; intento++, k *= 0.75) {   // la lista guarda hasta ~60.000 caracteres por campo
      const out = document.createElement('canvas'); out.width = Math.round(w * k); out.height = Math.round(h * k);
      const c2 = out.getContext('2d'); c2.fillStyle = '#fff'; c2.fillRect(0, 0, out.width, out.height);
      c2.lineCap = 'round'; c2.lineJoin = 'round'; c2.strokeStyle = '#10243a'; c2.lineWidth = Math.max(1.6, 2.2 * k);
      trazos.forEach((t) => { c2.beginPath(); t.forEach((p, i) => { const X = (p[0] - x0) * k, Y = (p[1] - y0) * k; i ? c2.lineTo(X, Y) : c2.moveTo(X, Y); }); if (t.length === 1) c2.lineTo((t[0][0] - x0) * k + 0.1, (t[0][1] - y0) * k + 0.1); c2.stroke(); });
      url = out.toDataURL('image/png');
      if (url.length < 55000) break;
      }
      return url;
    }
  };
};
