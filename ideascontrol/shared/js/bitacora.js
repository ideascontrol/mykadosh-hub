/* =====================================================================
   Bitácora única de la tarea (librería común)
   La tarea es la unidad de seguimiento: todas sus notas quedan en un solo historial, se escriban
   desde Gestión de Clientes (Tareas), desde la actividad en la Programación o desde Proyectos.
   Se guarda en la lista OPE_Seguimiento, un registro por nota (no se editan ni se borran):
     tarea_id     T-0012 (Gestión de Clientes) o PRY-0001#TA-03 (tarea de proyecto)
     proyecto_id  PRY-0001 cuando la tarea es de un proyecto
     origen       Tarea · Visita PRG-… · Proyecto · Acta · Sistema · Correo
     enlace       dirección de referencia (p. ej. el correo en Outlook)
   No se migra ni se borra nada: al leer se juntan con las notas nuevas
     · las líneas del campo de texto «bitacora» de la tarea (TAR_Tareas): notas anteriores y anotaciones
       automáticas (reprogramada, ejecutada, acta firmada…). Ese campo se sigue llenando como resumen
       para el listado, la búsqueda y el Excel; las líneas repetidas de una nota de la lista no se muestran dos veces.
     · las notas del Seguimiento de las actividades de la tarea (OPE_Seguimiento sin tarea_id)
     · los comentarios de la tarea de proyecto en PRY_Bitacora
   Uso: IC.bitacora.leer(clave, { actividades, texto, extra }) · IC.bitacora.agregar({ tarea_id, texto, … })
   ===================================================================== */
window.IC = window.IC || {};
IC.bitacora = (function () {
  const LISTA = 'OPE_Seguimiento';
  const TIPOS = ['Avance', 'Novedad', 'Contacto con el cliente', 'Pendiente', 'Solución', 'Cierre'];
  const COLOR = { 'Avance': 'azul', 'Novedad': 'dorado', 'Contacto con el cliente': 'teal', 'Pendiente': 'rojo', 'Solución': 'verde', 'Cierre': 'gris' };
  const lit = (s) => String(s == null ? '' : s).replace(/'/g, "''");
  const p2 = (n) => String(n).padStart(2, '0');
  const G = () => IC.graph;

  // Columnas nuevas de OPE_Seguimiento: si faltan, el instalador las agrega con «Crear estructura»
  const COLS_NUEVAS = ['tarea_id', 'proyecto_id', 'origen', 'enlace'];
  const MSG_FALTA = 'Falta actualizar la lista OPE_Seguimiento: abra el Instalador (Programacion/Instalador/) y haga clic en «Crear estructura».';
  const faltaLista = (e) => /OPE_Seguimiento|No existe la lista|itemNotFound/i.test(String((e && e.message) || e));
  const faltaColumna = (e) => { const m = String((e && e.message) || e); return COLS_NUEVAS.some((c) => m.indexOf(c) >= 0) || /field.*not.*(recognized|exist)|campo.*no existe/i.test(m); };
  const explicar = (e) => (faltaLista(e) || faltaColumna(e)) ? MSG_FALTA : ((IC.ui && IC.ui.mensajeError) ? IC.ui.mensajeError(e) : String((e && e.message) || e));

  // ---------- Notas anteriores en texto (campo «bitacora» de TAR_Tareas) ----------
  // Formato: «dd/mm/aa hh:mm · Tipo · Autor. texto» (las más antiguas: «dd/mm/aa. texto»); la más reciente arriba.
  // Las líneas sin fecha continúan la anotación de arriba.
  function aIso(f, h) {
    const m = String(f || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); if (!m) return '';
    let y = Number(m[3]); if (y < 100) y += 2000;
    const hm = String(h || '').match(/^(\d{1,2}):(\d{2})$/);
    const d = new Date(y, Number(m[2]) - 1, Number(m[1]), hm ? Number(hm[1]) : 0, hm ? Number(hm[2]) : 0);
    return isNaN(d) ? '' : d.toISOString();
  }
  function deTexto(txt) {
    const L = [];
    String(txt || '').split('\n').forEach((lin) => {
      const m = lin.match(/^\s*(\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s+(\d{1,2}:\d{2}))?((?:\s*·\s*[^·.]+?)*)\.\s*(.*)$/);
      if (m) {
        const partes = m[3].split('·').map((x) => x.trim()).filter(Boolean);
        const tipo = partes.find((x) => TIPOS.indexOf(x) >= 0) || '';
        L.push({ id: 'TXT-' + L.length, fecha_hora: aIso(m[1], m[2]), sinHora: !m[2], autor: partes.filter((x) => x !== tipo).join(' · '), tipo, texto: m[4], origen: '', anterior: true });
      } else if (lin.trim()) {
        if (L.length) L[L.length - 1].texto += '\n' + lin.trim();
        else L.push({ id: 'TXT-0', fecha_hora: '', autor: '', tipo: '', texto: lin.trim(), origen: '', anterior: true });
      }
    });
    return L;
  }

  const normal = (s) => String(s || '').replace(/\s+\/\s+|\n/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const dia = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const llaveDup = (x) => dia(x.fecha_hora) + '|' + normal(x.texto);

  // Línea para el campo de texto «bitacora» de TAR_Tareas (mismo formato de siempre)
  function linea(tipo, texto, autor) {
    const d = new Date(), f = p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
    const a = String(autor || (window.App && App.usuario && App.usuario.nombre) || '').replace(/[.·\n]/g, ' ').trim();
    return f + (tipo ? ' · ' + tipo : '') + (a ? ' · ' + a : '') + '. ' + String(texto || '').trim().replace(/\r?\n/g, ' / ');
  }
  // Agrega la línea arriba del resumen de texto de una tarea de Gestión de Clientes (lee la tarea otra vez para no pisar a nadie)
  async function anotarEnTarea(tareaId, lin) {
    const t = (await G().items('TAR_Tareas', { filtro: "fields/Title eq '" + lit(tareaId) + "'", top: 1 }))[0];
    if (!t) return null;
    const nuevo = lin + (t.bitacora ? '\n' + t.bitacora : '');
    const r = await G().actualizar('TAR_Tareas', t._id, { bitacora: nuevo });
    return { bitacora: nuevo, etag: (r && r['@odata.etag']) || undefined };
  }

  // ---------- Registro de OPE_Seguimiento → nota ----------
  function deSeg(x) {
    return { id: x.Title, fecha_hora: x.fecha_hora || x._creado || '', autor: x.autor || x.autor_email || x._autor || '', tipo: x.tipo_nota || '', texto: x.texto || '',
      origen: x.origen || (x.actividad_id ? 'Visita ' + x.actividad_id : ''), actividad_id: x.actividad_id || '', enlace: x.enlace || '', tarea_id: x.tarea_id || '', anterior: !x.tarea_id };
  }

  /**
   * Lee la bitácora de una tarea.
   * clave: T-0012 o PRY-0001#TA-03
   * op.actividades: códigos PRG de las actividades de la tarea (trae sus notas anteriores a esta versión)
   * op.texto: contenido del campo «bitacora» de TAR_Tareas (notas anteriores en texto)
   * op.extra: notas ya armadas que se suman (p. ej. comentarios anteriores de PRY_Bitacora)
   * Devuelve las notas de la más reciente a la más antigua.
   */
  async function leer(clave, op) {
    op = op || {};
    const acts = Array.from(new Set((op.actividades || []).filter(Boolean)));
    let falla = null;
    const q = (filtro) => G().items(LISTA, { filtro, top: 999 }).catch((e) => { falla = falla || e; return []; });
    const res = await Promise.all([q("fields/tarea_id eq '" + lit(clave) + "'")].concat(acts.map((a) => q("fields/actividad_id eq '" + lit(a) + "'"))));
    // Si falta la lista o la columna tarea_id, se siguen mostrando las notas anteriores y se avisa (L.aviso)
    const falta = falla && (faltaColumna(falla) || faltaLista(falla));
    if (falla && !falta && !res.some((r) => r.length)) throw falla;
    const vistos = new Set(), out = [];
    res.forEach((r) => r.forEach((x) => {
      if (vistos.has(x.Title)) return;
      if (x.tarea_id && x.tarea_id !== clave) return;      // nota de otra tarea que compartía la actividad
      vistos.add(x.Title); out.push(deSeg(x));
    }));
    const L = combinar(out, op.texto, op.extra);
    if (falta) L.aviso = MSG_FALTA;
    return L;
  }
  // Junta las notas de la lista con las líneas del texto de la tarea y otras notas; más reciente arriba.
  // Las líneas del texto que repiten una nota de la lista (mismo día y mismo texto) no se muestran dos veces.
  function combinar(notas, texto, extra) {
    const ya = new Set((notas || []).map(llaveDup));
    const todo = (notas || []).concat(deTexto(texto).filter((x) => !ya.has(llaveDup(x))), extra || []);
    // Las notas sin fecha conservan su orden al final
    return todo.map((x, i) => ({ x, i })).sort((a, b) => {
      const fa = a.x.fecha_hora || '', fb = b.x.fecha_hora || '';
      if (!fa || !fb) return fa ? -1 : fb ? 1 : a.i - b.i;
      return fb.localeCompare(fa) || a.i - b.i;
    }).map((o) => o.x);
  }

  // Comentarios anteriores de una tarea de proyecto (PRY_Bitacora guarda una fila por campo cambiado con el mismo comentario)
  async function notasProyecto(proyectoId, tareaId) {
    const L = await G().items('PRY_Bitacora', { filtro: "fields/proyecto_id eq '" + lit(proyectoId) + "' and fields/tarea_id eq '" + lit(tareaId) + "'", top: 999 });
    const vistos = new Set(), out = [];
    L.filter((x) => String(x.comentario || '').trim()).forEach((x) => {
      const k = x.fecha_hora + '|' + x.comentario; if (vistos.has(k)) return; vistos.add(k);
      out.push({ id: x.Title, fecha_hora: x.fecha_hora || '', autor: x.usuario || '', tipo: '', texto: x.comentario, origen: 'Proyecto', anterior: true });
    });
    return out;
  }

  /**
   * Agrega una nota a la bitácora de la tarea.
   * n: { tarea_id (obligatorio), texto (obligatorio), tipo, origen, actividad_id, proyecto_id, caso, cliente, enlace, autor, autor_email }
   */
  async function agregar(n) {
    if (!n || !n.tarea_id) throw new Error('La nota no tiene tarea.');
    const texto = String(n.texto || '').trim(); if (!texto) throw new Error('Escriba el comentario.');
    const u = (window.App && App.usuario) || {};
    const num = await G().siguiente('SEG', 1);
    const reg = { Title: 'SEG-' + String(num).padStart(6, '0'), tarea_id: n.tarea_id, proyecto_id: n.proyecto_id || (String(n.tarea_id).indexOf('#') > 0 ? String(n.tarea_id).split('#')[0] : ''),
      caso: n.caso || n.tarea_id, actividad_id: n.actividad_id || '', fecha_hora: new Date().toISOString(), autor: n.autor || u.nombre || '', autor_email: n.autor_email || u.email || '',
      tipo_nota: n.tipo || '', texto, cliente: n.cliente || '', origen: n.origen || 'Tarea', enlace: n.enlace || '' };
    try { await G().crear(LISTA, reg); }
    catch (e) { const er = new Error(explicar(e)); er.original = e; throw er; }
    return deSeg(reg);
  }

  // ---------- Presentación común (cada app aporta su prefijo de clases: «tb» en Tareas, «seg» en Programación) ----------
  function fechaTexto(x) {
    if (!x.fecha_hora) return 'Sin fecha';
    const d = new Date(x.fecha_hora); if (isNaN(d)) return x.fecha_hora;
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + (x.sinHora ? '' : ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()));
  }
  function itemHtml(x, pre, opciones) {
    const esc = IC.ui.esc, o = opciones || {};
    const origen = x.origen && !(o.ocultarOrigen && o.ocultarOrigen(x)) ? '<span class="' + pre + '-ref" title="Dónde se escribió">' + esc(x.origen) + '</span>' : '';
    return '<li class="' + pre + '-item"><span class="' + pre + '-punto ' + (COLOR[x.tipo] || 'gris') + '"></span><div class="' + pre + '-cab">' +
      (x.autor ? '<b>' + esc(x.autor) + '</b>' : '') + '<span>' + esc(fechaTexto(x)) + '</span>' +
      (x.tipo ? '<span class="' + pre + '-tag ' + (COLOR[x.tipo] || 'azul') + '">' + esc(x.tipo) + '</span>' : '') + origen +
      '</div>' +
      '<div class="' + pre + '-texto">' + esc(x.texto || '').replace(/\n/g, '<br>') +
      (x.enlace && /^https:\/\//i.test(x.enlace) ? ' <a href="' + esc(x.enlace) + '" target="_blank" rel="noopener">Abrir</a>' : '') + '</div></li>';
  }

  return { LISTA, TIPOS, COLOR, leer, combinar, notasProyecto, agregar, linea, anotarEnTarea, deTexto, itemHtml, fechaTexto, explicar, faltaColumna, MSG_FALTA };
})();
