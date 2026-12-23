/* =====================================================================
   APP-114 · Proyectos — ficha del proyecto (#p/PRY-0001[/pestaña])
   Pestañas: Resumen · Cronograma (fases plegables, filtros, Gantt, edición con bitácora) · Línea base y versiones · Bitácora
   · Reuniones y compromisos · Riesgos y problemas · Documentos y actas · Cierre (estas cuatro en seguimiento.js / actas.js).
   El control de cambios llega en la etapa siguiente.
   ===================================================================== */
(function () {
  const U = IC.ui, G = IC.graph, esc = U.esc;
  const PESTANAS = [['resumen', 'Resumen'], ['cronograma', 'Cronograma'], ['linea', 'Línea base y versiones'], ['participantes', 'Participantes'], ['bitacora', 'Bitácora'],
    ['reuniones', 'Reuniones y compromisos'], ['riesgos', 'Riesgos y problemas'], ['documentos', 'Documentos y actas'], ['cierre', 'Cierre']];
  const PROXIMAS = ['Control de cambios'];
  const S = { id: '', p: null, tareas: [], planes: [], base: null, plegadas: {}, f: { q: '', ventana: '', resp: '', org: '', fase: '', estado: '', salud: '', ocultarNA: true } };

  // ---------- Carga ----------
  async function cargar(id) {
    if (!App.proyectos.length || !App.proyecto(id)) await App.cargarProyectos();
    S.p = App.proyecto(id);
    if (!S.p) return false;
    const [t, pl] = await Promise.all([
      G.items('PRY_Tareas', { filtro: "fields/proyecto_id eq '" + id + "'", top: 2000 }),
      G.items('PRY_Planes', { filtro: "fields/proyecto_id eq '" + id + "'", top: 200 }),
      App.par.cargar(id)   // participantes externos del proyecto (responsables posibles)
    ]);
    S.tareas = t.map(PRY.normal).sort((a, b) => a.orden - b.orden);
    S.p = App.proyecto(id);
    // Enlace con la Programación: actividades de cada tarea y tareas ya ejecutadas en Operaciones
    await App.prog.cargar(id);
    const nSinc = await App.prog.reconciliar(S.tareas.filter((x) => !PRY.esFase(x)), id, puedeTarea);
    if (nSinc && editable()) { try { await sincronizarProyecto(); } catch (e) { /* se actualiza en el próximo cambio */ } }
    if (nSinc) U.aviso(nSinc + ' tarea(s) completada(s) desde la Programación de Operaciones', 'ok', 6000);
    S.planes = pl.map((x) => Object.assign(x, { version: Number(x.version) || 0 })).sort((a, b) => a.version - b.version);
    const v0 = S.planes.find((x) => x.version === 0);
    S.base = null; if (v0) { try { S.base = JSON.parse(v0.datos || '{}'); } catch (e) { S.base = {}; } }
    if (S.id !== id) { S.id = id; S.plegadas = {}; }
    return true;
  }
  const editable = () => App.puedeEditar(S.p) && ['Cerrado', 'Cancelado'].indexOf(S.p.estado) < 0;
  // El responsable de una tarea puede actualizar su avance aunque no sea líder del proyecto
  const puedeTarea = (t) => editable() || (['Cerrado', 'Cancelado'].indexOf(S.p.estado) < 0 && String(t.responsable_email || '').toLowerCase() === App.usuario.email);
  const hijos = (f) => S.tareas.filter((t) => t.id_padre === f.tarea_id);
  const porId = (id) => S.tareas.find((t) => t.tarea_id === id);

  // Guarda avance y cierre estimado del proyecto cuando cambian
  async function sincronizarProyecto() {
    const av = PRY.avance(S.tareas), fin = S.tareas.filter((t) => !PRY.esNA(t) && !PRY.esFase(t) && t.fin_plan).map((t) => t.fin_plan).sort().pop() || '';
    if (av !== S.p.avance || fin !== S.p.cierre_estimado) {
      await G.actualizar('PRY_Proyectos', S.p._id, { avance: av, cierre_estimado: fin });
      S.p.avance = av; S.p.cierre_estimado = fin;
    }
  }

  // =====================================================================
  App.vistas.proyecto = async function (c) {
    const partes = (location.hash || '').slice(1).split('/'), id = decodeURIComponent(partes[1] || ''), tab = PESTANAS.some((x) => x[0] === partes[2]) ? partes[2] : 'resumen';
    if (S.id !== id || !S.p) c.innerHTML = '<a class="ic-volver" href="#">← Portafolio</a><div class="ic-vacio">Cargando proyecto…</div>';
    try { if (!(await cargar(id))) { c.innerHTML = '<a class="ic-volver" href="#">← Portafolio</a><div class="ic-alerta">No se encontró el proyecto ' + esc(id) + ' o no tiene acceso a él.</div>'; return; } }
    catch (e) { c.innerHTML = '<a class="ic-volver" href="#">← Portafolio</a><div class="ic-alerta">' + esc(U.mensajeError(e)) + '</div>'; return; }
    pintar(c, tab);
  };

  function pintar(c, tab) {
    const p = S.p, real = PRY.avance(S.tareas), plan = PRY.avancePlaneado(S.tareas, S.base);
    c.innerHTML = '<a class="ic-volver" href="#">← Portafolio</a>' +
      '<div class="pry-cab"><div><h1 class="ic-titulo">' + esc(p.nombre) + '</h1><p class="ic-subtitulo">' + esc(p.Title + ' · ' + p.cliente + (p.os_numero ? ' · OS ' + p.os_numero : '') + ' · ' + (p.escenario || '')) + '</p></div>' +
      '<div class="pry-cab-der">' + App.tagEstado(p.estado) + ' ' + App.tagSalud(p.salud) + '<div class="pry-av-cab"><span>Real</span>' + App.barra(real) + '</div><div class="pry-av-cab plan"><span>Planeado</span>' + App.barra(plan) + '</div></div></div>' +
      (!S.base && p.estado !== 'Cancelado' ? '<div class="ic-alerta chica">Sin línea base aprobada: el atraso se mide contra el plan vigente. ' + (editable() ? 'Revise duraciones, responsables y dependencias y <a href="#p/' + esc(p.Title) + '/linea">apruebe la línea base</a>.' : '') + '</div>' : '') +
      '<div class="pry-tabs">' + PESTANAS.map((x) => '<a href="#p/' + esc(p.Title) + '/' + x[0] + '" class="' + (x[0] === tab ? 'on' : '') + '">' + x[1] + '</a>').join('') +
      PROXIMAS.map((x) => '<span class="pry-tab-off" title="Etapa siguiente">' + x + '</span>').join('') + '</div><div id="pTab"></div>';
    const d = c.querySelector('#pTab');
    const seg = App.seg || {};
    ({ resumen, cronograma, linea, participantes: App.par.vista, bitacora, reuniones: seg.reuniones, riesgos: seg.riesgos, documentos: seg.documentos, cierre: seg.cierre })[tab](d, c);
  }
  const recargar = async (c) => { await cargar(S.id); App.vistas.proyecto(c); };
  // Lo que usan las pestañas de seguimiento (seguimiento.js) y las actas (actas.js)
  App.pry = { S, editable, puedeTarea, porId, recargar, cargar: () => cargar(S.id), editarTarea: (t, c) => editarTarea(t, c), tareaPropia: (c, pre) => tareaPropia(c, pre),
    reprogramar: (m) => reprogramar(m), sincronizar: () => sincronizarProyecto(), guardar: (l, com, ev) => guardarTareas(l, com, ev) };

  // =====================================================================
  // RESUMEN
  // =====================================================================
  function resumen(d, c) {
    const p = S.p, L = S.tareas.filter((t) => !PRY.esFase(t)), act = L.filter((t) => !PRY.esNA(t));
    const h = PRY.hoy(), en7 = PRY.sumar(h, 7);
    const venc = act.filter((t) => PRY.vencida(t, S.base)), prox = act.filter((t) => !PRY.cerrada(t) && t.fin_plan >= h && t.fin_plan <= en7);
    const finBase = S.base ? Object.values(S.base).map((x) => x.f).filter(Boolean).sort().pop() : '';
    const k = (v, e, cls, sub) => '<div class="ic-kpi pry-kpi ' + (cls || '') + '"><div class="valor">' + v + '</div><div class="etiqueta">' + e + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>';
    const dato = (e, v) => v ? '<div><dt>' + e + '</dt><dd>' + v + '</dd></div>' : '';
    const lista = (L2, vacio) => L2.length ? '<table class="ic-tabla pry-mini"><tbody>' + L2.slice(0, 12).map((t) => '<tr data-t="' + esc(t.tarea_id) + '"><td>' + esc(t.tarea_id) + '</td><td>' + esc(t.actividad) + '<span class="sec">' + esc(t.responsable || t.organizacion || 'Sin responsable') + '</span></td><td>' + esc(PRY.textoFecha(t.fin_plan)) + '</td><td>' + App.tagSalud(t.salud) + '</td></tr>').join('') + '</tbody></table>' : '<p class="pry-nota">' + vacio + '</p>';
    d.innerHTML = '<div class="ic-kpis pry-kpis6">' + k(act.filter((t) => t.estado === 'Completada').length + ' / ' + act.length, 'Tareas completadas') + k(venc.length, 'Vencidas', venc.length ? 'err' : '') +
      k(prox.length, 'Vencen en 7 días', prox.length ? 'warn' : '') + k(act.filter((t) => t.salud === 'Bloqueada').length, 'Bloqueadas', 'err') + k(act.filter((t) => t.salud === 'En riesgo').length, 'En riesgo', 'warn') +
      k(esc(PRY.textoFecha(p.cierre_estimado, true) || '—'), 'Cierre estimado', '', finBase ? 'Línea base: ' + esc(PRY.textoFecha(finBase, true)) : '') + '</div>' +
      '<div class="pry-2col"><div class="ic-tabla-caja pry-caja"><div class="pry-caja-cab"><h3>Datos del proyecto</h3>' + (editable() ? '<button class="ic-btn sec chico" id="bEd">Editar</button>' : '') + '</div><dl class="pry-dl">' +
        dato('Cliente', esc(p.cliente)) + dato('Contacto', esc(p.contacto)) + dato('Líder IC', esc(p.lider)) + dato('Orden de Servicio', esc([p.os_numero, PRY.textoFecha(PRY.dia(p.os_fecha), true)].filter(Boolean).join(' · '))) +
        dato('Escenario', esc(p.escenario)) + dato('Plantillas', esc(p.plantillas)) + dato('Inicio', esc(PRY.textoFecha(p.inicio, true))) + dato('Línea base', p.linea_base_fecha ? esc(PRY.textoFecha(PRY.dia(p.linea_base_fecha), true)) + (p.version_plan ? ' · plan v' + esc(p.version_plan) : '') : 'Sin aprobar') +
        dato('Salud', App.tagSalud(p.salud) + (p.explicacion_salud ? ' ' + esc(p.explicacion_salud) : '')) + dato('Carpeta', p.carpeta ? (/^https?:/.test(p.carpeta) ? '<a href="' + esc(p.carpeta) + '" target="_blank" rel="noopener">Abrir carpeta ↗</a>' : esc(p.carpeta)) : editable() ? '<button class="ic-btn sec chico" id="bCarpeta">Crear carpeta en SharePoint</button>' : '') +
        dato('Alcance', esc(p.alcance || p.descripcion)) + dato('Exclusiones', esc(p.exclusiones)) + dato('Supuestos', esc(p.supuestos)) + dato('Entregables', esc(p.entregables)) + dato('Participantes', esc(p.participantes)) + '</dl></div>' +
      '<div><div class="ic-tabla-caja pry-caja"><h3>Vencidas</h3>' + lista(venc, 'No hay tareas vencidas.') + '</div><div class="ic-tabla-caja pry-caja"><h3>Vencen en los próximos 7 días</h3>' + lista(prox, 'Nada vence en los próximos 7 días.') + '</div></div></div>';
    d.querySelectorAll('tr[data-t]').forEach((tr) => { tr.onclick = () => editarTarea(porId(tr.dataset.t), c); });
    const b = d.querySelector('#bEd'); if (b) b.onclick = () => editarProyecto(c);
    const bc = d.querySelector('#bCarpeta');
    if (bc) bc.onclick = () => U.conCarga(bc, async () => {
      try {
        const emp = (await PRY.empresas()).find((e) => e.Title === p.empresa_id);
        const cp = await PRY_CARPETA.crear(p, emp);
        await G.actualizar('PRY_Proyectos', p._id, { carpeta: cp.webUrl });
        U.aviso('Carpeta creada: ' + cp.ruta, 'ok', 8000); recargar(c);
      } catch (e) { U.aviso('No se pudo crear la carpeta: ' + PRY_CARPETA.explicar(e), 'err', 10000); }
    });
  }

  function editarProyecto(c) {
    const p = S.p;
    U.modal('Editar ' + p.Title, '<form class="ic-form" id="fE"><div class="ic-campos">' +
      U.campo({ name: 'nombre', label: 'Nombre', valor: p.nombre, req: true, c: 'c12' }) +
      U.campo({ name: 'estado', label: 'Estado', t: 'select', op: CFG.estadosProyecto.map((x) => [x, x]), valor: p.estado, vacio: false, c: 'c4' }) +
      U.campo({ name: 'salud', label: 'Salud', t: 'select', op: CFG.salud.map((x) => [x, x]), valor: p.salud || 'Normal', vacio: false, c: 'c4' }) +
      U.campo({ name: 'lider_email', label: 'Líder IC', t: 'select', op: PRY.D.personas.map((x) => [x.email, x.nombre]), valor: p.lider_email, vacio: false, c: 'c4' }) +
      U.campo({ name: 'explicacion_salud', label: 'Explicación de la salud', valor: p.explicacion_salud, c: 'c12' }) +
      U.campo({ name: 'os_numero', label: 'N° Orden de Servicio', valor: p.os_numero, c: 'c4' }) + U.campo({ name: 'os_fecha', label: 'Fecha OS', t: 'date', valor: PRY.dia(p.os_fecha), c: 'c4' }) +
      U.campo({ name: 'carpeta', label: 'Carpeta (enlace)', valor: p.carpeta, c: 'c4' }) +
      ['alcance', 'exclusiones', 'supuestos', 'entregables', 'participantes'].map((k) => U.campo({ name: k, label: k[0].toUpperCase() + k.slice(1), t: 'textarea', filas: 2, valor: p[k] || (k === 'alcance' ? p.descripcion : ''), c: 'c6' })).join('') +
      U.campo({ name: 'comentario', label: 'Comentario para la bitácora', c: 'c12' }) + '</div>' +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="eNo">Cancelar</button><button class="ic-btn" id="eOk">Guardar</button></div></form>', (cu) => {
      const f = cu.querySelector('#fE'); cu.querySelector('#eNo').onclick = U.cerrarModal;
      f.onsubmit = async (e) => {
        e.preventDefault(); const v = U.leerForm(f);
        if (!U.marcarErrores(f, v.nombre ? {} : { nombre: 'Obligatorio' })) return;
        const campos = {}, cambios = [];
        ['nombre', 'estado', 'salud', 'lider_email', 'explicacion_salud', 'os_numero', 'os_fecha', 'carpeta', 'alcance', 'exclusiones', 'supuestos', 'entregables', 'participantes'].forEach((k) => {
          const antes = k === 'os_fecha' ? PRY.dia(p[k]) : String(p[k] == null ? '' : p[k]);
          if (v[k] !== antes) { campos[k] = v[k]; cambios.push({ campo: k, antes, despues: v[k] }); }
        });
        if (campos.lider_email) { const l = PRY.persona(campos.lider_email); campos.lider = l ? l.nombre : campos.lider_email; }
        if (!cambios.length) { U.cerrarModal(); return; }
        try {
          await U.conCarga(cu.querySelector('#eOk'), async () => {
            await G.actualizar('PRY_Proyectos', p._id, campos);
            await PRY.bitacora(p.Title, '', cambios, v.comentario, '', App.usuario.nombre);
          });
          Object.assign(p, campos); U.cerrarModal(); U.aviso('Proyecto actualizado', 'ok'); recargar(c);
        } catch (e2) { U.aviso(U.mensajeError(e2), 'err', 8000); }
      };
    });
  }

  // =====================================================================
  // CRONOGRAMA
  // =====================================================================
  function enVentana(t, w) {
    if (!w) return true;
    if (PRY.esFase(t)) return false;
    if (w === 'vencidas') return PRY.vencida(t, S.base);
    if (PRY.cerrada(t)) return false;
    const h = PRY.hoy();
    if (w === 'hoy') return t.inicio_plan <= h && t.fin_plan >= h;
    const lim = PRY.sumar(h, Number(w));
    return t.fin_plan >= h && t.fin_plan <= lim || t.inicio_plan >= h && t.inicio_plan <= lim;
  }
  function cronograma(d, c) {
    const F = S.f, fases = S.tareas.filter(PRY.esFase);
    const resp = Array.from(new Set(S.tareas.map((t) => t.responsable).filter(Boolean))).sort();
    const sel = (id, todos, op, v) => '<select id="' + id + '"><option value="">' + todos + '</option>' + op.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
    d.innerHTML = '<div class="pry-ventanas">' + [['', 'Todas']].concat(CFG.ventanas).map((w) => '<button class="pry-chip' + (F.ventana === w[0] ? ' on' : '') + '" data-w="' + w[0] + '">' + w[1] + '</button>').join('') + '</div>' +
      '<div class="ic-filtros"><div class="ic-buscar"><input type="search" id="cq" placeholder="Buscar tarea…" value="' + esc(F.q) + '"></div>' +
      sel('cR', 'Todo responsable', [['-', 'Sin responsable']].concat(resp.map((r) => [r, r])), F.resp) + sel('cO', 'Toda organización', CFG.organizaciones.map((x) => [x, x]), F.org) +
      sel('cF', 'Todas las fases', fases.map((x) => [x.tarea_id, x.actividad]), F.fase) + sel('cE', 'Todo estado', CFG.estadosTarea.map((x) => [x, x]), F.estado) + sel('cS', 'Toda salud', CFG.salud.map((x) => [x, x]), F.salud) +
      '<label class="ic-check"><input type="checkbox" id="cNA"' + (F.ocultarNA ? ' checked' : '') + '> <span>Ocultar «No aplica»</span></label>' +
      '<span class="espacio" style="flex:1"></span><button class="ic-btn sec chico" id="cPl">Plegar / desplegar fases</button><button class="ic-btn sec chico" id="cXls" title="Cronograma con fechas amarradas a las predecesoras">⬇ Excel</button>' +
      (editable() ? '<button class="ic-btn sec chico" id="cXlsUp" title="Subir el Excel descargado con cambios de duración, predecesoras, inicio o responsable">Actualizar desde Excel</button>' : '') +
      (editable() ? '<button class="ic-btn sec chico" id="cRec">Recalcular fechas</button><button class="ic-btn sec chico" id="cFa">+ Fase</button><button class="ic-btn chico" id="cNu">+ Tarea propia</button>' : '') + '</div><div id="cT"></div>';
    const pintarT = () => { d.querySelector('#cT').innerHTML = tablaGantt(); enlazar(); };
    function enlazar() {
      d.querySelectorAll('tr[data-fase]').forEach((tr) => { tr.onclick = (ev) => { if (ev.target.closest('[data-fe]')) return; S.plegadas[tr.dataset.fase] = !S.plegadas[tr.dataset.fase]; pintarT(); }; });
      d.querySelectorAll('[data-fe]').forEach((b) => { b.onclick = (ev) => { ev.stopPropagation(); editarFase(porId(b.dataset.fe), c); }; });
      d.querySelectorAll('tr[data-t]').forEach((tr) => { tr.onclick = () => editarTarea(porId(tr.dataset.t), c); });
    }
    d.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { F.ventana = b.dataset.w; d.querySelectorAll('[data-w]').forEach((x) => x.classList.toggle('on', x === b)); pintarT(); }; });
    d.querySelector('#cq').oninput = (e) => { F.q = e.target.value; pintarT(); };
    [['cR', 'resp'], ['cO', 'org'], ['cF', 'fase'], ['cE', 'estado'], ['cS', 'salud']].forEach((x) => { d.querySelector('#' + x[0]).onchange = (e) => { F[x[1]] = e.target.value; pintarT(); }; });
    d.querySelector('#cNA').onchange = (e) => { F.ocultarNA = e.target.checked; pintarT(); };
    d.querySelector('#cPl').onclick = () => { const todas = fases.every((f) => S.plegadas[f.tarea_id]); fases.forEach((f) => { S.plegadas[f.tarea_id] = !todas; }); pintarT(); };
    d.querySelector('#cXls').onclick = (e) => U.conCarga(e.currentTarget, () => App.cronoXls.descargar()).catch((er) => U.aviso(U.mensajeError(er), 'err', 8000));
    if (editable()) d.querySelector('#cXlsUp').onclick = () => App.cronoXls.actualizar(c);
    if (editable()) { d.querySelector('#cRec').onclick = () => recalcular(c); d.querySelector('#cNu').onclick = () => tareaPropia(c); d.querySelector('#cFa').onclick = () => nuevaFase(c); }
    pintarT();
  }

  function tablaGantt() {
    const F = S.f, q = U.norm(F.q);
    const filtra = F.q || F.ventana || F.resp || F.org || F.estado || F.salud;
    const pasa = (t) => (!F.ocultarNA || t.estado !== 'No aplica') && enVentana(t, F.ventana) &&
      (!F.resp || (F.resp === '-' ? !t.responsable : t.responsable === F.resp)) && (!F.org || t.organizacion === F.org) && (!F.estado || t.estado === F.estado) && (!F.salud || t.salud === F.salud) &&
      (!q || U.norm([t.tarea_id, t.actividad, t.responsable, t.descripcion].join(' ')).indexOf(q) >= 0);
    // Rango del Gantt
    const fechas = []; S.tareas.forEach((t) => { if (t.inicio_plan) fechas.push(t.inicio_plan, t.fin_plan); if (t.fin_real) fechas.push(t.fin_real); });
    if (S.base) Object.values(S.base).forEach((b) => { if (b.i) fechas.push(b.i, b.f); });
    fechas.sort(); const g0 = fechas[0], g1 = fechas[fechas.length - 1];
    const totalDias = g0 ? Math.max(1, (new Date(g1) - new Date(g0)) / 864e5 + 1) : 1;
    const pos = (s) => ((new Date(s) - new Date(g0)) / 864e5) / totalDias * 100;
    const barra = (t) => {
      if (!g0 || !t.inicio_plan) return '';
      const b = S.base && S.base[t.tarea_id], cls = PRY.esFase(t) ? 'fase' : t.estado === 'Completada' ? 'ok' : PRY.esNA(t) ? 'na' : PRY.vencida(t, S.base) ? 'err' : t.salud === 'Bloqueada' ? 'err' : t.salud === 'En riesgo' ? 'warn' : '';
      const ancho = (a, z) => Math.max(0.6, pos(z) - pos(a) + 100 / totalDias);
      return '<div class="pry-g">' + (b && b.i ? '<i class="base" style="left:' + pos(b.i) + '%;width:' + ancho(b.i, b.f) + '%"></i>' : '') +
        '<i class="plan ' + cls + '" style="left:' + pos(t.inicio_plan) + '%;width:' + ancho(t.inicio_plan, t.fin_plan) + '%">' + (!PRY.esFase(t) && t.porcentaje && t.estado !== 'Completada' ? '<b style="width:' + Math.min(100, t.porcentaje) + '%"></b>' : '') + '</i>' +
        (t.tipo === 'Hito' ? '<i class="hito" style="left:' + pos(t.fin_plan) + '%"></i>' : '') + '</div>';
    };
    const h = PRY.hoy(), lineaHoy = g0 && h >= g0 && h <= g1 ? '<i class="hoy" style="left:' + pos(h) + '%"></i>' : '';
    const fila = (t) => {
      const at = PRY.atraso(t, S.base);
      return '<tr data-t="' + esc(t.tarea_id) + '" class="' + (PRY.esNA(t) ? 'pry-na' : '') + '"><td class="id">' + esc(t.tarea_id) + '</td><td class="act">' + esc(t.actividad) + (t.tipo !== 'Tarea' ? ' <span class="pry-tag gris">' + esc(t.tipo) + '</span>' : '') + (t.propia === 'Sí' ? ' <span class="pry-tag azul">propia</span>' : '') + App.prog.etiqueta(t.tarea_id) +
        (t.estado === 'No aplica' ? '<span class="sec">No aplica: ' + esc(t.motivo_no_aplica || '') + '</span>' : '') + '</td><td>' + esc(t.responsable || '') + '<span class="sec">' + esc(t.organizacion || '') + '</span></td>' +
        '<td class="num">' + esc(t.duracion == null ? '—' : t.duracion) + (t.estimada === 'Sí' ? '<span class="sec">estimada</span>' : '') + '</td><td>' + esc(PRY.textoFecha(t.inicio_plan)) + (t.inicio_fijo ? ' <span title="Inicio fijado: no antes del ' + esc(PRY.textoFecha(t.inicio_fijo, true)) + '">📌</span>' : '') + '</td><td>' + esc(PRY.textoFecha(t.fin_plan)) + '</td>' +
        '<td class="num">' + (PRY.esNA(t) ? '' : t.estado === 'Completada' ? 100 : t.porcentaje) + '</td><td><span class="pry-est ' + U.norm(t.estado).replace(/\s+/g, '-') + '">' + esc(t.estado) + '</span>' + (t.salud !== 'Normal' ? ' ' + App.tagSalud(t.salud) : '') + '</td>' +
        '<td class="num">' + (at ? '<b class="err">' + at + '</b>' : '') + '</td><td class="gantt">' + lineaHoy + barra(t) + '</td></tr>';
    };
    let html = '', n = 0;
    const fases = S.tareas.filter(PRY.esFase), sueltas = S.tareas.filter((t) => !PRY.esFase(t) && !porId(t.id_padre));
    fases.forEach((f) => {
      if (F.fase && F.fase !== f.tarea_id) return;
      const hs = hijos(f).filter((t) => !PRY.esFase(t)), vis = hs.filter(pasa);
      if (filtra && !vis.length) return;
      const av = PRY.avance(hs), pleg = S.plegadas[f.tarea_id] && !filtra;
      html += '<tr class="pry-fase" data-fase="' + esc(f.tarea_id) + '"><td class="id">' + (pleg ? '▸' : '▾') + ' ' + esc(f.tarea_id) + '</td><td class="act" colspan="5"><b>' + esc(f.actividad) + '</b> <span class="sec-in">' + vis.length + ' tarea(s) · ' + esc(f.plantilla || 'fase propia') + '</span>' + (editable() ? ' <button type="button" class="pry-lnk" data-fe="' + esc(f.tarea_id) + '">Editar fase</button>' : '') + '</td>' +
        '<td class="num">' + av + '</td><td colspan="2"></td><td class="gantt">' + lineaHoy + barra(f) + '</td></tr>';
      if (!pleg) vis.forEach((t) => { html += fila(t); n++; });
    });
    if (!F.fase) sueltas.filter(pasa).forEach((t) => { html += fila(t); n++; });
    const esc0 = g0 ? '<div class="pry-escala"><span>' + esc(PRY.textoFecha(g0, true)) + '</span><span>Hoy ' + esc(PRY.textoFecha(h)) + '</span><span>' + esc(PRY.textoFecha(g1, true)) + '</span></div>' : '';
    return '<div class="ic-tabla-caja pry-scroll"><table class="ic-tabla pry-crono"><thead><tr><th>ID</th><th>Actividad</th><th>Responsable</th><th class="num">Días</th><th>Inicio</th><th>Fin</th><th class="num">%</th><th>Estado</th><th class="num" title="Días hábiles de atraso contra la línea base">Atraso</th><th class="gantt">' + esc0 + '</th></tr></thead><tbody>' +
      (html || '<tr><td colspan="10"><div class="ic-vacio">No hay tareas con estos filtros.</div></td></tr>') + '</tbody></table></div>' +
      '<p class="pry-nota">' + n + ' tarea(s) visibles. Barra gris claro = línea base · barra de color = plan vigente (rojo vencida o bloqueada, dorado en riesgo, verde completada) · línea azul = hoy. Clic en una fase para plegarla; clic en una tarea para actualizarla.</p>';
  }

  // ---------- Guardado de una tarea con bitácora ----------
  const ETIQ = { inicio_fijo: 'Inicio fijado', descripcion: 'Descripción', tipo: 'Tipo', responsable: 'Responsable', organizacion: 'Organización', duracion: 'Duración', predecesoras: 'Predecesoras', inicio_plan: 'Inicio plan', fin_plan: 'Fin plan', inicio_real: 'Inicio real', fin_real: 'Fin real',
    porcentaje: '% avance', estado: 'Estado', salud: 'Salud', explicacion_salud: 'Explicación de salud', evidencia: 'Evidencia', observaciones: 'Observaciones', motivo_no_aplica: 'Motivo No aplica', actividad: 'Actividad', criterio: 'Criterio de cumplimiento' };
  async function guardarTareas(cambiosPorTarea, comentario, evidencia) {
    // cambiosPorTarea: [{ t, campos:{...} }]
    await PRY.enParalelo(cambiosPorTarea, 4, async (x) => {
      if (!Object.keys(x.campos).length) return;
      const f = {}; Object.keys(x.campos).forEach((k) => { const v = x.campos[k]; f[k] = v === '' || v == null ? null : v; });
      await G.actualizar('PRY_Tareas', x.t._id, f);
      if (x.registrar !== false) await PRY.bitacora(S.p.Title, x.t.tarea_id, Object.keys(x.campos).filter((k) => k !== 'responsable_email').map((k) => ({ campo: ETIQ[k] || k, antes: x.antes[k], despues: x.campos[k] })), comentario, evidencia, App.usuario.nombre);
      Object.assign(x.t, x.campos);
    });
  }

  function editarTarea(t, c) {
    if (!t || PRY.esFase(t)) return;
    const puede = puedeTarea(t), lider = editable(), opResp = App.par.opciones(t.responsable_email);
    const preds = PRY.listaPred(t).map((id) => { const p = porId(id); return esc(id) + (p ? ' · ' + esc(p.actividad) : ' · <b class="err">no existe</b>'); }).join('<br>');
    const b = S.base && S.base[t.tarea_id];
    U.modal(t.tarea_id + ' · ' + t.actividad, '<form class="ic-form" id="fT">' +
      '<div class="pry-ficha"><span>' + esc(t.plantilla ? t.plantilla + ' v' + t.plantilla_version : 'Tarea propia') + ' · ' + esc(t.tipo) + (t.obligatoria === 'Sí' ? ' · obligatoria' : '') + '</span>' +
        (t.descripcion ? '<p>' + esc(t.descripcion) + '</p>' : '') + (t.criterio ? '<p><b>Criterio de cumplimiento:</b> ' + esc(t.criterio) + '</p>' : '') +
        (preds ? '<p><b>Predecesoras:</b><br>' + preds + '</p>' : '') + (b ? '<p><b>Línea base:</b> ' + esc(PRY.textoFecha(b.i, true) + ' → ' + PRY.textoFecha(b.f, true) + ' · ' + (b.d == null ? '—' : b.d) + ' días') + '</p>' : '') + '</div>' +
      (!puede ? '<p class="pry-nota">Solo lectura: actualizan esta tarea el líder del proyecto, los administradores y su responsable.</p>' : '') +
      '<fieldset' + (puede ? '' : ' disabled') + '><div class="ic-campos">' +
      U.campo({ name: 'estado', label: 'Estado', t: 'select', op: CFG.estadosTarea.map((x) => [x, x]), valor: t.estado, vacio: false, c: 'c4' }) +
      U.campo({ name: 'porcentaje', label: '% avance', t: 'number', valor: t.porcentaje, c: 'c4' }) +
      U.campo({ name: 'salud', label: 'Salud', t: 'select', op: CFG.salud.map((x) => [x, x]), valor: t.salud, vacio: false, c: 'c4' }) +
      U.campo({ name: 'motivo_no_aplica', label: 'Motivo de «No aplica» o «Cancelada»', valor: t.motivo_no_aplica, c: 'c12' }) +
      U.campo({ name: 'explicacion_salud', label: 'Explicación (riesgo o bloqueo)', valor: t.explicacion_salud, c: 'c12' }) +
      U.campo({ name: 'inicio_real', label: 'Inicio real', t: 'date', valor: t.inicio_real, c: 'c3' }) + U.campo({ name: 'fin_real', label: 'Fin real', t: 'date', valor: t.fin_real, c: 'c3' }) +
      U.campo({ name: 'evidencia', label: 'Evidencia (enlace o referencia)', valor: t.evidencia, c: 'c6' }) +
      U.campo({ name: 'observaciones', label: 'Observaciones', t: 'textarea', filas: 2, valor: t.observaciones, c: 'c12' }) + '</div></fieldset>' +
      App.prog.seccion(t, editable()) +
      (lider ? '<fieldset><legend>Planeación (líder del proyecto)</legend><div class="ic-campos">' +
        U.campo({ name: 'actividad', label: 'Actividad', valor: t.actividad, req: true, c: 'c8' }) +
        U.campo({ name: 'tipo', label: 'Tipo', t: 'select', op: CFG.tipos.filter((x) => x !== 'Fase').map((x) => [x, x]), valor: t.tipo, vacio: false, c: 'c4' }) +
        U.campo({ name: 'descripcion', label: 'Descripción', t: 'textarea', filas: 2, valor: t.descripcion, c: 'c12' }) +
        U.campo({ name: 'criterio', label: 'Criterio de cumplimiento', valor: t.criterio, c: 'c12' }) +
        U.campo({ name: 'mover_fase', label: 'Fase', t: 'select', op: S.tareas.filter(PRY.esFase).map((x) => [x.tarea_id, x.tarea_id + ' · ' + x.actividad]), valor: t.id_padre, vacio: false, c: 'c6' }) +
        '<div class="ic-campo c6"><label for="f_mover_pos">Ubicación en la fase</label><select id="f_mover_pos" name="mover_pos"></select></div>' +
        U.campo({ name: 'responsable_email', label: 'Responsable', t: 'select', op: opResp, valor: t.responsable_email, vacio: '— sin asignar —', c: 'c6', ayuda: 'Personal de IC o participantes del proyecto (pestaña Participantes)' }) +
        U.campo({ name: 'organizacion', label: 'Organización', t: 'select', op: CFG.organizaciones.map((x) => [x, x]), valor: t.organizacion, c: 'c6' }) +
        U.campo({ name: 'duracion', label: 'Duración (días hábiles)', t: 'number', valor: t.duracion == null ? '' : t.duracion, c: 'c3', ayuda: t.estimada === 'Sí' ? 'Duración estimada en la plantilla' : 'Referencia de la plantilla' }) +
        U.campo({ name: 'predecesoras', label: 'Predecesoras (IDs separados por ;)', valor: t.predecesoras, c: 'c6' }) +
        U.campo({ name: 'inicio_fijo', label: 'Fijar inicio (no antes de)', t: 'date', valor: t.inicio_fijo || (PRY.listaPred(t).length ? '' : t.inicio_plan), c: 'c3',
          ayuda: PRY.listaPred(t).length ? 'Vacío: empieza al terminar sus predecesoras' : 'Vacío: empieza con el proyecto' }) +
        '<p class="pry-nota" style="grid-column:1 / -1;margin:0">Plan actual: <b>' + esc(PRY.textoFecha(t.inicio_plan, true) || '—') + ' → ' + esc(PRY.textoFecha(t.fin_plan, true) || '—') + '</b>. ' +
        'Al fijar un inicio o cambiar la duración, las tareas que dependen de esta se corren solas. Una tarea no puede empezar antes de que terminen sus predecesoras: para adelantarla, quite o cambie la predecesora.</p></div></fieldset>' : '') +
      '<div class="pry-com" id="tCom"><h4>Comentarios e historial de la tarea</h4><div class="ic-vacio">Cargando…</div></div>' +
      (puede ? U.campo({ name: 'comentario', label: 'Nuevo comentario', t: 'textarea', filas: 2, c: 'c12', ph: 'Queda en la bitácora de esta tarea (también se ve desde la actividad en la Programación)' }) : '') +
      '<div class="ic-acciones">' + (lider ? '<button type="button" class="ic-btn peligro" id="tDel">Eliminar tarea</button>' : '') + '<button type="button" class="ic-btn sec" id="tHis">Historial</button><span style="flex:1"></span><button type="button" class="ic-btn sec" id="tNo">Cerrar</button>' + (puede ? '<button class="ic-btn" id="tOk">Guardar</button>' : '') + '</div></form>', (cu) => {
      const f = cu.querySelector('#fT');
      App.prog.montar(cu, t, S.p, () => recargar(c));
      App.par.enlazar(f); historialTarea(cu.querySelector('#tCom'), t);
      const sF = f.querySelector('[name=mover_fase]'), sP = f.querySelector('[name=mover_pos]');
      if (sF && sP) {
        const llenar = () => { const fa = porId(sF.value), hs = fa ? hijos(fa).filter((x) => x !== t).sort((x, y) => x.orden - y.orden) : [];
          sP.innerHTML = (sF.value === t.id_padre ? '<option value="=">Dejar donde está</option>' : '') + '<option value="">Al final de la fase</option><option value="^">Al comienzo de la fase</option>' +
            hs.map((x) => '<option value="' + esc(x.tarea_id) + '">Después de ' + esc((x.tarea_id + ' · ' + x.actividad).slice(0, 80)) + '</option>').join(''); };
        sF.onchange = llenar; llenar();
      }
      cu.querySelector('#tNo').onclick = U.cerrarModal;
      cu.querySelector('#tHis').onclick = () => { U.cerrarModal(); S.filtroBit = t.tarea_id; location.hash = '#p/' + S.p.Title + '/bitacora'; };
      const bDel = cu.querySelector('#tDel'); if (bDel) bDel.onclick = () => eliminarTarea(t, c);
      const est = f.querySelector('[name=estado]'), pct = f.querySelector('[name=porcentaje]');
      const motivo = f.querySelector('[name=motivo_no_aplica]').closest('.ic-campo'), expl = f.querySelector('[name=explicacion_salud]').closest('.ic-campo');
      const ver = () => { motivo.hidden = !PRY.esNA({ estado: est.value }); expl.hidden = f.querySelector('[name=salud]').value === 'Normal' && !t.explicacion_salud; };
      est.onchange = () => {
        if (est.value === 'Completada') { pct.value = 100; if (!f.querySelector('[name=fin_real]').value) f.querySelector('[name=fin_real]').value = PRY.hoy(); }
        if ((est.value === 'En curso' || est.value === 'Completada') && !f.querySelector('[name=inicio_real]').value) f.querySelector('[name=inicio_real]').value = PRY.hoy();
        ver();
      };
      f.querySelector('[name=salud]').onchange = ver; ver();
      if (!puede) return;
      f.onsubmit = async (e) => {
        e.preventDefault();
        const v = U.leerForm(f), err = {};
        if (PRY.esNA({ estado: v.estado }) && !v.motivo_no_aplica) err.motivo_no_aplica = 'Escriba el motivo';
        const n = Number(v.porcentaje);
        if (v.porcentaje !== '' && (isNaN(n) || n < 0 || n > 100)) err.porcentaje = 'Entre 0 y 100';
        if (v.fin_real && v.inicio_real && v.fin_real < v.inicio_real) err.fin_real = 'No puede ser antes del inicio real';
        if (v.fin_real && v.fin_real > PRY.hoy()) err.fin_real = 'No puede ser una fecha futura';
        if (lider && v.duracion !== '' && (isNaN(Number(v.duracion)) || Number(v.duracion) < 0)) err.duracion = 'Número de días ≥ 0';
        if (lider) {
          const pr = String(v.predecesoras || '').split(/[;,\s]+/).filter(Boolean).join(';');
          const prueba = S.tareas.map((x) => x === t ? Object.assign({}, x, { predecesoras: pr }) : x);
          const ed = PRY.validarDependencias(prueba).filter((m) => m.indexOf(t.tarea_id) >= 0 || /ciclo/.test(m));
          if (ed.length) err.predecesoras = ed[0];
          if (porId(pr.split(';').find((x) => porId(x) && PRY.esFase(porId(x))))) err.predecesoras = 'Las predecesoras deben ser tareas, no fases';
          v.predecesoras = pr;
        }
        if (!U.marcarErrores(f, err)) return;
        const campos = {}, antes = {};
        const poner = (k, nuevo) => { const a = t[k] == null ? '' : t[k]; if (String(nuevo) !== String(a)) { campos[k] = nuevo; antes[k] = a; } };
        poner('estado', v.estado); poner('porcentaje', v.estado === 'Completada' ? 100 : Number(v.porcentaje) || 0); poner('salud', v.salud);
        poner('motivo_no_aplica', PRY.esNA({ estado: v.estado }) ? v.motivo_no_aplica : t.motivo_no_aplica || '');
        ['explicacion_salud', 'inicio_real', 'fin_real', 'evidencia', 'observaciones'].forEach((k) => poner(k, v[k]));
        let replan = false;
        if (lider) {
          if (!v.actividad) { U.marcarErrores(f, { actividad: 'Obligatorio' }); return; }
          ['actividad', 'tipo', 'descripcion', 'criterio'].forEach((k) => poner(k, v[k]));
          var mover = (v.mover_fase && v.mover_fase !== t.id_padre) || v.mover_pos !== '=' ? { fase: v.mover_fase || t.id_padre, pos: v.mover_pos } : null;
          poner('responsable_email', v.responsable_email);
          if (campos.responsable_email !== undefined) poner('responsable', App.par.nombre(v.responsable_email));
          poner('organizacion', v.organizacion);
          const dur = v.duracion === '' ? '' : Number(v.duracion);
          if (String(dur) !== String(t.duracion == null ? '' : t.duracion)) { campos.duracion = dur === '' ? null : dur; antes.duracion = t.duracion == null ? '' : t.duracion; replan = true; }
          if (v.predecesoras !== (t.predecesoras || '')) { campos.predecesoras = v.predecesoras; antes.predecesoras = t.predecesoras || ''; replan = true; }
          // Inicio fijado (cualquier tarea). En tareas sin predecesoras también reemplaza el inicio guardado de proyectos anteriores
          const fijoAntes = t.inicio_fijo || (PRY.listaPred(t).length ? '' : t.inicio_plan || ''), fijo = v.inicio_fijo ? PRY.sigHabil(v.inicio_fijo) : '';
          if (fijo !== fijoAntes) {
            campos.inicio_fijo = fijo || null; antes.inicio_fijo = t.inicio_fijo || ''; replan = true;
            if (!v.predecesoras) { campos.inicio_plan = fijo || null; antes.inicio_plan = t.inicio_plan; }
          }
        }
        if (PRY.esNA({ estado: v.estado }) !== PRY.esNA(t)) replan = true;     // una tarea que deja de aplicar ya no ocupa el cronograma de su fase
        if (typeof mover !== 'undefined' && mover && !Object.keys(campos).length && !v.comentario) {
          try { await U.conCarga(cu.querySelector('#tOk'), () => moverTarea(t, mover.fase, mover.pos, '')); U.cerrarModal(); U.aviso(t.tarea_id + ' movida', 'ok'); App.vistas.proyecto(c); } catch (e4) { U.aviso(U.mensajeError(e4), 'err', 8000); }
          return;
        }
        if (!Object.keys(campos).length && !(typeof mover !== 'undefined' && mover)) {
          // Solo un comentario: queda en el historial de la tarea sin cambiar campos
          if (!v.comentario) { U.cerrarModal(); return; }
          try { await U.conCarga(cu.querySelector('#tOk'), () => agregarNota(t, v.comentario)); U.cerrarModal(); U.aviso('Comentario agregado a ' + t.tarea_id, 'ok'); }
          catch (e3) { U.aviso(U.mensajeError(e3), 'err', 8000); }
          return;
        }
        try {
          await U.conCarga(cu.querySelector('#tOk'), async () => {
            // Los cambios quedan en el registro del proyecto; el comentario, en la bitácora única de la tarea
            try { await guardarTareas([{ t, campos, antes }], '', v.evidencia); }
            catch (eF) { if (campos.inicio_fijo !== undefined && /inicio_fijo|Field|campo/i.test(eF.message || '')) throw new Error('Para fijar inicios falta la columna «inicio_fijo» en PRY_Tareas: un administrador debe abrir el Instalador y dar clic en «Crear estructura».'); throw eF; }
            if (typeof mover !== 'undefined' && mover) await moverTarea(t, mover.fase, mover.pos, v.comentario);
            if (String(v.comentario || '').trim()) { try { await agregarNota(t, v.comentario); } catch (eN) { U.aviso('Los cambios se guardaron, pero el comentario no: ' + eN.message, 'warn', 9000); } }
            if (replan) await reprogramar('Reprogramación por cambio en ' + t.tarea_id);
            await sincronizarProyecto();
          });
          U.cerrarModal();
          if (campos.inicio_fijo && t.inicio_plan > campos.inicio_fijo) U.aviso(t.tarea_id + ' actualizada. Empieza el ' + PRY.textoFecha(t.inicio_plan, true) + ' y no el ' + PRY.textoFecha(campos.inicio_fijo, true) + ' porque sus predecesoras terminan después.', 'warn', 9000);
          else U.aviso(t.tarea_id + ' actualizada', 'ok');
          App.vistas.proyecto(c);
        } catch (e2) { U.aviso(U.mensajeError(e2), 'err', 8000); }
      };
    });
  }

  // ---------- Eliminar una tarea (líder del proyecto o administrador) ----------
  // Las tareas que dependían de ella pasan a depender de sus predecesoras, para no romper la cadena; queda en la bitácora.
  async function eliminarTarea(t, c) {
    const mias = PRY.listaPred(t), dep = S.tareas.filter((x) => x !== t && PRY.listaPred(x).indexOf(t.tarea_id) >= 0);
    const conAvance = Number(t.porcentaje) > 0 || t.inicio_real || ['En curso', 'En revisión', 'Completada'].indexOf(t.estado) >= 0;
    const txt = 'Se eliminará ' + t.tarea_id + ' · ' + t.actividad + ' de este proyecto. No se puede deshacer.' +
      (conAvance ? '\n\nOjo: esta tarea ya tiene avance registrado (' + (t.estado || '') + ', ' + (Number(t.porcentaje) || 0) + ' %).' : '') +
      (dep.length ? '\n\nDependen de ella: ' + dep.map((x) => x.tarea_id).join(', ') + '. Pasarán a depender de ' + (mias.length ? mias.join(', ') : 'ninguna tarea (quedan sin predecesora)') + ' y las fechas se recalculan.' : '') +
      (S.base ? '\n\nLa línea base aprobada la conserva como referencia.' : '') +
      '\n\nSi la tarea solo no aplica a este cliente, puede marcarla «No aplica» con el motivo: así queda la constancia.\n\nEl retiro queda registrado en la bitácora.';
    if (!(await U.confirmar('Eliminar tarea', txt, 'Eliminar', true))) return;
    try {
      for (const x of dep) {
        const nuevo = PRY.listaPred(x).filter((id) => id !== t.tarea_id).concat(mias).filter((id, i, a) => a.indexOf(id) === i && id !== x.tarea_id).join(';');
        await G.actualizar('PRY_Tareas', x._id, { predecesoras: nuevo || null });
        await PRY.bitacora(S.p.Title, x.tarea_id, [{ campo: 'Predecesoras', antes: x.predecesoras || '', despues: nuevo }], 'Por eliminación de ' + t.tarea_id, '', App.usuario.nombre);
        x.predecesoras = nuevo;
      }
      await G.eliminar('PRY_Tareas', t._id);
      S.tareas = S.tareas.filter((x) => x !== t);
      await PRY.bitacora(S.p.Title, t.tarea_id, [{ campo: 'Tarea eliminada', antes: t.tarea_id + ' · ' + t.actividad + (t.responsable ? ' · ' + t.responsable : '') + ' · ' + (t.estado || '') + ' ' + (Number(t.porcentaje) || 0) + ' %', despues: '' }], '', '', App.usuario.nombre);
      await reprogramar('Reprogramación por eliminación de ' + t.tarea_id);
      await sincronizarProyecto();
      U.aviso(t.tarea_id + ' eliminada', 'ok'); App.vistas.proyecto(c);
    } catch (e) { U.aviso(U.mensajeError(e), 'err', 9000); recargar(c); }
  }

  // Recalcula fechas plan de todo el proyecto y guarda solo las que cambian (una línea de bitácora por tarea movida)
  async function reprogramar(motivo) {
    const copia = S.tareas.map((t) => Object.assign({}, t));
    const r = PRY.programar(copia, S.p.inicio);
    if (r.error) throw new Error('Hay dependencias inválidas: ' + PRY.validarDependencias(copia)[0]);
    const lote = r.cambios.map((x) => { const t = porId(x.t.tarea_id); return { t, campos: { inicio_plan: x.despues[0], fin_plan: x.despues[1] }, antes: { inicio_plan: t.inicio_plan, fin_plan: t.fin_plan } }; });
    if (!lote.length) return 0;
    await guardarTareas(lote.map((x) => Object.assign(x, { registrar: false })), motivo, '');
    await PRY.bitacora(S.p.Title, '', [{ campo: 'Fechas plan recalculadas', antes: '', despues: lote.length + ' tarea(s): ' + lote.slice(0, 20).map((x) => x.t.tarea_id).join(', ') + (lote.length > 20 ? '…' : '') }], motivo, '', App.usuario.nombre);
    return lote.length;
  }
  async function recalcular(c) {
    const err = PRY.validarDependencias(S.tareas);
    if (err.length) { U.aviso('Corrija primero: ' + err.slice(0, 2).join('; '), 'err', 9000); return; }
    try { const n = await reprogramar('Recálculo manual desde el inicio del proyecto'); await sincronizarProyecto(); U.aviso(n ? n + ' tarea(s) con fechas nuevas' : 'Las fechas ya estaban al día', 'ok'); App.vistas.proyecto(c); }
    catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
  }

  // Orden para quedar justo después de «ref» dentro de una lista ordenada (sin renumerar las demás)
  function ordenDespues(lista, ref) {
    const L = lista.map((x) => x.orden).sort((x, y) => x - y);
    const i = L.indexOf(ref.orden), sig = L.find((o) => o > ref.orden);
    return sig == null ? ref.orden + 1 : (ref.orden + sig) / 2;
  }
  const finDeFase = (f) => hijos(f).reduce((m, x) => Math.max(m, x.orden), f.orden);

  function tareaPropia(c, pre) {
    pre = pre || {};
    const fases = S.tareas.filter(PRY.esFase);
    if (!fases.length) { U.aviso('Primero cree una fase con «+ Fase».', 'warn'); return; }
    U.modal('Agregar tarea propia del proyecto', '<form class="ic-form" id="fN"><div class="ic-campos">' +
      U.campo({ name: 'id_padre', label: 'Fase', t: 'select', op: fases.map((x) => [x.tarea_id, x.tarea_id + ' · ' + x.actividad]), valor: pre.id_padre, req: true, c: 'c6' }) +
      '<div class="ic-campo c6"><label for="f_ubicar">Ubicación en la fase</label><select id="f_ubicar" name="ubicar"></select></div>' +
      U.campo({ name: 'codigo', label: 'Código (opcional)', c: 'c2', ph: 'Ej.: 4.2' }) +
      U.campo({ name: 'tipo', label: 'Tipo', t: 'select', op: CFG.tipos.filter((x) => x !== 'Fase').map((x) => [x, x]), valor: 'Tarea', vacio: false, c: 'c2' }) +
      U.campo({ name: 'duracion', label: 'Duración (días hábiles)', t: 'number', valor: 1, c: 'c2' }) +
      U.campo({ name: 'actividad', label: 'Actividad', req: true, valor: pre.actividad, c: 'c6' }) + U.campo({ name: 'descripcion', label: 'Descripción', t: 'textarea', filas: 2, valor: pre.descripcion, c: 'c12' }) +
      U.campo({ name: 'responsable_email', label: 'Responsable', t: 'select', op: App.par.opciones(pre.responsable_email), valor: pre.responsable_email, vacio: '— sin asignar', c: 'c6' }) +
      U.campo({ name: 'organizacion', label: 'Organización', t: 'select', op: CFG.organizaciones.map((x) => [x, x]), valor: pre.organizacion || 'IC', c: 'c6' }) +
      U.campo({ name: 'predecesoras', label: 'Predecesoras (IDs separados por ;)', c: 'c6' }) + U.campo({ name: 'criterio', label: 'Criterio de cumplimiento', valor: pre.criterio, c: 'c6' }) +
      U.campo({ name: 'comentario', label: 'Motivo / comentario para la bitácora', req: true, valor: pre.comentario, c: 'c12' }) + '</div>' +
      (pre.nota ? '<p class="pry-nota">' + esc(pre.nota) + '</p>' : '') +
      '<p class="pry-nota">La ubicación ordena la lista; el orden en que se ejecuta lo dan las predecesoras.</p>' +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="nNo">Cancelar</button><button class="ic-btn" id="nOk">Agregar</button></div></form>', (cu) => {
      const f = cu.querySelector('#fN'); cu.querySelector('#nNo').onclick = U.cerrarModal;
      App.par.enlazar(f);
      const selF = f.querySelector('[name=id_padre]'), selU = f.querySelector('[name=ubicar]');
      const llenarUbicar = () => {
        const fa = porId(selF.value), hs = fa ? hijos(fa).slice().sort((x, y) => x.orden - y.orden) : [];
        selU.innerHTML = '<option value="">Al final de la fase</option><option value="^">Al comienzo de la fase</option>' + hs.map((x) => '<option value="' + esc(x.tarea_id) + '">Después de ' + esc(x.tarea_id + ' · ' + x.actividad).slice(0, 80) + '</option>').join('');
      };
      selF.onchange = llenarUbicar; llenarUbicar();
      f.onsubmit = async (e) => {
        e.preventDefault(); const v = U.leerForm(f), err = {};
        if (!v.id_padre) err.id_padre = 'Elija la fase';
        if (!v.actividad) err.actividad = 'Obligatorio';
        if (!v.comentario) err.comentario = 'Explique por qué se agrega';
        const cod = String(v.codigo || '').trim();
        if (cod && /\s/.test(cod)) err.codigo = 'Sin espacios'; else if (cod && porId(cod)) err.codigo = 'Ya existe en el proyecto';
        const n = S.tareas.filter((x) => /^PRO-\d+$/.test(x.tarea_id)).map((x) => Number(x.tarea_id.slice(4))).reduce((a, b) => Math.max(a, b), 0) + 1;
        const t = { tarea_id: cod || 'PRO-' + PRY.pad(n, 3), id_padre: v.id_padre, fase: (porId(v.id_padre) || {}).actividad || '', actividad: v.actividad, tipo: v.tipo, descripcion: v.descripcion,
          organizacion: v.organizacion, responsable_email: v.responsable_email, responsable: App.par.nombre(v.responsable_email), duracion: v.duracion === '' ? null : Number(v.duracion), estimada: 'Sí',
          predecesoras: String(v.predecesoras || '').split(/[;,\s]+/).filter(Boolean).join(';'), criterio: v.criterio, estado: 'No iniciada', salud: 'Normal', porcentaje: 0, propia: 'Sí', visibilidad: 'Compartida', obligatoria: 'No' };
        const fa = porId(v.id_padre) || { orden: 0 }, hs = hijos(fa);
        if (!v.ubicar) t.orden = finDeFase(fa) + 0.5;
        else if (v.ubicar === '^') { const pri = hs.reduce((m, x) => Math.min(m, x.orden), Infinity); t.orden = pri === Infinity ? fa.orden + 0.5 : (fa.orden + pri) / 2; }
        else t.orden = ordenDespues(hs, porId(v.ubicar));
        const ed = PRY.validarDependencias(S.tareas.concat([t]));
        if (ed.length) err.predecesoras = ed[0];
        if (!U.marcarErrores(f, err)) return;
        try {
          await U.conCarga(cu.querySelector('#nOk'), async () => {
            const fila = App.filaTarea(S.p.Title, t); fila.orden = Math.round(t.orden * 10000) / 10000;
            await G.crear('PRY_Tareas', fila);
            await PRY.bitacora(S.p.Title, t.tarea_id, [{ campo: 'Tarea agregada', antes: '', despues: t.actividad + ' (fase ' + v.id_padre + ')' }], v.comentario, '', App.usuario.nombre);
            await cargar(S.id);
            await reprogramar('Tarea propia ' + t.tarea_id + ' agregada');
            await sincronizarProyecto();
          });
          U.cerrarModal(); U.aviso(t.tarea_id + ' agregada', 'ok');
          if (pre.alCrear) await pre.alCrear(porId(t.tarea_id)); else App.vistas.proyecto(c);
        } catch (e2) { U.aviso(U.mensajeError(e2), 'err', 8000); }
      };
    });
  }

  // Fase propia del proyecto (grupo nuevo de tareas)
  function nuevaFase(c) {
    const fases = S.tareas.filter(PRY.esFase);
    U.modal('Agregar fase al proyecto', '<form class="ic-form" id="fF"><div class="ic-campos">' +
      U.campo({ name: 'codigo', label: 'Código (opcional)', c: 'c3', ph: 'Ej.: F5' }) +
      U.campo({ name: 'actividad', label: 'Nombre de la fase', req: true, c: 'c9', ph: 'Ej.: Capacitación' }) +
      U.campo({ name: 'despues', label: 'Ubicación', t: 'select', op: [['', 'Al final del cronograma'], ['^', 'Al comienzo del cronograma']].concat(fases.map((x) => [x.tarea_id, 'Después de ' + x.tarea_id + ' · ' + x.actividad])), vacio: false, c: 'c12' }) +
      U.campo({ name: 'comentario', label: 'Motivo / comentario para la bitácora', req: true, c: 'c12' }) + '</div>' +
      '<p class="pry-nota">Después agregue sus tareas con «+ Tarea propia». Las fechas de la fase salen de sus tareas.</p>' +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="fNo">Cancelar</button><button class="ic-btn" id="fOk">Agregar fase</button></div></form>', (cu) => {
      const f = cu.querySelector('#fF'); cu.querySelector('#fNo').onclick = U.cerrarModal;
      f.onsubmit = async (e) => {
        e.preventDefault(); const v = U.leerForm(f), err = {};
        if (!v.actividad) err.actividad = 'Obligatorio';
        if (!v.comentario) err.comentario = 'Explique por qué se agrega';
        const cod = String(v.codigo || '').trim();
        if (cod && /\s/.test(cod)) err.codigo = 'Sin espacios'; else if (cod && porId(cod)) err.codigo = 'Ya existe en el proyecto';
        if (!U.marcarErrores(f, err)) return;
        const n = S.tareas.filter((x) => /^PRF-\d+$/.test(x.tarea_id)).map((x) => Number(x.tarea_id.slice(4))).reduce((a, b) => Math.max(a, b), 0) + 1;
        const ordenFases = fases.map((x) => x.orden).sort((a, b) => a - b), todo = S.tareas.map((x) => x.orden);
        let orden;
        if (!v.despues) orden = (todo.length ? Math.max.apply(null, todo) : 0) + 1000;
        else if (v.despues === '^') orden = (ordenFases.length ? ordenFases[0] : 1000) - 1000;
        else { const fa = porId(v.despues), sig = ordenFases.find((o) => o > fa.orden); const fin = finDeFase(fa); orden = sig == null ? fin + 1000 : (Math.max(fa.orden, Math.min(fin, sig - 0.001)) + sig) / 2; }
        const t = { tarea_id: cod || 'PRF-' + PRY.pad(n, 2), id_padre: '', fase: v.actividad, actividad: v.actividad, tipo: 'Fase', estado: 'No iniciada', salud: 'Normal', porcentaje: 0, propia: 'Sí', visibilidad: 'Compartida', obligatoria: 'No', orden };
        try {
          await U.conCarga(cu.querySelector('#fOk'), async () => {
            const fila = App.filaTarea(S.p.Title, t); fila.orden = Math.round(orden * 10000) / 10000;
            await G.crear('PRY_Tareas', fila);
            await PRY.bitacora(S.p.Title, t.tarea_id, [{ campo: 'Fase agregada', antes: '', despues: t.actividad }], v.comentario, '', App.usuario.nombre);
          });
          U.cerrarModal(); U.aviso('Fase ' + t.tarea_id + ' agregada. Ahora agregue sus tareas con «+ Tarea propia».', 'ok', 7000); recargar(c);
        } catch (e2) { U.aviso(U.mensajeError(e2), 'err', 8000); }
      };
    });
  }
  // ---------- Orden del cronograma: cada fase seguida de sus tareas; se renumera de 10 en 10 ----------
  function listaOrdenada() {
    const fases = S.tareas.filter(PRY.esFase).sort((a, b) => a.orden - b.orden);
    return fases.map((fa) => ({ fa, hs: hijos(fa).filter((x) => !PRY.esFase(x)).sort((a, b) => a.orden - b.orden) }));
  }
  async function renumerar(grupos, comentario) {
    const cambios = []; let n = 0;
    grupos.forEach((g) => { [g.fa].concat(g.hs).forEach((t) => { n += 10; if (Number(t.orden) !== n) cambios.push({ t, orden: n }); }); });
    await PRY.enParalelo(cambios, 4, (x) => G.actualizar('PRY_Tareas', x.t._id, { orden: x.orden }).then(() => { x.t.orden = x.orden; }));
    S.tareas.sort((a, b) => a.orden - b.orden);
    return cambios.length;
  }
  const insertar = (lista, item, pos) => { const L = lista.filter((x) => x !== item); if (pos === '^') L.unshift(item); else if (!pos) L.push(item); else { const i = L.findIndex((x) => x.tarea_id === pos); L.splice(i < 0 ? L.length : i + 1, 0, item); } return L; };
  // Mover una tarea a otra fase y/o posición (no cambia fechas: el orden de ejecución lo dan las predecesoras)
  async function moverTarea(t, faseId, pos, comentario) {
    if (pos === '=' && faseId === t.id_padre) return;
    const grupos = listaOrdenada(), origen = grupos.find((g) => g.fa.tarea_id === t.id_padre), destino = grupos.find((g) => g.fa.tarea_id === faseId);
    if (!destino) throw new Error('La fase de destino no existe');
    if (origen) origen.hs = origen.hs.filter((x) => x !== t);
    destino.hs = insertar(destino.hs, t, pos === '=' ? '' : pos);
    if (faseId !== t.id_padre) {
      const antes = t.id_padre; await G.actualizar('PRY_Tareas', t._id, { id_padre: faseId, fase: destino.fa.actividad }); t.id_padre = faseId; t.fase = destino.fa.actividad;
      await PRY.bitacora(S.p.Title, t.tarea_id, [{ campo: 'Fase', antes, despues: faseId + ' · ' + destino.fa.actividad }], comentario, '', App.usuario.nombre);
    } else await PRY.bitacora(S.p.Title, t.tarea_id, [{ campo: 'Ubicación en la fase', antes: '', despues: pos === '^' ? 'al comienzo' : pos ? 'después de ' + pos : 'al final' }], comentario, '', App.usuario.nombre);
    await renumerar(grupos);
  }

  // Editar cualquier fase: nombre, código (ID) y ubicación en el cronograma
  function editarFase(fa, c) {
    if (!fa) return;
    const otras = listaOrdenada().map((g) => g.fa).filter((x) => x !== fa);
    U.modal('Editar fase ' + fa.tarea_id, '<form class="ic-form" id="fE"><div class="ic-campos">' +
      U.campo({ name: 'tarea_id', label: 'Código', valor: fa.tarea_id, req: true, c: 'c3', ayuda: 'Ej.: F4' }) +
      U.campo({ name: 'actividad', label: 'Nombre de la fase', valor: fa.actividad, req: true, c: 'c9' }) +
      U.campo({ name: 'pos', label: 'Ubicación en el cronograma', t: 'select', op: [['=', 'Dejar donde está'], ['^', 'Al comienzo del cronograma']].concat(otras.map((x) => [x.tarea_id, 'Después de ' + x.tarea_id + ' · ' + x.actividad])), vacio: false, c: 'c12' }) +
      U.campo({ name: 'comentario', label: 'Comentario para la bitácora', c: 'c12' }) + '</div>' +
      '<p class="pry-nota">Mover una fase cambia el orden de la lista, no las fechas: las fechas las dan las predecesoras de sus tareas. El código cambia en el cronograma; los registros anteriores de la bitácora conservan el código viejo.</p>' +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="eNo">Cancelar</button><button class="ic-btn" id="eOk">Guardar</button></div></form>', (cu) => {
      const f = cu.querySelector('#fE'); cu.querySelector('#eNo').onclick = U.cerrarModal;
      f.onsubmit = async (e) => {
        e.preventDefault(); const v = U.leerForm(f), err = {}, id = String(v.tarea_id || '').trim();
        if (!v.actividad) err.actividad = 'Obligatorio';
        if (!id || /\s/.test(id)) err.tarea_id = 'Obligatorio y sin espacios';
        else if (id !== fa.tarea_id && porId(id)) err.tarea_id = 'Ya existe en el proyecto';
        if (!U.marcarErrores(f, err)) return;
        if (v.actividad === fa.actividad && id === fa.tarea_id && v.pos === '=') { U.cerrarModal(); return; }
        try {
          await U.conCarga(cu.querySelector('#eOk'), async () => {
            const ca = [];
            if (id !== fa.tarea_id || v.actividad !== fa.actividad) {
              const viejo = fa.tarea_id, hs = hijos(fa);
              await G.actualizar('PRY_Tareas', fa._id, { Title: S.p.Title + '#' + id, tarea_id: id, actividad: v.actividad, fase: v.actividad });
              await PRY.enParalelo(hs, 4, (x) => G.actualizar('PRY_Tareas', x._id, { id_padre: id, fase: v.actividad }).then(() => { x.id_padre = id; x.fase = v.actividad; }));
              if (id !== viejo) ca.push({ campo: 'Código de la fase', antes: viejo, despues: id });
              if (v.actividad !== fa.actividad) ca.push({ campo: 'Nombre de la fase', antes: fa.actividad, despues: v.actividad });
              fa.tarea_id = id; fa.actividad = v.actividad; fa.fase = v.actividad;
            }
            if (v.pos !== '=') {
              const grupos = listaOrdenada(), g = grupos.find((x) => x.fa === fa), resto = grupos.filter((x) => x !== g);
              const i = v.pos === '^' ? 0 : resto.findIndex((x) => x.fa.tarea_id === v.pos) + 1;
              resto.splice(i, 0, g); await renumerar(resto);
              ca.push({ campo: 'Ubicación de la fase', antes: '', despues: v.pos === '^' ? 'al comienzo' : 'después de ' + v.pos });
            }
            await PRY.bitacora(S.p.Title, fa.tarea_id, ca, v.comentario, '', App.usuario.nombre);
          });
          U.cerrarModal(); U.aviso('Fase actualizada', 'ok'); recargar(c);
        } catch (e2) { U.aviso(U.mensajeError(e2), 'err', 8000); }
      };
    });
  }

  // =====================================================================
  // LÍNEA BASE Y VERSIONES DEL PLAN
  // =====================================================================
  const foto = () => { const o = {}; S.tareas.forEach((t) => { if (!PRY.esFase(t)) o[t.tarea_id] = { i: t.inicio_plan, f: t.fin_plan, d: t.duracion, e: t.estado === 'No aplica' ? 'NA' : undefined }; }); return o; };
  function linea(d, c) {
    const v0 = S.planes.find((x) => x.version === 0), ult = S.planes[S.planes.length - 1];
    const act = S.tareas.filter((t) => !PRY.esFase(t) && !PRY.esNA(t));
    const faltan = act.filter((t) => !t.inicio_plan || !t.fin_plan), sinResp = act.filter((t) => !t.responsable && t.organizacion !== 'Cliente' && t.organizacion !== 'Fabricante' && t.organizacion !== 'Tercero');
    const dep = PRY.validarDependencias(S.tareas);
    d.innerHTML = '<div class="ic-tabla-caja pry-caja"><h3>' + (v0 ? 'Línea base aprobada' : 'Aprobar la línea base') + '</h3>' +
      (v0 ? '<p>Versión 0 aprobada por <b>' + esc(v0.aprobador) + '</b> el ' + esc(U.fmt.fechaHora(v0.fecha)) + '. La línea base no se modifica: el atraso de cada tarea se mide contra ella. Los cambios aprobados del plan quedan como versiones nuevas.</p>'
        : '<p>La línea base congela las fechas y duraciones del plan (versión 0). Basta la aprobación de <b>uno</b> de: ' + CFG.aprobadores.map((a) => esc(a.nombre + ' (' + a.cargo + ')')).join(' o ') + '. Al aprobarla el proyecto pasa a «En ejecución».</p>' +
          '<ul class="pry-check">' + '<li class="' + (dep.length ? 'err' : 'ok') + '">' + (dep.length ? 'Dependencias con error: ' + esc(dep.slice(0, 3).join('; ')) : 'Dependencias válidas (sin ciclos)') + '</li>' +
          '<li class="' + (faltan.length ? 'err' : 'ok') + '">' + (faltan.length ? faltan.length + ' tarea(s) sin fechas: use «Recalcular fechas» en el cronograma' : 'Todas las tareas que aplican tienen fechas') + '</li>' +
          '<li class="' + (sinResp.length ? 'warn' : 'ok') + '">' + (sinResp.length ? sinResp.length + ' tarea(s) de IC sin responsable asignado (se puede aprobar, conviene asignarlos)' : 'Las tareas de IC tienen responsable') + '</li></ul>') +
      (editable() || (App.aprobador() && ['Cerrado', 'Cancelado'].indexOf(S.p.estado) < 0) ? '<div class="ic-acciones">' + (v0 ? '<button class="ic-btn" id="bVer">Registrar nueva versión del plan</button>' : '<button class="ic-btn" id="bBase"' + (dep.length || faltan.length ? ' disabled' : '') + '>Aprobar línea base</button>') + '</div>' : '') + '</div>' +
      (S.planes.length ? '<div class="ic-tabla-caja"><table class="ic-tabla pry-mini"><thead><tr><th>Versión</th><th>Fecha</th><th>Aprobó</th><th>Motivo</th><th class="num">Tareas</th><th>Fin del plan</th></tr></thead><tbody>' +
        S.planes.map((pl) => { let o = {}; try { o = JSON.parse(pl.datos || '{}'); } catch (e) { /* datos dañados */ } const fin = Object.values(o).map((x) => x.f).filter(Boolean).sort().pop();
          return '<tr><td><b>' + (pl.version === 0 ? 'Línea base (v0)' : 'v' + pl.version) + '</b></td><td>' + esc(U.fmt.fechaHora(pl.fecha)) + '</td><td>' + esc(pl.aprobador) + '</td><td>' + esc(pl.motivo || '') + '</td><td class="num">' + Object.keys(o).length + '</td><td>' + esc(PRY.textoFecha(fin, true)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '');
    const b = d.querySelector('#bBase') || d.querySelector('#bVer');
    if (b) b.onclick = () => aprobarPlan(c, v0 ? (ult.version + 1) : 0);
  }

  function aprobarPlan(c, version) {
    const yo = CFG.aprobadores.find((a) => a.email === App.usuario.email);
    U.modal(version ? 'Nueva versión del plan (v' + version + ')' : 'Aprobar línea base', '<form class="ic-form" id="fA"><div class="ic-campos">' +
      U.campo({ name: 'aprobador', label: 'Aprobó', t: 'select', op: CFG.aprobadores.map((a) => [a.email, a.nombre + ' · ' + a.cargo]), valor: yo ? yo.email : '', req: true, c: 'c6' }) +
      U.campo({ name: 'evidencia', label: 'Evidencia (si aprobó otra persona: correo, acta…)', c: 'c6' }) +
      U.campo({ name: 'motivo', label: version ? 'Motivo del cambio de plan' : 'Comentarios', t: 'textarea', filas: 2, req: !!version, c: 'c12' }) + '</div>' +
      '<p class="pry-nota">Se guarda una foto de las fechas y duraciones de ' + S.tareas.filter((t) => !PRY.esFase(t)).length + ' tareas.' + (version ? ' La línea base (v0) no cambia.' : '') + '</p>' +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="aNo">Cancelar</button><button class="ic-btn" id="aOk">Aprobar</button></div></form>', (cu) => {
      const f = cu.querySelector('#fA'); cu.querySelector('#aNo').onclick = U.cerrarModal;
      f.onsubmit = async (e) => {
        e.preventDefault(); const v = U.leerForm(f), a = CFG.aprobadores.find((x) => x.email === v.aprobador), err = {};
        if (!a) err.aprobador = 'Elija quién aprobó';
        if (a && a.email !== App.usuario.email && !v.evidencia) err.evidencia = 'Registre la evidencia de la aprobación';
        if (version && !v.motivo) err.motivo = 'Explique el cambio';
        if (!U.marcarErrores(f, err)) return;
        if (S.planes.some((x) => x.version === version)) { U.aviso('Esa versión ya existe. Recargue la página.', 'warn'); return; }
        try {
          await U.conCarga(cu.querySelector('#aOk'), async () => {
            const ahora = new Date().toISOString(), n = await G.reservar('PRYA', 1), key = S.p.Title + '#v' + version;
            await G.crear('PRY_Aprobaciones', { Title: 'APR-' + PRY.pad(n, 5), proyecto_id: S.p.Title, objeto: version ? 'PLAN' : 'LINEA_BASE', objeto_id: key, aprobador: a.nombre, cargo: a.cargo, fecha_hora: ahora, decision: 'Aprobado', comentarios: v.motivo, evidencia: v.evidencia, registrado_por: App.usuario.nombre });
            await G.crear('PRY_Planes', { Title: key, proyecto_id: S.p.Title, version, fecha: ahora, aprobador: a.nombre, motivo: v.motivo, datos: JSON.stringify(foto()) });
            const campos = { version_plan: version };
            if (!version) { campos.linea_base_fecha = PRY.hoy(); if (S.p.estado === 'Planeación') campos.estado = 'En ejecución'; }
            await G.actualizar('PRY_Proyectos', S.p._id, campos);
            await PRY.bitacora(S.p.Title, '', [{ campo: version ? 'Versión del plan' : 'Línea base', antes: version ? 'v' + (version - 1) : '', despues: 'v' + version + ' aprobada por ' + a.nombre }].concat(campos.estado ? [{ campo: 'estado', antes: S.p.estado, despues: campos.estado }] : []), v.motivo, v.evidencia, App.usuario.nombre);
            Object.assign(S.p, campos);
          });
          U.cerrarModal(); U.aviso(version ? 'Versión v' + version + ' registrada' : 'Línea base aprobada. El proyecto está en ejecución.', 'ok', 7000); recargar(c);
        } catch (e2) { U.aviso(U.mensajeError(e2), 'err', 8000); }
      };
    });
  }

  // =====================================================================
  // BITÁCORA
  // =====================================================================
  // Cada guardado registra una fila por campo con el mismo comentario: se muestran agrupadas (un registro por guardado)
  function agrupar(L) {
    const G2 = [], idx = {};
    L.forEach((x) => {
      const k = [x.fecha_hora, x.usuario, x.tarea_id || '', x.comentario || '', x.evidencia || ''].join('|');
      if (!idx[k]) { idx[k] = { fecha_hora: x.fecha_hora, usuario: x.usuario, tarea_id: x.tarea_id || '', comentario: x.comentario || '', evidencia: x.evidencia || '', cambios: [] }; G2.push(idx[k]); }
      if (x.campo !== 'Comentario') idx[k].cambios.push(x);
    });
    return G2;
  }
  const textoCambio = (x) => '<b>' + esc(x.campo) + '</b>' + (x.anterior || x.nuevo ? ': ' + (x.anterior ? esc(x.anterior) + ' → ' : '') + esc(x.nuevo || '—') : '');
  // Notas de la bitácora única de las tareas del proyecto (OPE_Seguimiento): escritas en la ventana de la tarea,
  // desde la actividad en la Programación (Visita PRG-…) o con el acta firmada. Se muestran como comentarios.
  const litP = (s) => String(s == null ? '' : s).replace(/'/g, "''");
  async function notasUnicas(tareaId) {
    const f = "fields/proyecto_id eq '" + litP(S.p.Title) + "'" + (tareaId ? " and fields/tarea_id eq '" + litP(S.p.Title + '#' + tareaId) + "'" : '');
    try {
      return (await G.items('OPE_Seguimiento', { filtro: f, top: 5000 })).map((x) => ({ fecha_hora: x.fecha_hora || '', usuario: x.autor || x.autor_email || '', tarea_id: String(x.tarea_id || '').split('#')[1] || '',
        comentario: (x.tipo_nota ? x.tipo_nota + ': ' : '') + (x.texto || ''), evidencia: x.enlace || '', cambios: [], origen: x.origen && x.origen !== 'Proyecto' ? x.origen : '' }));
    } catch (e) { return []; }   // lista sin las columnas nuevas: solo el registro de cambios
  }
  async function cargarBitacora(tareaId) {
    const [L, N] = await Promise.all([
      G.items('PRY_Bitacora', { filtro: "fields/proyecto_id eq '" + S.p.Title + "'" + (tareaId ? " and fields/tarea_id eq '" + litP(tareaId) + "'" : ''), top: 5000 }),
      notasUnicas(tareaId)]);
    L.sort((a, b) => String(b.fecha_hora).localeCompare(a.fecha_hora) || String(a.Title).localeCompare(b.Title));
    return agrupar(L).concat(N).sort((a, b) => String(b.fecha_hora).localeCompare(a.fecha_hora));
  }
  // Comentario de la tarea: va a la bitácora única de la tarea (la misma que ve la Programación)
  function agregarNota(t, texto) {
    return IC.bitacora.agregar({ tarea_id: S.p.Title + '#' + t.tarea_id, proyecto_id: S.p.Title, texto, origen: 'Proyecto', cliente: S.p.cliente || '' });
  }
  // Historial y comentarios de una tarea (dentro de la ventana de la tarea)
  async function historialTarea(caja, t) {
    if (!caja) return;
    let L; try { L = await cargarBitacora(t.tarea_id); } catch (e) { caja.querySelector('.ic-vacio').textContent = 'No se pudo cargar el historial.'; return; }
    caja.innerHTML = '<h4>Comentarios e historial de la tarea <span class="sec">' + L.length + '</span></h4>' + (L.length ? '<ul>' + L.map((g) =>
      '<li><span class="cuando">' + esc(U.fmt.fechaHora(g.fecha_hora)) + ' · ' + esc(g.usuario) + (g.origen ? ' · ' + esc(g.origen) : '') + '</span>' + (g.comentario ? '<p>' + esc(g.comentario) + '</p>' : '') +
      (g.cambios.length ? '<span class="cambios">' + g.cambios.map(textoCambio).join(' · ') + '</span>' : '') + (g.evidencia ? '<span class="cambios">' + (/^https:\/\//i.test(g.evidencia) && !g.cambios.length ? '<a href="' + esc(g.evidencia) + '" target="_blank" rel="noopener">Abrir enlace</a>' : 'Evidencia: ' + esc(g.evidencia)) + '</span>' : '') + '</li>').join('') + '</ul>'
      : '<div class="ic-vacio">Sin comentarios ni cambios todavía.</div>');
  }

  // =====================================================================
  // BITÁCORA
  // =====================================================================
  async function bitacora(d) {
    d.innerHTML = '<div class="ic-vacio">Cargando bitácora…</div>';
    let L;
    try { L = await cargarBitacora(); } catch (e) { d.innerHTML = '<div class="ic-alerta">' + esc(U.mensajeError(e)) + '</div>'; return; }
    const ids = Array.from(new Set(L.map((x) => x.tarea_id).filter(Boolean))).sort();
    const fil = { t: S.filtroBit || '', q: '', com: false }; S.filtroBit = '';
    d.innerHTML = '<div class="ic-filtros"><div class="ic-buscar"><input type="search" id="bq" placeholder="Buscar en la bitácora…"></div><select id="bt"><option value="">Todo el proyecto</option><option value="-">Solo cambios del proyecto</option>' +
      ids.map((i) => '<option' + (i === fil.t ? ' selected' : '') + '>' + esc(i) + '</option>').join('') + '</select><label class="ic-check"><input type="checkbox" id="bc"> <span>Solo con comentario</span></label></div><div id="bL"></div>';
    const pintarB = () => {
      const q = U.norm(fil.q), V = L.filter((x) => (!fil.t || (fil.t === '-' ? !x.tarea_id : x.tarea_id === fil.t)) && (!fil.com || x.comentario) &&
        (!q || U.norm([x.comentario, x.usuario, x.tarea_id, x.evidencia].concat(x.cambios.map((c) => [c.campo, c.anterior, c.nuevo].join(' '))).join(' ')).indexOf(q) >= 0));
      d.querySelector('#bL').innerHTML = V.length ? '<div class="ic-tabla-caja pry-scroll"><table class="ic-tabla pry-mini pry-bit"><thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Tarea</th><th>Cambios</th><th>Comentario / evidencia</th></tr></thead><tbody>' +
        V.map((x) => { const t = x.tarea_id && porId(x.tarea_id);
          return '<tr><td>' + esc(U.fmt.fechaHora(x.fecha_hora)) + '</td><td>' + esc(x.usuario) + '</td><td>' + (x.tarea_id ? '<b>' + esc(x.tarea_id) + '</b>' + (t ? '<span class="sec">' + esc(t.actividad) + '</span>' : '') : '—') + '</td><td>' +
            (x.cambios.length ? x.cambios.map((c) => '<div>' + textoCambio(c) + '</div>').join('') : '<span class="sec">Comentario</span>') + '</td><td>' + esc(x.comentario) + (x.origen ? '<span class="sec">' + esc(x.origen) + '</span>' : '') + (x.evidencia ? '<span class="sec">' + esc(x.evidencia) + '</span>' : '') + '</td></tr>'; }).join('') +
        '</tbody></table></div><p class="pry-nota">' + V.length + ' registro(s): un registro por guardado, con todos los campos que cambiaron. La bitácora no se edita ni se borra.</p>' : '<div class="ic-tabla-caja"><div class="ic-vacio">Sin registros.</div></div>';
    };
    d.querySelector('#bq').oninput = (e) => { fil.q = e.target.value; pintarB(); };
    d.querySelector('#bt').onchange = (e) => { fil.t = e.target.value; pintarB(); };
    d.querySelector('#bc').onchange = (e) => { fil.com = e.target.checked; pintarB(); };
    pintarB();
  }
})();
