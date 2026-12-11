/* =====================================================================
   Histórico / bitácora por cliente (APP-122 y pestaña «Histórico» de la ficha en Clientes)
   Reúne en una línea de tiempo lo que ya está registrado en las apps, sin copiar datos:
     · Operación (OPE_Actividades): instalaciones, mantenimientos, soporte, capacitaciones… (sin oficina ni ausencias)
     · Seguimiento de casos (OPE_Seguimiento, por Ticket / OS de esas actividades)
     · Actas de entrega (ACT_Actas) · Gestión de Clientes (TAR_Tareas) · Proyectos (PRY_Proyectos)
     · Comercial (solo si o.comercial): cotizaciones (COT_Cotizaciones) e interacciones (COM_Interacciones)
   y el inventario instalado (ACT_Inventario, ver shared/js/inventario.js).
   Cada persona ve solo lo que su cuenta puede leer en SharePoint: si una lista no se puede leer, se omite y se avisa.
   «Ver detalle» abre la ficha de solo lectura de lo finalizado, cancelado o reprogramado (y de notas e interacciones); lo abierto se abre en su app con «Abrir».
   IC.historico.render(caja, empresa, { comercial: bool })
   ===================================================================== */
window.IC = window.IC || {};
IC.historico = (function () {
  const G = IC.graph, U = IC.ui, esc = U.esc;
  const lit = (s) => String(s || '').replace(/'/g, "''");
  const dia = (v) => String(v || '').slice(0, 10);
  const TIPOS = { INS: 'Instalación', MTO: 'Mantenimiento', SPR: 'Soporte presencial', SVS: 'Soporte virtual software', SVH: 'Soporte virtual hardware', IMP: 'Implementación', DES: 'Desarrollo', CAP: 'Capacitación', INV: 'Inventario', OTR: 'Otros' };
  const CATS = [
    ['ope', 'Operación', '#0E76BC'], ['seg', 'Seguimiento de casos', '#5B7FA6'], ['act', 'Actas de entrega', '#159090'], ['tar', 'Gestión de Clientes', '#B7791F'],
    ['pry', 'Proyectos', '#6B4FA0'], ['cot', 'Cotizaciones', '#C9A227'], ['int', 'Interacciones comerciales', '#8A6D1F']
  ];
  const ESTADO_OPE = { PROGRAMADO: 'Programado', CONFIRMADO: 'Confirmado', EJECUTADO: 'Ejecutado', REPROGRAMADO: 'Reprogramado', CANCELADO: 'Cancelado', ESPERA_CLIENTE: 'Espera cliente', ESPERA_INTERNA: 'Espera interna', ESPERA_PROVEEDOR: 'Espera proveedor' };
  const fechaCorta = (d) => { d = dia(d); if (!d) return '—'; const m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']; return Number(d.slice(8, 10)) + ' ' + m[Number(d.slice(5, 7)) - 1] + ' ' + d.slice(0, 4); };
  const mesTxt = (d) => { const m = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']; return m[Number(d.slice(5, 7)) - 1] + ' de ' + d.slice(0, 4); };
  const bonito = (t) => { t = String(t || ''); return /^[A-ZÁÉÍÓÚÑ_ ]+$/.test(t) ? t.charAt(0) + t.slice(1).toLowerCase().replace(/_/g, ' ') : t; };
  const dinero = (n) => (Number(n) ? '$ ' + Math.round(Number(n)).toLocaleString('es-CO') : '');

  async function intentar(nombre, fn, faltan) { try { return await fn(); } catch (e) { faltan.push(nombre); return []; } }

  async function cargar(emp, o) {
    const id = emp.Title, faltan = [];
    const porEmp = (lista, campo) => intentar(lista, () => G.items(lista, { filtro: 'fields/' + (campo || 'empresa_id') + " eq '" + lit(id) + "'", top: 5000 }), faltan);
    const [acts, tecs, actas, tars, prys, cots, ints, inv] = await Promise.all([
      porEmp('OPE_Actividades'), intentar('OPE_Tecnicos', () => G.items('OPE_Tecnicos', { top: 500 }), []), porEmp('ACT_Actas'), porEmp('TAR_Tareas', 'cliente_id'), porEmp('PRY_Proyectos'),
      o.comercial ? porEmp('COT_Cotizaciones') : [], o.comercial ? porEmp('COM_Interacciones') : [],
      intentar('ACT_Inventario', () => IC.inventario.cargar(id, emp.razon_social), faltan)
    ]);
    // Seguimiento de los casos (Ticket / OS) de las actividades del cliente, de 15 en 15
    const casos = [...new Set(acts.map((a) => String(a.ticket_os || '').trim().toUpperCase().replace(/\s+/g, ' ')).filter(Boolean))];
    let segs = [];
    for (let i = 0; i < casos.length; i += 15) {
      const parte = casos.slice(i, i + 15);
      segs = segs.concat(await intentar('OPE_Seguimiento', () => G.items('OPE_Seguimiento', { filtro: parte.map((c) => "fields/caso eq '" + lit(c) + "'").join(' or '), top: 999 }), faltan));
    }
    const tec = (t) => (tecs.find((x) => x.Title === t) || {}).nombre || t || '';
    const ev = [];
    acts.filter((a) => ['OFI', 'AUS'].indexOf(a.tipo) < 0).forEach((a) => ev.push({ cat: 'ope', fecha: dia(a.fecha), tipo: a.tipo, titulo: (TIPOS[a.tipo] || a.tipo || 'Actividad') + (a.equipos ? ' · ' + a.equipos + ' equipo(s)' : ''),
      detalle: [tec(a.tecnico_id), a.sitio, a.sede, a.ciudad, a.ticket_os, a.observaciones].filter(Boolean).join(' · '), estado: ESTADO_OPE[a.estado] || a.estado, ref: a.Title, raw: a, fin: ['EJECUTADO', 'CANCELADO', 'REPROGRAMADO'].indexOf(a.estado) >= 0, enlace: '/ideascontrol/Programacion/#actividades/' + encodeURIComponent(a.Title),
      tono: a.estado === 'EJECUTADO' ? 'ok' : a.estado === 'CANCELADO' || a.estado === 'REPROGRAMADO' ? 'gris' : 'prog' }));
    segs.forEach((s) => ev.push({ cat: 'seg', fecha: dia(s.fecha_hora), titulo: (s.tipo_nota || 'Nota') + ' · caso ' + s.caso, detalle: [s.texto, s.autor].filter(Boolean).join(' · '), ref: s.Title, raw: s, nota: true }));
    actas.forEach((a) => ev.push({ cat: 'act', fecha: dia(a.fecha), titulo: 'Acta ' + a.Title + ' · ' + (a.tipo_trabajo || ''), detalle: [a.tecnico_nombre, a.sede, a.aceptacion, a.firma_cli_nombre ? 'recibió ' + a.firma_cli_nombre : '', a.oc ? 'OC ' + a.oc : ''].filter(Boolean).join(' · '),
      estado: a.estado === 'FIRMADA' ? 'Firmada' : a.estado === 'ANULADA' ? 'Anulada' : 'Borrador', tono: a.estado === 'FIRMADA' ? 'ok' : 'gris', ref: a.Title, raw: a, fin: a.estado === 'FIRMADA' || a.estado === 'ANULADA', enlace: '/ideascontrol/Actas/#acta/' + a.Title, pdf: a.pdf_url }));
    tars.forEach((t) => ev.push({ cat: 'tar', fecha: dia(t.fecha_cierre || t.fecha_apertura || t.fecha_inicio), titulo: t.Title + ' · ' + (t.item || ''), detalle: [t.categoria, t.responsable, String(t.bitacora || '').split('\n')[0]].filter(Boolean).join(' · '),
      estado: t.estado, tono: t.estado === 'Finalizada' ? 'ok' : t.estado === 'Cancelada' ? 'gris' : 'prog', ref: t.Title, raw: t, fin: t.estado === 'Finalizada' || t.estado === 'Cancelada', enlace: '/ideascontrol/Tareas/#tareas/' + encodeURIComponent(t.Title) }));
    prys.forEach((p) => ev.push({ cat: 'pry', fecha: dia(p.inicio || p._creado), titulo: p.Title + ' · ' + (p.nombre || ''), detalle: [p.lider, p.avance != null && p.avance !== '' ? 'avance ' + Math.round(Number(p.avance)) + ' %' : '', p.cierre_estimado ? 'cierre estimado ' + fechaCorta(p.cierre_estimado) : ''].filter(Boolean).join(' · '),
      estado: bonito(p.estado), tono: /CERRAD|FINALIZ/i.test(p.estado || '') ? 'ok' : 'prog', ref: p.Title, raw: p, fin: /CERRAD|FINALIZ/i.test(p.estado || ''), enlace: '/ideascontrol/Proyectos/#p/' + p.Title }));
    cots.forEach((c) => ev.push({ cat: 'cot', fecha: dia(c.fecha), titulo: 'Cotización ' + (c.numero_visible || c.Title) + (c.titulo_seccion ? ' · ' + c.titulo_seccion : ''), detalle: [dinero(c.total), c.contacto_nombre].filter(Boolean).join(' · '),
      estado: bonito(c.estado), tono: /GANAD/i.test(c.estado || '') ? 'ok' : /PERDID|ANULAD/i.test(c.estado || '') ? 'gris' : 'prog', ref: c.Title, enlace: '/ideascontrol/Comercial/#cotizaciones/' + c.Title }));
    ints.forEach((x) => ev.push({ cat: 'int', fecha: dia(x.fecha_hora), titulo: 'Interacción · ' + (x.canal || ''), detalle: [x.notas, x.proxima_accion ? 'próxima: ' + x.proxima_accion : ''].filter(Boolean).join(' · '), ref: x.Title, raw: x, nota: true }));
    ev.forEach((e) => { if (!e.fecha) e.fecha = '0000-00-00'; });
    ev.sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.ref).localeCompare(String(a.ref)));
    ev.forEach((e, i) => { e.i = i; });
    return { ev, acts, actas, tars, prys, cots, inv, tec, faltan: [...new Set(faltan)] };
  }

  // Abrir el detalle: finalizada (o nota de seguimiento / interacción) → ficha de solo lectura aquí mismo;
  // abierta → «Abrir» en su app para editar. Las cotizaciones siguen con su enlace a Comercial, como antes.
  function acciones(e) {
    const pdf = e.pdf ? '<a href="' + esc(e.pdf) + '" target="_blank" rel="noopener">PDF</a>' : '';
    let a = '';
    if (e.cat === 'cot') a = e.enlace ? '<a href="' + esc(e.enlace) + '" target="_blank" rel="noopener">Abrir</a>' : '';
    else if (e.fin || e.nota) a = '<button type="button" class="hst-btn" data-ver="' + e.i + '">Ver detalle' + (e.fin ? ' (solo lectura)' : '') + '</button>';
    else if (e.enlace) a = '<a href="' + esc(e.enlace) + '" target="_blank" rel="noopener">Abrir</a>';
    return a || pdf ? '<div class="hst-l">' + a + pdf + '</div>' : '';
  }
  const CAMPOS = {
    ope: [['Title', 'Actividad'], ['fecha', 'Fecha', 'f'], ['tipo', 'Tipo', 'tipo'], ['estado', 'Estado', 'ope'], ['tecnico_id', 'Técnico responsable', 'tec'], ['proveedor', 'Ejecutó (proveedor)'],
      ['cliente', 'Cliente'], ['sitio', 'Sitio / cliente final'], ['sede', 'Sede'], ['direccion', 'Dirección'], ['ciudad', 'Ciudad'], ['hora_inicio', 'Hora inicio'], ['equipos', 'Equipos'],
      ['ticket_os', 'Ticket / OS'], ['observaciones', 'Observaciones', 'm'], ['motivo_cambio', 'Motivo del cambio', 'm']],
    seg: [['caso', 'Caso'], ['fecha_hora', 'Fecha', 'f'], ['tipo_nota', 'Tipo de nota'], ['autor', 'Autor'], ['texto', 'Nota', 'm']],
    act: [['Title', 'Acta'], ['fecha', 'Fecha', 'f'], ['tipo_trabajo', 'Tipo de trabajo'], ['estado', 'Estado', 'b'], ['cliente', 'Cliente'], ['sede', 'Sede'], ['ciudad', 'Ciudad'], ['direccion', 'Dirección'],
      ['tecnico_nombre', 'Técnico'], ['proveedor', 'Ejecutó (proveedor)'], ['oc', 'OC'], ['ticket_os', 'Ticket / OS'], ['motivo', 'Motivo', 'm'], ['resumen', 'Resumen', 'm'], ['actividades', 'Actividades', 'm'],
      ['resultado', 'Resultado', 'm'], ['recomendaciones', 'Recomendaciones', 'm'], ['pendientes', 'Pendientes', 'm'], ['obs_cliente', 'Observaciones del cliente', 'm'], ['aceptacion', 'Aceptación'],
      ['firma_cli_nombre', 'Recibió'], ['firma_cli_cargo', 'Cargo'], ['firmada_en', 'Firmada el', 'f'], ['anulada_motivo', 'Motivo de anulación', 'm']],
    tar: [['Title', 'Tarea'], ['item', 'Ítem'], ['descripcion', 'Descripción', 'm'], ['plan', 'Plan'], ['categoria', 'Categoría'], ['responsable', 'Responsable'], ['prioridad', 'Prioridad'], ['estado', 'Estado'],
      ['fecha_apertura', 'Apertura', 'f'], ['fecha_inicio', 'Inicio', 'f'], ['fecha_limite', 'Fecha límite', 'f'], ['fecha_cierre', 'Cierre', 'f'], ['progreso', 'Progreso'], ['bitacora', 'Bitácora', 'm']],
    pry: [['Title', 'Proyecto'], ['nombre', 'Nombre'], ['descripcion', 'Descripción', 'm'], ['cliente', 'Cliente'], ['lider', 'Líder'], ['os_numero', 'OS'], ['inicio', 'Inicio', 'f'], ['cierre_estimado', 'Cierre estimado', 'f'],
      ['estado', 'Estado', 'b'], ['avance', 'Avance (%)'], ['alcance', 'Alcance', 'm'], ['entregables', 'Entregables', 'm']],
    int: [['fecha_hora', 'Fecha', 'f'], ['canal', 'Canal'], ['resultado', 'Resultado'], ['notas', 'Notas', 'm'], ['proxima_accion', 'Próxima acción'], ['fecha_proxima', 'Fecha próxima', 'f']]
  };
  function verDetalle(e, d) {
    if (!e || !e.raw) return;
    const r = e.raw, cat = CATS.find((c) => c[0] === e.cat);
    const val = (c) => {
      const v = r[c[0]]; if (v === null || v === undefined || v === '') return '';
      if (c[2] === 'f') return fechaCorta(v);
      if (c[2] === 'tipo') return TIPOS[v] || v;
      if (c[2] === 'ope') return ESTADO_OPE[v] || v;
      if (c[2] === 'tec') return d.tec(v);
      if (c[2] === 'b') return bonito(v);
      return String(v);
    };
    const filas = (CAMPOS[e.cat] || []).map((c) => [c, val(c)]).filter((x) => x[1] !== '');
    const html = '<div class="ic-form">' + (e.fin ? '<p class="hst-ro">Solo lectura: ' + (e.cat === 'act' ? 'el acta está ' + esc(String(e.estado).toLowerCase()) : 'está ' + esc(String(e.estado || 'finalizada').toLowerCase())) + '.</p>' : '') +
      '<table class="ic-tabla hst-det"><tbody>' + filas.map(([c, v]) => '<tr><th>' + esc(c[1]) + '</th><td' + (c[2] === 'm' ? ' class="m"' : '') + '>' + esc(v) + '</td></tr>').join('') + '</tbody></table>' +
      '<div class="ic-acciones">' + (e.pdf ? '<a class="ic-btn sec" href="' + esc(e.pdf) + '" target="_blank" rel="noopener">Ver PDF</a>' : '') + '<button type="button" class="ic-btn" id="hstCerrar">Cerrar</button></div></div>';
    U.modal(cat[1] + ' · ' + (e.ref || ''), html, (m) => { m.querySelector('#hstCerrar').onclick = U.cerrarModal; });
  }

  function render(caja, emp, o) {
    o = o || {};
    caja.innerHTML = '<div class="ic-vacio" style="padding:24px">Cargando el histórico de ' + esc(emp.razon_social) + '…</div>';
    cargar(emp, o).then((d) => pintar(caja, emp, o, d)).catch((e) => { caja.innerHTML = '<div class="ic-alerta">No se pudo cargar el histórico: ' + esc(U.mensajeError(e)) + '</div>'; });
  }

  function pintar(caja, emp, o, d) {
    const hoy = new Date().toISOString().slice(0, 10);
    const ej = (t) => d.acts.filter((a) => a.tipo === t && a.estado === 'EJECUTADO').length;
    const soporte = d.acts.filter((a) => ['SPR', 'SVS', 'SVH'].indexOf(a.tipo) >= 0 && a.estado === 'EJECUTADO').length;
    const activos = d.inv.filter((x) => x.estado !== 'RETIRADO');
    const ult = (t) => { const x = d.acts.filter((a) => a.tipo === t && a.estado === 'EJECUTADO').map((a) => dia(a.fecha)).sort().pop(); return x ? fechaCorta(x) : '—'; };
    const prox = d.acts.filter((a) => dia(a.fecha) >= hoy && ['PROGRAMADO', 'CONFIRMADO'].indexOf(a.estado) >= 0 && ['OFI', 'AUS'].indexOf(a.tipo) < 0).sort((a, b) => dia(a.fecha).localeCompare(dia(b.fecha)))[0];
    const tarjetas = [
      ['Instalaciones', ej('INS'), 'última ' + ult('INS')], ['Mantenimientos', ej('MTO'), 'último ' + ult('MTO')], ['Soporte', soporte, 'presencial y virtual'],
      ['Actas firmadas', d.actas.filter((a) => a.estado === 'FIRMADA').length, d.actas.filter((a) => a.estado === 'BORRADOR').length + ' en borrador'],
      ['Tareas abiertas', d.tars.filter((t) => ['Finalizada', 'Cancelada'].indexOf(t.estado) < 0).length, d.tars.length + ' en total'],
      ['Equipos instalados', activos.length, d.inv.length - activos.length ? (d.inv.length - activos.length) + ' retirados' : 'inventario']
    ];
    if (o.comercial) tarjetas.push(['Cotizaciones', d.cots.length, d.cots.filter((c) => /GANAD/i.test(c.estado || '')).length + ' ganadas']);
    const usadas = CATS.filter((c) => d.ev.some((e) => e.cat === c[0]));
    caja.innerHTML =
      (d.faltan.length ? '<div class="ic-alerta chica">Tu cuenta no puede leer: ' + esc(d.faltan.join(', ')) + '. Esa información no aparece en el histórico.</div>' : '') +
      (prox ? '<div class="hst-prox">Próxima actividad: <b>' + esc(TIPOS[prox.tipo] || prox.tipo) + '</b> el ' + esc(fechaCorta(prox.fecha)) + (prox.ticket_os ? ' · ' + esc(prox.ticket_os) : '') + '</div>' : '') +
      '<div class="hst-kpis">' + tarjetas.map((t) => '<div class="hst-kpi"><b>' + t[1] + '</b><span>' + esc(t[0]) + '</span><small>' + esc(t[2]) + '</small></div>').join('') + '</div>' +
      '<div class="hst-tabs" role="tablist"><button class="on" data-tab="bit">Bitácora (' + d.ev.length + ')</button><button data-tab="inv">Inventario instalado (' + activos.length + ')</button></div>' +
      '<div id="hstBit"><div class="hst-filtros">' + usadas.map((c) => '<label class="hst-chip" style="--c:' + c[2] + '"><input type="checkbox" data-cat="' + c[0] + '" checked>' + esc(c[1]) + ' <small>' + d.ev.filter((e) => e.cat === c[0]).length + '</small></label>').join('') +
        '<input type="search" id="hstQ" placeholder="Buscar en la bitácora…"></div><div id="hstLista"></div></div>' +
      '<div id="hstInv" hidden></div>';
    const lista = caja.querySelector('#hstLista'), q = caja.querySelector('#hstQ');
    const color = {}; CATS.forEach((c) => { color[c[0]] = c; });
    const filtrar = () => {
      const on = new Set([...caja.querySelectorAll('[data-cat]')].filter((x) => x.checked).map((x) => x.dataset.cat)), t = U.norm(q.value);
      const ev = d.ev.filter((e) => on.has(e.cat) && (!t || U.norm([e.titulo, e.detalle, e.estado, e.ref].join(' ')).indexOf(t) >= 0));
      if (!ev.length) { lista.innerHTML = '<div class="ic-vacio" style="padding:20px">' + (d.ev.length ? 'Nada coincide con el filtro.' : 'Todavía no hay registros de este cliente en las apps.') + '</div>'; return; }
      let mes = '', h = '';
      ev.slice(0, 600).forEach((e) => {
        const m = e.fecha === '0000-00-00' ? 'Sin fecha' : e.fecha.slice(0, 7);
        if (m !== mes) { mes = m; h += '<h3 class="hst-mes">' + (m === 'Sin fecha' ? m : mesTxt(e.fecha)) + (e.fecha > hoy ? ' · programado' : '') + '</h3>'; }
        const c = color[e.cat];
        h += '<div class="hst-ev" style="--c:' + c[2] + '"><div class="hst-f">' + esc(e.fecha === '0000-00-00' ? '—' : fechaCorta(e.fecha)) + '</div><div class="hst-c"><div class="hst-t"><span class="hst-cat">' + esc(c[1]) + '</span>' + esc(e.titulo) +
          (e.estado ? ' <span class="hst-est ' + (e.tono || '') + '">' + esc(e.estado) + '</span>' : '') + '</div>' + (e.detalle ? '<div class="hst-d">' + esc(e.detalle) + '</div>' : '') +
          acciones(e) + '</div></div>';
      });
      if (ev.length > 600) h += '<div class="ic-vacio">Se muestran los 600 registros más recientes. Usa los filtros o la búsqueda.</div>';
      lista.innerHTML = h;
      lista.querySelectorAll('[data-ver]').forEach((b) => { b.onclick = () => verDetalle(d.ev[+b.dataset.ver], d); });
    };
    caja.querySelectorAll('[data-cat]').forEach((x) => { x.onchange = filtrar; }); q.oninput = filtrar; filtrar();
    // Inventario
    const zi = caja.querySelector('#hstInv');
    zi.innerHTML = (d.inv.length ? '<div class="hst-inv-acc"><button class="ic-btn sec chico" id="hstXls">⬇ Descargar inventario (Excel)</button></div>' +
      '<div class="ic-tabla-caja"><table class="ic-tabla"><thead><tr><th>Equipo</th><th>Código</th><th>Fabricante / modelo</th><th>Serial</th><th>Sede</th><th>Ubicación</th><th>Instalado</th><th>Acta</th><th>Estado</th></tr></thead><tbody>' +
      d.inv.map((x) => '<tr' + (x.estado === 'RETIRADO' ? ' style="opacity:.55"' : '') + '><td><b>' + esc(x.equipo) + '</b></td><td>' + esc(x.codigo_producto || '') + '</td><td>' + esc(x.modelo || '') + '</td><td>' + esc(x.serial || '') + '</td><td>' + esc(x.sede || '') + '</td><td>' + esc(x.ubicacion || '') + '</td><td>' + esc(fechaCorta(x.fecha_instalacion)) + '</td>' +
        '<td><a href="/ideascontrol/Actas/#acta/' + esc(x.acta_id) + '" target="_blank" rel="noopener">' + esc(x.acta_id) + '</a></td><td>' + (x.estado === 'RETIRADO' ? 'Retirado' : 'Activo') + '</td></tr>').join('') + '</tbody></table></div>'
      : '<div class="ic-vacio" style="padding:20px">Sin equipos en el inventario. Se agregan solos al firmar las actas de instalación.</div>');
    const bx = zi.querySelector('#hstXls');
    if (bx) bx.onclick = (e) => U.conCarga(e.currentTarget, async () => { const b = await IC.inventario.excel(emp, d.inv); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = IC.inventario.nombreArchivo(emp); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }).catch((er) => U.aviso(U.mensajeError(er), 'err', 8000));
    caja.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { caja.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b)); caja.querySelector('#hstBit').hidden = b.dataset.tab !== 'bit'; zi.hidden = b.dataset.tab !== 'inv'; }; });
  }

  return { render, cargar };
})();
