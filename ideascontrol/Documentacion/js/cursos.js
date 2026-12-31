/* =====================================================================
   APP-105 · Gestión documental — Manuales por lecciones (video y PDF)
   Vistas: #/curso/<código> (tabla de contenido) · #/curso/<código>/<lección> (reproductor)
   Cada lección es un documento con su propio código (2201-MAN-OPE…) y puede tener video, PDF o los dos.
   Los capítulos y lecciones están en CFG.cursos (config.js). Los archivos NO van en GitHub: están en la
   biblioteca 00_Documentacion_Maestra de SharePoint y se reconocen por el código con que empieza el nombre.
   Cada persona los ve con su cuenta de Microsoft. El PDF se publica como cualquier documento.
   Para subirlos o reemplazarlos: botón «Subir videos» de la tabla de contenido (solo editores).
   ===================================================================== */
window.GD_CURSOS = (function () {
  const BASE = 'https://graph.microsoft.com/v1.0';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RE = /^(\d{4}-[A-Z]{3}-[A-Z]{3})_Cap(\d+)_Lec(\d+)[^/]*\.mp4$/i;
  const play = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';

  const cursos = () => CFG.cursos || [];
  // Sin ningún archivo subido, el manual solo lo ven los editores
  const visibles = () => cursos().filter((c) => GD_PUB.puede(GD_APP.usuario) || lecciones(c).some(hay));
  const lecciones = (c) => c.capitulos.flatMap((k) => k.lecciones.map((l) => Object.assign({ cap: k }, l)));
  const url = (c, l) => '#/curso/' + c.codigo + (l ? '/' + l.n : '');
  const docL = (l) => GD_APP.docs.find((d) => d.codigo === l.codigo) || {};
  const hay = (l) => !!(docL(l).video || docL(l).pdf);
  const tituloDoc = (l) => 'Cap' + l.n.split('.').map((x) => x.padStart(2, '0')).join(' Lec') + ' ' + l.titulo;
  // Nombre del archivo en SharePoint, que no acepta " * : < > ? / \ |  («Turnos: descansos» → «Turnos descansos»)
  const archivoDe = (l) => (l.codigo + ' - ' + tituloDoc(l)).replace(/["*:<>?/\\|#%]/g, '').replace(/\s+/g, ' ').trim() + '.mp4';
  const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  const total = (ls) => Math.round(ls.reduce((a, l) => a + l.seg, 0) / 60) + ' min';
  // Lección a la que pertenece un archivo: por su código (2201-MAN-OPE…) o por el nombre anterior (2200-MAN-OPE_Cap01_Lec01…)
  function leccionDe(nombre) {
    const m = String(nombre).match(RE), cod = (String(nombre).match(/^\d{4}-[A-Z]{3}-[A-Z]{3}/i) || [''])[0].toUpperCase();
    for (const c of cursos()) { const l = lecciones(c).find((x) => m ? c.codigo === cod && x.n === Number(m[2]) + '.' + Number(m[3]) : x.codigo === cod); if (l) return { c, l }; }
    return null;
  }

  // ---------- Tarjeta en el proceso y resultados del buscador ----------
  function deGrupo(grupoId) { return visibles().filter((c) => c.grupo === grupoId); }
  function tarjeta(c) {
    const ls = lecciones(c);
    return `<article class="doc"><div><div class="meta"><span class="cod">Serie ${esc(c.codigo.slice(0, 4))}</span><span class="tipo MAN">Tabla de contenido</span><span>${ls.length} lecciones · ${total(ls)}</span></div>
      <h3>${esc(c.titulo)}</h3><p>${esc(c.resumen)}</p></div><div class="acc"><a class="btn pri" href="${url(c)}">Ver contenido</a></div></article>`;
  }
  function buscar(q, norm) {
    const t = norm(q).split(/\s+/).filter(Boolean); if (!t.length) return [];
    return visibles().filter((c) => { const h = norm([c.codigo, c.titulo, c.resumen, 'tabla de contenido video'].join(' · ')); return t.every((p) => h.includes(p)); });
  }
  const resultado = (c) => `<a class="res" href="${url(c)}"><span class="tipo MAN">Contenido</span><div style="flex:1;min-width:0"><div class="cod">Serie ${esc(c.codigo.slice(0, 4))}</div><h4>${esc(c.titulo)}</h4>
    <div class="ruta">${esc(c.resumen)}</div></div></a>`;

  // ---------- Tabla de contenido ----------
  function indice(c, actual) {
    return c.capitulos.map((k) => `<section class="cv-cap"><header><span>Capítulo ${k.n}</span><h2>${esc(k.titulo)}</h2><small>${k.lecciones.length} lecciones · ${total(k.lecciones)}</small></header>
      <ol>${k.lecciones.map((l) => { const d = docL(l), si = hay(l), on = actual === l.n;
        const dentro = `<b class="n">${esc(l.n)}</b><span class="t"><em>${esc(l.codigo)}</em><strong>${esc(l.titulo)}</strong>${actual ? '' : `<small>${esc(l.resumen)}</small>`}</span><span class="d">${!si ? 'Pendiente' : [d.video && (actual ? mmss(l.seg) : 'Video ' + mmss(l.seg)), d.pdf && 'PDF'].filter(Boolean).join(' · ')}</span>`;
        return `<li>${si ? `<a href="${url(c, l)}"${on ? ' class="on" aria-current="page"' : ''}>${dentro}</a>` : `<div class="off">${dentro}</div>`}</li>`; }).join('')}</ol></section>`).join('');
  }
  function vista(main, codigo, n, app) {
    const c = cursos().find((x) => x.codigo === codigo); if (!c) { location.hash = '#/'; return; }
    const ls = lecciones(c), l = n && ls.find((x) => x.n === n);
    if (n && !l) { location.hash = url(c); return; }
    const area = app.areas.find((a) => a.grupos.some((g) => g.id === c.grupo)), grupo = area.grupos.find((g) => g.id === c.grupo);
    app.encabezado(area.nombre);
    document.title = (l ? l.codigo + ' · ' + l.titulo : c.titulo) + ' · Ideas Control';
    const migas = `<nav class="migas"><a href="#/">Inicio</a><span>›</span><a href="#/area/${area.id}">${esc(area.nombre)}</a><span>›</span>${l ? `<a href="${url(c)}">${esc(c.titulo)}</a><span>›</span>Lección ${esc(l.n)}` : esc(grupo.nombre)}</nav>`;
    if (!l) {
      const faltan = ls.filter((x) => !docL(x).video), primera = ls.find(hay);
      main.innerHTML = `<div class="wrap">${migas}<section class="dv-cab"><div><div class="meta"><span class="cod">Serie ${esc(c.codigo.slice(0, 4))}</span><span class="tipo MAN">Tabla de contenido</span><span>${ls.length} lecciones · ${total(ls)}</span></div>
        <h1>${esc(c.titulo)}</h1><p>${esc(c.resumen)}</p></div>
        <div class="dv-acc">${app.editor() ? '<button type="button" class="btn sec" id="cvSubir">Subir videos</button>' : ''}${primera ? `<a class="btn pri" href="${url(c, primera)}">${play}Empezar</a>` : ''}</div></section>
        ${app.editor() && faltan.length ? `<div class="pub-aviso">Faltan ${faltan.length} de ${ls.length} videos en SharePoint: ${faltan.map((x) => esc(x.codigo.slice(0, 4))).join(', ')}. Usa «Subir videos».</div>` : ''}
        <h2 class="seccion-t">Tabla de contenido</h2><div class="cv-indice">${indice(c)}</div></div>`;
      if ($('#cvSubir')) $('#cvSubir').onclick = () => subirVideos(c);
      return;
    }
    const d = docL(l), i = ls.indexOf(l), ant = ls[i - 1], sig = ls[i + 1];
    main.innerHTML = `<div class="wrap">${migas}<div class="cv-layout"><div>
        ${d.video && d.pdf ? '<div class="cv-tabs" role="group" aria-label="Formato"><button type="button" data-v="video" aria-pressed="true">Video</button><button type="button" data-v="pdf" aria-pressed="false">Manual en PDF</button></div>' : ''}
        <div class="cv-marco" id="cvMarco"><div class="dv-cargando"><span></span>Cargando el video…</div></div>
        <div class="cv-info"><div class="eyebrow">${esc(l.codigo)} · Capítulo ${l.cap.n} · Lección ${esc(l.n)}</div><h1>${esc(l.titulo)}</h1><p>${esc(l.resumen)}</p>
          ${app.editor() && (d.pdf || d.video) ? `<p><button type="button" class="chip editar" data-editar="${esc(l.codigo)}">✎ Editar</button></p>` : ''}
          ${l.practica ? `<div class="cv-practica"><b>Ahora practica</b>${esc(l.practica)}</div>` : ''}</div>
        <nav class="dv-nav">${ant ? `<a href="${url(c, ant)}"><small>← Anterior</small>${esc(ant.n)} · ${esc(ant.titulo)}</a>` : '<span></span>'}
          ${sig ? `<a class="sig" href="${url(c, sig)}"><small>Siguiente →</small>${esc(sig.n)} · ${esc(sig.titulo)}</a>` : `<a class="sig" href="${url(c)}"><small>Fin del capítulo</small>Volver a la tabla de contenido</a>`}</nav>
      </div><aside class="cv-indice cv-lado" aria-label="Tabla de contenido">${indice(c, l.n)}</aside></div></div>`;
    // La lista lateral abre en la lección que se está viendo; después se puede subir y bajar libremente.
    const lado = main.querySelector('.cv-lado'), on = lado.querySelector('a.on');
    if (on) lado.scrollTop += on.getBoundingClientRect().top - lado.getBoundingClientRect().top - (lado.clientHeight - on.offsetHeight) / 2;
    const ver = (que) => {
      main.querySelectorAll('.cv-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === que)));
      const marco = $('#cvMarco'); marco.classList.toggle('pdf', que === 'pdf'); marco.innerHTML = '<div class="dv-cargando"><span></span>Cargando…</div>';
      if (que === 'pdf') leerPdf(c, l); else reproducir(c, l);
    };
    main.querySelectorAll('.cv-tabs button').forEach((b) => { b.onclick = () => ver(b.dataset.v); });
    ver(d.pdf && (app.pdf || !d.video) ? 'pdf' : 'video');
  }

  async function leerPdf(c, l) {
    const marco = $('#cvMarco'), sigue = () => marco.isConnected && marco.classList.contains('pdf');
    try {
      const p = await IC.graph.llamar('POST', '/drives/' + GD_APP.driveId + '/items/' + docL(l).pdf.id + '/preview', { zoom: 1 });
      if (sigue()) marco.innerHTML = `<iframe title="${esc(l.titulo)}" src="${esc(p.getUrl)}" allowfullscreen></iframe>`;
    } catch (e) { if (sigue()) marco.innerHTML = `<div class="vacio">No se pudo mostrar el PDF (${esc(e.message)}). Inténtalo de nuevo en unos minutos.</div>`; }
  }

  // ---------- Reproductor ----------
  // Enlace temporal de SharePoint. Vence cerca de una hora después: si falla a mitad, se pide otro y sigue donde iba.
  // Si el navegador no puede con el enlace, se usa el reproductor de SharePoint.
  async function reproducir(c, l) {
    const v = docL(l).video, marco = $('#cvMarco'), sigue = () => marco.isConnected && !marco.classList.contains('pdf');
    if (!v) { $('#cvMarco').innerHTML = '<div class="vacio">Este video todavía no está publicado.</div>'; return; }
    const enlace = async () => (await IC.graph.llamar('GET', '/drives/' + GD_APP.driveId + '/items/' + v.id))['@microsoft.graph.downloadUrl'];
    const respaldo = async () => {
      try {
        const p = await IC.graph.llamar('POST', '/drives/' + GD_APP.driveId + '/items/' + v.id + '/preview', {});
        if (sigue()) $('#cvMarco').innerHTML = `<iframe title="${esc(l.titulo)}" src="${esc(p.getUrl)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
      } catch (e) { if (sigue()) $('#cvMarco').innerHTML = `<div class="vacio">No se pudo cargar el video (${esc(e.message)}). Inténtalo de nuevo en unos minutos.</div>`; }
    };
    try {
      const src = await enlace(); if (!sigue()) return;
      if (!src) { respaldo(); return; }
      const el = document.createElement('video');
      el.controls = true; el.playsInline = true; el.preload = 'metadata'; el.setAttribute('controlsList', 'nodownload'); el.addEventListener('contextmenu', (e) => e.preventDefault());   // sin «Guardar video como…»
      el.setAttribute('aria-label', l.titulo);
      let seguidos = 0;
      el.addEventListener('playing', () => { seguidos = 0; });
      el.addEventListener('error', async () => {
        if (!sigue()) return;
        if (seguidos++ >= 1) { respaldo(); return; }
        const t = el.currentTime || 0;
        try { el.src = await enlace(); el.addEventListener('loadedmetadata', () => { el.currentTime = t; if (t) el.play().catch(() => {}); }, { once: true }); } catch (e) { respaldo(); }
      });
      el.src = src; $('#cvMarco').replaceChildren(el);
    } catch (e) { console.warn(e); if (sigue()) respaldo(); }
  }

  // ---------- Subir videos (solo editores) ----------
  function carpetaDe(c) {
    const puesto = lecciones(c).map((l) => docL(l).video).find(Boolean); if (puesto) return puesto.carpeta;
    const cs = GD_APP.ctx.carpetas || {}, con = (p) => Object.keys(cs).filter((n) => n && cs[n].some((x) => x.indexOf(p) === 0)).sort((a, b) => cs[b].length - cs[a].length)[0];
    const serie = con(c.codigo.slice(0, 2)); if (serie) return serie;
    const bloque = con(c.codigo[0]) || '';
    const madre = bloque.indexOf('/') > 0 ? bloque.split('/').slice(0, -1).join('/') : bloque;
    return (madre ? madre + '/' : '') + c.codigo.slice(0, 4) + '_' + c.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  async function subirUno(carpeta, file, nombre, avance) {
    const ruta = (carpeta + '/' + nombre).split('/').map(encodeURIComponent).join('/');
    const s = await IC.graph.llamar('POST', '/drives/' + GD_APP.driveId + '/root:/' + ruta + ':/createUploadSession', { item: { '@microsoft.graph.conflictBehavior': 'replace' } });
    const T = 16 * 327680; let r = null;   // bloques múltiplos de 320 KiB
    for (let a = 0; a < file.size; a += T) {
      const b = Math.min(a + T, file.size); let ok = false;
      for (let k = 0; k < 4 && !ok; k++) {
        try { const res = await fetch(s.uploadUrl, { method: 'PUT', headers: { 'Content-Range': 'bytes ' + a + '-' + (b - 1) + '/' + file.size }, body: file.slice(a, b) }); ok = res.ok; if (ok) r = await res.json(); else if (res.status < 500 && res.status !== 429) throw Object.assign(new Error('SharePoint respondió ' + res.status), { fatal: true }); }
        catch (e) { if (e.fatal || k === 3) throw e; }
        if (!ok) await new Promise((f) => setTimeout(f, 1500 * (k + 1)));
      }
      if (!ok) throw new Error('se cortó la conexión');
      avance(b / file.size);
    }
    return r;
  }
  async function datos(c, l, id) {
    const area = GD_APP.areas.find((a) => a.grupos.some((g) => g.id === c.grupo)), grupo = area.grupos.find((g) => g.id === c.grupo), real = GD_APP.ctx.real || {};
    const f = { Title: tituloDoc(l), Codigo: l.codigo, Tipo_documento: 'MAN', Area: area.nombre, Grupo: grupo.nombre, Resumen: l.resumen, Formato: 'Video', Estado_documento: 'Vigente' };
    for (const k of Object.keys(f)) { try { await IC.graph.llamar('PATCH', '/drives/' + GD_APP.driveId + '/items/' + id + '/listItem/fields', { [real[k] || k]: f[k] }); } catch (e) { console.warn('Columna ' + k, e); } }
  }
  function cargarZip() {
    return window.JSZip ? Promise.resolve(window.JSZip) : new Promise((ok, mal) => { const s = document.createElement('script'); s.src = CFG.herramientasBase + 'assets/vendor/jszip.min.js'; s.onload = () => ok(window.JSZip); s.onerror = () => mal(new Error('No se pudo abrir el .zip')); document.head.appendChild(s); });
  }
  function subirVideos(c) {
    const carpeta = carpetaDe(c), fondo = document.createElement('div'); let ocupado = false;
    fondo.className = 'pub-fondo';
    fondo.innerHTML = `<div class="pub-caja" role="dialog" aria-modal="true" aria-label="Subir videos"><div class="pub-cab"><b>Subir videos</b><button type="button" class="pub-x" aria-label="Cerrar">×</button></div>
      <div class="pub-cuerpo"><p class="pub-nota">Elige el .zip del capítulo o los .mp4. Se guardan en SharePoint, en <b>${esc(CFG.docs.biblioteca + '/' + carpeta)}</b>. Si un video ya existe, se reemplaza.</p>
      <label class="pub-archivo"><input type="file" id="cvArch" accept=".mp4,.zip" multiple><span>Seleccionar .zip o .mp4</span></label><div id="cvLista" class="cv-subida" aria-live="polite"></div></div></div>`;
    document.body.appendChild(fondo);
    const cerrar = () => { if (!ocupado) fondo.remove(); };
    $('.pub-x', fondo).onclick = cerrar; fondo.addEventListener('click', (e) => { if (e.target === fondo) cerrar(); });
    $('#cvArch', fondo).onchange = async (e) => {
      const lista = $('#cvLista', fondo), fs = []; ocupado = true; e.target.disabled = true; $('.pub-archivo', fondo).hidden = true;
      let bien = 0, mal = 0;
      try {
        for (const f of Array.from(e.target.files)) {
          if (!/\.zip$/i.test(f.name)) { fs.push(f); continue; }
          lista.innerHTML = '<p>Abriendo el .zip…</p>';
          const z = await (await cargarZip()).loadAsync(f);
          for (const x of Object.values(z.files)) if (!x.dir && /\.mp4$/i.test(x.name)) fs.push(new File([await x.async('blob')], x.name.split('/').pop(), { type: 'video/mp4' }));
        }
        const filas = fs.map((f) => ({ f, l: (leccionDe(f.name) || {}).l })).sort((a, b) => a.f.name.localeCompare(b.f.name));
        lista.innerHTML = filas.map((x, i) => `<div><span>${esc(x.l ? x.l.codigo + ' ' + x.l.titulo : x.f.name)}</span><b data-f="${i}">${x.l ? 'En espera' : 'No corresponde a ninguna lección'}</b></div>`).join('') || '<p>No se encontraron videos .mp4.</p>';
        for (let i = 0; i < filas.length; i++) {
          const x = filas[i], est = $('[data-f="' + i + '"]', lista); if (!x.l) { mal++; continue; }
          try { const antes = docL(x.l).video;
            const r = await subirUno(carpeta, x.f, archivoDe(x.l), (p) => { est.textContent = Math.round(p * 100) + ' %'; }); await datos(c, x.l, r.id);
            if (antes && antes.id !== r.id) await IC.graph.llamar('PATCH', '/drives/' + GD_APP.driveId + '/items/' + antes.id + '/listItem/fields', { [(GD_APP.ctx.real || {}).Estado_documento || 'Estado_documento']: 'Obsoleto' }); est.textContent = 'Listo'; bien++; }
          catch (err) { console.error(err); est.textContent = 'No se subió: ' + err.message; mal++; }
        }
      } catch (err) { console.error(err); lista.innerHTML = '<p>' + esc(err.message) + '</p>'; mal++; }
      ocupado = false;
      if (bien) { try { await GD_APP.recargar(); } catch (err) { console.warn(err); } }
      lista.insertAdjacentHTML('beforeend', `<div class="pub-acc"><span class="pub-estado">${bien} subido${bien === 1 ? '' : 's'}${mal ? ' · ' + mal + ' sin subir' : ''}</span><button type="button" class="btn pri" id="cvFin">Cerrar</button></div>`);
      $('#cvFin', fondo).onclick = cerrar;
    };
  }
  return { play, leccionDe, deGrupo, tarjeta, buscar, resultado, vista, esVideo: (n) => /\.(mp4|m4v|webm|mov)$/i.test(n) };
})();
