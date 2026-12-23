/* =====================================================================
   APP-106 · Programación — Bitácora de la tarea de cada actividad
   La tarea es la unidad de seguimiento: si la actividad tiene tarea (Gestión de Clientes o Proyectos), este panel
   muestra y escribe la bitácora única de esa tarea (librería común shared/js/bitacora.js). Cada nota queda con
   «Visita PRG-…» como origen.
   Actividades anteriores sin tarea: se conserva el seguimiento por caso de siempre (abajo).
   Cada comentario es un registro nuevo en OPE_Seguimiento: fecha y hora, autor, tipo de nota y texto.
   No se editan ni se borran: se acumulan como histórico.
   Sin tarea, el «caso» es el Ticket / OS de la actividad; si no tiene, el código de la actividad (PRG-…).
   Así, una visita, la instalación y el soporte posterior con el mismo Ticket / OS comparten un solo hilo.
   ===================================================================== */
(function () {
  const U = IC.ui, G = IC.graph, esc = U.esc;
  const LISTA = 'OPE_Seguimiento';
  const TIPOS_NOTA = ['Avance', 'Novedad', 'Contacto con el cliente', 'Pendiente', 'Solución', 'Cierre'];
  const COLOR = { 'Avance': 'azul', 'Novedad': 'dorado', 'Contacto con el cliente': 'teal', 'Pendiente': 'rojo', 'Solución': 'verde', 'Cierre': 'gris' };

  const claveCaso = (a) => { const t = String(a.ticket_os || '').trim().toUpperCase().replace(/\s+/g, ' '); return t || a.Title; };
  const lit = (s) => String(s).replace(/'/g, "''");

  async function leer(a) {
    const caso = claveCaso(a);
    const [porCaso, porAct] = await Promise.all([
      G.items(LISTA, { filtro: "fields/caso eq '" + lit(caso) + "'", top: 999 }),
      caso === a.Title ? Promise.resolve([]) : G.items(LISTA, { filtro: "fields/actividad_id eq '" + lit(a.Title) + "'", top: 999 })
    ]);
    const vistos = new Set(), out = [];
    porCaso.concat(porAct).forEach((x) => { if (!vistos.has(x.Title)) { vistos.add(x.Title); out.push(x); } });
    return out.sort((x, y) => String(y.fecha_hora || '').localeCompare(String(x.fecha_hora || '')));
  }
  const faltaLista = (e) => /OPE_Seguimiento|not found|no se encontr|itemNotFound|404/i.test(String((e && e.message) || e));

  function itemHtml(x, a) {
    const otra = x.actividad_id && x.actividad_id !== a.Title;
    return '<li class="seg-item"><span class="seg-punto ' + (COLOR[x.tipo_nota] || 'azul') + '"></span><div class="seg-cab">' +
      '<b>' + esc(x.autor || x.autor_email || '—') + '</b><span>' + esc(U.fmt.fechaHora(x.fecha_hora)) + '</span>' +
      (x.tipo_nota ? '<span class="seg-tag ' + (COLOR[x.tipo_nota] || 'azul') + '">' + esc(x.tipo_nota) + '</span>' : '') +
      (otra ? '<span class="seg-ref" title="Comentario hecho en otra actividad del mismo caso">' + esc(x.actividad_id) + '</span>' : '') + '</div>' +
      '<div class="seg-texto">' + esc(x.texto || '').replace(/\n/g, '<br>') + '</div></li>';
  }

  // ---------- Actividad con tarea: la bitácora única de la tarea ----------
  async function montarTarea(panel, a) {
    const B = IC.bitacora, clave = a.tar_id || a.pry_tarea, esPry = !a.tar_id;
    const [pryId, pryTa] = esPry ? String(clave).split('#') : ['', ''];
    panel.querySelector('.seg-titulo h3').textContent = 'Bitácora de la tarea';
    panel.querySelector('#segCaso').innerHTML = (esPry ? 'Tarea de proyecto <b>' + esc(pryTa || clave) + '</b> · ' + esc(pryId) : 'Tarea <b>' + esc(clave) + '</b>') +
      ' <span class="sec">(la misma bitácora de ' + (esPry ? 'Proyectos' : 'Gestión de Clientes') + ': lo que escriba aquí queda en la tarea)</span>';
    const lista = panel.querySelector('#segLista'), filtro = panel.querySelector('#segFiltro'), cuenta = panel.querySelector('#segCuenta');
    let todos = [], aviso = '';
    const mostrar = () => {
      const l = todos.filter((x) => !filtro.value || x.tipo === filtro.value);
      cuenta.textContent = todos.length ? todos.length + ' nota' + (todos.length === 1 ? '' : 's') + (filtro.value ? ' · ' + l.length + ' de tipo «' + filtro.value + '»' : '') : '';
      lista.innerHTML = (aviso ? '<li class="ic-alerta chica">' + esc(aviso) + '</li>' : '') + (l.length ? l.map((x) => B.itemHtml(x, 'seg', { ocultarOrigen: (n) => n.origen === 'Visita ' + a.Title })).join('')
        : '<li class="ic-vacio">' + (todos.length ? 'No hay notas de ese tipo.' : 'Aún no hay notas en esta tarea.') + '</li>');
    };
    filtro.onchange = mostrar;
    ampliable(panel, '✕ Volver a la actividad');
    async function pintar() {
      try {
        let texto = '', acts = [a.Title], extra = [];
        if (esPry) { try { extra = await B.notasProyecto(pryId, pryTa); } catch (e) { /* sin acceso a Proyectos: solo la bitácora única */ } }
        else {
          const t = (await G.items('TAR_Tareas', { filtro: "fields/Title eq '" + lit(clave) + "'", top: 1 }))[0];
          if (t) { texto = t.bitacora || ''; acts = acts.concat(String(t.agenda || '').split(/[;,\s]+/)); }
        }
        todos = await B.leer(clave, { actividades: acts, texto, extra }); aviso = todos.aviso || '';
        mostrar();
      } catch (e) { lista.innerHTML = '<li class="ic-alerta chica">' + esc(B.explicar(e)) + '</li>'; }
    }
    const btn = panel.querySelector('#segAgregar'), txt = panel.querySelector('#segTexto');
    btn.onclick = () => {
      const texto = txt.value.trim();
      if (!texto) { U.aviso('Escriba el comentario.', 'warn'); txt.focus(); return; }
      const tipo = panel.querySelector('#segTipo').value;
      U.conCarga(btn, async () => {
        try {
          await B.agregar({ tarea_id: clave, tipo, texto, origen: 'Visita ' + a.Title, actividad_id: a.Title, caso: claveCaso(a), cliente: [a.cliente, a.sitio].filter(Boolean).join(' · ') });
          txt.value = '';
          U.aviso('Nota agregada a la bitácora de ' + (esPry ? pryTa : clave) + '.', 'ok');
          if (!esPry) { try { await B.anotarEnTarea(clave, B.linea(tipo, texto)); } catch (e) { U.aviso('La nota quedó en la bitácora, pero no en el resumen de la tarea ' + clave + ': ' + U.mensajeError(e), 'warn', 9000); } }
          await pintar();
        } catch (e) { U.aviso(e.message || U.mensajeError(e), 'err', 9000); }
      });
    };
    txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) btn.click(); });
    await pintar();
  }
  // «Ampliar» la bitácora a pantalla completa (Esc para volver)
  function ampliable(panel, textoVolver) {
    const amp = panel.querySelector('#segAmpliar');
    const salirGrande = (e) => { if (e.key === 'Escape' && panel.classList.contains('grande')) { e.stopPropagation(); alternar(); } };
    function alternar() {
      const g = panel.classList.toggle('grande');
      amp.textContent = g ? textoVolver : '⤢ Ampliar';
      if (g) { document.addEventListener('keydown', salirGrande, true); panel.querySelector('#segTexto').focus(); } else document.removeEventListener('keydown', salirGrande, true);
    }
    amp.onclick = alternar;
  }

  // Panel dentro de la ventana de la actividad
  App.seguimiento = {
    claveCaso, leer,
    // Bitácora: escribir arriba (texto a todo el ancho) y el historial debajo, con filtro por tipo y «Ampliar» a pantalla completa.
    html: () => '<div class="seg-panel" id="segPanel"><div class="seg-titulo"><h3>Seguimiento del caso</h3><span id="segCaso" class="seg-caso"></span>' +
      '<button type="button" class="ic-btn sec chico seg-ampliar" id="segAmpliar" title="Ver la bitácora en pantalla completa">⤢ Ampliar</button></div>' +
      '<div class="seg-nuevo"><textarea id="segTexto" rows="4" placeholder="Escriba el comentario (avance, novedad, llamada, pendiente…). Queda con su nombre, la fecha y la hora. Ctrl + Enter para agregarlo."></textarea>' +
      '<div class="seg-nuevo-pie"><label>Tipo de nota <select id="segTipo">' + TIPOS_NOTA.map((t) => '<option>' + esc(t) + '</option>').join('') + '</select></label>' +
      '<button type="button" class="ic-btn" id="segAgregar">Agregar comentario</button></div></div>' +
      '<div class="seg-hist"><span id="segCuenta" class="seg-cuenta"></span><select id="segFiltro" aria-label="Filtrar por tipo"><option value="">Todos los tipos</option>' + TIPOS_NOTA.map((t) => '<option>' + esc(t) + '</option>').join('') + '</select></div>' +
      '<ul class="seg-lista" id="segLista"><li class="ic-vacio">Cargando el historial…</li></ul></div>',

    async montar(cuerpo, a) {
      const panel = cuerpo.querySelector('#segPanel'); if (!panel) return;
      if (a.tar_id || a.pry_tarea) return montarTarea(panel, a);
      const caso = claveCaso(a);
      panel.querySelector('#segCaso').innerHTML = caso === a.Title ? 'Caso: <b>' + esc(caso) + '</b> <span class="sec">(sin Ticket / OS: el historial es de esta actividad)</span>'
        : 'Ticket / OS: <b>' + esc(caso) + '</b> <span class="sec">(incluye las otras actividades con el mismo Ticket / OS)</span>';
      const lista = panel.querySelector('#segLista'), filtro = panel.querySelector('#segFiltro'), cuenta = panel.querySelector('#segCuenta');
      let todos = [];
      const mostrar = () => {
        const l = todos.filter((x) => !filtro.value || x.tipo_nota === filtro.value);
        cuenta.textContent = todos.length ? todos.length + ' comentario' + (todos.length === 1 ? '' : 's') + (filtro.value ? ' · ' + l.length + ' de tipo «' + filtro.value + '»' : '') : '';
        lista.innerHTML = l.length ? l.map((x) => itemHtml(x, a)).join('') : '<li class="ic-vacio">' + (todos.length ? 'No hay comentarios de ese tipo.' : 'Aún no hay comentarios en este caso.') + '</li>';
      };
      filtro.onchange = mostrar;
      ampliable(panel, '✕ Volver a la actividad');
      async function pintar() {
        try {
          todos = await leer(a);
          mostrar();
        } catch (e) {
          lista.innerHTML = '<li class="ic-alerta chica">' + (faltaLista(e) ? 'Falta crear la lista del seguimiento: abra el instalador de la Programación y dé clic en «Crear estructura» y luego en «Aplicar permisos».' : esc(U.mensajeError(e))) + '</li>';
        }
      }
      const btn = panel.querySelector('#segAgregar'), txt = panel.querySelector('#segTexto');
      btn.onclick = () => {
        const texto = txt.value.trim();
        if (!texto) { U.aviso('Escriba el comentario.', 'warn'); txt.focus(); return; }
        U.conCarga(btn, async () => {
          try {
            const n = await G.siguiente('SEG', 1);
            const reg = { Title: 'SEG-' + Ope.pad(n, 6), caso, actividad_id: a.Title, fecha_hora: new Date().toISOString(), autor: App.usuario.nombre, autor_email: App.usuario.email,
              tipo_nota: panel.querySelector('#segTipo').value, texto, cliente: [a.cliente, a.sitio].filter(Boolean).join(' · ') };
            await G.crear(LISTA, reg);
            txt.value = '';
            U.aviso('Comentario agregado al seguimiento.', 'ok');
            await pintar();
          } catch (e) { U.aviso(faltaLista(e) ? 'Falta crear la lista del seguimiento (instalador › «Crear estructura»).' : U.mensajeError(e), 'err', 8000); }
        });
      };
      txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) btn.click(); });
      await pintar();
    }
  };
})();
