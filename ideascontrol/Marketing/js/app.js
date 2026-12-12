/* =====================================================================
   APP-112 · Marketing
   Vistas: #  calendario semanal · #lista · #pub/PUB-00001 · #temas · #tema/TEM-0001
           #aprobar · #metricas · #importar (js/importar.js) · #resumen · #generar[/TEM-0001[/contenido|newsletter]] (js/generador.js)
   Aprobación: mínimo CFG.minAprobaciones de las personas de CFG.usuarios. Cambiar el copy o la pieza
   de una publicación en aprobación o aprobada la devuelve a «En producción» (hay que volver a enviarla).
   ===================================================================== */
const App = { usuario: null, temas: [], pubs: [], mets: [], semana: null, filtro: { q: '', canal: '', estado: '', mes: '' }, mf: { desde: '', hasta: '', red: '' } };

(function () {
  const U = IC.ui, esc = U.esc, G = IC.graph, L = CFG.listas;
  const pad = (n, l) => String(n).padStart(l, '0');
  const dia = (iso) => String(iso || '').slice(0, 10);
  const hoyISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); };
  const sumarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); };
  const lunesDe = (iso) => { const d = new Date(iso + 'T12:00:00'); const w = (d.getDay() + 6) % 7; return sumarDias(iso, -w); };
  // Orden de semanas en toda la app: primero la semana actual, luego las que siguen (más cercana primero) y al final las anteriores (más reciente primero).
  // Sin semana ('') va al final.
  function cmpSem(a, b) {
    const h = lunesDe(hoyISO()), ka = !a ? 2 : a >= h ? 0 : 1, kb = !b ? 2 : b >= h ? 0 : 1;
    if (ka !== kb) return ka - kb;
    return ka === 0 ? String(a).localeCompare(String(b)) : String(b).localeCompare(String(a));
  }
  const semTema = (t) => (dia(t.semana_inicio) ? lunesDe(dia(t.semana_inicio)) : '');
  const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const fCorta = (iso) => iso ? new Date(dia(iso) + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) : '';
  const fLarga = (iso) => iso ? new Date(dia(iso) + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const n0 = (v) => Number(v || 0);
  const num = (v) => Math.round(n0(v)).toLocaleString('es-CO');
  const pct = (v) => (v === null || !isFinite(v)) ? '—' : (Math.round(v * 1000) / 10).toLocaleString('es-CO') + ' %';
  const ESTADOS = CFG.estados.map((e) => e[0]);
  const claseEstado = (e) => 'mkt-e' + Math.max(0, ESTADOS.indexOf(e));
  const chipEstado = (e) => '<span class="mkt-estado ' + claseEstado(e) + '">' + esc(e || 'Planeada') + '</span>';
  const icoCanal = (c) => { const n = U.norm(c); return n.indexOf('linkedin') >= 0 ? 'li' : n.indexOf('tiktok') >= 0 || n.indexOf('youtube') >= 0 ? 'tt' : n.indexOf('instagram') >= 0 && n.indexOf('facebook') < 0 ? 'ig' : 'fb'; };
  const chipCanal = (c) => '<span class="mkt-canal ' + icoCanal(c) + '">' + esc(c || '—') + '</span>';
  const opciones = (lista, sel, vacio) => (vacio !== undefined ? '<option value="">' + esc(vacio) + '</option>' : '') +
    lista.concat(sel && lista.indexOf(sel) < 0 ? [sel] : []).map((x) => '<option' + (x === sel ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
  const temaDe = (id) => App.temas.find((t) => t.Title === id);
  // Orden de las redes: LinkedIn Newsletter, LinkedIn Copy, LinkedIn Pg IC, Facebook, Instagram, TikTok, YouTube
  function ordenRed(c) {
    const i = CFG.ordenCanales.indexOf(c); if (i >= 0) return i;
    const n = U.norm(c || '');
    return /newsletter/.test(n) ? 0 : /pg ic|pagina|ideas control/.test(n) ? 2 : /linkedin/.test(n) ? 1 : /facebook/.test(n) ? 3 : /instagram/.test(n) ? 4 : /tiktok/.test(n) ? 5 : /youtube/.test(n) ? 6 : 9;
  }
  const pubDe = (id) => App.pubs.find((p) => p.Title === id);
  const interacciones = (m) => n0(m.reacciones) + n0(m.comentarios) + n0(m.compartidos) + n0(m.guardados) + n0(m.clics);
  const soyAprobador = () => !!CFG.usuarios[App.usuario.email];

  // ---------- Aprobaciones ----------
  function eventos(p) { try { const a = JSON.parse(p.aprobaciones || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function ronda(p) {
    const ev = eventos(p); let i = -1;
    ev.forEach((e, k) => { if (e.tipo === 'ENVIO') i = k; });
    return i < 0 ? [] : ev.slice(i + 1);
  }
  function aprobadores(p) {
    const r = ronda(p), ok = {};
    r.forEach((e) => { if (e.tipo === 'APROBADA') ok[e.email] = e; if (e.tipo === 'CAMBIOS') delete ok[e.email]; });
    return Object.keys(ok).map((k) => ok[k]);
  }
  const miDecision = (p) => { const r = ronda(p).filter((e) => e.email === App.usuario.email && (e.tipo === 'APROBADA' || e.tipo === 'CAMBIOS')); return r.length ? r[r.length - 1] : null; };
  const pendientesMias = () => App.pubs.filter((p) => p.estado === 'En aprobación' && !miDecision(p));

  // ---------- Carga ----------
  async function cargar() {
    const [t, p, m] = await Promise.all([G.items(L.temas, { top: 5000 }), G.items(L.pubs, { top: 5000 }), G.items(L.mets, { top: 5000 })]);
    App.temas = t.sort((a, b) => String(a.Title).localeCompare(String(b.Title)));
    App.pubs = p.sort((a, b) => dia(a.fecha).localeCompare(dia(b.fecha)) || String(a.Title).localeCompare(String(b.Title)));
    App.mets = m.sort((a, b) => dia(b.fecha_publicacion).localeCompare(dia(a.fecha_publicacion)));
    // Columnas de MKT_Metricas (las nuevas —fecha_corte, enlace_post, post_id— llegan con el instalador)
    try { const r = await G.llamar('GET', '/sites/' + await G.sitio(CFG.sitio.host, CFG.sitio.ruta) + '/lists/' + await G.listaId(L.mets) + '/columns?$select=name&$top=200'); App.colsMet = (r.value || []).map((c) => c.name); }
    catch (e) { App.colsMet = null; }
    try { const r = await G.llamar('GET', '/sites/' + await G.sitio(CFG.sitio.host, CFG.sitio.ruta) + '/lists/' + await G.listaId(L.pubs) + '/columns?$select=name&$top=200'); App.colsPub = (r.value || []).map((c) => c.name); }
    catch (e) { App.colsPub = null; }
    try { const r = await G.llamar('GET', '/sites/' + await G.sitio(CFG.sitio.host, CFG.sitio.ruta) + '/lists/' + await G.listaId(L.temas) + '/columns?$select=name&$top=200'); App.colsTema = (r.value || []).map((c) => c.name); }
    catch (e) { App.colsTema = null; }
  }
  const tieneCol = (c) => !App.colsMet || App.colsMet.indexOf(c) >= 0;
  // Semana de la campaña (lunes) ≠ fecha de publicación. Columna fecha_semana (llega con el instalador);
  // mientras no exista o esté vacía, se toma la semana del tema y, si no, el lunes de la fecha de publicación.
  const hayColSemana = () => !!(App.colsPub && App.colsPub.indexOf('fecha_semana') >= 0);
  function semanaDe(p) {
    if (p.fecha_semana) return dia(p.fecha_semana);
    const t = temaDe(p.tema_id); if (t && dia(t.semana_inicio)) return lunesDe(dia(t.semana_inicio));
    return lunesDe(dia(p.fecha) || hoyISO());
  }
  const conSemana = (campos, lunes) => { if (hayColSemana()) campos.fecha_semana = lunes; return campos; };
  // Completa fecha_semana en las publicaciones que no la tienen (una sola vez, en segundo plano)
  async function completarSemanas() {
    if (!hayColSemana()) return;
    const faltan = App.pubs.filter((p) => !p.fecha_semana);
    for (const p of faltan) { try { await guardarPub(p, { fecha_semana: semanaDe(p) }); } catch (e) { console.warn('fecha_semana', p.Title, e); return; } }
  }
  // Parecido entre dos textos (0 a 1): palabras de más de 3 letras en común
  function parecido(a, b) {
    const pal = (t) => U.norm(String(t || '').replace(/\*\*/g, '')).replace(/[^a-z0-9ñ ]+/g, ' ').split(' ').filter((w) => w.length > 3).slice(0, 40);
    const A = pal(a), B = pal(b); if (!A.length || !B.length) return 0;
    const sb = {}; B.forEach((w) => { sb[w] = 1; });
    return A.filter((w) => sb[w]).length / Math.min(A.length, B.length);
  }
  const metVacia = (m) => CAMPOS_MET.every((c) => !n0(m[c[0]]));
  // Filas vacías (sin números ni enlace) que tienen una gemela con datos: misma red, tipo, fecha de publicación y nombre parecido
  // Regla: misma red, tipo y día de publicación con una fila CON datos; se quitan tantas vacías como filas con datos haya ese día
  // (primero las de nombre parecido), para no tocar una vacía que sea de otro post todavía sin medir.
  function vaciasRepetidas() {
    const grupos = {};
    App.mets.forEach((m) => { if (!m.red || !dia(m.fecha_publicacion)) return; const k = m.red + '|' + (m.tipo || 'Orgánico') + '|' + dia(m.fecha_publicacion); (grupos[k] = grupos[k] || []).push(m); });
    const out = [];
    Object.keys(grupos).forEach((k) => {
      const g = grupos[k], llenas = g.filter((m) => !metVacia(m)), vacias = g.filter((m) => metVacia(m) && !m.enlace_post && !m.post_id);
      if (!llenas.length || !vacias.length) return;
      const orden = vacias.map((v) => ({ v, s: Math.max.apply(null, llenas.map((x) => parecido(x.nombre, v.nombre))) })).sort((a, b) => b.s - a.s);
      orden.forEach((o, i) => { if (o.s >= 0.5 || i < llenas.length) out.push(o.v); });
    });
    return out;
  }
  // Nombre corto de una métrica: primera frase del post, sin emojis al inicio ni hashtags (máx. ~90 caracteres)
  function nombreCorto(s) {
    let t = String(s || '').split(/\n/).map((x) => x.trim()).find((x) => x && !/^#/.test(x)) || String(s || '');
    t = t.replace(/#\S+/g, '').replace(/^[^\p{L}\p{N}¿¡"«]+/u, '').replace(/\s+/g, ' ').trim();
    const f = t.match(/^(.{20,}?[.?!])(\s|$)/); if (f && f[1].length <= 90) t = f[1];
    return t.length > 90 ? t.slice(0, 87).replace(/\s+\S*$/, '') + '…' : t;
  }
  // Nota de una métrica: corta y legible; si es larga (p. ej. un análisis pegado de Meta), el resto se despliega
  function notaHTML(t) {
    const txt = String(t || '').trim(); if (!txt) return '';
    if (txt.length <= 220) return '<div class="sec mkt-nota">' + esc(txt) + '</div>';
    const corte = txt.slice(0, 200).replace(/\s+\S*$/, '');
    return '<details class="mkt-nota-larga"><summary><span class="sec">' + esc(corte) + '… </span><b>Ver nota completa</b></summary><div class="mkt-nota">' + esc(txt) + '</div></details>';
  }
  async function guardarPub(p, campos) {
    if ('fecha_semana' in campos && !hayColSemana()) { campos = Object.assign({}, campos); delete campos.fecha_semana; }
    await G.actualizar(L.pubs, p._id, campos);
    Object.assign(p, campos);
  }

  // ---------- Encabezado ----------
  function pintarEncabezado() {
    const u = App.usuario, n = pendientesMias().length;
    document.getElementById('encabezado').innerHTML =
      '<a href="#"><img class="logo" src="' + CFG.logo + '" alt="Ideas Control"></a>' +
      '<div class="app-nombre"><b>' + esc(CFG.app.nombre) + '</b><span>' + CFG.app.id + ' · v' + CFG.app.version + '</span></div><div class="espacio"></div>' +
      '<nav class="mkt-nav"><a href="#" data-r="">Calendario</a><a href="#lista" data-r="lista">Publicaciones</a><a href="#temas" data-r="temas">Temas</a><a href="#generar" data-r="generar">Generar</a><a href="#revision" data-r="revision">Revisión</a>' +
      '<a href="#aprobar" data-r="aprobar">Por aprobar' + (n ? '<span class="mkt-badge">' + n + '</span>' : '') + '</a><a href="#metricas" data-r="metricas">Métricas</a><a href="#resumen" data-r="resumen">Resumen</a></nav>' +
      '<div class="ic-user">' + IC.portal.boton() + '<div class="datos"><b>' + esc(u.nombre) + '</b><span>' + esc(CFG.usuarios[u.email] || '') + '</span></div>' +
      '<div class="ic-avatar" title="' + esc(u.email) + '">' + esc(u.iniciales) + '</div><button class="ic-btn sec chico" id="btnSalir">Salir</button></div>';
    document.getElementById('encabezado').hidden = false;
    document.getElementById('btnSalir').onclick = () => IC.auth.salir();
    marcarNav((location.hash || '#').slice(1).split('/')[0]);
  }
  function marcarNav(r) {
    const alias = { pub: 'lista', tema: 'temas', importar: 'metricas' };
    document.querySelectorAll('.mkt-nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === (alias[r] || r)));
  }

  // =====================================================================
  // CALENDARIO SEMANAL
  // =====================================================================
  function vistaCalendario(raiz) {
    if (!App.semana) App.semana = lunesDe(hoyISO());
    const ini = App.semana, fin = sumarDias(ini, 6), F = App.filtro;
    const semana = App.pubs.filter((p) => dia(p.fecha) >= ini && dia(p.fecha) <= fin && (!F.canal || p.canal === F.canal) && (!F.estado || p.estado === F.estado));
    const temasSem = Array.from(new Set(semana.map((p) => p.tema_id).concat(App.temas.filter((t) => dia(t.semana_inicio) && lunesDe(dia(t.semana_inicio)) === ini).map((t) => t.Title)))).map(temaDe).filter(Boolean);
    const temaSem = temasSem[0] || null;
    const deTema = temaSem ? App.pubs.filter((p) => p.tema_id === temaSem.Title && p.estado !== 'Cancelada').length : 0;
    raiz.innerHTML = '<div class="ic-barra"><div><h1 class="ic-titulo">Calendario</h1><p class="ic-subtitulo" style="margin:0">Semana del ' + esc(fLarga(ini)) + ' al ' + esc(fLarga(fin)) + '</p></div><span class="espacio"></span>' +
      '<div class="mkt-semnav"><button class="ic-btn sec chico" id="sAnt">‹ Anterior</button><button class="ic-btn sec chico" id="sHoy">Esta semana</button><button class="ic-btn sec chico" id="sSig">Siguiente ›</button></div>' +
      '<button class="ic-btn sec" id="bImgs">📅 Copys y prompts de la semana</button><button class="ic-btn" id="bNueva">+ Publicación</button></div>' +
      '<div class="ic-filtros"><select id="fCanal">' + opciones(CFG.canales, F.canal, 'Todas las redes') + '</select><select id="fEstado">' + opciones(ESTADOS, F.estado, 'Todos los estados') + '</select></div>' +
      (temasSem.length ? '<div class="mkt-temasem">' + temasSem.map((t) => '<a href="#tema/' + esc(t.Title) + '"><span>Tema de la semana</span><b>' + esc(t.tema) + '</b></a>').join('') + '</div>' : '') +
      (temaSem && deTema < 6 ? '<div class="gen-aviso mkt-noimp" style="margin:0 0 12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center"><span>Esta semana tiene ' + deTema + ' publicación(es) en el portal. Las piezas diarias (Facebook, Instagram, LinkedIn, TikTok) se crean al generar el contenido de la semana.</span><a class="ic-btn chico" href="#generar/' + esc(temaSem.Title) + '/contenido">✨ Generar la semana</a></div>' : '') +
      '<div id="cCambio"></div><p class="sec mkt-noimp" style="margin:0 0 8px">Arrastre una publicación a otro día para cambiar su fecha. Use + para crear una en ese día.</p>' +
      '<div class="mkt-semana">' + DIAS.map((d, i) => {
        const f = sumarDias(ini, i), del = semana.filter((p) => dia(p.fecha) === f).sort((a, b) => ordenRed(a.canal) - ordenRed(b.canal));
        return '<div class="mkt-dia' + (f === hoyISO() ? ' hoy' : '') + '" data-fecha="' + f + '"><div class="cab"><b>' + d + '</b> ' + esc(fCorta(f)) + '<button class="mkt-mas" data-nueva="' + f + '" title="Nueva publicación el ' + esc(fLarga(f)) + '" aria-label="Nueva publicación el ' + esc(fLarga(f)) + '">+</button></div>' +
          (del.map(tarjeta).join('') || '<p class="mkt-libre">—</p>') + '</div>';
      }).join('') + '</div>';
    raiz.querySelector('#sAnt').onclick = () => { App.semana = sumarDias(App.semana, -7); vistaCalendario(raiz); };
    raiz.querySelector('#sSig').onclick = () => { App.semana = sumarDias(App.semana, 7); vistaCalendario(raiz); };
    raiz.querySelector('#sHoy').onclick = () => { App.semana = lunesDe(hoyISO()); vistaCalendario(raiz); };
    raiz.querySelector('#fCanal').onchange = (e) => { F.canal = e.target.value; vistaCalendario(raiz); };
    raiz.querySelector('#fEstado').onchange = (e) => { F.estado = e.target.value; vistaCalendario(raiz); };
    raiz.querySelector('#bNueva').onclick = () => nuevaPublicacion({ fecha: ini, tema_id: temaSem ? temaSem.Title : '' });
    if (temaSem) MKT_GEN.avisoCambios(raiz.querySelector('#cCambio'), temaSem);
    raiz.querySelector('#bImgs').onclick = (ev) => U.conCarga(ev.currentTarget, () => MKT_IMG.semana(ini));
    raiz.querySelectorAll('[data-nueva]').forEach((b) => { b.onclick = (ev) => { ev.preventDefault(); nuevaPublicacion({ fecha: b.dataset.nueva, tema_id: temaSem ? temaSem.Title : '' }); }; });
    // Arrastrar y soltar: cambia la fecha (y la campaña del UTM si cambia de semana)
    raiz.querySelectorAll('.mkt-tarjeta[data-id]').forEach((t) => {
      t.addEventListener('dragstart', (ev) => { ev.dataTransfer.setData('text/plain', t.dataset.id); ev.dataTransfer.effectAllowed = 'move'; t.classList.add('arrastrando'); });
      t.addEventListener('dragend', () => t.classList.remove('arrastrando'));
    });
    raiz.querySelectorAll('.mkt-dia[data-fecha]').forEach((col) => {
      col.addEventListener('dragover', (ev) => { ev.preventDefault(); col.classList.add('sobre'); });
      col.addEventListener('dragleave', () => col.classList.remove('sobre'));
      col.addEventListener('drop', async (ev) => {
        ev.preventDefault(); col.classList.remove('sobre');
        const p = pubDe(ev.dataTransfer.getData('text/plain')), f = col.dataset.fecha;
        if (!p || dia(p.fecha) === f) return;
        if (['Programada', 'Publicada'].indexOf(p.estado) >= 0 && !(await U.confirmar('Cambiar fecha', p.Title + ' está ' + p.estado + '. Si cambia la fecha aquí, recuerde cambiarla también en Meta Business Suite o la red.', 'Cambiar'))) return;
        const campos = { fecha: f };
        if (!p.fecha_semana) conSemana(campos, semanaDe(p));   // la semana de la campaña se queda; solo cambia la fecha de publicación
        try { await guardarPub(p, campos); U.aviso(p.Title + ': se publica el ' + fLarga(f) + ' (sigue en la campaña de la semana del ' + fCorta(semanaDe(p)) + ')', 'ok', 5000); } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
        vistaCalendario(raiz);
      });
    });
  }
  function tarjeta(p) {
    const ap = p.estado === 'En aprobación' ? '<span class="mkt-ap">' + aprobadores(p).length + '/' + CFG.minAprobaciones + ' aprob.</span>' : '';
    return '<a class="mkt-tarjeta ' + claseEstado(p.estado) + '" href="#pub/' + esc(p.Title) + '" draggable="true" data-id="' + esc(p.Title) + '">' + chipCanal(p.canal) +
      '<b>' + esc(p.titulo || (temaDe(p.tema_id) || {}).tema || p.Title) + '</b>' + (semanaDe(p) !== lunesDe(dia(p.fecha)) ? '<span class="mkt-otrasem">Campaña sem. ' + esc(fCorta(semanaDe(p))) + '</span>' : '') + '<span class="pie">' + chipEstado(p.estado) + (p.formato ? '<i>' + esc(p.formato) + '</i>' : '') + ap + '</span></a>';
  }

  // =====================================================================
  // BORRAR DESDE UNA FECHA (solo Dirección de Operaciones)
  // Borra las publicaciones con fecha de publicación desde el día elegido en adelante. Nunca borra lo Publicado,
  // lo anterior a esa fecha ni lo que tiene métricas; lo Programado solo si se marca. Van a la papelera de SharePoint.
  // =====================================================================
  function borrarDesde(alTerminar) {
    const html = '<div class="ic-form"><div class="ic-campos">' +
      U.campo({ name: 'desde', label: 'Borrar desde (fecha de publicación)', t: 'date', valor: sumarDias(hoyISO(), 1), c: 'c6', req: true }) +
      '<div class="ic-campo c6" style="display:flex;align-items:flex-end"><label class="sec" style="display:flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" id="bdProg" style="width:auto"> Incluir también lo <b>Programado</b></label></div></div>' +
      '<p class="sec" style="margin:4px 0 10px">No se borra: lo <b>Publicado</b>, lo que tiene fecha anterior, ni lo que tiene métricas. Los temas del Banco de temas y los archivos de las piezas se conservan.</p>' +
      '<div id="bdRes"></div><div class="ic-acciones"><button type="button" class="ic-btn sec" id="bdNo">Cancelar</button><button type="button" class="ic-btn peligro" id="bdOk" disabled>Borrar</button></div></div>';
    U.modal('Borrar publicaciones desde una fecha', html, (m) => {
      const inp = m.querySelector('[name=desde]'), prog = m.querySelector('#bdProg'), res = m.querySelector('#bdRes'), ok = m.querySelector('#bdOk');
      let borrar = [];
      const calcular = () => {
        const d = inp.value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { res.innerHTML = ''; ok.disabled = true; return; }
        const desde = App.pubs.filter((p) => dia(p.fecha) >= d);
        const conMet = (p) => App.mets.some((x) => x.publicacion_id === p.Title);
        const quedan = { pub: desde.filter((p) => p.estado === 'Publicada'), prog: prog.checked ? [] : desde.filter((p) => p.estado === 'Programada'), met: desde.filter((p) => p.estado !== 'Publicada' && conMet(p)) };
        borrar = desde.filter((p) => p.estado !== 'Publicada' && (prog.checked || p.estado !== 'Programada') && !conMet(p))
          .sort((a, b) => dia(a.fecha).localeCompare(dia(b.fecha)) || ordenRed(a.canal) - ordenRed(b.canal));
        const porRed = {}; borrar.forEach((p) => { porRed[p.canal] = (porRed[p.canal] || 0) + 1; });
        res.innerHTML = '<p style="margin:0 0 6px"><b>' + borrar.length + '</b> publicación(es) desde el ' + esc(fLarga(d)) + (borrar.length ? ': ' + Object.keys(porRed).map((k) => esc(k) + ' ' + porRed[k]).join(' · ') : '') + '.</p>' +
          ((quedan.pub.length + quedan.prog.length + quedan.met.length) ? '<p class="sec" style="margin:0 0 6px">Se quedan: ' + [quedan.pub.length && quedan.pub.length + ' publicada(s)', quedan.prog.length && quedan.prog.length + ' programada(s)', quedan.met.length && quedan.met.length + ' con métricas'].filter(Boolean).join(' · ') + '.</p>' : '') +
          (borrar.length ? '<div class="ic-tabla-caja mkt-scroll" style="max-height:38vh"><table class="ic-tabla"><thead><tr><th>Fecha</th><th>Red</th><th>Publicación</th><th>Estado</th></tr></thead><tbody>' +
            borrar.map((p) => '<tr style="cursor:default"><td class="nw">' + esc(fCorta(p.fecha)) + '</td><td>' + chipCanal(p.canal) + '</td><td>' + esc(p.titulo || (temaDe(p.tema_id) || {}).tema || p.Title) + ' <span class="sec">' + esc(p.Title) + '</span></td><td>' + chipEstado(p.estado) + '</td></tr>').join('') + '</tbody></table></div>' : '');
        ok.disabled = !borrar.length; ok.textContent = borrar.length ? 'Borrar ' + borrar.length + ' publicación(es)' : 'Borrar';
      };
      inp.onchange = calcular; inp.oninput = calcular; prog.onchange = calcular; calcular();
      m.querySelector('#bdNo').onclick = U.cerrarModal;
      ok.onclick = async () => {
        if (!borrar.length || !(await U.confirmar('Borrar ' + borrar.length + ' publicación(es)', 'Desde el ' + fLarga(inp.value) + '. Van a la papelera de SharePoint (se pueden recuperar).', 'Borrar', true))) return;
        let n = 0; const err = [];
        await U.conCarga(ok, async () => {
          for (const p of borrar) {
            try { await G.eliminar(L.pubs, p._id); App.pubs = App.pubs.filter((x) => x !== p); if (App.selPubs) App.selPubs.delete(p.Title); n++; ok.textContent = 'Borrando… ' + n + '/' + borrar.length; }
            catch (e) { err.push(p.Title + ': ' + U.mensajeError(e)); }
          }
        });
        U.cerrarModal();
        U.aviso(n + ' publicación(es) borrada(s)' + (err.length ? ' · no se pudieron: ' + err.join(' · ') : ''), err.length ? 'warn' : 'ok', 8000);
        alTerminar();
      };
    });
  }

  // =====================================================================
  // LISTA DE PUBLICACIONES
  // =====================================================================
  function vistaLista(raiz) {
    const F = App.filtro;
    if (!F.mes) F.mes = '*';
    if (!F.sem) F.sem = lunesDe(hoyISO());
    const meses = Array.from(new Set(App.pubs.map((p) => dia(p.fecha).slice(0, 7)))).sort();
    const semanas = Array.from(new Set(App.pubs.map(semanaDe).concat([lunesDe(hoyISO())]))).filter(Boolean).sort(cmpSem);
    raiz.innerHTML = '<div class="ic-barra"><div><h1 class="ic-titulo">Publicaciones</h1><p class="ic-subtitulo" style="margin:0">Todas las publicaciones por red y fecha.</p></div><span class="espacio"></span>' +
      '<button class="ic-btn peligro" id="bBorrarSel" hidden></button>' + (App.usuario.email === 'operaciones@ideascontrol.com' ? '<button class="ic-btn sec" id="bBorrarDesde">Borrar desde una fecha</button>' : '') + '<button class="ic-btn sec" id="bOrg">Organizar redes</button><button class="ic-btn sec" id="bExcel">Descargar Excel</button><button class="ic-btn" id="bNueva">+ Publicación</button></div>' +
      '<div class="ic-filtros"><div class="ic-buscar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="fq" placeholder="Buscar tema, copy, notas…" value="' + esc(F.q) + '" autocomplete="off"></div>' +
      '<select id="fSem" title="Semana de la campaña"><option value="*">Todas las semanas</option>' + semanas.map((s) => '<option value="' + s + '"' + (s === F.sem ? ' selected' : '') + '>Semana del ' + esc(fCorta(s)) + (s === lunesDe(hoyISO()) ? ' (esta)' : '') + '</option>').join('') + '</select>' +
      '<select id="fMes" title="Mes de publicación"><option value="*">Todos los meses</option>' + meses.map((m) => '<option value="' + m + '"' + (m === F.mes ? ' selected' : '') + '>' + esc(new Date(m + '-15T12:00:00').toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })) + '</option>').join('') + '</select>' +
      '<select id="fCanal">' + opciones(CFG.canales, F.canal, 'Todas las redes') + '</select><select id="fEstado">' + opciones(ESTADOS, F.estado, 'Todos los estados') + '</select></div><div id="tabla"></div>';
    const pintar = () => {
      const t = U.norm(F.q).split(/\s+/).filter(Boolean);
      const lista = App.pubs.filter((p) => (F.sem === '*' || semanaDe(p) === F.sem) && (F.mes === '*' || dia(p.fecha).slice(0, 7) === F.mes) && (!F.canal || p.canal === F.canal) && (!F.estado || p.estado === F.estado) &&
        t.every((x) => U.norm([p.Title, p.titulo, p.copy, p.notas, (temaDe(p.tema_id) || {}).tema].join(' ')).indexOf(x) >= 0));
      lista.sort((a, b) => cmpSem(semanaDe(a), semanaDe(b)) || ordenRed(a.canal) - ordenRed(b.canal) || dia(a.fecha).localeCompare(dia(b.fecha)) || String(a.Title).localeCompare(String(b.Title)));
      raiz.querySelector('#tabla').innerHTML = '<p class="ic-conteo">' + lista.length + ' publicaciones</p><div class="ic-tabla-caja mkt-scroll"><table class="ic-tabla"><thead><tr><th class="mkt-chk"><input type="checkbox" id="selTodo" title="Seleccionar todas las de la lista"></th><th>Semana</th><th>Red</th><th>Fecha de publicación</th><th>Publicación</th><th>Formato</th><th>Estado</th><th>Link</th></tr></thead><tbody>' +
        (lista.map((p) => '<tr data-id="' + esc(p.Title) + '"><td class="mkt-chk"><input type="checkbox" data-sel="' + esc(p.Title) + '"' + (SEL.has(p.Title) ? ' checked' : '') + '></td><td class="nw">' + esc(fCorta(semanaDe(p))) + '</td><td>' + chipCanal(p.canal) + '</td><td class="nw">' + esc(fLarga(p.fecha)) + '</td><td><b>' + esc(p.titulo || (temaDe(p.tema_id) || {}).tema || '') + '</b><span class="sec">' + esc(p.Title) + '</span></td>' +
          '<td>' + esc(p.formato || '—') + '</td><td>' + chipEstado(p.estado) + (p.estado === 'En aprobación' ? '<span class="sec">' + aprobadores(p).length + '/' + CFG.minAprobaciones + '</span>' : '') + '</td><td>' + (p.link ? '<a href="' + esc(p.link) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">Ver</a>' : '') + '</td></tr>').join('') ||
          '<tr><td colspan="8" class="ic-vacio">Sin publicaciones con ese filtro.</td></tr>') + '</tbody></table></div>';
      raiz.querySelectorAll('tr[data-id]').forEach((tr) => { tr.onclick = (e) => { if (e.target.closest('.mkt-chk')) return; location.hash = 'pub/' + tr.dataset.id; }; });
      raiz.querySelectorAll('[data-sel]').forEach((c) => { c.onchange = () => { if (c.checked) SEL.add(c.dataset.sel); else SEL.delete(c.dataset.sel); barraSel(); }; });
      const st = raiz.querySelector('#selTodo');
      st.checked = lista.length > 0 && lista.every((p) => SEL.has(p.Title));
      st.onchange = () => { lista.forEach((p) => { if (st.checked) SEL.add(p.Title); else SEL.delete(p.Title); }); pintar(); };
      barraSel();
    };
    // Selección para borrar
    const SEL = App.selPubs = App.selPubs || new Set();
    const barraSel = () => {
      const b = raiz.querySelector('#bBorrarSel'); const n = Array.from(SEL).filter((id) => pubDe(id)).length;
      b.hidden = !n; b.textContent = '🗑 Borrar seleccionadas (' + n + ')';
    };
    raiz.querySelector('#bBorrarSel').onclick = async () => {
      const ps = Array.from(SEL).map(pubDe).filter(Boolean); if (!ps.length) return;
      const pub = ps.filter((p) => ['Programada', 'Publicada'].indexOf(p.estado) >= 0), conMet = ps.filter((p) => App.mets.some((m) => m.publicacion_id === p.Title));
      if (!(await U.confirmar('Borrar ' + ps.length + ' publicación(es)', ps.map((p) => p.Title + ' · ' + fCorta(p.fecha) + ' · ' + p.canal).join('\n') +
        (pub.length ? '\n\n⚠️ ' + pub.length + ' ya está(n) programada(s) o publicada(s).' : '') + (conMet.length ? '\n⚠️ ' + conMet.length + ' tiene(n) métricas (las métricas se conservan).' : '') +
        '\n\nVan a la papelera de SharePoint (se pueden recuperar). Los archivos de la pieza se conservan.', 'Borrar', true))) return;
      let n = 0; const err = [];
      for (const p of ps) { try { await G.eliminar(L.pubs, p._id); App.pubs = App.pubs.filter((x) => x !== p); SEL.delete(p.Title); n++; } catch (e) { err.push(p.Title + ': ' + U.mensajeError(e)); } }
      U.aviso(n + ' publicación(es) borrada(s)' + (err.length ? ' · ' + err.join(' · ') : ''), err.length ? 'warn' : 'ok', 7000);
      pintarEncabezado(); pintar();
    };
    raiz.querySelector('#fq').addEventListener('input', (e) => { F.q = e.target.value; pintar(); });
    raiz.querySelector('#fMes').onchange = (e) => { F.mes = e.target.value; pintar(); };
    raiz.querySelector('#fSem').onchange = (e) => { F.sem = e.target.value; pintar(); };
    raiz.querySelector('#fCanal').onchange = (e) => { F.canal = e.target.value; pintar(); };
    raiz.querySelector('#fEstado').onchange = (e) => { F.estado = e.target.value; pintar(); };
    raiz.querySelector('#bNueva').onclick = () => nuevaPublicacion({});
    raiz.querySelector('#bOrg').onclick = () => organizar(() => vistaLista(raiz));
    const bD = raiz.querySelector('#bBorrarDesde'); if (bD) bD.onclick = () => borrarDesde(() => { pintarEncabezado(); vistaLista(raiz); });
    raiz.querySelector('#bExcel').onclick = () => exportar().catch((e) => U.aviso(U.mensajeError(e), 'err'));
    pintar();
  }

  // ---------- Nueva publicación ----------
  function nuevaPublicacion(o) {
    const temasOp = App.temas.filter((t) => t.estado !== 'INACTIVO').slice().sort((a, b) => cmpSem(semTema(a), semTema(b)));
    U.modal('Nueva publicación', '<form class="ic-form" id="fNueva"><div class="ic-campos">' +
      '<div class="ic-campo c12"><label for="n_tema">Tema <span class="req">*</span></label><select id="n_tema" name="tema_id">' + (o.tema_id ? '' : '<option value="">Seleccione…</option>') +
        temasOp.map((t) => '<option value="' + esc(t.Title) + '"' + (t.Title === o.tema_id ? ' selected' : '') + '>' + esc(t.tema) + ' · ' + esc(fCorta(t.semana_inicio)) + '</option>').join('') + '</select></div>' +
      U.campo({ name: 'fecha', label: 'Fecha de publicación', t: 'date', valor: o.fecha || hoyISO(), req: true, c: 'c4' }) +
      '<div class="ic-campo c4"><label for="n_canal">Red <span class="req">*</span></label><select id="n_canal" name="canal">' + opciones(CFG.canales, o.canal || '', 'Seleccione…') + '</select></div>' +
      '<div class="ic-campo c4"><label for="n_formato">Formato</label><select id="n_formato" name="formato">' + opciones(CFG.formatos, '', 'Seleccione…') + '</select></div>' +
      '</div><div class="ic-acciones"><button type="button" class="ic-btn sec" id="nCancel">Cancelar</button><button class="ic-btn" id="nOk">Crear</button></div></form>', (c) => {
      c.querySelector('#nCancel').onclick = U.cerrarModal;
      const f = c.querySelector('#fNueva');
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const v = U.leerForm(f), err = {};
        ['tema_id', 'fecha', 'canal'].forEach((k) => { if (!v[k]) err[k] = 'Obligatorio'; });
        if (!U.marcarErrores(f, err)) return;
        await U.conCarga(c.querySelector('#nOk'), async () => {
          try {
            const id = 'PUB-' + pad(await G.siguiente('PUB'), 5);
            const t = temaDe(v.tema_id);
            const p = await G.crear(L.pubs, conSemana({ Title: id, tema_id: v.tema_id, fecha: v.fecha, canal: v.canal, formato: v.formato, titulo: t ? t.tema : '', estado: 'Planeada', responsable: App.usuario.nombre },
              t && dia(t.semana_inicio) ? lunesDe(dia(t.semana_inicio)) : lunesDe(v.fecha)));
            App.pubs.push(p); App.pubs.sort((a, b) => dia(a.fecha).localeCompare(dia(b.fecha)));
            U.cerrarModal(); U.aviso('Publicación ' + id + ' creada', 'ok'); location.hash = 'pub/' + id;
          } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
        });
      };
    });
  }

  // =====================================================================
  // FICHA DE PUBLICACIÓN
  // =====================================================================
  // Dónde se publica cada red (para «Copiar copy y abrir …»)
  function destinoRed(canal) {
    const c = String(canal || '');
    if (/newsletter/i.test(c)) return { nombre: 'LinkedIn (newsletter)', url: 'https://www.linkedin.com/article/new/' };
    if (/linkedin/i.test(c)) return { nombre: /Pg IC/i.test(c) ? 'LinkedIn (página de IC)' : 'LinkedIn', url: 'https://www.linkedin.com/feed/?shareActive=true' };
    if (/facebook|instagram/i.test(c)) return { nombre: c + ' (Meta Business Suite)', url: 'https://business.facebook.com/latest/composer' };
    if (/tiktok/i.test(c)) return { nombre: 'TikTok', url: 'https://www.tiktok.com/tiktokstudio/upload' };
    if (/youtube/i.test(c)) return { nombre: 'YouTube', url: 'https://studio.youtube.com/' };
    return { nombre: c || 'la red', url: 'about:blank' };
  }
  const esVideo = (p) => /video|reel/i.test(p.formato || '') || /tiktok|youtube/i.test(p.canal || '') || /\nVIDEO \(/.test(p.notas || '');
  function vistaPub(raiz) {
    const id = decodeURIComponent(location.hash.split('/')[1] || ''), p = pubDe(id);
    if (!p) { raiz.innerHTML = '<div class="ic-tabla-caja"><p class="ic-vacio">No se encontró ' + esc(id) + '. <a href="#lista">Volver</a></p></div>'; return; }
    const t = temaDe(p.tema_id) || {}, ap = aprobadores(p), mia = miDecision(p);
    const estadosPermitidos = ESTADOS.filter((e) => {
      if (e === p.estado) return true;
      if (e === 'Aprobada' || e === 'En aprobación') return false;   // solo por el flujo de aprobación
      if (e === 'Programada' || e === 'Publicada') return ['Aprobada', 'Programada', 'Publicada'].indexOf(p.estado) >= 0;
      return true;
    });
    const met = App.mets.filter((m) => m.publicacion_id === p.Title);
    const tf = (k, l) => t[k] ? '<dt>' + l + '</dt><dd>' + esc(t[k]) + '</dd>' : '';
    raiz.innerHTML = '<a class="ic-volver" href="#lista">← Publicaciones</a>' +
      '<div class="ic-ficha-cab"><div class="principal"><span class="ic-tag" style="background:#E6F0FA;color:#0A5A90">' + esc(p.Title) + '</span>' +
        '<h1>' + esc(p.titulo || t.tema || '') + '</h1><div class="meta">' + chipCanal(p.canal) + '<span>' + esc(fLarga(p.fecha)) + '</span>' + chipEstado(p.estado) + (p.formato ? '<span>' + esc(p.formato) + '</span>' : '') + '</div></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' + (esVideo(p) ? '<button class="ic-btn sec" id="bGuion">🎬 Guion del video</button>' : '') + '<button class="ic-btn sec" id="bBrief">Copiar prompt de la imagen</button><button class="ic-btn peligro" id="bDel">Eliminar</button></div></div>' +
      '<div class="mkt-ficha"><div class="mkt-col">' +
        '<section class="ic-bloque"><div class="cab"><h2>Contenido</h2></div><div class="cuerpo"><form class="ic-form" id="fPub"><div class="ic-campos">' +
          '<div class="ic-campo c12 mkt-fechas"><span><b>Semana de la campaña:</b> ' + esc(fLarga(semanaDe(p))) + ' al ' + esc(fCorta(sumarDias(semanaDe(p), 6))) + '</span>' +
            (hayColSemana() ? '' : '<span class="sec">(tomada del tema; para guardarla aparte ejecute el instalador)</span>') + '</div>' +
          (hayColSemana() ? U.campo({ name: 'fecha_semana', label: 'Semana (lunes)', t: 'date', valor: semanaDe(p), c: 'c4' }) : '') +
          U.campo({ name: 'fecha', label: 'Fecha de publicación', t: 'date', valor: dia(p.fecha), req: true, c: 'c4' }) +
          '<div class="ic-campo c4"><label for="p_canal">Red</label><select id="p_canal" name="canal">' + opciones(CFG.canales, p.canal) + '</select></div>' +
          '<div class="ic-campo c4"><label for="p_formato">Formato</label><select id="p_formato" name="formato">' + opciones(CFG.formatos, p.formato || '', 'Sin definir') + '</select></div>' +
          U.campo({ name: 'titulo', label: 'Título de trabajo', valor: p.titulo || t.tema || '', c: 'c12', max: 250 }) +
          '<div class="ic-campo c12"><label for="p_copy">Copy final</label><textarea id="p_copy" name="copy" rows="10" placeholder="Aún no tiene copy. Se llena solo al guardar el contenido en Generar, o escríbelo en Revisión con «✎ Editar».">' + esc(p.copy || '') + '</textarea><span class="ayuda" id="cuenta"></span>' +
            '<div class="gen-acc" style="margin-top:6px"><button type="button" class="ic-btn chico" id="bCopiarRed">📋 Copiar copy y abrir ' + esc(destinoRed(p.canal).nombre) + ' ↗</button><button type="button" class="ic-btn sec chico" id="bCopiarCopy">Solo copiar</button>' +
            (p.utm_url ? '<button type="button" class="ic-btn sec chico" id="bCopiarUtm">Copiar enlace UTM</button>' : '') + '</div></div>' +
          '<div class="ic-campo c6"><label for="p_estado">Estado</label><select id="p_estado" name="estado">' + opciones(estadosPermitidos, p.estado || 'Planeada') + '</select><span class="ayuda">Aprobada solo llega con ' + CFG.minAprobaciones + (CFG.minAprobaciones === 1 ? ' aprobación' : ' aprobaciones') + '. Programada y Publicada, después de aprobar.</span></div>' +
          U.campo({ name: 'link', label: 'Link publicado', valor: p.link || '', c: 'c6', ph: 'https://…' }) +
          U.campo({ name: 'notas', label: 'Notas', t: 'textarea', valor: p.notas || '', c: 'c12', filas: 2 }) +
        '</div><div class="ic-acciones"><button class="ic-btn" id="bGuardar">Guardar</button></div></form></div></section>' +
        MKT_IMG.seccion(p) +
        '<section class="ic-bloque"><div class="cab"><h2>Pieza</h2><span class="sec">Imagen, carrusel o video final</span></div><div class="cuerpo"><div id="piezas" class="mkt-piezas"><div class="ic-spinner"></div></div>' +
          '<div class="gen-acc" style="align-items:center"><label class="ic-btn sec chico mkt-subir">Subir archivo(s)<input type="file" id="archivo" multiple accept="image/*,video/*,.pdf,.docx" hidden></label>' +
          '<label class="sec" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="optImg"' + (optimizarSiempre() ? ' checked' : '') + '> Optimizar las imágenes al subir (peso y tamaño ' + esc(MKT_IMG.medidas(p).split(' (')[0]) + ')</label>' +
          '<a class="sec" href="/ideascontrol/Imagenes/" target="_blank" rel="noopener">🗜️ Optimizar varias ↗</a></div></div></section>' +
        '<section class="ic-bloque"><div class="cab"><h2>Enlace con UTM</h2><span class="sec">Para saber qué publicación trae cada lead</span></div><div class="cuerpo"><div class="ic-form"><div class="ic-campos">' +
          '<div class="ic-campo c6"><label for="u_dest">Destino</label><select id="u_dest">' + CFG.destinos.map((d) => '<option value="' + esc(d[1]) + '">' + esc(d[0]) + '</option>').join('') + '</select></div>' +
          '<div class="ic-campo c3"><label for="u_med">Tipo</label><select id="u_med"><option value="organico">Orgánico</option><option value="pago">Pago</option></select></div>' +
          '<div class="ic-campo c3" style="align-self:end"><button class="ic-btn sec" id="bUtm" type="button">Generar</button></div>' +
          '<div class="ic-campo c12"><input id="u_url" readonly value="' + esc(p.utm_url || '') + '" placeholder="Genere el enlace y péguelo en el post o en el primer comentario"></div>' +
        '</div></div></div></section>' +
      '</div><div class="mkt-col">' +
        '<section class="ic-bloque mkt-aprob"><div class="cab"><h2>Aprobación</h2><span class="sec">' + ap.length + ' de ' + CFG.minAprobaciones + (CFG.minAprobaciones === 1 ? ' necesaria' : ' necesarias') + '</span></div><div class="cuerpo" id="aprob"></div></section>' +
        '<section class="ic-bloque"><div class="cab"><h2>Tema</h2>' + (t.Title ? '<a class="sec" href="#tema/' + esc(t.Title) + '">Abrir tema</a>' : '') + '</div><div class="cuerpo"><dl class="mkt-dl">' +
          tf('hook', 'Hook / guion') + tf('problema', 'Problema') + tf('autoridad', 'Autoridad') + tf('solucion', 'Solución') + tf('cta', 'CTA') + tf('valor', 'Valor agregado') +
          tf('promesa', 'Promesa') + tf('microapp', 'Microapp sugerida') + tf('cta_microapp', 'CTA con microapp') + tf('hashtags', 'Hashtags') + tf('seo', 'SEO') + '</dl></div></section>' +
        '<section class="ic-bloque"><div class="cab"><h2>Métricas</h2><button class="ic-btn sec chico" id="bMet">+ Registrar</button></div><div class="cuerpo">' +
          (met.length ? '<table class="ic-tabla mkt-mini"><thead><tr><th>Corte</th><th>Red</th><th class="n">Alcance</th><th class="n">Interac.</th><th class="n">Clics</th></tr></thead><tbody>' +
            met.map((m) => '<tr data-m="' + esc(m.Title) + '"><td>' + esc(fCorta(m.fecha_corte || m.fecha_campana || m.fecha_publicacion)) + '</td><td>' + esc(m.red) + '</td><td class="n">' + num(m.alcance) + '</td><td class="n">' + num(interacciones(m)) + '</td><td class="n">' + num(m.clics) + '</td></tr>').join('') + '</tbody></table>'
            : '<p class="ic-vacio" style="padding:8px 0">Aún sin métricas.</p>') + '</div></section>' +
      '</div></div>';

    const f = raiz.querySelector('#fPub'), copy = raiz.querySelector('#p_copy'), cuenta = raiz.querySelector('#cuenta');
    const copiarTxt = async (txt, msg) => { if (!String(txt || '').trim()) { U.aviso('No hay nada para copiar.', 'warn'); return false; } try { await navigator.clipboard.writeText(txt); U.aviso(msg, 'ok'); return true; } catch (e) { U.aviso('No se pudo copiar: ' + U.mensajeError(e), 'error'); return false; } };
    raiz.querySelector('#bCopiarCopy').onclick = () => copiarTxt(copy.value, 'Copy copiado.');
    raiz.querySelector('#bCopiarRed').onclick = async () => {
      const d = destinoRed(raiz.querySelector('#p_canal').value || p.canal), w = window.open('about:blank', '_blank');   // se abre en el clic (los navegadores bloquean ventanas abiertas después)
      if (await copiarTxt(copy.value, 'Copy copiado: pégalo en ' + d.nombre + ' (Ctrl+V).')) { if (w) w.location.href = d.url; else window.open(d.url, '_blank'); } else if (w) w.close();
    };
    const bU = raiz.querySelector('#bCopiarUtm'); if (bU) bU.onclick = () => copiarTxt(raiz.querySelector('#u_url').value || p.utm_url, 'Enlace UTM copiado (para el primer comentario o la bio).');
    const bG = raiz.querySelector('#bGuion'); if (bG) bG.onclick = () => MKT_GEN.guionVideo(p);
    const contar = () => { cuenta.textContent = copy.value.length.toLocaleString('es-CO') + ' caracteres'; };
    copy.addEventListener('input', contar); contar();
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const v = U.leerForm(f);
      if (!v.fecha) { U.marcarErrores(f, { fecha: 'Obligatorio' }); return; }
      if (v.estado === 'Publicada' && !v.link && !(await U.confirmar('Sin link publicado', '¿Marcar como Publicada sin el link? Lo puede agregar después.', 'Sí, marcar'))) return;
      const copyAntes = p.copy || '', tituloAntes = p.titulo || '';
      const campos = { fecha: v.fecha, canal: v.canal, formato: v.formato, titulo: v.titulo, copy: v.copy, estado: v.estado, link: v.link, notas: v.notas };
      if (hayColSemana()) campos.fecha_semana = v.fecha_semana ? lunesDe(v.fecha_semana) : semanaDe(p);
      if (v.copy !== (p.copy || '') && ['En aprobación', 'Aprobada'].indexOf(p.estado) >= 0) {
        if (!(await U.confirmar('Cambió el copy', 'La publicación está «' + p.estado + '». Al cambiar el copy vuelve a «En producción» y hay que enviarla otra vez a aprobación.', 'Guardar cambios'))) return;
        campos.estado = 'En producción';
        campos.aprobaciones = JSON.stringify(eventos(p).concat([{ tipo: 'EDICION', email: App.usuario.email, nombre: App.usuario.nombre, fecha: new Date().toISOString(), comentario: 'Cambió el copy' }]));
      }
      await U.conCarga(raiz.querySelector('#bGuardar'), async () => {
        try { await guardarPub(p, campos); U.aviso('Publicación guardada', 'ok'); vistaPub(raiz); pintarEncabezado(); if (campos.copy !== undefined && (v.copy !== copyAntes || v.titulo !== tituloAntes)) MKT_GEN.sincronizarWord(p); } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
      });
    };
    raiz.querySelector('#bBrief').onclick = async () => copiar(await MKT_IMG.promptDe(p), 'Prompt de la imagen copiado');
    MKT_IMG.enlazar(raiz, p);
    raiz.querySelector('#bDel').onclick = async () => {
      if (!(await U.confirmar('Eliminar ' + p.Title, 'Se borra la publicación (sus métricas y archivos se conservan).', 'Eliminar', true))) return;
      try { await G.eliminar(L.pubs, p._id); App.pubs = App.pubs.filter((x) => x !== p); U.aviso('Publicación eliminada', 'ok'); location.hash = 'lista'; } catch (e) { U.aviso(U.mensajeError(e), 'err'); }
    };
    raiz.querySelector('#bUtm').onclick = async () => {
      const url = utm(p, raiz.querySelector('#u_dest').value, raiz.querySelector('#u_med').value);
      raiz.querySelector('#u_url').value = url;
      try { await guardarPub(p, { utm_url: url }); } catch (e) { /* se guarda la próxima vez */ }
      copiar(url, 'Enlace copiado');
    };
    raiz.querySelector('#bMet').onclick = () => formMetrica({ publicacion_id: p.Title, tema_id: p.tema_id, nombre: p.titulo || t.tema, red: redDeCanal(p.canal), fecha_publicacion: dia(p.fecha) }, () => vistaPub(raiz));
    raiz.querySelectorAll('tr[data-m]').forEach((tr) => { tr.onclick = () => formMetrica(App.mets.find((m) => m.Title === tr.dataset.m), () => vistaPub(raiz)); });
    pintarAprobacion(raiz, p);
    pintarPiezas(raiz, p);
    raiz.querySelector('#optImg').onchange = (e) => { try { localStorage.setItem('mkt_optimizar', e.target.checked ? '1' : '0'); } catch (er) { /* sin almacenamiento */ } };
    raiz.querySelector('#archivo').onchange = async (e) => {
      let fs = Array.from(e.target.files || []);
      if (raiz.querySelector('#optImg').checked) fs = await optimizar(fs, p);
      subirPiezas(raiz, p, fs);
    };
  }

  function pintarAprobacion(raiz, p) {
    const c = raiz.querySelector('#aprob'), ap = aprobadores(p), mia = miDecision(p), ev = eventos(p).slice().reverse();
    const personas = Object.keys(CFG.usuarios).map((email) => {
      const d = ronda(p).filter((e) => e.email === email && (e.tipo === 'APROBADA' || e.tipo === 'CAMBIOS')).pop();
      const est = p.estado === 'En aprobación' || p.estado === 'Aprobada' ? (d ? (d.tipo === 'APROBADA' ? '<span class="mkt-ok">✔ Aprobó</span>' : '<span class="mkt-no">Pidió cambios</span>') : '<span class="sec">Pendiente</span>') : '<span class="sec">—</span>';
      return '<li><b>' + esc(CFG.usuarios[email]) + '</b>' + est + '</li>';
    }).join('');
    let acciones = '';
    if (p.estado === 'Planeada' || p.estado === 'En producción') acciones = '<button class="ic-btn" id="aEnviar">Enviar a aprobación</button>';
    else if (p.estado === 'En aprobación' && soyAprobador()) acciones = mia ? '<p class="sec" style="margin:0">Usted ya respondió (' + (mia.tipo === 'APROBADA' ? 'aprobó' : 'pidió cambios') + ').</p>' :
      '<textarea id="aCom" rows="2" placeholder="Comentario (obligatorio si pide cambios)"></textarea><div style="display:flex;gap:8px;margin-top:8px"><button class="ic-btn" id="aSi">Aprobar</button><button class="ic-btn sec" id="aNo">Pedir cambios</button></div>';
    c.innerHTML = '<ul class="mkt-personas">' + personas + '</ul>' + (p.estado === 'Aprobada' ? '<div class="mkt-listo">✔ Aprobada por ' + esc(ap.map((a) => a.nombre).join(' y ')) + '</div>' : '') +
      '<div class="mkt-acc">' + acciones + '</div>' +
      (ev.length ? '<details class="mkt-hist"><summary>Historial (' + ev.length + ')</summary><ul>' + ev.map((e) => '<li><b>' + esc({ ENVIO: 'Envió a aprobación', APROBADA: 'Aprobó', CAMBIOS: 'Pidió cambios', EDICION: 'Editó' }[e.tipo] || e.tipo) + '</b> · ' + esc(e.nombre) + ' · ' +
        esc(new Date(e.fecha).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + (e.comentario ? '<span>' + esc(e.comentario) + '</span>' : '') + '</li>').join('') + '</ul></details>' : '');
    const evento = (tipo, comentario) => ({ tipo, email: App.usuario.email, nombre: App.usuario.nombre, fecha: new Date().toISOString(), comentario: comentario || '' });
    const b1 = c.querySelector('#aEnviar');
    if (b1) b1.onclick = async () => {
      if (!String(p.copy || '').trim() && !(await U.confirmar('Sin copy', 'La publicación no tiene copy final. ¿Enviarla igual a aprobación?', 'Enviar'))) return;
      await U.conCarga(b1, async () => {
        try { await guardarPub(p, { estado: 'En aprobación', aprobaciones: JSON.stringify(eventos(p).concat([evento('ENVIO')])) }); U.aviso('Enviada a aprobación', 'ok'); vistaPub(raiz); pintarEncabezado(); } catch (e) { U.aviso(U.mensajeError(e), 'err'); }
      });
    };
    const decidir = async (tipo, btn) => {
      const com = (c.querySelector('#aCom').value || '').trim();
      if (tipo === 'CAMBIOS' && !com) { U.aviso('Escriba qué hay que cambiar', 'warn'); c.querySelector('#aCom').focus(); return; }
      await U.conCarga(btn, async () => {
        try {
          // Relee la publicación para no pisar la decisión de otra persona
          const fresca = (await G.items(L.pubs, { filtro: "fields/Title eq '" + p.Title + "'" }))[0] || p;
          Object.assign(p, { aprobaciones: fresca.aprobaciones, estado: fresca.estado, _etag: fresca._etag });
          if (p.estado !== 'En aprobación') { U.aviso('La publicación cambió de estado: ' + p.estado, 'warn'); vistaPub(raiz); return; }
          const nuevos = eventos(p).concat([evento(tipo, com)]);
          const tmp = Object.assign({}, p, { aprobaciones: JSON.stringify(nuevos) });
          let estado = p.estado;
          if (tipo === 'CAMBIOS') estado = 'En producción';
          else if (aprobadores(tmp).length >= CFG.minAprobaciones) estado = 'Aprobada';
          await guardarPub(p, { aprobaciones: JSON.stringify(nuevos), estado });
          U.aviso(tipo === 'CAMBIOS' ? 'Se pidieron cambios' : estado === 'Aprobada' ? '¡Aprobada! Ya se puede programar' : 'Aprobación registrada', 'ok');
          vistaPub(raiz); pintarEncabezado();
        } catch (e) { U.aviso(U.mensajeError(e), 'err'); }
      });
    };
    const si = c.querySelector('#aSi'), no = c.querySelector('#aNo');
    if (si) si.onclick = () => decidir('APROBADA', si);
    if (no) no.onclick = () => decidir('CAMBIOS', no);
  }

  // ---------- Piezas (archivos en Documentos/Marketing/Piezas/<PUB>/) ----------
  const carpeta = (p) => CFG.carpetaPiezas + '/' + p.Title;
  const rutaUrl = (r) => r.split('/').map(encodeURIComponent).join('/');
  async function pintarPiezas(raiz, p) {
    const c = raiz.querySelector('#piezas');
    let hijos = [];
    try { hijos = (await G.llamar('GET', '/sites/' + await G.sitio(CFG.sitio.host, CFG.sitio.ruta) + '/drive/root:/' + rutaUrl(carpeta(p)) + ':/children?$top=50')).value || []; }
    catch (e) { if (e.status !== 404) { c.innerHTML = '<p class="sec">' + esc(U.mensajeError(e)) + '</p>'; return; } }
    if (!c.isConnected) return;
    c.innerHTML = hijos.length ? hijos.map((h) => {
      const u = h['@microsoft.graph.downloadUrl'], img = /^image\//.test((h.file || {}).mimeType || ''), vid = /^video\//.test((h.file || {}).mimeType || '');
      return '<figure>' + (img ? '<img src="' + esc(u) + '" alt="">' : vid ? '<video src="' + esc(u) + '" controls preload="metadata"></video>' : '<div class="doc">' + esc((h.name.split('.').pop() || '').toUpperCase()) + '</div>') +
        '<figcaption><a href="' + esc(h.webUrl) + '" target="_blank" rel="noopener">' + esc(h.name) + '</a><span>' + Math.max(1, Math.round(n0(h.size) / 1024)).toLocaleString('es-CO') + ' KB</span><a class="mkt-bajar" href="' + esc(u) + '" download="' + esc(h.name) + '" title="Descargar para publicar">⬇</a><button class="cal-x" data-del="' + esc(h.id) + '" title="Quitar">×</button></figcaption></figure>';
    }).join('') + (hijos.length > 1 ? '<p style="flex-basis:100%;margin:4px 0 0"><button class="ic-btn sec chico" id="bBajarTodo">⬇ Descargar todos (' + hijos.length + ')</button></p>' : '') : '<p class="ic-vacio" style="padding:8px 0">Aún no hay archivos. Suba la pieza final (de ChatGPT, Canva o CapCut).</p>';
    const bt = c.querySelector('#bBajarTodo'); if (bt) bt.onclick = () => bajarArchivos(hijos);
    c.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => {
      if (!(await U.confirmar('Quitar archivo', 'Se envía a la papelera de SharePoint (se puede recuperar).', 'Quitar', true))) return;
      try { await G.llamar('DELETE', '/sites/' + await G.sitio(CFG.sitio.host, CFG.sitio.ruta) + '/drive/items/' + b.dataset.del); await marcarCambioPieza(p); pintarPiezas(raiz, p); } catch (e) { U.aviso(U.mensajeError(e), 'err'); }
    }; });
  }
  // Descarga los archivos de la pieza (en orden de nombre: lámina 1, 2, 3…)
  function bajarArchivos(hijos) {
    hijos.filter((h) => h['@microsoft.graph.downloadUrl']).sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })).forEach((h, i) => setTimeout(() => {
      const a = document.createElement('a'); a.href = h['@microsoft.graph.downloadUrl']; a.download = h.name; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 1000);
    }, i * 700));
  }
  async function archivosDe(p) {
    try { return (await G.llamar('GET', '/sites/' + await G.sitio(CFG.sitio.host, CFG.sitio.ruta) + '/drive/root:/' + rutaUrl(carpeta(p)) + ':/children?$top=50')).value || []; }
    catch (e) { if (e.status === 404) return []; throw e; }
  }
  async function subirGrande(ruta, archivo) {
    const sid = await G.sitio(CFG.sitio.host, CFG.sitio.ruta);
    const s = await G.llamar('POST', '/sites/' + sid + '/drive/root:/' + rutaUrl(ruta) + ':/createUploadSession', { item: { '@microsoft.graph.conflictBehavior': 'replace' } });
    const PARTE = 10 * 327680;
    for (let ini = 0; ini < archivo.size; ini += PARTE) {
      const fin = Math.min(ini + PARTE, archivo.size);
      const r = await fetch(s.uploadUrl, { method: 'PUT', headers: { 'Content-Range': 'bytes ' + ini + '-' + (fin - 1) + '/' + archivo.size }, body: archivo.slice(ini, fin) });
      if (!r.ok && r.status !== 202) throw new Error('No se pudo subir ' + archivo.name + ' (' + r.status + ')');
    }
  }
  // Optimiza las imágenes (como TinyPNG) antes de subirlas: peso y, si son más grandes, las medidas de la red
  const optimizarSiempre = () => { try { return localStorage.getItem('mkt_optimizar') !== '0'; } catch (e) { return true; } };
  async function optimizar(archivos, p) {
    const m = (MKT_IMG.medidas(p).match(/(\d+)\s*×\s*(\d+)/) || []).slice(1).map(Number), out = []; let antes = 0, despues = 0;
    for (const f of archivos) {
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { out.push(f); continue; }
      try { const r = await IC.comprimir(f, { formato: 'auto', calidad: 0.82, maxAncho: m[0] || 0, maxAlto: m[1] || 0 }); out.push(r.file); antes += r.antes; despues += r.despues; }
      catch (e) { out.push(f); }
    }
    if (antes) U.aviso('Imágenes optimizadas: ' + IC.comprimir.kb(antes) + ' → ' + IC.comprimir.kb(despues) + ' (−' + Math.max(0, Math.round(100 * (1 - despues / antes))) + ' %)', 'ok', 5000);
    return out;
  }
  async function subirPiezas(raiz, p, archivos) {
    if (!archivos.length) return;
    const c = raiz.querySelector('#piezas');
    c.insertAdjacentHTML('afterbegin', '<p class="sec" id="subiendo">Subiendo ' + archivos.length + ' archivo(s)…</p>');
    try {
      for (const a of archivos) {
        const limpio = a.name.replace(/[^\w.\-áéíóúñÁÉÍÓÚÑ ]+/g, '_');
        const ruta = carpeta(p) + '/' + limpio;
        if (a.size > 3.5 * 1024 * 1024) await subirGrande(ruta, a); else await G.subirArchivo(ruta, a);
      }
      if (!p.pieza_ruta) await guardarPub(p, { pieza_ruta: carpeta(p) });
      await marcarCambioPieza(p);
      U.aviso('Archivo(s) guardado(s) en SharePoint', 'ok');
    } catch (e) { U.aviso(U.mensajeError(e), 'err', 9000); }
    pintarPiezas(raiz, p);
  }
  async function marcarCambioPieza(p) {
    if (['En aprobación', 'Aprobada'].indexOf(p.estado) < 0) return;
    await guardarPub(p, { estado: 'En producción', aprobaciones: JSON.stringify(eventos(p).concat([{ tipo: 'EDICION', email: App.usuario.email, nombre: App.usuario.nombre, fecha: new Date().toISOString(), comentario: 'Cambió la pieza' }])) });
    U.aviso('Cambió la pieza: la publicación volvió a «En producción». Envíela otra vez a aprobación.', 'warn', 7000);
  }

  // ---------- UTM, brief y copiar ----------
  function redDeCanal(c) { const n = U.norm(c); return n.indexOf('linkedin') >= 0 ? 'LinkedIn' : n.indexOf('tiktok') >= 0 ? 'TikTok' : n.indexOf('youtube') >= 0 ? 'YouTube' : n.indexOf('instagram') >= 0 && n.indexOf('facebook') < 0 ? 'Instagram' : 'Facebook'; }
  function utm(p, destino, medio) {
    const src = redDeCanal(p.canal).toLowerCase(), sem = 'sem-' + semanaDe(p);
    const u = new URL(destino);
    u.searchParams.set('utm_source', src); u.searchParams.set('utm_medium', medio); u.searchParams.set('utm_campaign', sem); u.searchParams.set('utm_content', p.Title);
    return u.toString();
  }
  async function copiar(txt, msg) {
    try { await navigator.clipboard.writeText(txt); U.aviso(msg, 'ok'); }
    catch (e) { U.modal('Copiar', '<div class="ic-form"><textarea rows="12" style="width:100%">' + esc(txt) + '</textarea><p class="sec">Selecciónelo y cópielo con Ctrl+C.</p></div>'); }
  }

  // =====================================================================
  // TEMAS
  // =====================================================================
  function vistaTemas(raiz) {
    const F = App.filtro;
    raiz.innerHTML = '<div class="ic-barra"><div><h1 class="ic-titulo">Banco de temas</h1><p class="ic-subtitulo" style="margin:0">Cada tema alimenta las publicaciones de la semana en todas las redes.</p></div><span class="espacio"></span>' + (MKT_PLAN.puede() ? '<button class="ic-btn sec" id="bPlan">Reemplazar plan desde una semana</button> ' : '') + '<button class="ic-btn" id="bNuevo">+ Tema</button></div>' +
      '<div class="ic-filtros"><div class="ic-buscar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="fq" placeholder="Buscar tema, hook, problema, SEO…" value="' + esc(F.q) + '" autocomplete="off"></div></div><div id="tabla"></div>';
    const pintar = () => {
      const t = U.norm(F.q).split(/\s+/).filter(Boolean);
      const lista = App.temas.filter((x) => t.every((q) => U.norm([x.Title, x.tema, x.hook, x.problema, x.seo, x.categoria].join(' ')).indexOf(q) >= 0))
        .sort((a, b) => cmpSem(semTema(a), semTema(b)) || String(a.Title).localeCompare(String(b.Title)));
      raiz.querySelector('#tabla').innerHTML = '<p class="ic-conteo">' + lista.length + ' temas</p><div class="ic-tabla-caja mkt-scroll"><table class="ic-tabla"><thead><tr><th>Semana</th><th>Tema</th><th>Publicaciones</th></tr></thead><tbody>' +
        lista.map((x) => {
          const ps = App.pubs.filter((p) => p.tema_id === x.Title), pub = ps.filter((p) => p.estado === 'Publicada').length;
          return '<tr data-id="' + esc(x.Title) + '"><td class="nw">' + esc(fLarga(x.semana_inicio)) + '<span class="sec">' + esc(x.Title) + '</span></td><td><b>' + esc(x.tema) + '</b><span class="sec">' + esc(x.hook || '') + '</span></td><td class="nw">' + ps.length + (ps.length ? ' · ' + pub + ' publicadas' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      raiz.querySelectorAll('tr[data-id]').forEach((tr) => { tr.onclick = () => { location.hash = 'tema/' + tr.dataset.id; }; });
    };
    raiz.querySelector('#fq').addEventListener('input', (e) => { F.q = e.target.value; pintar(); });
    raiz.querySelector('#bNuevo').onclick = () => { location.hash = 'tema/nuevo'; };
    const bpl = raiz.querySelector('#bPlan'); if (bpl) bpl.onclick = () => MKT_PLAN.dialogo(async () => { await cargar(); vistaTemas(raiz); });
    pintar();
  }
  const CAMPOS_TEMA = [['tema', 'Tema / título de trabajo', 't'], ['semana_inicio', 'Semana (lunes)', 'date'], ['categoria', 'Categoría', 't'], ['dolor', 'Dolor', 't'], ['pregunta', 'Pregunta que revela el problema', 'm'], ['hook', 'Hook / guion', 'm'], ['problema', 'Problema', 'm'],
    ['autoridad', 'Autoridad', 'm'], ['solucion', 'Solución', 'm'], ['cta', 'CTA', 'm'], ['valor', 'Valor agregado', 'm'], ['seo', 'SEO', 't'], ['objetivo', 'Objetivo', 'm'], ['enfoque', 'Enfoque', 'm'],
    ['proposito', 'Propósito', 'm'], ['promesa', 'Promesa', 'm'], ['kpis', 'KPIs', 'm'], ['microapp', 'Microapp sugerida', 't'], ['cta_microapp', 'CTA sugerido con microapp', 'm'], ['hashtags', 'Hashtags', 'm'], ['palabras', 'Palabras clave', 'm'],
    ['publico', 'Público prioritario', 'm'], ['recurso_visual', 'Recurso visual / indicación de producción', 'm'], ['etapa_embudo', 'Etapa del embudo', 't'], ['control_previo', 'Control previo a publicación', 'm']];
  function vistaTema(raiz) {
    const id = decodeURIComponent(location.hash.split('/')[1] || ''), nuevo = id === 'nuevo';
    const t = nuevo ? { semana_inicio: lunesDe(hoyISO()) } : temaDe(id);
    if (!t) { raiz.innerHTML = '<div class="ic-tabla-caja"><p class="ic-vacio">No se encontró ' + esc(id) + '. <a href="#temas">Volver</a></p></div>'; return; }
    const ps = nuevo ? [] : App.pubs.filter((p) => p.tema_id === t.Title);
    raiz.innerHTML = '<a class="ic-volver" href="#temas">← Temas</a><div class="ic-ficha-cab"><div class="principal">' + (nuevo ? '' : '<span class="ic-tag" style="background:#E6F0FA;color:#0A5A90">' + esc(t.Title) + '</span>') +
      '<h1>' + esc(nuevo ? 'Nuevo tema' : t.tema) + '</h1></div>' + (nuevo ? '' : '<div class="gen-acc"><a class="ic-btn" href="#generar/' + esc(t.Title) + '/contenido">✨ Generar contenido</a><a class="ic-btn sec" href="#generar/' + esc(t.Title) + '/newsletter">Generar newsletter</a><button class="ic-btn sec" id="bPub">+ Publicación</button></div>') + '</div>' +
      (nuevo ? '' : '<div id="tCambio"></div>') + '<div class="mkt-ficha"><div class="mkt-col"><section class="ic-bloque"><div class="cab"><h2>Definición</h2></div><div class="cuerpo"><form class="ic-form" id="fTema"><div class="ic-campos">' +
        CAMPOS_TEMA.map((c) => U.campo({ name: c[0], label: c[1], t: c[2] === 'm' ? 'textarea' : c[2] === 'date' ? 'date' : 'text', valor: c[2] === 'date' ? dia(t[c[0]]) : (t[c[0]] || ''), c: c[2] === 'm' || c[0] === 'tema' ? 'c12' : 'c4', filas: 2, req: c[0] === 'tema', max: c[2] === 't' ? 250 : undefined })).join('') +
      '</div><div class="ic-acciones"><button class="ic-btn" id="bGuardar">Guardar</button></div></form></div></section></div>' +
      '<div class="mkt-col"><section class="ic-bloque"><div class="cab"><h2>Publicaciones</h2></div><div class="cuerpo">' +
        (ps.length ? ps.map((p) => '<a class="ic-item" href="#pub/' + esc(p.Title) + '"><div><div class="titulo">' + esc(fLarga(p.fecha)) + ' · ' + esc(p.canal) + '</div><div class="sec">' + esc(p.formato || 'Formato sin definir') + '</div></div>' + chipEstado(p.estado) + '</a>').join('') : '<p class="ic-vacio" style="padding:8px 0">Sin publicaciones.</p>') +
      '</div></section></div></div>';
    if (!nuevo) MKT_GEN.avisoCambios(raiz.querySelector('#tCambio'), t);
    const f = raiz.querySelector('#fTema');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const v = U.leerForm(f);
      if (!v.tema) { U.marcarErrores(f, { tema: 'Obligatorio' }); return; }
      // Columnas nuevas (público, recurso visual, etapa, control previo): llegan con el instalador; sin ellas no se envían
      if (App.colsTema) Object.keys(v).forEach((k) => { if (App.colsTema.indexOf(k) < 0) delete v[k]; });
      await U.conCarga(raiz.querySelector('#bGuardar'), async () => {
        try {
          if (nuevo) {
            const nid = 'TEM-' + pad(await G.siguiente('TEM'), 4);
            const it = await G.crear(L.temas, Object.assign({ Title: nid, estado: 'ACTIVO' }, v));
            App.temas.push(it); U.aviso('Tema ' + nid + ' creado', 'ok'); location.hash = 'tema/' + nid;
          } else { await G.actualizar(L.temas, t._id, v); Object.assign(t, v); U.aviso('Tema guardado', 'ok'); vistaTema(raiz); }
        } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
      });
    };
    const bp = raiz.querySelector('#bPub'); if (bp) bp.onclick = () => nuevaPublicacion({ tema_id: t.Title, fecha: dia(t.semana_inicio) || hoyISO() });
  }

  // =====================================================================
  // POR APROBAR
  // =====================================================================
  function vistaAprobar(raiz) {
    const ordenAp = (a, b) => cmpSem(semanaDe(a), semanaDe(b)) || dia(a.fecha).localeCompare(dia(b.fecha)) || ordenRed(a.canal) - ordenRed(b.canal);
    const mias = pendientesMias().slice().sort(ordenAp), todas = App.pubs.filter((p) => p.estado === 'En aprobación').sort(ordenAp);
    const fila = (p) => '<a class="ic-item" href="#pub/' + esc(p.Title) + '"><div><div class="titulo">' + esc(p.titulo || (temaDe(p.tema_id) || {}).tema || p.Title) + '</div><div class="sec">' + esc(fLarga(p.fecha)) + ' · ' + esc(p.canal) +
      ' · ' + aprobadores(p).length + ' de ' + CFG.minAprobaciones + (CFG.minAprobaciones === 1 ? ' aprobación' : ' aprobaciones') + '</div></div>' + chipCanal(p.canal) + '</a>';
    raiz.innerHTML = '<div class="ic-barra"><h1 class="ic-titulo" style="margin:0">Por aprobar</h1><span class="espacio"></span><a class="ic-btn" href="#revision">Revisar por semana</a></div><p class="ic-subtitulo">Cada publicación necesita ' + CFG.minAprobaciones + (CFG.minAprobaciones === 1 ? ' aprobación' : ' aprobaciones') + ' de Gerencia General, Dirección Comercial o Dirección de Operaciones.</p>' +
      '<section class="ic-bloque"><div class="cab"><h2>Esperan su respuesta (' + mias.length + ')</h2></div><div class="cuerpo">' + (mias.map(fila).join('') || '<p class="ic-vacio" style="padding:8px 0">Nada pendiente para usted. 🎉</p>') + '</div></section>' +
      '<section class="ic-bloque" style="margin-top:16px"><div class="cab"><h2>Todas en aprobación (' + todas.length + ')</h2></div><div class="cuerpo">' + (todas.map(fila).join('') || '<p class="ic-vacio" style="padding:8px 0">Ninguna.</p>') + '</div></section>';
  }

  // =====================================================================
  // MÉTRICAS
  // =====================================================================
  const CAMPOS_MET = [['alcance', 'Alcance'], ['alcance_colombia', 'Alcance en Colombia'], ['impresiones', 'Impresiones / reproducciones'], ['reacciones', 'Me gusta / reacciones'], ['comentarios', 'Comentarios'],
    ['compartidos', 'Compartidos'], ['guardados', 'Guardados'], ['clics', 'Clics al enlace / CTA'], ['vistas_perfil', 'Vistas del perfil'], ['nuevos_seguidores', 'Nuevos seguidores'],
    ['reproducciones', 'Reproducciones de video'], ['visualizaciones', 'Visualizaciones del video'], ['tiempo_prom', 'Tiempo prom. de visualización (seg)'], ['video_completo', 'Vieron el video completo'],
    ['inversion', 'Inversión ($)'], ['resultados', 'Resultados (leads/mensajes/ventas)'], ['leads', 'Leads en landings']];
  function periodoDefecto() { const l = lunesDe(hoyISO()); return [sumarDias(l, -7), sumarDias(l, -1)]; }
  function vistaMetricas(raiz) {
    const M = App.mf; if (!M.desde) { const p = periodoDefecto(); M.desde = sumarDias(p[0], -21); M.hasta = hoyISO(); }   // hasta hoy: lo de esta semana también se ve
    raiz.innerHTML = '<div class="ic-barra"><div><h1 class="ic-titulo">Métricas</h1><p class="ic-subtitulo" style="margin:0">Una fila por publicación o campaña. El periodo filtra por semana de campaña (lunes).</p></div><span class="espacio"></span><a class="ic-btn" href="#importar">Importar estadísticas</a><button class="ic-btn sec" id="bNueva">+ Registrar a mano</button></div>' +
      '<div class="ic-filtros"><label class="mkt-fecha">Desde <input type="date" id="mD" value="' + M.desde + '"></label><label class="mkt-fecha">Hasta <input type="date" id="mH" value="' + M.hasta + '"></label><select id="mR">' + opciones(CFG.redes, M.red, 'Todas las redes') + '</select></div><div id="tabla"></div>';
    const pintar = () => {
      const lista = App.mets.filter((m) => { const f = dia(m.fecha_campana || m.fecha_publicacion); return f >= M.desde && f <= M.hasta && (!M.red || m.red === M.red); });
      // Orden por columna (clic en el encabezado: ascendente / descendente)
      const O = M.orden || (M.orden = { k: '', dir: 1 });
      const valor = { campana: (m) => dia(m.fecha_campana), publicado: (m) => dia(m.fecha_publicacion), corte: (m) => dia(m.fecha_corte), red: (m) => m.red || '', nombre: (m) => nombreCorto(m.nombre || m.publicacion_id || ''),
        tipo: (m) => m.tipo || '', alcance: (m) => n0(m.alcance), impresiones: (m) => n0(m.impresiones), interacciones: (m) => interacciones(m), tasa: (m) => n0(m.alcance) ? interacciones(m) / n0(m.alcance) : -1, clics: (m) => n0(m.clics), inversion: (m) => n0(m.inversion) };
      if (O.k && valor[O.k]) {
        const f = valor[O.k];
        lista.sort((a, b) => { const x = f(a), y = f(b); if (x === '' || y === '') { if (x !== y) return x === '' ? 1 : -1; } const c = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { sensitivity: 'base', numeric: true }); return c * O.dir || String(a.Title).localeCompare(String(b.Title)); });
      }
      const th = (k, l, n) => '<th class="mkt-ord' + (n ? ' n' : '') + (O.k === k ? ' on' : '') + '" data-ord="' + k + '" title="Ordenar por ' + l.toLowerCase() + '">' + l + '<span class="mkt-flecha">' + (O.k === k ? (O.dir > 0 ? '▲' : '▼') : '↕') + '</span></th>';
      const rep = vaciasRepetidas();
      // Publicaciones que ya salieron (o están aprobadas/programadas) y aún no tienen métricas
      const conMet = new Set(App.mets.map((m) => m.publicacion_id).filter(Boolean));
      const sinMet = App.pubs.filter((p) => ['Aprobada', 'Programada', 'Publicada'].indexOf(p.estado) >= 0 && !conMet.has(p.Title) && dia(p.fecha) >= M.desde && dia(p.fecha) <= (M.hasta > hoyISO() ? M.hasta : hoyISO()) && (!M.red || redDeCanal(p.canal) === M.red))
        .sort((a, b) => cmpSem(semanaDe(a), semanaDe(b)) || dia(b.fecha).localeCompare(dia(a.fecha)) || ordenRed(a.canal) - ordenRed(b.canal));
      raiz.querySelector('#tabla').innerHTML = (sinMet.length ? '<details class="ic-bloque mkt-sinmet"' + (M.abrirSin ? ' open' : '') + '><summary><b>' + sinMet.length + ' publicación(es) del periodo sin métricas</b> <span class="sec">— clic para ver y registrar sus números</span></summary><div class="cuerpo"><table class="ic-tabla"><tbody>' +
          sinMet.map((p) => '<tr><td class="nw">' + esc(fCorta(p.fecha)) + '</td><td>' + esc(p.canal) + '</td><td class="mkt-nomcel"><b class="mkt-nom" title="' + esc(p.titulo || '') + '">' + esc(nombreCorto(p.titulo || p.Title)) + '</b><span class="sec">' + esc(p.Title) + '</span></td><td><span class="mkt-est">' + esc(p.estado) + '</span></td><td style="text-align:right"><button class="ic-btn chico" data-reg="' + esc(p.Title) + '">Registrar métricas</button></td></tr>').join('') +
          '</tbody></table><p class="sec" style="margin:8px 0 0">Si una publicación ya salió y sigue como Aprobada o Programada, márquela «Publicada» en su ficha.</p></div></details>' : '') +
        (rep.length ? '<div class="gen-aviso" style="margin:0 0 10px;display:flex;flex-wrap:wrap;gap:10px;align-items:center"><span>⚠️ Hay ' + rep.length + ' fila(s) vacía(s) repetida(s): son registros sin números (por ejemplo, los del Excel de reporte) que ya tienen su gemela importada con datos.</span><button class="ic-btn chico" id="bRep">Quitar las vacías</button></div>' : '') +
        '<p class="ic-conteo">' + lista.length + ' registros</p><div class="ic-tabla-caja mkt-scroll"><table class="ic-tabla"><thead><tr>' + th('campana', 'Campaña') + th('publicado', 'Publicado') + th('corte', 'Corte') + th('red', 'Red') + th('nombre', 'Publicación / campaña') + th('tipo', 'Tipo') +
        th('alcance', 'Alcance', 1) + th('impresiones', 'Impresiones', 1) + th('interacciones', 'Interacciones', 1) + th('tasa', 'Tasa', 1) + th('clics', 'Clics', 1) + th('inversion', 'Inversión', 1) + '</tr></thead><tbody>' +
        (lista.map((m) => { const i = interacciones(m); return '<tr data-m="' + esc(m.Title) + '"><td class="nw">' + esc(m.fecha_campana ? 'sem ' + fCorta(m.fecha_campana) : '—') + '</td><td class="nw">' + esc(fCorta(m.fecha_publicacion) || '—') + '</td><td class="nw">' + esc(fCorta(m.fecha_corte) || '—') + '</td><td>' + esc(m.red || '—') + '</td><td class="mkt-nomcel"><b class="mkt-nom" title="' + esc(m.nombre || '') + '">' + esc(nombreCorto(m.nombre || m.publicacion_id || '')) + '</b>' + (m.publicacion_id ? '<span class="sec">' + esc(m.publicacion_id) + '</span>' : '') + '</td><td>' + esc(m.tipo || '') + '</td>' +
          '<td class="n">' + num(m.alcance) + '</td><td class="n">' + num(m.impresiones) + '</td><td class="n">' + num(i) + '</td><td class="n">' + (n0(m.alcance) ? pct(i / n0(m.alcance)) : '—') + '</td><td class="n">' + num(m.clics) + '</td><td class="n">' + (n0(m.inversion) ? U.fmt.cop(m.inversion) : '—') + '</td></tr>'; }).join('') ||
          '<tr><td colspan="12" class="ic-vacio">Sin métricas en el periodo.</td></tr>') + '</tbody></table></div>';
      raiz.querySelectorAll('tr[data-m]').forEach((tr) => { tr.onclick = () => formMetrica(App.mets.find((m) => m.Title === tr.dataset.m), pintar); });
      const ds = raiz.querySelector('.mkt-sinmet'); if (ds) ds.ontoggle = () => { M.abrirSin = ds.open; };
      raiz.querySelectorAll('[data-reg]').forEach((b) => { b.onclick = () => { const p = pubDe(b.dataset.reg); formMetrica({ publicacion_id: p.Title, nombre: p.titulo || '', red: redDeCanal(p.canal), fecha_publicacion: dia(p.fecha), fecha_campana: (hayColSemana() && dia(p.fecha_semana)) || lunesDe(dia(p.fecha)) }, pintar); }; });
      raiz.querySelectorAll('th[data-ord]').forEach((h) => { h.onclick = () => { const k = h.dataset.ord; if (O.k === k) O.dir = -O.dir; else { O.k = k; O.dir = ['campana', 'publicado', 'corte', 'red', 'nombre', 'tipo'].indexOf(k) >= 0 ? 1 : -1; } pintar(); }; });
      const br = raiz.querySelector('#bRep');
      if (br) br.onclick = async () => {
        if (!(await U.confirmar('Quitar filas vacías repetidas', 'Se quitarán ' + rep.length + ' registro(s) sin números que ya tienen su gemela con datos (' + rep.map((m) => m.Title).join(', ') + '). Quedan en la papelera de SharePoint.', 'Quitar', true))) return;
        await U.conCarga(br, async () => {
          try { for (const m of rep) { await G.eliminar(L.mets, m._id); App.mets = App.mets.filter((x) => x !== m); } U.aviso(rep.length + ' fila(s) quitada(s)', 'ok'); pintar(); }
          catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); pintar(); }
        });
      };
    };
    raiz.querySelector('#mD').onchange = (e) => { M.desde = e.target.value; pintar(); };
    raiz.querySelector('#mH').onchange = (e) => { M.hasta = e.target.value; pintar(); };
    raiz.querySelector('#mR').onchange = (e) => { M.red = e.target.value; pintar(); };
    raiz.querySelector('#bNueva').onclick = () => formMetrica({}, pintar);
    pintar();
  }
  function formMetrica(m, alGuardar) {
    const nueva = !m.Title;
    // Todas las publicaciones (no canceladas), las más recientes primero; el buscador filtra la lista
    const pubsOp = App.pubs.filter((p) => p.estado !== 'Cancelada' || p.Title === m.publicacion_id).slice().reverse();
    const conMet = new Set(App.mets.filter((x) => x.publicacion_id && x !== m).map((x) => x.publicacion_id));
    const canalesOp = CFG.canales.concat(pubsOp.map((p) => p.canal)).filter((x, i, A) => x && A.indexOf(x) === i);
    const mesesOp = pubsOp.map((p) => dia(p.fecha).slice(0, 7)).filter((x, i, A) => x && A.indexOf(x) === i).sort().reverse();
    const estadosOp = pubsOp.map((p) => p.estado).filter((x, i, A) => x && A.indexOf(x) === i);
    const pubIni = pubDe(m.publicacion_id);
    const mesIni = pubIni ? dia(pubIni.fecha).slice(0, 7) : (mesesOp.indexOf(hoyISO().slice(0, 7)) >= 0 ? hoyISO().slice(0, 7) : '');
    const nombreMes = (ym) => { const t = new Date(ym + '-15T12:00:00').toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };
    const fLarga = (iso) => iso ? new Date(dia(iso) + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin fecha';
    const temasOp = App.temas.filter((t) => t.estado !== 'INACTIVO').slice().sort((a, b) => cmpSem(semTema(a), semTema(b)));
    U.modal(nueva ? 'Registrar métricas' : 'Métricas ' + m.Title, '<form class="ic-form" id="fMet"><div class="ic-campos">' +
      '<div class="ic-campo c12"><label>Publicación</label><input type="hidden" id="m_pub" name="publicacion_id" value="' + esc(m.publicacion_id || '') + '">' +
        '<div class="mkt-pbus"><input type="search" id="m_buscar" placeholder="Buscar por título o código…" autocomplete="off">' +
        '<select id="m_fRed"><option value="">Todas las redes</option>' + canalesOp.map((x) => '<option>' + esc(x) + '</option>').join('') + '</select>' +
        '<select id="m_fMes"><option value="">Todos los meses</option>' + mesesOp.map((x) => '<option value="' + x + '"' + (x === mesIni ? ' selected' : '') + '>' + esc(nombreMes(x)) + '</option>').join('') + '</select>' +
        '<select id="m_fEst"><option value="">Todo estado</option>' + estadosOp.map((x) => '<option>' + esc(x) + '</option>').join('') + '</select>' +
        '<label class="ic-check mkt-pbus-chk"><input type="checkbox" id="m_fSin"' + (nueva ? ' checked' : '') + '> <span>Solo sin métricas</span></label></div>' +
        '<div class="mkt-plista" id="m_lista"></div><div class="mkt-psel" id="m_sel"></div>' +
        '<span class="ayuda">Filtra por red, mes o estado y da clic en la publicación. Si no está en Publicaciones (campaña paga u otra), elige «Sin vincular».</span></div>' +
      (nueva ? '<div class="ic-campo c12 mkt-alta" id="m_alta"><label class="ic-check"><input type="checkbox" name="crear_pub" id="m_crear"> <span><b>Agregarla también a Publicaciones</b> (ya publicada) — para campañas o posts hechos por fuera del plan</span></label>' +
        '<div class="ic-campos" id="m_altaCampos" hidden style="margin-top:8px">' +
        '<div class="ic-campo c4"><label for="m_canal">Canal</label><select id="m_canal" name="canal">' + opciones(CFG.canales, '', 'Seleccione…') + '</select></div>' +
        '<div class="ic-campo c4"><label for="m_formato">Formato</label><select id="m_formato" name="formato">' + opciones(CFG.formatos, '', '—') + '</select></div>' +
        '<div class="ic-campo c4"><label for="m_tema">Tema (opcional)</label><select id="m_tema" name="tema_id"><option value="">Sin tema</option>' + temasOp.map((t) => '<option value="' + esc(t.Title) + '">' + esc(t.tema + ' · ' + fCorta(t.semana_inicio)) + '</option>').join('') + '</select></div>' +
        U.campo({ name: 'link', label: 'Link publicado (opcional)', c: 'c12' }) + '</div></div>' : '') +
      U.campo({ name: 'nombre', label: 'Nombre de la publicación / campaña', valor: m.nombre || '', c: 'c12', req: true, max: 250 }) +
      '<div class="ic-campo c3"><label for="m_red">Red</label><select id="m_red" name="red">' + opciones(CFG.redes, m.red || '', 'Seleccione…') + '</select></div>' +
      '<div class="ic-campo c3"><label for="m_tipo">Tipo</label><select id="m_tipo" name="tipo">' + opciones(CFG.tipos, m.tipo || 'Orgánico') + '</select></div>' +
      '<div class="ic-campo c3"><label for="m_obj">Objetivo</label><select id="m_obj" name="objetivo">' + opciones(CFG.objetivos, m.objetivo || '', '—') + '</select></div>' +
      U.campo({ name: 'fecha_publicacion', label: 'Fecha de publicación', t: 'date', valor: dia(m.fecha_publicacion) || hoyISO(), c: 'c3', ayuda: 'El día en que salió el post.' }) +
      U.campo({ name: 'fecha_campana', label: 'Semana de campaña (lunes)', t: 'date', valor: dia(m.fecha_campana) || lunesDe(dia(m.fecha_publicacion) || hoyISO()), c: 'c3', ayuda: 'El lunes de la semana del tema (igual al UTM sem-…).' }) +
      (tieneCol('fecha_corte') ? U.campo({ name: 'fecha_corte', label: 'Números con corte al', t: 'date', valor: dia(m.fecha_corte) || hoyISO(), c: 'c3', ayuda: 'Hasta qué día van estos números.' }) : '') +
      CAMPOS_MET.map((c) => U.campo({ name: c[0], label: c[1], valor: m[c[0]] === undefined || m[c[0]] === null ? '' : m[c[0]], c: 'c3', modo: 'decimal' })).join('') +
      U.campo({ name: 'notas', label: 'Notas / análisis', t: 'textarea', valor: m.notas || '', c: 'c12', filas: 3, ayuda: 'Ideas cortas: «61 % del alcance fue en Venezuela», «costo por clic $55». Un análisis largo (por ejemplo, el de Meta) se puede pegar: en el Resumen se muestra recortado.' }) +
      '</div><div class="ic-acciones">' + (nueva ? '' : '<button type="button" class="ic-btn peligro" id="mDel" style="margin-right:auto">Eliminar</button>') + '<button type="button" class="ic-btn sec" id="mCan">Cancelar</button><button class="ic-btn" id="mOk">Guardar</button></div></form>', (c) => {
      c.querySelector('#mCan').onclick = U.cerrarModal;
      const f = c.querySelector('#fMet'), sp = c.querySelector('#m_pub'), alta = c.querySelector('#m_alta');
      const verAlta = () => { if (!alta) return; alta.hidden = !!sp.value; c.querySelector('#m_altaCampos').hidden = !c.querySelector('#m_crear').checked; };
      sp.onchange = () => { verAlta(); const p = pubDe(sp.value); if (!p) return; f.nombre.value = p.titulo || f.nombre.value; f.red.value = redDeCanal(p.canal); f.fecha_publicacion.value = dia(p.fecha); f.fecha_campana.value = lunesDe(dia(p.fecha)); };
      if (alta) {
        c.querySelector('#m_crear').onchange = verAlta;
        c.querySelector('#m_canal').onchange = (e) => { if (e.target.value && !f.red.value) f.red.value = redDeCanal(e.target.value); };
        f.red.addEventListener('change', () => { const cn = c.querySelector('#m_canal'); if (!cn.value) { const op = CFG.canales.find((x) => redDeCanal(x) === f.red.value); if (op) cn.value = op; } });
      }
      verAlta();
      // Buscador de publicaciones: filtros (texto, red, mes, estado, sin métricas) + lista para elegir con un clic
      const lst = c.querySelector('#m_lista'), selTxt = c.querySelector('#m_sel');
      const fila = (p) => '<button type="button" class="mkt-pfila' + (p.Title === sp.value ? ' on' : '') + '" data-v="' + esc(p.Title) + '"><span class="f">' + esc(fLarga(p.fecha)) + '</span><span class="r">' + esc(p.canal || '') + '</span>' +
        '<span class="t">' + esc(p.titulo || '(sin título)') + '</span><span class="k">' + esc(p.Title) + (p.estado !== 'Publicada' ? ' · ' + esc(p.estado) : '') + (conMet.has(p.Title) ? ' · <b>ya tiene métricas</b>' : '') + '</span></button>';
      const pintarSel = () => {
        const p = pubDe(sp.value);
        selTxt.innerHTML = p ? '✔ <b>' + esc(p.titulo || p.Title) + '</b> · ' + esc(p.canal || '') + ' · ' + esc(fLarga(p.fecha)) + ' · ' + esc(p.Title) : (sp.value === '' ? 'Sin vincular a una publicación.' : '');
      };
      const filtrarPubs = () => {
        const q = U.norm(c.querySelector('#m_buscar').value), red = c.querySelector('#m_fRed').value, mes = c.querySelector('#m_fMes').value, est = c.querySelector('#m_fEst').value, sin = c.querySelector('#m_fSin').checked;
        const L = pubsOp.filter((p) => (!red || p.canal === red) && (!mes || dia(p.fecha).slice(0, 7) === mes) && (!est || p.estado === est) && (!sin || !conMet.has(p.Title)) &&
          (!q || U.norm([p.titulo, p.Title, p.canal].join(' ')).indexOf(q) >= 0));
        lst.innerHTML = '<button type="button" class="mkt-pfila sinv' + (!sp.value ? ' on' : '') + '" data-v=""><span class="t">— Sin vincular (campaña paga u otra que no está en Publicaciones) —</span></button>' +
          (L.length ? L.slice(0, 200).map(fila).join('') + (L.length > 200 ? '<p class="ayuda">Hay ' + L.length + '; afina los filtros para ver el resto.</p>' : '') : '<p class="ayuda" style="padding:8px">No hay publicaciones con estos filtros.</p>');
        lst.querySelectorAll('.mkt-pfila').forEach((b) => { b.onclick = () => { sp.value = b.dataset.v; lst.querySelectorAll('.mkt-pfila').forEach((x) => x.classList.toggle('on', x === b)); pintarSel(); sp.onchange(); }; });
        const on = lst.querySelector('.mkt-pfila.on:not(.sinv)'); if (on) on.scrollIntoView({ block: 'nearest' });
      };
      ['m_buscar', 'm_fRed', 'm_fMes', 'm_fEst', 'm_fSin'].forEach((id) => { const el = c.querySelector('#' + id); el.addEventListener(id === 'm_buscar' ? 'input' : 'change', filtrarPubs); });
      filtrarPubs(); pintarSel();
      f.fecha_publicacion.addEventListener('change', () => { if (f.fecha_publicacion.value) f.fecha_campana.value = lunesDe(f.fecha_publicacion.value); });
      const del = c.querySelector('#mDel');
      if (del) del.onclick = async () => {
        if (!(await U.confirmar('Eliminar ' + m.Title, 'Se borra este registro de métricas.', 'Eliminar', true))) return;
        try { await G.eliminar(L.mets, m._id); App.mets = App.mets.filter((x) => x !== m); U.aviso('Registro eliminado', 'ok'); alGuardar && alGuardar(); } catch (e) { U.aviso(U.mensajeError(e), 'err'); }
      };
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const v = U.leerForm(f), err = {};
        if (!v.nombre) err.nombre = 'Obligatorio';
        if (!v.red) err.red = 'Obligatorio';
        const crearPub = nueva && !v.publicacion_id && v.crear_pub;
        if (crearPub && !v.canal) err.canal = 'Elija el canal';
        if (crearPub && !v.fecha_publicacion) err.fecha_publicacion = 'Obligatorio';
        const campos = { publicacion_id: v.publicacion_id, tema_id: (pubDe(v.publicacion_id) || {}).tema_id || m.tema_id || '', nombre: v.nombre, red: v.red, tipo: v.tipo, objetivo: v.objetivo, fecha_publicacion: v.fecha_publicacion, fecha_campana: v.fecha_campana ? lunesDe(v.fecha_campana) : (v.fecha_publicacion ? lunesDe(v.fecha_publicacion) : null), notas: v.notas };
        if (tieneCol('fecha_corte')) campos.fecha_corte = v.fecha_corte || null;
        CAMPOS_MET.forEach((k) => {
          let s = String(v[k[0]] || '').replace(/[\s$%]/g, '');
          if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');   // 31.069 o 1.234,5 (miles con punto)
          s = s.replace(',', '.');
          if (s === '') { campos[k[0]] = nueva ? '' : null; return; }
          const n = Number(s); if (!isFinite(n) || n < 0) err[k[0]] = 'Número no válido'; else campos[k[0]] = n;
        });
        if (!U.marcarErrores(f, err)) return;
        await U.conCarga(c.querySelector('#mOk'), async () => {
          try {
            if (crearPub) {
              // Publicación hecha por fuera del plan: queda como Publicada, con la nota de que no pasó por aprobación
              const pid = 'PUB-' + pad(await G.siguiente('PUB'), 5), t = temaDe(v.tema_id);
              const np = { Title: pid, fecha: v.fecha_publicacion, canal: v.canal, formato: v.formato, titulo: v.nombre, estado: 'Publicada', responsable: App.usuario.nombre, link: v.link,
                notas: 'Registrada desde Métricas el ' + fCorta(hoyISO()) + ' por ' + App.usuario.nombre + ': ' + (v.tipo === 'Pago' ? 'campaña paga' : 'publicación') + ' hecha por fuera del plan; no pasó por el flujo de aprobación.' };
              if (t) np.tema_id = t.Title;
              Object.keys(np).forEach((k) => { if (np[k] === '' || np[k] == null) delete np[k]; });
              const creada = await G.crear(L.pubs, conSemana(np, campos.fecha_campana || lunesDe(v.fecha_publicacion)));
              App.pubs.push(creada); App.pubs.sort((a, b) => dia(a.fecha).localeCompare(dia(b.fecha)) || String(a.Title).localeCompare(String(b.Title)));
              campos.publicacion_id = pid; if (t) campos.tema_id = t.Title;
            }
            if (nueva) {
              const id = 'MET-' + pad(await G.siguiente('MET'), 5);
              const it = await G.crear(L.mets, Object.assign({ Title: id, registrado_por: App.usuario.nombre }, campos));
              App.mets.unshift(it);
            } else { await G.actualizar(L.mets, m._id, campos); Object.keys(campos).forEach((k) => { m[k] = campos[k] === null ? '' : campos[k]; }); }
            U.cerrarModal(); U.aviso(crearPub ? 'Métricas guardadas y ' + campos.publicacion_id + ' agregada a Publicaciones' : 'Métricas guardadas', 'ok', 6000); alGuardar && alGuardar();
          } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
        });
      };
    });
  }

  // =====================================================================
  // RESUMEN PARA GERENCIA
  // =====================================================================
  function vistaResumen(raiz) {
    const M = App.mf, pr = location.hash.slice(1).split('/');
    if (/^\d{4}-\d{2}-\d{2}$/.test(pr[1] || '') && /^\d{4}-\d{2}-\d{2}$/.test(pr[2] || '')) { M.rd = pr[1]; M.rh = pr[2]; history.replaceState(null, '', '#resumen'); }
    if (!M.rd) { const p = periodoDefecto(); M.rd = p[0]; M.rh = p[1]; }
    const ms = App.mets.filter((m) => { const f = dia(m.fecha_campana || m.fecha_publicacion); return f >= M.rd && f <= M.rh; });
    const S = (k, arr) => (arr || ms).reduce((s, m) => s + n0(m[k]), 0), SI = (arr) => (arr || ms).reduce((s, m) => s + interacciones(m), 0);
    const pl = App.pubs.filter((p) => dia(p.fecha) >= M.rd && dia(p.fecha) <= M.rh && p.estado !== 'Cancelada'), plPub = pl.filter((p) => p.estado === 'Publicada').length;
    const inv = S('inversion'), res = S('resultados'), alc = S('alcance'), it = SI();
    const kpi = (v, l, s) => '<div class="ic-kpi"><div class="valor">' + v + '</div><div class="etiqueta">' + l + '</div>' + (s ? '<div class="mkt-sub">' + s + '</div>' : '') + '</div>';
    const meta = (v, mt, l) => '<div class="mkt-meta"><div class="t"><b>' + l + '</b><span>' + num(v) + ' de ' + num(mt) + '</span></div><div class="barra"><i style="width:' + Math.min(100, Math.round(100 * v / (mt || 1))) + '%"></i></div></div>';
    const redes = CFG.redes.map((r) => { const a = ms.filter((m) => m.red === r); return [r, a]; }).filter((x) => x[1].length);
    // Contenido destacado: los 5 con más interacciones, mostrados por fecha de publicación y red
    const top = ms.slice().sort((a, b) => interacciones(b) - interacciones(a)).slice(0, 5)
      .sort((a, b) => dia(a.fecha_publicacion).localeCompare(dia(b.fecha_publicacion)) || CFG.redes.indexOf(a.red) - CFG.redes.indexOf(b.red));
    raiz.innerHTML = '<div class="ic-barra"><div><h1 class="ic-titulo">Resumen para gerencia</h1><p class="ic-subtitulo" style="margin:0">Ideas Control · ' + esc(fLarga(M.rd)) + ' al ' + esc(fLarga(M.rh)) + '</p></div><span class="espacio"></span>' +
      '<label class="mkt-fecha mkt-noimp">Desde <input type="date" id="rD" value="' + M.rd + '"></label><label class="mkt-fecha mkt-noimp">Hasta <input type="date" id="rH" value="' + M.rh + '"></label>' +
      '<button class="ic-btn sec mkt-noimp" id="bImp">Imprimir / PDF</button><button class="ic-btn sec mkt-noimp" id="bExcel">Excel</button></div>' +
      '<div class="ic-kpis">' + kpi(num(alc), 'Alcance', 'Impresiones: ' + num(S('impresiones'))) + kpi(num(it), 'Interacciones', 'Tasa: ' + (alc ? pct(it / alc) : '—')) +
        kpi(num(S('clics')), 'Clics al enlace', 'Nuevos seguidores: ' + num(S('nuevos_seguidores'))) + kpi(plPub + ' / ' + pl.length, 'Plan cumplido', 'Publicadas / planeadas en el periodo') + '</div>' +
      '<div class="ic-kpis" style="margin-top:14px">' + kpi(ms.length, 'Registros de métricas', 'Orgánicos ' + ms.filter((m) => m.tipo !== 'Pago').length + ' · Pagos ' + ms.filter((m) => m.tipo === 'Pago').length) +
        kpi(num(S('reproducciones')), 'Reproducciones de video') + kpi(inv ? U.fmt.cop(inv) : '$ 0', 'Inversión') + kpi(num(res) + (inv && res ? ' · ' + U.fmt.cop(inv / res) : ''), 'Resultados · costo por resultado') + '</div>' +
      '<div class="mkt-res2"><section class="ic-bloque"><div class="cab"><h2>Por red</h2></div><div class="cuerpo mkt-scroll"><table class="ic-tabla"><thead><tr><th>Red</th><th class="n">Registros</th><th class="n">Alcance</th><th class="n">Impresiones</th><th class="n">Interacciones</th><th class="n">Clics</th><th class="n">Seguidores</th><th class="n">Inversión</th><th class="n">Costo x clic</th></tr></thead><tbody>' +
        (redes.map(([r, a]) => '<tr><td><b>' + esc(r) + '</b></td><td class="n">' + a.length + '</td><td class="n">' + num(S('alcance', a)) + '</td><td class="n">' + num(S('impresiones', a)) + '</td><td class="n">' + num(SI(a)) + '</td><td class="n">' + num(S('clics', a)) + '</td><td class="n">' + num(S('nuevos_seguidores', a)) +
          '</td><td class="n">' + (S('inversion', a) ? U.fmt.cop(S('inversion', a)) : '—') + '</td><td class="n">' + (S('inversion', a) && S('clics', a) ? U.fmt.cop(S('inversion', a) / S('clics', a)) : '—') + '</td></tr>').join('') || '<tr><td colspan="9" class="ic-vacio">Sin métricas en el periodo.</td></tr>') +
        '</tbody></table></div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Embudo vs. metas</h2><span class="sec">Definición de KPIs</span></div><div class="cuerpo">' +
        meta(alc, CFG.metas.alcance, 'Alcance') + meta(it, CFG.metas.interacciones, 'Interacciones') + meta(S('clics'), CFG.metas.clics, 'Tráfico (clics)') + meta(S('leads') || res, CFG.metas.leads, 'Leads') + '</div></section></div>' +
      '<section class="ic-bloque" style="margin-top:16px"><div class="cab"><h2>Contenido destacado del periodo</h2></div><div class="cuerpo">' +
        (top.map((m) => '<div class="ic-item"><div><div class="titulo mkt-nom" title="' + esc(m.nombre || '') + '">' + esc(nombreCorto(m.nombre || m.publicacion_id)) + '</div><div class="sec">' + esc(m.red) + ' · ' + esc(m.tipo || '') + ' · alcance ' + num(m.alcance) + '</div>' + notaHTML(m.notas) + '</div><b>' + num(interacciones(m)) + ' interac.</b></div>').join('') || '<p class="ic-vacio" style="padding:8px 0">—</p>') + '</div></section><div id="rAnalisis"></div>';
    MKT_AN.pintar(raiz.querySelector('#rAnalisis'), M.rd, M.rh, (d, h) => { M.rd = d; M.rh = h; vistaResumen(raiz); window.scrollTo(0, 0); });
    raiz.querySelector('#rD').onchange = (e) => { M.rd = e.target.value; vistaResumen(raiz); };
    raiz.querySelector('#rH').onchange = (e) => { M.rh = e.target.value; vistaResumen(raiz); };
    raiz.querySelector('#bImp').onclick = () => window.print();
    raiz.querySelector('#bExcel').onclick = () => exportar().catch((e) => U.aviso(U.mensajeError(e), 'err'));
  }

  // ---------- Excel ----------
  function cargarXLSX() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar la librería de Excel.')); document.head.appendChild(s); });
  }
  async function exportar() {
    await cargarXLSX();
    const fe = (v) => v ? new Date(dia(v) + 'T12:00:00') : '';
    const ws1 = XLSX.utils.json_to_sheet(App.temas.map((t) => Object.assign({ ID: t.Title, Semana: fe(t.semana_inicio) }, ...CAMPOS_TEMA.filter((c) => c[0] !== 'semana_inicio').map((c) => ({ [c[1]]: t[c[0]] || '' })))), { cellDates: true });
    const ws2 = XLSX.utils.json_to_sheet(App.pubs.map((p) => ({ ID: p.Title, 'Semana (lunes)': fe(semanaDe(p)), 'Fecha de publicación': fe(p.fecha), Red: p.canal, Formato: p.formato || '', Tema: (temaDe(p.tema_id) || {}).tema || '', 'Título': p.titulo || '', Estado: p.estado || '',
      Aprobaciones: aprobadores(p).map((a) => a.nombre).join(', '), 'Link publicado': p.link || '', 'Enlace UTM': p.utm_url || '', Copy: p.copy || '', Notas: p.notas || '' })), { cellDates: true });
    const ws3 = XLSX.utils.json_to_sheet(App.mets.map((m) => Object.assign({ ID: m.Title, 'Fecha de corte': fe(m.fecha_campana), 'Fecha publicación': fe(m.fecha_publicacion), Red: m.red || '', Tipo: m.tipo || '', 'Publicación / campaña': m.nombre || '', Objetivo: m.objetivo || '', 'Publicación ID': m.publicacion_id || '' },
      ...CAMPOS_MET.map((c) => ({ [c[1]]: m[c[0]] === undefined || m[c[0]] === '' ? '' : Number(m[c[0]]) })), { 'Interacciones totales': interacciones(m), Notas: m.notas || '' })), { cellDates: true });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws2, 'Publicaciones'); XLSX.utils.book_append_sheet(wb, ws1, 'Temas'); XLSX.utils.book_append_sheet(wb, ws3, 'Métricas');
    XLSX.writeFile(wb, 'Marketing_IC_' + hoyISO() + '.xlsx');
  }


  // =====================================================================
  // ORGANIZAR REDES: quita «Facebook / Instagram», nombra los LinkedIn (Copy / Pg IC) y limpia duplicados vacíos
  // =====================================================================
  function organizar(despues) {
    // Solo se borra de esta semana en adelante y nunca lo publicado/programado ni lo que tiene métricas (el historial se conserva)
    const desde = lunesDe(hoyISO()), conMet = new Set(App.mets.map((m) => m.publicacion_id));
    const activas = App.pubs.filter((p) => p.estado !== 'Cancelada');
    const borrable = (p) => semanaDe(p) >= desde && ['Programada', 'Publicada'].indexOf(p.estado) < 0 && !conMet.has(p.Title);
    const fbig = activas.filter((p) => /facebook/i.test(p.canal || '') && /instagram/i.test(p.canal || '') && borrable(p));
    const hayFb = (p) => activas.some((x) => x !== p && x.canal === 'Facebook' && dia(x.fecha) === dia(p.fecha));
    const li = activas.filter((p) => /^linkedin$/i.test(String(p.canal || '').trim()));
    const renombrar = li.map((p) => ({ p, a: /#GestionHumana|página de Ideas Control|Share with comments/i.test((p.copy || '') + ' ' + (p.notas || '')) ? 'LinkedIn Pg IC' : 'LinkedIn Copy' }));
    const grupos = {}; activas.filter((p) => fbig.indexOf(p) < 0).forEach((p) => { const k = semanaDe(p) + '|' + p.canal + '|' + dia(p.fecha); (grupos[k] = grupos[k] || []).push(p); });
    const vacias = []; Object.keys(grupos).forEach((k) => { const g = grupos[k]; if (g.length > 1) g.filter((p) => borrable(p) && !String(p.copy || '').trim() && (p.estado || 'Planeada') === 'Planeada').slice(0, g.length - 1).forEach((p) => vacias.push(p)); });
    const fila = (k, p, txt) => '<label class="mkt-org"><input type="checkbox" data-org="' + k + '" data-id="' + esc(p.Title) + '" checked><span><b>' + esc(p.Title) + '</b> · ' + esc(fLarga(p.fecha)) + ' · ' + esc(p.canal) + ' · ' + esc(p.estado || '') + ' — ' + esc(txt) + '<span class="sec">' + esc((p.titulo || '').slice(0, 90)) + '</span></span></label>';
    // Instagram va de martes a viernes: semanas (de esta en adelante) con Instagram el lunes → cada una un día después
    const igMover = [];
    Array.from(new Set(activas.filter((p) => p.canal === 'Instagram' && semanaDe(p) >= desde).map(semanaDe))).forEach((s) => {
      const ig = activas.filter((p) => p.canal === 'Instagram' && semanaDe(p) === s).sort((a, b) => dia(a.fecha).localeCompare(dia(b.fecha)));
      if (ig.some((p) => dia(p.fecha) === s)) ig.forEach((p, k) => igMover.push({ p, s, a: k < 4 ? sumarDias(s, k + 1) : '' }));   // propuesta: martes, miércoles, jueves, viernes en orden
    });
    if (!fbig.length && !renombrar.length && !vacias.length && !igMover.length) { U.aviso('Todo está organizado: no hay «Facebook / Instagram», ni LinkedIn sin nombre, ni duplicados vacíos.', 'ok', 6000); return; }
    U.modal('Organizar redes', '<div class="ic-form"><p class="sec" style="margin-top:0">Marque lo que quiere aplicar. Solo se borra de la semana del ' + esc(fCorta(desde)) + ' en adelante; lo publicado, lo programado y lo que tiene métricas no se toca. Lo que se borra va a la papelera de SharePoint (se puede recuperar).</p>' +
      (fbig.length ? '<h3 class="img-dia">Quitar «Facebook / Instagram» (' + fbig.length + ')</h3><p class="sec" style="margin:0 0 4px">Si ese día ya hay una publicación de Facebook, se borra; si no, se convierte en la de Facebook de ese día (conserva el tema y la fecha).</p>' +
        fbig.map((p) => hayFb(p) ? fila('borrar', p, 'se borra (ya hay Facebook ese día)') : fila('ren:Facebook', p, 'pasa a «Facebook»')).join('') : '') +
      (renombrar.length ? '<h3 class="img-dia">Nombrar los LinkedIn (' + renombrar.length + ')</h3>' + renombrar.map((x) => fila('ren:' + x.a, x.p, 'pasa a «' + x.a + '»')).join('') : '') +
      (igMover.length ? '<h3 class="img-dia">Instagram de martes a viernes (' + igMover.length + ')</h3><p class="sec" style="margin:0 0 4px">Elija el día de cada una tal como la programó en Instagram. Las fechas también se corrigen en el Word de la semana.</p>' +
        igMover.map((x) => '<div class="mkt-org"><span style="flex:1"><b>' + esc(x.p.Title) + '</b> · hoy: ' + esc(fLarga(x.p.fecha)) + ' · ' + esc(x.p.formato || '') + '<span class="sec">' + esc((x.p.titulo || '').slice(0, 90)) + '</span></span>' +
          '<select data-igm="' + esc(x.p.Title) + '"><option value="">No cambiar</option>' + [0, 1, 2, 3, 4, 5, 6].map((d) => { const f = sumarDias(x.s, d); return '<option value="' + f + '"' + (f === x.a ? ' selected' : '') + '>' + esc(fLarga(f)) + '</option>'; }).join('') + '<option value="borrar">Borrar</option></select></div>').join('') : '') +
      (vacias.length ? '<h3 class="img-dia">Duplicados vacíos: misma red y día, sin copy (' + vacias.length + ')</h3>' + vacias.map((p) => fila('borrar', p, 'se borra')).join('') : '') +
      '<div class="ic-acciones"><span class="espacio"></span><button class="ic-btn sec" id="oCancel">Cancelar</button><button class="ic-btn" id="oOk">Aplicar</button></div></div>', (m) => {
      m.querySelector('#oCancel').onclick = U.cerrarModal;
      m.querySelector('#oOk').onclick = () => U.conCarga(m.querySelector('#oOk'), async () => {
        let b = 0, r = 0; const err = [], temasW = new Set();
        for (const s of m.querySelectorAll('[data-igm]')) {
          const p = pubDe(s.dataset.igm); if (!p || !s.value) continue;
          try {
            if (s.value === 'borrar') { await G.eliminar(L.pubs, p._id); App.pubs = App.pubs.filter((y) => y !== p); b++; }
            else if (s.value !== dia(p.fecha)) { await guardarPub(p, conSemana({ fecha: s.value }, semanaDe(p))); temasW.add(p.tema_id); r++; }
          } catch (e) { err.push(p.Title + ': ' + U.mensajeError(e)); }
        }
        for (const x of m.querySelectorAll('[data-org]:checked')) {
          const p = pubDe(x.dataset.id); if (!p) continue;
          try {
            if (x.dataset.org === 'borrar') { await G.eliminar(L.pubs, p._id); App.pubs = App.pubs.filter((y) => y !== p); b++; }
            else { await guardarPub(p, { canal: x.dataset.org.slice(4) }); r++; }
          } catch (e) { err.push(p.Title + ': ' + U.mensajeError(e)); }
        }
        const words = [];
        for (const id of temasW) { const t = temaDe(id); if (t) { try { words.push.apply(words, await MKT_GEN.fechasEnWord(t)); } catch (e) { err.push('Word ' + id + ': ' + U.mensajeError(e)); } } }
        U.cerrarModal(); U.aviso(b + ' borrada(s) · ' + r + ' cambiada(s)' + (words.length ? ' · Word corregido: ' + words.join(', ') : '') + (err.length ? ' · ' + err.join(' · ') : ''), err.length ? 'warn' : 'ok', 8000);
        pintarEncabezado(); if (despues) despues();
      });
    });
  }

  // =====================================================================
  // OPCIONES DE COPY (Opción 1 = versión A, Opción 2 = versión B, y las variantes que entregó Claude)
  // =====================================================================
  const MARCA_GEN = '── Generado con Claude ──';
  const RE_CAB = /^(VERSIÓN [A-Z](?: \(ANTERIOR\))?|[A-ZÁÉÍÓÚÑÜ0-9][A-ZÁÉÍÓÚÑÜ0-9 «»().,'\-]{2,}):$/;
  function partirCopy(copy) {   // texto del post | contacto y hashtags que agrega la app
    const partes = String(copy || '').replace(/\r/g, '').split(/\n{2,}/), suf = [];
    while (partes.length > 1) { const u = partes[partes.length - 1].trim(); if (/^#\S/.test(u) || /Conócenos aquí|info@ideascontrol\.com/.test(u)) suf.unshift(partes.pop()); else break; }
    return { cuerpo: partes.join('\n\n').trim(), sufijo: suf };
  }
  function opcionesCopy(p) {
    const notas = String(p.notas || '').replace(/\r/g, ''), i = notas.indexOf(MARCA_GEN);
    const actual = partirCopy(p.copy);
    const out = { lista: [], elegida: 1, sufijo: actual.sufijo };
    if (i < 0) return out;
    const L = notas.slice(i).split('\n'), bloques = []; let b = null;
    L.forEach((x) => {
      if (/^🔗 Enlace para/.test(x) || /^El Word de la semana/.test(x)) { b = null; return; }
      if (RE_CAB.test(x.trim()) && !/^DISEÑO|^VIDEO/.test(x)) { b = { cab: x.trim().slice(0, -1), lin: [] }; bloques.push(b); return; }
      if (b) b.lin.push(x);
    });
    const m = notas.match(/^Opción elegida: (\d+)/m); if (m) out.elegida = +m[1];
    const limpiar = (lin) => { const t = lin.join('\n').trim(), k = t.lastIndexOf('\n('); return (k > 0 && /\)$/.test(t) ? t.slice(0, k) : t).trim(); };
    const notaDe = (lin) => { const t = lin.join('\n').trim(), k = t.lastIndexOf('\n('); return k > 0 && /\)$/.test(t) ? t.slice(k + 2, -1) : ''; };
    const A = bloques.find((x) => /^VERSIÓN A/.test(x.cab)), B = bloques.find((x) => x.cab === 'VERSIÓN B');
    out.lista.push({ n: 1, nombre: 'Opción 1', texto: A ? limpiar(A.lin) : (out.elegida === 1 ? actual.cuerpo : '') });
    if (B) out.lista.push({ n: 2, nombre: 'Opción 2 · versión B', texto: limpiar(B.lin), nota: notaDe(B.lin) });
    bloques.filter((x) => x !== A && x !== B).forEach((x) => out.lista.push({ n: out.lista.length + 1, nombre: 'Opción ' + (out.lista.length + 1) + ' · ' + x.cab.charAt(0) + x.cab.slice(1).toLowerCase(), texto: limpiar(x.lin) }));
    if (!out.lista[0].texto && out.elegida !== 1) out.lista[0].texto = '(no guardada)';
    return out.lista.length > 1 ? out : { lista: [], elegida: 1, sufijo: actual.sufijo };
  }
  // Pone la opción n como copy final (guarda la opción 1 original en las notas para poder volver)
  async function elegirOpcion(p, n) {
    const o = opcionesCopy(p), op = o.lista.find((x) => x.n === n);
    if (!op || n === o.elegida) return false;
    if (['Aprobada', 'Programada', 'Publicada'].indexOf(p.estado) >= 0) throw new Error(p.Title + ' ya está ' + p.estado + ': no se cambia el copy.');
    let notas = String(p.notas || '').replace(/\r/g, '');
    if (!/^VERSIÓN A:/m.test(notas)) {   // guarda la versión A antes de reemplazarla
      const a1 = o.elegida === 1 ? partirCopy(p.copy).cuerpo : (o.lista[0] || {}).texto || '';
      notas = notas.replace(/^VERSIÓN B:/m, 'VERSIÓN A:\n' + a1 + '\n\nVERSIÓN B:');
    }
    notas = /^Opción elegida: \d+/m.test(notas) ? notas.replace(/^Opción elegida: \d+.*$/m, 'Opción elegida: ' + n) : notas.replace(/(── Generado con Claude ──[^\n]*)/, '$1\nOpción elegida: ' + n);
    const campos = { copy: [op.texto].concat(o.sufijo).join('\n\n'), notas };
    if (p.estado === 'En aprobación') {
      campos.estado = 'En producción';
      campos.aprobaciones = JSON.stringify(eventos(p).concat([{ tipo: 'EDICION', email: App.usuario.email, nombre: App.usuario.nombre, fecha: new Date().toISOString(), comentario: 'Eligió la ' + op.nombre }]));
    }
    await guardarPub(p, campos);
    return true;
  }

  // =====================================================================
  // ARRANQUE
  // =====================================================================
  async function arrancar() {
    const raiz = document.getElementById('contenido');
    U.pantalla(raiz, { logo: CFG.logo, cargando: true, titulo: 'Cargando…', texto: 'Conectando con Microsoft 365' });
    try { sessionStorage.setItem('ic_volver_url', location.href); } catch (e) { /* sin almacenamiento */ }
    try {
      const cuenta = await IC.auth.iniciar(CFG.auth);
      if (!cuenta) { U.pantalla(raiz, { logo: CFG.logo, titulo: CFG.app.nombre, texto: 'Ingrese con su cuenta de Microsoft de Ideas Control.', boton: 'Iniciar sesión', alClic: () => IC.auth.entrar() }); return; }
      try { sessionStorage.removeItem('ic_volver_url'); } catch (e) { /* sin almacenamiento */ }
      const email = String(cuenta.username || '').toLowerCase();
      if (!CFG.usuarios[email]) { U.pantalla(raiz, { logo: CFG.logo, titulo: 'Sin acceso', texto: 'Esta app es solo para Gerencia General, Dirección Comercial y Dirección de Operaciones.', boton: 'Volver al portal', alClic: () => IC.portal.volver() }); return; }
      App.usuario = { nombre: cuenta.name || email, email, iniciales: U.fmt.iniciales(cuenta.name || email) };
      U.pantalla(raiz, { logo: CFG.logo, cargando: true, titulo: 'Cargando el plan…', texto: 'Temas, publicaciones y métricas' });
      await G.sitio(CFG.sitio.host, CFG.sitio.ruta);
      await cargar();
      completarSemanas().catch(() => { /* se reintenta en la próxima carga */ });
      pintarEncabezado();
      U.enrutar({ '': () => vistaCalendario(raiz), lista: () => vistaLista(raiz), pub: () => vistaPub(raiz), temas: () => vistaTemas(raiz), tema: () => vistaTema(raiz),
        aprobar: () => vistaAprobar(raiz), metricas: () => vistaMetricas(raiz), resumen: () => vistaResumen(raiz), generar: () => MKT_GEN.vista(raiz), importar: () => MKT_IMP.vista(raiz), revision: () => MKT_REV.vista(raiz) }, marcarNav);
    } catch (e) {
      console.error(e);
      const falta = /No existe la lista MKT_/.test(e.message);
      U.pantalla(raiz, { logo: CFG.logo, titulo: falta ? 'Falta instalar la app' : 'No se pudo cargar la app',
        texto: falta ? 'Las listas de Marketing aún no existen en IC Apps. Abra el instalador (Programacion/Instalador/) y haga clic en «Crear estructura».' : U.mensajeError(e), boton: 'Reintentar', alClic: () => location.reload() });
    }
  }
  // Funciones que usa el generador (js/generador.js)
  window.MKT = { destinoRed, esVideo, dia, hoyISO, sumarDias, lunesDe, fLarga, fCorta, pad, temaDe, utm, redDeCanal, copiar, rutaUrl, chipCanal, chipEstado, opciones, nombreCorto, parecido, metVacia,
    eventos, ronda, aprobadores, miDecision, guardarPub, soyAprobador, pintarEncabezado, semanaDe, conSemana, opcionesCopy, elegirOpcion, partirCopy, archivosDe, bajarArchivos, ordenRed };
  window.addEventListener('DOMContentLoaded', arrancar);
})();
