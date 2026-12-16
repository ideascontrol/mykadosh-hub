/* =====================================================================
   APP-101 · Comercial — Cotizaciones (Etapa 2)
   Rutas: #cotizar (atajo a nueva) · #cotizaciones · #cotizaciones/nueva
          #cotizaciones/COT-000001 · #cotizaciones/COT-000001/editar
   Listas: COT_Cotizaciones · COT_Detalle · COT_CotizacionCondiciones
   Reglas:
   - Número visible: INICIALES + AAAA + NNNN, un solo consecutivo para toda IC por año
     (secuencia CV[AAAA], inicia en el parámetro CONSECUTIVO_INICIAL_[AAAA]). Revisiones: -R1, -R2…
   - Al guardar se copian (congelan) los datos del cliente, las líneas y las condiciones ya resueltas.
   - Descuento sobre el tope: solo se avisa y se marca requiere_aprobacion (la aprobación formal es Etapa 3).
   - BORRADOR se edita. Con PDF generado pero sin enviar (LISTA_PARA_ENVIO), «Editar» la reabre como
     borrador con el mismo número y fecha de hoy; el PDF nuevo reemplaza al anterior en SharePoint.
     Ya enviada (ENVIADA / EN_NEGOCIACION / vencida), «Editar» crea la revisión -R1, -R2… porque el
     cliente ya tiene ese número. GANADA, PERDIDA, ANULADA y REEMPLAZADA no se editan.
   ===================================================================== */
(function () {
  const U = IC.ui, G = IC.graph, esc = U.esc;
  const pad = (n, w) => String(n).padStart(w, '0');
  const T = () => window.ICTextos;
  const ICO_BUSCAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

  const ESTADOS = {
    BORRADOR: ['Borrador', 'e-borrador'], PENDIENTE_APROBACION: ['Pendiente de aprobación', 'e-negociacion'], LISTA_PARA_ENVIO: ['Lista para enviar', 'e-lista'],
    ENVIADA: ['Enviada', 'e-enviada'], EN_NEGOCIACION: ['En negociación', 'e-negociacion'], GANADA: ['Ganada', 'e-ganada'], PERDIDA: ['Perdida', 'e-perdida'],
    VENCIDA: ['Vencida', 'e-vencida'], REEMPLAZADA: ['Reemplazada', 'e-cerrada'], ANULADA: ['Anulada', 'e-cerrada']
  };
  // Motivos antiguos (columna de opción motivo_perdida). Los vigentes salen de COT_MotivosPerdida (Administración).
  const MOTIVOS = [['PRECIO', 'Precio'], ['COMPETENCIA', 'Eligió a la competencia'], ['SIN_PRESUPUESTO', 'Sin presupuesto'], ['SIN_RESPUESTA', 'Sin respuesta del cliente'], ['OTRO', 'Otro']];
  const LINEAS = [['TODAS', 'General'], ['VENTA_HW', 'Venta de equipos'], ['LICENCIA', 'Licencias'], ['SAAS', 'SaaS (suscripción)'], ['ALQUILER_HW', 'Alquiler de equipos'], ['SOPORTE', 'Contratos de soporte'], ['LATAM', 'Clientes de Latinoamérica']];

  // D.motivos = null mientras no exista la lista COT_MotivosPerdida (el Instalador no se ha vuelto a ejecutar).
  // Cuando existe, también existen las columnas linea_negocio, motivo_perdida_id y comentario_perdida.
  const D = { cotizaciones: [], params: {}, condiciones: [], festivos: new Set(), motivos: null, cargado: 0 };
  const filtro = { texto: '', estado: 'ABIERTAS', comercial: '', anio: String(new Date().getFullYear()) };

  // ---------- Utilidades ----------
  const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); };
  const sf = (v) => (v ? String(v).slice(0, 10) : '');
  const yo = () => App.usuario.usuario_id;
  const usuario = (id) => (App.usuarios || []).find((u) => u.Title === id) || {};
  const dinero = (v, m) => m === 'USD' ? 'US$ ' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : U.fmt.cop(v);
  const redondear = (x, m) => m === 'USD' ? Math.round(Number(x || 0) * 100) / 100 : Math.round(Number(x || 0));
  const num = (v) => { const s = String(v === undefined || v === null ? '' : v).trim().replace(/\s/g, ''); if (s === '') return NaN; return Number(s.indexOf(',') >= 0 && s.indexOf('.') < 0 ? s.replace(',', '.') : s.replace(/,/g, '')); };
  const param = (k) => D.params[k];
  const ivaPct = () => Math.round(Number(param('IVA_PORCENTAJE') || 0) * 10000) / 100;
  const topePct = () => Math.round(Number(param('DESCUENTO_TOPE') || 0) * 10000) / 100;
  const empresaDe = (id) => App.empresas.datos.empresas.find((e) => e.Title === id);
  const productoDe = (id) => App.productos.datos.productos.find((p) => p.Title === id);

  // Fecha + N días hábiles (sin sábados, domingos ni festivos de SYS_Festivos)
  function sumarHabiles(fecha, n) {
    const d = new Date(fecha + 'T12:00:00'); let c = 0;
    while (c < n) {
      d.setDate(d.getDate() + 1);
      const s = d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2);
      if (d.getDay() !== 0 && d.getDay() !== 6 && !D.festivos.has(s)) c++;
    }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2);
  }
  // Estado que se muestra: las enviadas o listas cuya vigencia ya pasó se ven como Vencidas
  const estadoVisible = (c) => (['LISTA_PARA_ENVIO', 'ENVIADA', 'EN_NEGOCIACION'].indexOf(c.estado) >= 0 && sf(c.fecha_vencimiento) && sf(c.fecha_vencimiento) < hoy()) ? 'VENCIDA' : c.estado;
  const tagEstado = (c) => { const e = ESTADOS[estadoVisible(c)] || [c.estado, 'e-cerrada']; return '<span class="ic-tag ' + e[1] + '">' + e[0] + '</span>'; };
  const puedeEditar = (c) => c.estado === 'BORRADOR' && (App.usuario.es_admin || c.comercial_id === yo());
  const auditar = (registro, accion, antes, despues) => App.admin && App.admin.auditar ? App.admin.auditar('COTIZACION', registro, accion, antes, despues) : null;

  async function cargar(forzar) {
    if (!forzar && D.cargado && Date.now() - D.cargado < 60000) return;
    const r = await Promise.all([G.items('COT_Cotizaciones', { top: 5000 }), G.items('SYS_Parametros'), G.items('COT_Condiciones'), G.items('SYS_Festivos'),
      App.empresas.cargar(forzar), App.productos.cargar(forzar), G.items('COT_MotivosPerdida').catch(() => null)]);
    D.cotizaciones = r[0].sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')) || String(b.numero_visible || '').localeCompare(String(a.numero_visible || '')));
    D.params = {}; r[1].filter((p) => !p.app_id || p.app_id === CFG.app.id).forEach((p) => { D.params[p.Title] = p.valor; });
    D.condiciones = r[2]; D.festivos = new Set(r[3].map((f) => sf(f.fecha)));
    D.motivos = r[6] ? r[6].sort((a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99)) : null;
    D.cargado = Date.now();
  }
  const leerDetalle = (id) => G.items('COT_Detalle', { filtro: "fields/cotizacion_id eq '" + id + "'" }).then((x) => x.sort((a, b) => Number(a.linea) - Number(b.linea)));
  const leerConds = (id) => G.items('COT_CotizacionCondiciones', { filtro: "fields/cotizacion_id eq '" + id + "'" }).then((x) => x.sort((a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99)));

  // =====================================================================
  // ENRUTADOR
  // =====================================================================
  App.vistas['cotizar'] = () => { location.hash = '#cotizaciones/nueva'; };
  App.vistas['cotizaciones'] = async function (c) {
    const partes = (location.hash || '').replace(/^#/, '').split('/');
    c.innerHTML = '<div class="ic-form" style="text-align:center"><div class="ic-spinner"></div>Cargando cotizaciones…</div>';
    try {
      await cargar();
      if (partes[1] === 'nueva') return vistaForm(c, null);
      if (partes[1] && partes[2] === 'editar') return await vistaForm(c, D.cotizaciones.find((x) => x.Title === partes[1]));
      if (partes[1]) return await vistaFicha(c, partes[1]);
      return vistaLista(c);
    } catch (e) {
      console.error(e);
      c.innerHTML = '<a class="ic-volver" href="#">← Menú principal</a><div class="ic-form"><b>No se pudieron cargar las cotizaciones.</b><p>' + esc(U.mensajeError(e)) + '</p><button class="ic-btn" onclick="location.reload()">Reintentar</button></div>';
    }
  };

  // =====================================================================
  // LISTA
  // =====================================================================
  function vistaLista(c) {
    const anios = Array.from(new Set(D.cotizaciones.map((x) => sf(x.fecha).slice(0, 4)).filter(Boolean).concat([String(new Date().getFullYear())]))).sort().reverse();
    const comerciales = (App.usuarios || []).filter((u) => D.cotizaciones.some((x) => x.comercial_id === u.Title));
    c.innerHTML = '<a class="ic-volver" href="#">← Menú principal</a>' +
      '<div class="ic-barra"><div><h1 class="ic-titulo">Cotizaciones</h1><p class="ic-subtitulo" style="margin:0">Todas las cotizaciones de Ideas Control</p></div><div class="espacio"></div>' +
      '<a class="ic-btn" href="#cotizaciones/nueva">+ Nueva cotización</a></div>' +
      '<div class="ic-filtros"><div class="ic-buscar">' + ICO_BUSCAR + '<input id="fTexto" type="search" placeholder="Buscar por número, cliente o NIT" value="' + esc(filtro.texto) + '"></div>' +
      '<select id="fEstado"><option value="ABIERTAS">Abiertas</option><option value="">Todos los estados</option>' + Object.keys(ESTADOS).map((k) => '<option value="' + k + '">' + ESTADOS[k][0] + '</option>').join('') + '</select>' +
      '<select id="fComercial"><option value="">Todos los comerciales</option>' + comerciales.map((u) => '<option value="' + esc(u.Title) + '">' + esc(u.nombre) + '</option>').join('') + '</select>' +
      '<select id="fAnio"><option value="">Todos los años</option>' + anios.map((a) => '<option value="' + a + '">' + a + '</option>').join('') + '</select></div>' +
      '<div class="ic-kpis" id="kpis" style="margin-bottom:14px"></div><p class="ic-conteo" id="conteo"></p><div class="ic-tabla-caja" id="tabla"></div>';
    U.$('#fEstado', c).value = filtro.estado; U.$('#fComercial', c).value = filtro.comercial; U.$('#fAnio', c).value = filtro.anio;
    U.$('#fTexto', c).oninput = (e) => { filtro.texto = e.target.value; pintarLista(c); };
    U.$('#fEstado', c).onchange = (e) => { filtro.estado = e.target.value; pintarLista(c); };
    U.$('#fComercial', c).onchange = (e) => { filtro.comercial = e.target.value; pintarLista(c); };
    U.$('#fAnio', c).onchange = (e) => { filtro.anio = e.target.value; pintarLista(c); };
    pintarLista(c);
  }
  function pintarLista(c) {
    const t = U.norm(filtro.texto);
    const base = D.cotizaciones.filter((x) => (!filtro.anio || sf(x.fecha).startsWith(filtro.anio)) && (!filtro.comercial || x.comercial_id === filtro.comercial));
    const abierta = (x) => ['BORRADOR', 'PENDIENTE_APROBACION', 'LISTA_PARA_ENVIO', 'ENVIADA', 'EN_NEGOCIACION'].indexOf(estadoVisible(x)) >= 0;
    const lista = base.filter((x) => (filtro.estado === 'ABIERTAS' ? abierta(x) : !filtro.estado || estadoVisible(x) === filtro.estado) &&
      (!t || U.norm([x.numero_visible, x.cliente_razon_social, x.cliente_nit, x.contacto_nombre, x.oc].join(' ')).includes(t)));
    const sum = (arr) => arr.reduce((s, x) => s + (x.moneda === 'USD' ? Number(x.total || 0) * Number(x.trm_referencia || 0) : Number(x.total || 0)), 0);
    const ganadas = base.filter((x) => x.estado === 'GANADA'), cerradas = base.filter((x) => ['GANADA', 'PERDIDA'].indexOf(x.estado) >= 0);
    U.$('#kpis', c).innerHTML = kpi(base.filter(abierta).length, 'Abiertas') + kpi(U.fmt.cop(sum(base.filter(abierta))), 'Valor abierto (COP)') +
      kpi(ganadas.length, 'Ganadas') + kpi(cerradas.length ? Math.round(ganadas.length * 100 / cerradas.length) + ' %' : '—', 'Tasa de cierre');
    U.$('#conteo', c).textContent = lista.length + (lista.length === 1 ? ' cotización' : ' cotizaciones');
    U.$('#tabla', c).innerHTML = !lista.length ? '<div class="ic-vacio">' + (D.cotizaciones.length ? 'No hay cotizaciones con estos filtros.' : 'Aún no hay cotizaciones. Cree la primera con <b>+ Nueva cotización</b>.') + '</div>' :
      '<table class="ic-tabla"><thead><tr><th>Número</th><th>Cliente</th><th class="ocultar-movil">Comercial</th><th class="ocultar-movil">Fecha</th><th style="text-align:right">Total</th><th>Estado</th></tr></thead><tbody>' +
      lista.map((x) => '<tr data-id="' + esc(x.Title) + '"><td><b>' + esc(x.numero_visible) + '</b>' + (x.requiere_aprobacion ? '<span class="sec" style="color:var(--ic-warn)">Descuento sobre el tope</span>' : '') + '</td>' +
        '<td>' + esc(x.cliente_razon_social) + '<span class="sec">' + esc(x.contacto_nombre || '') + '</span></td>' +
        '<td class="ocultar-movil">' + esc(usuario(x.comercial_id).iniciales || '') + '</td>' +
        '<td class="ocultar-movil">' + U.fmt.fecha(sf(x.fecha) + 'T12:00:00') + '<span class="sec">Vence ' + U.fmt.fecha(sf(x.fecha_vencimiento) + 'T12:00:00') + '</span></td>' +
        '<td style="text-align:right"><b>' + dinero(x.total, x.moneda) + '</b></td><td>' + tagEstado(x) + '</td></tr>').join('') + '</tbody></table>';
    c.querySelectorAll('#tabla tr[data-id]').forEach((tr) => { tr.onclick = () => { location.hash = '#cotizaciones/' + tr.dataset.id; }; });
  }
  const kpi = (v, t) => '<div class="ic-kpi"><div class="valor">' + v + '</div><div class="etiqueta">' + t + '</div></div>';

  // =====================================================================
  // FORMULARIO (nueva o borrador)
  // =====================================================================
  let F = null;   // estado del formulario

  async function vistaForm(c, cot) {
    if (cot && !puedeEditar(cot)) { location.hash = '#cotizaciones/' + cot.Title; return; }
    const P = D.params;
    if (cot) {
      const [det, conds] = await Promise.all([leerDetalle(cot.Title), leerConds(cot.Title)]);
      F = { cot, empresa_id: cot.empresa_id, sucursal_id: cot.sucursal_id || '', contacto_id: cot.contacto_id || '', fecha: sf(cot.fecha) || hoy(), moneda: cot.moneda || 'COP',
        trm: cot.trm_referencia || '', linea: cot.linea_negocio || 'VENTA_HW', titulo_seccion: cot.titulo_seccion || '', texto_introduccion: cot.texto_introduccion || '', observaciones: cot.observaciones_internas || '',
        lineas: det.map((l) => { const p = productoDe(l.producto_id) || {};
          return { producto_id: l.producto_id, codigo: l.codigo, nombre: p.nombre || l.codigo, descripcion: l.descripcion, ficha_tecnica: l.ficha_tecnica, ciudad_sede: l.ciudad_sede || '',
            cantidad: Number(l.cantidad), precio_unitario: Number(l.precio_unitario), precio_base: Number(l.precio_unitario), moneda_base: cot.moneda || 'COP',
            precio_editable: !!(p.Title && !(App.productos.precioVigente(p.Title) || {}).valor), descripcion_editable: !!p.descripcion_editable,
            descuento_porcentaje: Number(l.descuento_porcentaje || 0), aplica_iva: p.Title ? aplicaIva(p) : !!l.aplica_iva, garantia_meses: p.garantia_meses, escalas: !!(p.Title && App.productos.escalas(p.Title).length), rango_desde: null }; }),
        conds: conds.map((x) => x.condicion_id).filter(Boolean), introTocada: true,
        // Condiciones «editables al cotizar»: se conserva el texto que el comercial dejó en el borrador
        textos: conds.reduce((o, x) => { const m = D.condiciones.find((y) => y.Title === x.condicion_id); if (m && m.editable_al_cotizar) o[x.condicion_id] = x.texto || ''; return o; }, {}) };
      F.lineas.forEach(marcarManual);
    } else {
      F = { cot: null, empresa_id: '', sucursal_id: '', contacto_id: '', fecha: hoy(), moneda: P.MONEDA_DEFECTO || 'COP', trm: '', linea: 'VENTA_HW',
        titulo_seccion: '', texto_introduccion: '', observaciones: '', lineas: [], conds: [], introTocada: false, textos: {} };
      F.conds = predeterminadas('VENTA_HW');
      // Viene de una interacción «Pide cotización»: cliente y contacto ya elegidos
      const pre = App.cotizaciones.prellenar; App.cotizaciones.prellenar = null;
      if (pre && empresaDe(pre.empresa_id)) {
        F.empresa_id = pre.empresa_id; F.contacto_id = pre.contacto_id || ''; F.interaccion = pre.interaccion || null;
        F.texto_introduccion = introPara(empresaDe(pre.empresa_id));
      }
    }
    F.lineas.forEach((l) => { if (l.escalas) rangoDeBorrador(l); });
    c.innerHTML = '<a class="ic-volver" href="' + (cot ? '#cotizaciones/' + esc(cot.Title) : '#cotizaciones') + '">← ' + (cot ? esc(cot.numero_visible) : 'Cotizaciones') + '</a>' +
      '<h1 class="ic-titulo">' + (cot ? 'Editar borrador ' + esc(cot.numero_visible) : 'Nueva cotización') + '</h1>' +
      '<p class="ic-subtitulo">Nada se envía al cliente hasta que genere el PDF. Puede guardar como borrador y seguir después.</p>' +
      '<div class="ic-form ic-maestro" style="margin-bottom:16px"><div class="ic-md-titulo">Encabezado</div>' +
        '<div class="ic-md-cols"><fieldset><legend>Cliente</legend><div id="zCliente"></div></fieldset>' +
        '<fieldset><legend>Datos de la propuesta</legend><div id="zDatos"></div></fieldset></div></div>' +
      '<div class="ic-form ic-detalle" style="margin-bottom:16px"><div class="ic-md-titulo">Detalle · productos y servicios</div><div id="zLineas"></div></div>' +
      '<div class="ic-form" style="margin-bottom:16px"><fieldset><legend>Condiciones comerciales</legend><div id="zConds"></div></fieldset></div>' +
      '<div class="ic-form" style="margin-bottom:16px"><fieldset style="margin:0"><legend>Notas internas (no salen en el PDF)</legend><textarea id="fObs" rows="3" placeholder="Ej.: el cliente pidió entrega antes de diciembre">' + esc(F.observaciones) + '</textarea></fieldset></div>' +
      '<div class="ic-barra-cot"><div id="zTotales"></div><div class="acc"><button class="ic-btn sec" id="btnPrevia">Vista previa</button><button class="ic-btn sec" id="btnBorrador">Guardar borrador</button><button class="ic-btn" id="btnPdf">Guardar y generar PDF</button></div></div>';
    U.$('#fObs', c).oninput = (e) => { F.observaciones = e.target.value; };
    U.$('#btnBorrador', c).onclick = () => guardar(c, false);
    U.$('#btnPrevia', c).onclick = () => vistaPrevia(c);
    U.$('#btnPdf', c).onclick = () => guardar(c, true);
    pintarCliente(c); pintarDatos(c); pintarLineas(c); pintarConds(c); totales(c);
  }

  // ---------- 1 · Cliente ----------
  function pintarCliente(c) {
    const z = U.$('#zCliente', c), e = empresaDe(F.empresa_id);
    if (!e) {
      z.innerHTML = '<div class="ic-buscar">' + ICO_BUSCAR + '<input id="bEmp" type="search" placeholder="Escriba el nombre, NIT o código de la empresa" autocomplete="off"></div>' +
        '<div class="ic-sugerencias" id="sEmp"></div><p class="ic-conteo" style="margin-top:8px">¿No aparece? Créela primero en <a href="#empresas/nueva">Empresas y contactos</a>.</p>';
      const inp = U.$('#bEmp', z);
      inp.oninput = () => {
        const t = U.norm(inp.value);
        const r = !t ? [] : App.empresas.datos.empresas.filter((x) => x.estado !== 'INACTIVO' && U.norm([x.razon_social, x.nit, x.codigo_cliente, x.ciudad].join(' ')).includes(t)).slice(0, 8);
        U.$('#sEmp', z).innerHTML = r.map((x) => '<button type="button" data-id="' + esc(x.Title) + '"><b>' + esc(x.razon_social) + '</b><span>' + esc(x.tipo_id_fiscal + ' ' + x.nit) + ' · ' + esc(x.ciudad || '') +
          ' · ' + (x.estado_comercial === 'CLIENTE' ? 'Cliente ' + esc(x.codigo_cliente || '') : 'Prospecto') + '</span></button>').join('') || (t ? '<div class="vacio">Sin resultados</div>' : '');
        U.$('#sEmp', z).querySelectorAll('button').forEach((b) => { b.onclick = () => elegirEmpresa(c, b.dataset.id); });
      };
      inp.focus();
      return;
    }
    const sedes = App.empresas.datos.sucursales.filter((s) => s.empresa_id === e.Title && s.estado !== 'INACTIVO');
    const contactos = App.empresas.datos.contactos.filter((x) => x.empresa_id === e.Title && x.estado !== 'INACTIVO');
    z.innerHTML = '<div class="ic-cliente-sel"><div><b>' + esc(e.razon_social) + '</b> <span class="ic-tag ' + (e.estado_comercial === 'CLIENTE' ? 'cliente">Cliente ' + esc(e.codigo_cliente || '') : 'prospecto">Prospecto') + '</span>' +
      '<span class="sec">' + esc(e.tipo_id_fiscal + ' ' + e.nit + (e.dv ? '-' + e.dv : '')) + ' · ' + esc(e.ciudad || '') + ' · Relación ' + esc((e.tipo_cliente || 'NUEVO').toLowerCase()) + '</span></div>' +
      (F.cot ? '' : '<button type="button" class="ic-btn sec chico" id="btnCambiar">Cambiar</button>') + '</div>' +
      '<div class="ic-campos" style="margin-top:12px">' +
      U.campo({ name: 'sucursal_id', label: 'Sede', t: 'select', op: sedes.map((s) => [s.Title, s.nombre + ' · ' + (s.ciudad || '')]), vacio: 'Principal (' + (e.ciudad || '—') + ')', valor: F.sucursal_id, c: 'c6' }) +
      U.campo({ name: 'contacto_id', label: 'Contacto (Att.)', t: 'select', op: contactos.map((x) => [x.Title, x.nombres + ' ' + x.apellidos + (x.cargo ? ' · ' + x.cargo : '')]), vacio: contactos.length ? 'Seleccione…' : 'La empresa no tiene contactos', valor: F.contacto_id, c: 'c6',
        ayuda: '<a href="#empresas/' + esc(e.Title) + '" target="_blank">Agregar sede o contacto</a> (se abre en otra pestaña; luego recargue)' }) + '</div>';
    const bc = U.$('#btnCambiar', z); if (bc) bc.onclick = () => { F.empresa_id = ''; F.sucursal_id = ''; F.contacto_id = ''; pintarCliente(c); };
    z.querySelector('[name=sucursal_id]').onchange = (ev) => { F.sucursal_id = ev.target.value; const s = sedes.find((x) => x.Title === F.sucursal_id); F.lineas.forEach((l) => { if (!l.ciudad_sede || l._sedeAuto) { l.ciudad_sede = s ? s.ciudad || '' : ''; l._sedeAuto = true; } }); pintarLineas(c); };
    z.querySelector('[name=contacto_id]').onchange = (ev) => { F.contacto_id = ev.target.value; };
  }
  function elegirEmpresa(c, id) {
    F.empresa_id = id; F.sucursal_id = ''; F.contacto_id = '';
    const contactos = App.empresas.datos.contactos.filter((x) => x.empresa_id === id && x.estado !== 'INACTIVO');
    if (contactos.length === 1) F.contacto_id = contactos[0].Title;
    if (!F.introTocada) F.texto_introduccion = introPara(empresaDe(id));
    pintarCliente(c); pintarDatos(c);
  }
  const introPara = (e) => [e && e.tipo_cliente === 'RECURRENTE' ? param('TEXTO_INTRO_RECURRENTE') : param('TEXTO_INTRO_NUEVO'), param('TEXTO_PROPUESTA')].filter(Boolean).join('\n');

  // ---------- 2 · Datos ----------
  function necesitaTrm() { return F.lineas.some((l) => l.moneda_base && l.moneda_base !== F.moneda); }
  function pintarDatos(c) {
    const z = U.$('#zDatos', c), vig = Number(param('VIGENCIA_DIAS_HABILES') || 10);
    z.innerHTML = '<div class="ic-campos">' +
      U.campo({ name: 'fecha', label: 'Fecha', t: 'date', valor: F.fecha, c: 'c3' }) +
      '<div class="ic-campo c3"><label>Válida hasta</label><input readonly value="' + esc(U.fmt.fecha(sumarHabiles(F.fecha, vig) + 'T12:00:00')) + '" id="fVence"><span class="ayuda">' + vig + ' días hábiles (Parámetros)</span></div>' +
      U.campo({ name: 'moneda', label: 'Moneda', t: 'select', op: [['COP', 'COP · pesos'], ['USD', 'USD · dólares']], valor: F.moneda, vacio: false, c: 'c3' }) +
      U.campo({ name: 'trm', label: 'TRM de referencia', valor: F.trm, modo: 'decimal', c: 'c3', ayuda: necesitaTrm() ? '<b style="color:var(--ic-warn)">Obligatoria: hay precios en otra moneda</b>' : 'Solo si hay precios en otra moneda' }) +
      U.campo({ name: 'linea', label: 'Línea de negocio', t: 'select', op: LINEAS, valor: F.linea, vacio: false, c: 'c4', ayuda: 'Define las condiciones predeterminadas' }) +
      U.campo({ name: 'titulo_seccion', label: 'Título de la propuesta', valor: F.titulo_seccion, c: 'c8', ph: 'Ej.: Componentes solución biométrica' }) +
      U.campo({ name: 'texto_introduccion', label: 'Introducción', t: 'textarea', filas: 3, valor: F.texto_introduccion, c: 'c12', ayuda: 'Se propone según la relación del cliente (nuevo o recurrente); puede ajustarla' }) + '</div>';
    z.querySelector('[name=fecha]').onchange = (e) => { F.fecha = e.target.value || hoy(); U.$('#fVence', z).value = U.fmt.fecha(sumarHabiles(F.fecha, vig) + 'T12:00:00'); pintarConds(c); };
    z.querySelector('[name=moneda]').onchange = (e) => { F.moneda = e.target.value; recalcularPrecios(); pintarDatos(c); pintarLineas(c); };
    z.querySelector('[name=trm]').oninput = (e) => { F.trm = e.target.value; recalcularPrecios(); pintarLineas(c, true); };
    z.querySelector('[name=linea]').onchange = (e) => { F.linea = e.target.value; F.conds = predeterminadas(F.linea); pintarConds(c); };
    z.querySelector('[name=titulo_seccion]').oninput = (e) => { F.titulo_seccion = e.target.value; };
    z.querySelector('[name=texto_introduccion]').oninput = (e) => { F.texto_introduccion = e.target.value; F.introTocada = true; };
  }
  // Precio en la moneda de la cotización (con TRM si el precio de catálogo está en otra moneda)
  function precioEn(valor, monedaBase) {
    if (!monedaBase || monedaBase === F.moneda) return Number(valor);
    const trm = num(F.trm); if (!(trm > 0)) return NaN;
    return F.moneda === 'COP' ? redondear(valor * trm, 'COP') : redondear(valor / trm, 'USD');
  }
  // ---------- Precios por volumen ----------
  // El unitario sale del rango donde cae la cantidad; el comercial puede fijar otro rango de la tabla (rango_desde). Para más, Desc. %.
  function aplicarEscala(l) {
    if (!l.escalas) return;
    const pv = App.productos.precioVigente(l.producto_id, l.rango_desde !== null && l.rango_desde !== undefined ? l.rango_desde : Number(l.cantidad) || 1);
    if (!pv) return;
    l.precio_base = Number(pv.valor); l.moneda_base = pv.moneda || 'COP'; l.precio_unitario = precioEn(l.precio_base, l.moneda_base); l._rango = pv;
  }
  // Al abrir un borrador: reconoce qué rango tenía el precio guardado (si ya no coincide con la tabla, se respeta el guardado hasta que cambie la cantidad)
  function rangoDeBorrador(l) {
    const esc = App.productos.escalas(l.producto_id), auto = App.productos.precioVigente(l.producto_id, Number(l.cantidad) || 1);
    const igual = (x) => Math.abs(precioEn(Number(x.valor), x.moneda || 'COP') - Number(l.precio_unitario)) < 0.005;
    if (auto && igual(auto)) { l._rango = auto; return; }
    const x = esc.find(igual); if (x) { l.rango_desde = Number(x.cantidad_desde); l._rango = x; }
  }
  function etiquetaRango(l) {
    if (!l.escalas) return '';
    const r = l._rango;
    return '<button type="button" class="ic-rango' + (l.rango_desde !== null && l.rango_desde !== undefined ? ' fijo' : '') + '" data-tabla="' + F.lineas.indexOf(l) + '" title="Ver la tabla de precios por volumen">' +
      (r ? (l.rango_desde !== null && l.rango_desde !== undefined ? 'Rango elegido: ' : 'Rango ') + esc(App.productos.rangoTxt(r)) : 'Precio guardado') + ' ▾</button>';
  }
  function verTabla(c, i) {
    const l = F.lineas[i], esc_ = App.productos.escalas(l.producto_id);
    U.modal('Precios por volumen · ' + l.nombre, '<div class="ic-form"><p class="ic-conteo" style="margin-top:0">Cantidad en la línea: <b>' + U.fmt.num(l.cantidad) + '</b>. Por defecto se usa el rango donde cae la cantidad; puede elegir otro rango. Para un ajuste adicional use <b>Desc. %</b>.</p>' +
      '<table class="ic-tabla ic-escalas"><thead><tr><th>Cantidad</th><th style="text-align:right">Unitario</th><th></th></tr></thead><tbody>' +
      esc_.map((x) => '<tr' + (l._rango && Number(l._rango.cantidad_desde) === Number(x.cantidad_desde) ? ' class="sel"' : '') + '><td>' + esc(App.productos.rangoTxt(x)) + '</td><td style="text-align:right;white-space:nowrap">' + dinero(precioEn(Number(x.valor), x.moneda || 'COP'), F.moneda) + '</td>' +
        '<td style="text-align:right"><button type="button" class="ic-btn chico sec" data-usar="' + esc(x.cantidad_desde) + '">Usar</button></td></tr>').join('') + '</tbody></table>' +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="bAuto">Automático según la cantidad</button><button type="button" class="ic-btn" id="bC">Cerrar</button></div></div>', (m) => {
      const fijar = (d) => { l.rango_desde = d; aplicarEscala(l); U.cerrarModal(); pintarLineas(c); pintarCondsPreview(c); };
      m.querySelectorAll('[data-usar]').forEach((b) => { b.onclick = () => fijar(Number(b.dataset.usar)); });
      U.$('#bAuto', m).onclick = () => fijar(null);
      U.$('#bC', m).onclick = U.cerrarModal;
    });
  }
  function recalcularPrecios() { F.lineas.forEach((l) => { if (!l.precio_editable) l.precio_unitario = precioEn(l.precio_base, l.moneda_base); }); }

  // ---------- 3 · Líneas ----------
  function pintarLineas(c, soloValores) {
    const z = U.$('#zLineas', c);
    if (soloValores) { F.lineas.forEach((l, i) => { const inp = z.querySelector('[data-i="' + i + '"][data-k="precio_unitario"]'); if (inp && !l.precio_editable) inp.value = isNaN(l.precio_unitario) ? '' : l.precio_unitario; }); totales(c); return; }
    const tope = topePct();
    const fila = (l, i) => { const r = calcLinea(l);
      return '<tr data-fila="' + i + '"><td class="n arrastre" draggable="true" title="Arrastre para cambiar el orden en la cotización y el PDF"><span class="asa">⠿</span>' + (i + 1) + '</td>' +
        '<td class="prod"><b>' + esc(l.codigo) + '</b><span class="sec">' + esc(l.nombre) + '</span>' + (l.aplica_iva ? '' : SIN_IVA) + '</td>' +
        '<td class="desc">' + (l.descripcion_editable ? '<textarea rows="2" data-i="' + i + '" data-k="descripcion">' + esc(l.descripcion) + '</textarea>' : esc(l.descripcion)) +
          (l.ficha_tecnica ? '<span class="sec">+ ' + (function (n) { return n + (n === 1 ? ' línea' : ' líneas'); })(String(l.ficha_tecnica).split(/\r?\n/).filter(Boolean).length) + ' de ficha técnica (salen en el PDF)</span>' : '') + '</td>' +
        '<td><input data-i="' + i + '" data-k="ciudad_sede" value="' + esc(l.ciudad_sede) + '"></td>' +
        '<td><input class="num" data-i="' + i + '" data-k="cantidad" inputmode="decimal" value="' + esc(l.cantidad) + '"></td>' +
        '<td><input class="num" data-i="' + i + '" data-k="precio_unitario" inputmode="decimal" value="' + (isNaN(l.precio_unitario) ? '' : esc(l.precio_unitario)) + '"' + (l.precio_editable ? ' placeholder="Precio"' : ' readonly title="Precio del catálogo. Para cambiarlo solo en esta cotización use el botón $"') + (l._manual ? ' style="border-color:#C9A227;background:#FFFBEA"' : '') + '>' + (l._manual ? notaManual(l) : etiquetaRango(l)) + '</td>' +
        '<td><input class="num" data-i="' + i + '" data-k="descuento_porcentaje" inputmode="decimal" value="' + esc(l.descuento_porcentaje || '') + '" placeholder="0"></td>' +
        '<td class="tot"><b data-tot="' + i + '">' + (isNaN(r.neto) ? '—' : dinero(r.neto, F.moneda)) + '</b><span class="aviso" data-av="' + i + '">' + avisoLinea(l, tope) + '</span></td>' +
        '<td class="acc">' + (l.producto_id && (l._manual || !l.precio_editable) ? (l._manual ? '<button type="button" title="Volver al precio de lista del catálogo" data-precio="' + i + '">↺</button>' : '<button type="button" title="Cambiar el precio solo en esta cotización (el catálogo de productos no cambia)" data-precio="' + i + '">$</button>') : '') + '<button type="button" title="Subir" data-mov="-1" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + '>▲</button><button type="button" title="Bajar" data-mov="1" data-i="' + i + '"' + (i === F.lineas.length - 1 ? ' disabled' : '') + '>▼</button><button type="button" title="Quitar" class="quitar" data-quitar="' + i + '">✕</button></td></tr>'; };
    z.innerHTML = '<div class="ic-grilla-caja"><table class="ic-grilla"><thead><tr><th class="n">#</th><th>Código / producto</th><th>Descripción</th><th style="width:130px">Ciudad / sede</th><th style="width:80px">Cant.</th><th style="width:120px">Unitario (' + F.moneda + ')</th><th style="width:80px">Desc. %</th><th style="width:130px;text-align:right">Total</th><th style="width:' + (124) + 'px"></th></tr></thead>' +
      '<tbody>' + F.lineas.map(fila).join('') +
        '<tr class="agregar"><td class="n">' + (F.lineas.length + 1) + '</td><td colspan="8"><div class="ic-buscar">' + ICO_BUSCAR + '<input id="bPrd" type="search" placeholder="Agregar producto: escriba código o nombre" autocomplete="off"></div><div class="ic-sugerencias" id="sPrd"></div></td></tr></tbody>' +
      '<tfoot id="gPie"></tfoot></table></div>' +
      (!F.lineas.length ? '<p class="ic-conteo" style="margin-top:8px">Aún no hay productos. Búsquelos en la última fila de la tabla.</p>' : '');
    const inp = U.$('#bPrd', z);
    inp.oninput = () => {
      const t = U.norm(inp.value);
      const r = !t ? [] : App.productos.datos.productos.filter((p) => p.estado !== 'INACTIVO' && U.norm([p.codigo, p.nombre, p.categoria, p.codigo_anterior].join(' ')).includes(t)).slice(0, 10);
      U.$('#sPrd', z).innerHTML = r.map((p) => { const pv = App.productos.precioVigente(p.Title), co = App.productos.ultimoCorte(p.Title);
        return '<button type="button" data-id="' + esc(p.Title) + '"><b>' + esc(p.codigo) + ' · ' + esc(p.nombre) + '</b><span>' + (pv ? (App.productos.escalas(p.Title).length ? 'Por volumen · ' + App.productos.escalas(p.Title).length + ' rangos desde ' + dinero(Math.min.apply(null, App.productos.escalas(p.Title).map((x) => Number(x.valor))), pv.moneda) : dinero(pv.valor, pv.moneda)) + ' antes de IVA' : 'Sin precio') +
          (p.maneja_inventario ? ' · Inventario: ' + (co ? U.fmt.num(co.cantidad) : 'sin corte') : '') + '</span></button>'; }).join('') || (t ? '<div class="vacio">Sin resultados</div>' : '');
      if (t && App.usuario.gestiona_productos) U.$('#sPrd', z).insertAdjacentHTML('beforeend', '<button type="button" data-nuevo="1" class="nuevo-prd" style="background:#eef5fc"><b style="color:#0E76BC">+ Crear producto «' + esc(inp.value.trim()) + '»</b><span>No está en el catálogo: créelo aquí sin salir de la cotización</span></button>');
      U.$('#sPrd', z).querySelectorAll('button[data-id]').forEach((b) => { b.onclick = () => agregarProducto(c, b.dataset.id); });
      const bn = U.$('#sPrd', z).querySelector('[data-nuevo]');
      if (bn) bn.onclick = () => App.productos.nuevoEnVentana(inp.value.trim(), (id) => { agregarProducto(c, id); U.aviso('Producto creado y agregado a la cotización', 'ok'); });
    };
    z.querySelectorAll('[data-k]').forEach((el) => { el.oninput = () => {
      const l = F.lineas[Number(el.dataset.i)], k = el.dataset.k;
      if (k === 'descripcion' || k === 'ciudad_sede') { l[k] = el.value; if (k === 'ciudad_sede') l._sedeAuto = false; }
      else l[k] = el.value === '' ? (k === 'descuento_porcentaje' ? 0 : NaN) : num(el.value);
      if (k === 'precio_unitario') l.precio_base = l.precio_unitario, l.moneda_base = F.moneda;
      if (k === 'cantidad' && l.escalas && !l._manual) {   // precio por volumen: el unitario sigue a la cantidad (salvo precio fijado a mano)
        aplicarEscala(l);
        const pi = z.querySelector('[data-i="' + el.dataset.i + '"][data-k="precio_unitario"]'); if (pi) pi.value = isNaN(l.precio_unitario) ? '' : l.precio_unitario;
        const et = z.querySelector('[data-tabla="' + el.dataset.i + '"]'); if (et) { et.outerHTML = etiquetaRango(l); enlazarTablas(); }
      }
      const r = calcLinea(l); U.$('[data-tot="' + el.dataset.i + '"]', z).textContent = isNaN(r.neto) ? '—' : dinero(r.neto, F.moneda);
      U.$('[data-av="' + el.dataset.i + '"]', z).innerHTML = avisoLinea(l, topePct());
      totales(c);
      if (k === 'cantidad' || k === 'precio_unitario') pintarCondsPreview(c);
    }; });
    function enlazarTablas() { z.querySelectorAll('[data-tabla]').forEach((b) => { b.onclick = () => verTabla(c, Number(b.dataset.tabla)); }); }
    enlazarTablas();
    // Arrastrar y soltar filas (el orden es el mismo del PDF)
    let desde = null;
    z.querySelectorAll('td.arrastre').forEach((h) => {
      h.addEventListener('dragstart', (e) => { desde = Number(h.closest('tr').dataset.fila); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(desde)); h.closest('tr').classList.add('arrastrando'); });
      h.addEventListener('dragend', () => { desde = null; z.querySelectorAll('tr.arrastrando, tr.soltar-arriba, tr.soltar-abajo').forEach((x) => x.classList.remove('arrastrando', 'soltar-arriba', 'soltar-abajo')); });
    });
    z.querySelectorAll('tr[data-fila]').forEach((tr) => {
      const lado = (e) => { const r = tr.getBoundingClientRect(); return e.clientY - r.top < r.height / 2 ? 'arriba' : 'abajo'; };
      tr.addEventListener('dragover', (e) => { if (desde == null || !F.lineas[Number(tr.dataset.fila)]) return; e.preventDefault(); tr.classList.remove('soltar-arriba', 'soltar-abajo'); tr.classList.add('soltar-' + lado(e)); });
      tr.addEventListener('dragleave', () => tr.classList.remove('soltar-arriba', 'soltar-abajo'));
      tr.addEventListener('drop', (e) => {
        if (desde == null) return; e.preventDefault();
        let a = Number(tr.dataset.fila) + (lado(e) === 'abajo' ? 1 : 0); const l = F.lineas.splice(desde, 1)[0];
        if (desde < a) a--; F.lineas.splice(a, 0, l); desde = null; pintarLineas(c);
      });
    });
    z.querySelectorAll('[data-mov]').forEach((b) => { b.onclick = () => { const i = Number(b.dataset.i), j = i + Number(b.dataset.mov); const t = F.lineas[i]; F.lineas[i] = F.lineas[j]; F.lineas[j] = t; pintarLineas(c); }; });
    // $ = precio especial solo para esta cotización (el precio de lista del catálogo no cambia; se cambia en Productos). ↺ = volver al de lista.
    z.querySelectorAll('[data-precio]').forEach((b) => { b.onclick = () => {
      const i = Number(b.dataset.precio), l = F.lineas[i];
      if (l._manual) { l._manual = false; refrescarPrecio(l); pintarLineas(c); pintarConds(c); U.aviso('La línea volvió al precio de lista', 'ok'); return; }
      l._manual = true; l.precio_editable = true; pintarLineas(c);
      const pi = z.querySelector('[data-i="' + i + '"][data-k="precio_unitario"]'); if (pi) { pi.focus(); pi.select(); }
    }; });
    z.querySelectorAll('[data-quitar]').forEach((b) => { b.onclick = () => { F.lineas.splice(Number(b.dataset.quitar), 1); pintarLineas(c); pintarDatos(c); pintarConds(c); }; });
    totales(c);
  }
  function avisoLinea(l, tope) {
    if (l.precio_editable && !(Number(l.precio_unitario) > 0)) return 'Escriba el precio (en el catálogo está en 0)';
    if (isNaN(l.precio_unitario)) return 'Falta la TRM para convertir el precio';
    if (Number(l.descuento_porcentaje) > tope) return 'Descuento sobre el tope (' + tope.toLocaleString('es-CO') + ' %)';
    return '';
  }
  // Precio de lista del catálogo para la línea (en la moneda de la cotización)
  function precioLista(l) {
    const pv = App.productos.precioVigente(l.producto_id, l.escalas ? Number(l.cantidad) || 1 : undefined);
    return pv && Number(pv.valor) > 0 ? precioEn(Number(pv.valor), pv.moneda || 'COP') : NaN;
  }
  function notaManual(l) {
    const li = precioLista(l);
    return '<span class="sec" style="display:block;font-size:11px;color:#8A6D0B">Solo en esta cotización' + (isNaN(li) ? '' : ' · lista ' + dinero(li, F.moneda)) + '</span>';
  }
  // Al abrir un borrador: si el precio guardado no es el de lista, era un precio fijado a mano en esta cotización
  function marcarManual(l) {
    if (l.precio_editable || !l.producto_id) return;
    const li = precioLista(l);
    if (isNaN(li) || Math.abs(li - Number(l.precio_unitario)) < 0.005) return;
    if (l.escalas && App.productos.escalas(l.producto_id).some((x) => Math.abs(precioEn(Number(x.valor), x.moneda || 'COP') - Number(l.precio_unitario)) < 0.005)) return;   // es otro rango de la tabla
    Object.assign(l, { _manual: true, precio_editable: true });
  }
  // Vuelve a tomar el precio vigente del catálogo
  function refrescarPrecio(l) {
    const pv = App.productos.precioVigente(l.producto_id), base = pv ? Number(pv.valor) : 0, mb = pv ? pv.moneda || 'COP' : F.moneda;
    Object.assign(l, { precio_base: base, moneda_base: base > 0 ? mb : F.moneda, precio_unitario: base > 0 ? precioEn(base, mb) : NaN, precio_editable: !(base > 0) });
    l.escalas = App.productos.escalas(l.producto_id).length > 0; l.rango_desde = null; aplicarEscala(l);
  }
  function agregarProducto(c, id) {
    const p = productoDe(id); if (!p) return;
    const pv = App.productos.precioVigente(p.Title);
    const sede = App.empresas.datos.sucursales.find((s) => s.Title === F.sucursal_id), e = empresaDe(F.empresa_id);
    const base = pv ? Number(pv.valor) : 0, mb = pv ? pv.moneda || 'COP' : F.moneda;
    F.lineas.push({ producto_id: p.Title, codigo: p.codigo, nombre: p.nombre, descripcion: p.descripcion_corta || p.nombre, ficha_tecnica: p.ficha_tecnica || '',
      ciudad_sede: sede ? sede.ciudad || '' : '', _sedeAuto: true, cantidad: 1, precio_base: base, moneda_base: mb, precio_unitario: base > 0 ? precioEn(base, mb) : NaN,
      precio_editable: !(base > 0), descripcion_editable: !!p.descripcion_editable, descuento_porcentaje: 0, aplica_iva: aplicaIva(p), garantia_meses: p.garantia_meses });
    if (base === 0) F.lineas[F.lineas.length - 1].moneda_base = F.moneda;
    const nl = F.lineas[F.lineas.length - 1]; nl.escalas = App.productos.escalas(p.Title).length > 0; nl.rango_desde = null; aplicarEscala(nl);
    pintarLineas(c); pintarDatos(c); pintarConds(c);
    const q = c.querySelector('[data-i="' + (F.lineas.length - 1) + '"][data-k="' + (base > 0 ? 'cantidad' : 'precio_unitario') + '"]'); if (q) q.focus();
    void e;
  }
  // Líneas de productos marcados «Aplica IVA: No»: se identifican en el editor, la ficha y el PDF, y los totales separan la base
  const SIN_IVA = '<span class="ic-sin-iva" style="display:inline-block;margin-top:3px;font-size:11px;font-weight:700;color:#7A5A00;background:#FFF4D6;border-radius:999px;padding:1px 8px" title="El producto está marcado «Aplica IVA: No»">Sin IVA</span>';
  // «Aplica IVA» del producto (Sí por defecto). Acepta booleano o texto (No / false / 0) según cómo venga de SharePoint.
  const aplicaIva = (p) => { const v = p ? p.aplica_iva : null; return !(v === false || v === 0 || /^(no|false|0)$/i.test(String(v == null ? '' : v).trim())); };
  const lineaSinIva = (l) => l.aplica_iva === false || l.aplica_iva === 'false' || (l.aplica_iva == null && !(Number(l.iva_porcentaje) > 0));
  function calcLinea(l) {
    const m = F.moneda, cant = Number(l.cantidad), pu = Number(l.precio_unitario), pct = Number(l.descuento_porcentaje || 0);
    const subtotal = redondear(cant * pu, m), descuento = redondear(subtotal * pct / 100, m), neto = subtotal - descuento;
    const iva = l.aplica_iva ? ivaPct() : 0, ivaValor = redondear(neto * iva / 100, m);
    return { subtotal, descuento, neto, iva, ivaValor, total: neto + ivaValor };
  }
  function calcTotales() {
    const t = { bruto: 0, desc: 0, neto: 0, iva: 0, total: 0, conIva: 0, sinIva: 0 };
    F.lineas.forEach((l) => { const r = calcLinea(l); if (isNaN(r.total)) return; t.bruto += r.subtotal; t.desc += r.descuento; t.neto += r.neto; t.iva += r.ivaValor; t.total += r.total; t[l.aplica_iva ? 'conIva' : 'sinIva'] += r.neto; });
    Object.keys(t).forEach((k) => { t[k] = redondear(t[k], F.moneda); });
    return t;
  }
  function totales(c) {
    const t = calcTotales(), m = F.moneda;
    const sobreTope = F.lineas.filter((l) => Number(l.descuento_porcentaje) > topePct());
    const pie = U.$('#gPie', c);
    if (pie) {
      const r = (k, v, cls) => '<tr class="' + (cls || '') + '"><td colspan="7" class="k">' + k + '</td><td class="tot">' + v + '</td><td></td></tr>';
      pie.innerHTML = F.lineas.length ? r('Subtotal', dinero(t.bruto, m)) + (t.desc ? r('Descuentos', '- ' + dinero(t.desc, m)) + r('Subtotal neto', dinero(t.neto, m)) : '') +
        (t.sinIva ? r('Base con IVA', dinero(t.conIva, m)) + r('Base sin IVA', dinero(t.sinIva, m)) : '') +
        r('IVA ' + ivaPct().toLocaleString('es-CO') + ' %' + (t.sinIva ? ' (sobre la base con IVA)' : ''), dinero(t.iva, m)) + r('Total', dinero(t.total, m), 'total') : '';
    }
    const z = U.$('#zTotales', c); if (!z) return;
    z.innerHTML = '<div class="res"><span>Total</span><b>' + dinero(t.total, m) + '</b><span class="sec">' + F.lineas.length + ' línea(s) · ' + F.conds.length + ' condición(es)</span></div>' +
      (sobreTope.length ? '<div class="ic-alerta chica">Descuento sobre el tope (' + topePct().toLocaleString('es-CO') + ' %) en ' + sobreTope.length + ' línea(s): se puede generar el PDF; quedará marcada para revisión.</div>' : '');
  }

  // ---------- 4 · Condiciones ----------
  function predeterminadas(linea) {
    return D.condiciones.filter((x) => x.estado !== 'INACTIVO' && x.predeterminada && (x.linea_negocio === 'TODAS' || x.linea_negocio === linea)).map((x) => x.Title);
  }
  const ctxCot = () => ({ fecha_vencimiento: sumarHabiles(F.fecha, Number(param('VIGENCIA_DIAS_HABILES') || 10)), lineas: F.lineas.map((l) => ({ codigo: l.codigo, nombre: l.nombre, garantia_meses: l.garantia_meses })) });
  function pintarConds(c) {
    const z = U.$('#zConds', c);
    const activas = D.condiciones.filter((x) => x.estado !== 'INACTIVO' || F.conds.indexOf(x.Title) >= 0);
    const tipos = [['PAGO', 'Forma de pago'], ['GARANTIA', 'Garantía'], ['ENTREGA', 'Tiempo de entrega'], ['SOPORTE', 'Soporte'], ['GENERALES', 'Condiciones generales']];
    z.innerHTML = '<p class="ic-conteo">Marcadas: las que van en esta cotización. Las predeterminadas de la línea de negocio se marcan solas. El texto se completa con los datos de hoy y queda fijo en la cotización.</p>' +
      tipos.map((t) => { const g = activas.filter((x) => x.tipo === t[0]).sort((a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99)); if (!g.length) return '';
        return '<div class="ic-seccion" style="margin-top:12px">' + t[1] + '</div>' + g.map((x) => '<label class="ic-cond"><input type="checkbox" data-cond="' + esc(x.Title) + '"' + (F.conds.indexOf(x.Title) >= 0 ? ' checked' : '') + '>' +
          '<div><b>' + esc(x.titulo) + '</b> <span class="sec">' + esc((LINEAS.find((l) => l[0] === x.linea_negocio) || [0, x.linea_negocio])[1]) + '</span>' + (x.editable_al_cotizar ? ' <span class="ic-tag">Se ajusta en esta cotización</span>' : '') +
            (x.editable_al_cotizar && F.conds.indexOf(x.Title) >= 0 ? '' : '<div class="txt" data-prev="' + esc(x.Title) + '"></div>') + '</div></label>' +
          (x.editable_al_cotizar && F.conds.indexOf(x.Title) >= 0 ? '<div class="ic-cond-edit"><textarea rows="3" data-ctxt="' + esc(x.Title) + '"></textarea><span class="sec">Así sale en el PDF. Ajuste el texto para esta cotización (ej.: el tiempo de entrega).</span></div>' : '')).join(''); }).join('');
    z.querySelectorAll('[data-cond]').forEach((el) => { el.onchange = () => { const id = el.dataset.cond; F.conds = F.conds.filter((k) => k !== id); if (el.checked) F.conds.push(id); pintarConds(c); }; });
    z.querySelectorAll('[data-ctxt]').forEach((el) => {
      const x = D.condiciones.find((y) => y.Title === el.dataset.ctxt);
      el.value = textoCond(x, ctxCot(), D.params);
      el.oninput = () => { F.textos[x.Title] = el.value; };
    });
    pintarCondsPreview(c); totales(c);
  }
  // Texto final de una condición: el ajustado por el comercial (si es editable y lo tocó) o la plantilla con los datos de hoy
  function textoCond(x, ctx, P, modo) {
    if (x.editable_al_cotizar && F.textos && F.textos[x.Title] !== undefined) return F.textos[x.Title];
    return T().resolver(x.texto, P, ctx, modo);
  }
  function pintarCondsPreview(c) {
    const ctx = ctxCot();
    c.querySelectorAll('[data-prev]').forEach((el) => { const x = D.condiciones.find((y) => y.Title === el.dataset.prev); if (x) el.textContent = T().resolver(x.texto, D.params, ctx, 'ejemplo'); });
  }

  // ---------- Vista previa: el PDF tal como saldría, sin guardar nada ----------
  async function vistaPrevia(c) {
    const e = empresaDe(F.empresa_id);
    if (!e || !F.lineas.length) { U.aviso('Elija el cliente y agregue al menos un producto para ver la vista previa.', 'warn'); return; }
    const win = window.open('', '_blank');   // se abre ya (los navegadores bloquean ventanas abiertas después de esperar)
    const b = U.$('#btnPrevia', c);
    await U.conCarga(b, async () => {
      try {
        const sede = App.empresas.datos.sucursales.find((s) => s.Title === F.sucursal_id), ct = App.empresas.datos.contactos.find((x) => x.Title === F.contacto_id);
        const t = calcTotales(), vence = sumarHabiles(F.fecha, Number(param('VIGENCIA_DIAS_HABILES') || 10));
        const cot = { numero_visible: F.cot ? F.cot.numero_visible : 'BORRADOR', fecha: F.fecha, fecha_vencimiento: vence, moneda: F.moneda, trm_referencia: num(F.trm) > 0 ? num(F.trm) : null,
          cliente_razon_social: e.razon_social, cliente_nit: e.nit + (e.dv ? '-' + e.dv : ''), cliente_ciudad: sede ? sede.ciudad : e.ciudad, cliente_direccion: sede ? sede.direccion : e.direccion,
          contacto_nombre: ct ? ct.nombres + ' ' + ct.apellidos : '', contacto_telefono: ct ? ct.celular || ct.telefono || '' : '', contacto_email: ct ? ct.email || '' : '',
          titulo_seccion: F.titulo_seccion, texto_introduccion: F.texto_introduccion, subtotal_bruto: t.bruto, descuento_total: t.desc, subtotal_neto: t.neto, iva_total: t.iva, total: t.total };
        const det = F.lineas.map((l, i) => { const r = calcLinea(l); return { linea: i + 1, producto_id: l.producto_id, codigo: l.codigo, descripcion: l.descripcion, ficha_tecnica: l.ficha_tecnica,
          ciudad_sede: l.ciudad_sede, cantidad: l.cantidad, precio_unitario: l.precio_unitario, descuento_porcentaje: l.descuento_porcentaje, descuento_valor: r.descuento, subtotal_linea: r.subtotal,
          neto_linea: r.neto, iva_porcentaje: r.iva }; });
        const ctx = ctxCot();
        const conds = D.condiciones.filter((x) => F.conds.indexOf(x.Title) >= 0).sort((a, b2) => (Number(a.orden) || 99) - (Number(b2.orden) || 99))
          .map((x) => ({ titulo: x.titulo, texto: textoCond(x, ctx, D.params), orden: x.orden }));
        const doc = await App.cotPdf.generar(cot, det, conds, { params: D.params, productos: App.productos.datos.productos, comercial: usuario(F.cot ? F.cot.comercial_id : yo()),
          codigoCliente: e.codigo_cliente || e.codigo_cliente_anterior || '', vistaPrevia: true });
        const url = URL.createObjectURL(doc.output('blob'));
        if (win) win.location.href = url; else doc.save('Vista_previa.pdf');
      } catch (er) { if (win) win.close(); U.aviso(U.mensajeError(er), 'err', 8000); }
    });
  }

  // ---------- Guardar ----------
  async function guardar(c, conPdf) {
    const e = empresaDe(F.empresa_id), errores = [];
    if (!e) errores.push('Elija el cliente.');
    if (!F.lineas.length) errores.push('Agregue al menos un producto.');
    if (necesitaTrm() && !(num(F.trm) > 0)) errores.push('Escriba la TRM de referencia: hay precios en otra moneda.');
    F.lineas.forEach((l, i) => {
      if (!(Number(l.cantidad) > 0)) errores.push('Línea ' + (i + 1) + ': cantidad no válida.');
      if (isNaN(l.precio_unitario) || Number(l.precio_unitario) < 0 || (l.precio_editable && !(Number(l.precio_unitario) > 0))) errores.push('Línea ' + (i + 1) + ': escriba un precio válido.');
      const d = Number(l.descuento_porcentaje || 0); if (isNaN(d) || d < 0 || d > 100) errores.push('Línea ' + (i + 1) + ': el descuento debe estar entre 0 y 100.');
    });
    D.condiciones.filter((x) => x.editable_al_cotizar && F.conds.indexOf(x.Title) >= 0 && F.textos[x.Title] !== undefined && !String(F.textos[x.Title]).trim())
      .forEach((x) => errores.push('Condición «' + x.titulo + '»: escriba el texto o desmárquela.'));
    if (conPdf && !String(param('SITIO_DOCUMENTAL_URL') || '').trim()) errores.push('Falta configurar el sitio documental en Administración › Parámetros (Ubicación de los documentos). Puede guardar como borrador.');
    if (errores.length) { U.modal('Revise la cotización', '<div class="ic-form"><ul style="margin:0 0 12px;padding-left:18px">' + errores.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul><div class="ic-acciones"><button class="ic-btn" id="bOk">Entendido</button></div></div>', (m) => { U.$('#bOk', m).onclick = U.cerrarModal; }); return; }
    if (conPdf && !await U.confirmar('Generar el PDF', 'Se guarda la cotización, se genera el PDF y se archiva en SharePoint. Después ya no se puede editar: cualquier cambio se hace con una revisión (R1, R2…). ¿Continuar?', 'Generar PDF')) return;
    const b1 = U.$('#btnBorrador', c), b2 = U.$('#btnPdf', c); b1.disabled = b2.disabled = true;
    const btn = conPdf ? b2 : b1, txt = btn.textContent; btn.textContent = 'Guardando…';
    try {
      const id = await persistir(e);
      await cargar(true);
      const cot = D.cotizaciones.find((x) => x.Title === id);
      if (conPdf) { btn.textContent = 'Generando PDF…'; await emitirPdf(cot); await cargar(true); }
      U.aviso(conPdf ? 'Cotización ' + cot.numero_visible + ' generada' : 'Borrador guardado: ' + cot.numero_visible, 'ok');
      location.hash = '#cotizaciones/' + id;
    } catch (er) {
      console.error(er); U.aviso(U.mensajeError(er), 'err', 9000);
      b1.disabled = b2.disabled = false; btn.textContent = txt;
    }
  }

  // Escribe encabezado + líneas + condiciones (congelados). Devuelve el ID.
  async function persistir(e) {
    const P = D.params, t = calcTotales(), vig = Number(P.VIGENCIA_DIAS_HABILES || 10);
    const sede = App.empresas.datos.sucursales.find((s) => s.Title === F.sucursal_id);
    const ct = App.empresas.datos.contactos.find((x) => x.Title === F.contacto_id);
    const vence = sumarHabiles(F.fecha, vig);
    const campos = {
      empresa_id: e.Title, sucursal_id: F.sucursal_id, contacto_id: F.contacto_id,
      cliente_nit: e.nit + (e.dv ? '-' + e.dv : ''), cliente_razon_social: e.razon_social,
      cliente_ciudad: sede ? sede.ciudad : e.ciudad, cliente_direccion: sede ? (sede.direccion || '') : (e.direccion || ''),
      contacto_nombre: ct ? ct.nombres + ' ' + ct.apellidos : '', contacto_telefono: ct ? [ct.celular, ct.telefono ? ct.telefono + (ct.extension ? ' ext. ' + ct.extension : '') : ''].filter(Boolean).join(' · ') : '',
      contacto_email: ct ? ct.email || '' : '',
      fecha: F.fecha, fecha_vencimiento: vence, moneda: F.moneda, trm_referencia: num(F.trm) > 0 ? num(F.trm) : null,
      titulo_seccion: F.titulo_seccion, texto_introduccion: F.texto_introduccion,
      subtotal_bruto: t.bruto, descuento_total: t.desc, subtotal_neto: t.neto, iva_total: t.iva, total: t.total,
      requiere_aprobacion: F.lineas.some((l) => Number(l.descuento_porcentaje) > topePct()), observaciones_internas: F.observaciones
    };
    if (D.motivos) campos.linea_negocio = F.linea;   // columna nueva (Instalador v3)
    let id, cot = F.cot;
    if (!cot) {
      const anio = F.fecha.slice(0, 4);
      const n = await G.siguiente('CV' + anio, Number(P['CONSECUTIVO_INICIAL_' + anio]) || 1);
      const consecutivo = String(App.usuario.iniciales || 'IC').toUpperCase() + anio + pad(n, 4);
      id = 'COT-' + pad(await G.siguiente('COT'), 6);
      await G.crear('COT_Cotizaciones', Object.assign({ Title: id, consecutivo, revision: 0, numero_visible: consecutivo, comercial_id: yo(), estado: 'BORRADOR' }, campos));
      await auditar(id, 'CREAR', null, { numero: consecutivo, cliente: e.razon_social, total: t.total });
      if (F.interaccion && App.interacciones) await App.interacciones.enlazarCotizacion(F.interaccion, id);
    } else {
      id = cot.Title;
      await G.actualizar('COT_Cotizaciones', cot._id, campos, cot._etag);
      // Un borrador se reescribe completo: se borran sus líneas y condiciones anteriores
      const [det, cnd] = await Promise.all([leerDetalle(id), leerConds(id)]);
      for (const x of det) await G.eliminar('COT_Detalle', x._id);
      for (const x of cnd) await G.eliminar('COT_CotizacionCondiciones', x._id);
      await auditar(id, 'ACTUALIZAR', { total: cot.total }, { total: t.total });
    }
    // Líneas
    let nD = await G.reservar('DET', F.lineas.length);
    for (let i = 0; i < F.lineas.length; i++) {
      const l = F.lineas[i], r = calcLinea(l);
      await G.crear('COT_Detalle', { Title: 'DET-' + pad(nD++, 6), cotizacion_id: id, linea: i + 1, producto_id: l.producto_id, codigo: l.codigo, descripcion: l.descripcion,
        ficha_tecnica: l.ficha_tecnica, ciudad_sede: l.ciudad_sede, cantidad: Number(l.cantidad), precio_unitario: Number(l.precio_unitario),
        descuento_porcentaje: Number(l.descuento_porcentaje || 0), descuento_valor: r.descuento, subtotal_linea: r.subtotal, neto_linea: r.neto,
        aplica_iva: !!l.aplica_iva, iva_porcentaje: r.iva, iva_valor: r.ivaValor, total_linea: r.total });
    }
    // Condiciones ya resueltas (sin llaves): quedan fijas aunque luego cambien los parámetros
    const ctx = { fecha_vencimiento: vence, lineas: F.lineas.map((l) => ({ codigo: l.codigo, nombre: l.nombre, garantia_meses: l.garantia_meses })) };
    const sel = D.condiciones.filter((x) => F.conds.indexOf(x.Title) >= 0).sort((a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99));
    let nC = await G.reservar('CCO', sel.length);
    for (let i = 0; i < sel.length; i++) {
      const x = sel[i];
      await G.crear('COT_CotizacionCondiciones', { Title: 'CCO-' + pad(nC++, 6), cotizacion_id: id, condicion_id: x.Title, tipo: x.tipo, titulo: x.titulo, texto: textoCond(x, ctx, P), orden: i + 1 });
    }
    return id;
  }

  // ---------- PDF ----------
  async function armarPdf(cot, vistaPrevia) {
    const [det, conds] = await Promise.all([leerDetalle(cot.Title), leerConds(cot.Title)]);
    const e = empresaDe(cot.empresa_id) || {}, com = usuario(cot.comercial_id);
    const doc = await App.cotPdf.generar(cot, det, conds, { params: D.params, productos: App.productos.datos.productos, comercial: com,
      codigoCliente: e.codigo_cliente || e.codigo_cliente_anterior || '', vistaPrevia: !!vistaPrevia });
    return { doc, empresa: e };
  }
  async function emitirPdf(cot) {
    const { doc, empresa } = await armarPdf(cot);
    let res;
    try { res = await App.cotPdf.subir(doc, cot, empresa, D.params); }
    catch (er) {
      // No se pudo archivar: se ofrece la descarga para no perder el trabajo; la cotización sigue en borrador
      doc.save(cot.numero_visible + '.pdf');
      throw new Error(U.mensajeError(er) + ' El PDF se descargó en su equipo, pero la cotización sigue en borrador hasta que se pueda archivar.');
    }
    await G.actualizar('COT_Cotizaciones', cot._id, { estado: cot.estado === 'BORRADOR' ? 'LISTA_PARA_ENVIO' : cot.estado, pdf_url: res.webUrl });
    await auditar(cot.Title, 'GENERAR_PDF', null, { archivo: res.ruta });
    return res;
  }

  // =====================================================================
  // FICHA
  // =====================================================================
  async function vistaFicha(c, id) {
    const cot = D.cotizaciones.find((x) => x.Title === id);
    if (!cot) { c.innerHTML = '<a class="ic-volver" href="#cotizaciones">← Cotizaciones</a><div class="ic-form">No se encontró la cotización ' + esc(id) + '.</div>'; return; }
    const [det, conds] = await Promise.all([leerDetalle(id), leerConds(id)]);
    const ev = estadoVisible(cot), m = cot.moneda || 'COP', com = usuario(cot.comercial_id), e = empresaDe(cot.empresa_id);
    const revisiones = D.cotizaciones.filter((x) => x.consecutivo === cot.consecutivo && x.Title !== cot.Title).sort((a, b) => Number(a.revision) - Number(b.revision));
    const abierta = ['LISTA_PARA_ENVIO', 'ENVIADA', 'EN_NEGOCIACION', 'VENCIDA', 'PENDIENTE_APROBACION'].indexOf(ev) >= 0;
    const esMia = App.usuario.es_admin || cot.comercial_id === yo();
    const acciones = [];
    if (puedeEditar(cot)) acciones.push('<a class="ic-btn sec" href="#cotizaciones/' + esc(id) + '/editar">Editar</a>', '<button class="ic-btn" data-acc="pdf">Generar PDF</button>');
    if (cot.pdf_url) acciones.push('<a class="ic-btn sec" href="' + esc(cot.pdf_url) + '" target="_blank" rel="noopener">Abrir PDF en SharePoint</a>');
    if (cot.estado !== 'BORRADOR') acciones.push('<button class="ic-btn sec" data-acc="descargar">Descargar PDF</button>');
    else acciones.push('<button class="ic-btn sec" data-acc="previa">Vista previa</button>');
    acciones.push('<button class="ic-btn sec" data-acc="excel">Exportar a Excel</button>');
    if (esMia && cot.estado === 'LISTA_PARA_ENVIO') acciones.push('<button class="ic-btn" data-acc="enviada">Marcar como enviada</button>');
    if (esMia && cot.estado === 'ENVIADA') acciones.push('<button class="ic-btn sec" data-acc="negociacion">En negociación</button>');
    if (esMia && ['ENVIADA', 'EN_NEGOCIACION', 'LISTA_PARA_ENVIO'].indexOf(cot.estado) >= 0) acciones.push('<button class="ic-btn" data-acc="ganada">Ganada</button>', '<button class="ic-btn sec" data-acc="perdida">Perdida</button>');
    if (esMia && ['LISTA_PARA_ENVIO', 'PENDIENTE_APROBACION'].indexOf(cot.estado) >= 0) acciones.unshift('<button class="ic-btn sec" data-acc="reabrir">Editar</button>');
    if (esMia && ['ENVIADA', 'EN_NEGOCIACION'].indexOf(cot.estado) >= 0) acciones.unshift('<button class="ic-btn sec" data-acc="revision" title="El cliente ya tiene este PDF: los cambios quedan en una revisión">Editar (nueva revisión)</button>');
    if (esMia && cot.estado === 'GANADA') acciones.push('<button class="ic-btn sec" data-acc="oc">' + (cot.oc ? 'Cambiar OC' : 'Registrar OC') + '</button>');
    if (esMia && cot.estado === 'PERDIDA') acciones.push('<button class="ic-btn sec" data-acc="revision">Nueva revisión</button>');
    if (esMia && ['BORRADOR', 'LISTA_PARA_ENVIO', 'ENVIADA', 'EN_NEGOCIACION'].indexOf(cot.estado) >= 0) acciones.push('<button class="ic-btn peligro" data-acc="anular">Anular</button>');

    c.innerHTML = '<a class="ic-volver" href="#cotizaciones">← Cotizaciones</a>' +
      '<div class="ic-ficha-cab"><div class="principal">' + tagEstado(cot) + (cot.requiere_aprobacion ? ' <span class="ic-tag e-negociacion">Descuento sobre el tope</span>' : '') +
        '<h1>' + esc(cot.numero_visible) + ' · ' + esc(cot.cliente_razon_social) + '</h1>' +
        '<div class="meta"><span>' + U.fmt.fecha(sf(cot.fecha) + 'T12:00:00') + '</span><span>Vence ' + U.fmt.fecha(sf(cot.fecha_vencimiento) + 'T12:00:00') + '</span><span>' + esc(com.nombre || cot.comercial_id) + '</span>' +
        (e ? '<span><a href="#empresas/' + esc(e.Title) + '">Ver empresa</a></span>' : '') + '<span>' + esc(cot.Title) + '</span></div>' +
        '<div class="ic-total-cab">' + dinero(cot.total, m) + ' <span>total con IVA</span></div></div>' +
        '<div class="ic-acciones-cab">' + acciones.join('') + '</div></div>' +
      (function () {   // Líneas guardadas cuyo IVA ya no coincide con el «Aplica IVA» actual del producto
        const dif = det.filter((l) => { const pr = l.producto_id && productoDe(l.producto_id); return pr && aplicaIva(pr) === lineaSinIva(l); });
        if (!dif.length) return '';
        return '<div class="ic-alerta" style="margin-bottom:14px"><b>El IVA cambió en el catálogo.</b> ' + dif.length + ' línea(s) (' + dif.map((l) => esc(l.codigo)).join(', ') + ') se guardaron con un IVA distinto al que hoy tiene el producto. Estos totales y el PDF siguen con el valor anterior. ' +
          (puedeEditar(cot) ? 'Pulsa <b>Editar</b> y guarda la cotización para actualizarla.' : 'Crea una revisión para aplicar el cambio.') + '</div>';
      })() +
      '<div class="ic-ficha-grid">' +
        '<div class="ic-bloque" style="grid-column:1 / -1"><div class="cab"><h2>Productos y servicios</h2></div><div class="cuerpo" style="padding:0">' +
          '<table class="ic-tabla"><thead><tr><th>Código</th><th>Descripción</th><th style="text-align:right">Cant.</th><th style="text-align:right">Unitario</th><th style="text-align:right">Desc.</th><th style="text-align:right">Total</th></tr></thead><tbody>' +
          det.map((l) => '<tr style="cursor:default"><td><b>' + esc(l.codigo) + '</b>' + (l.ciudad_sede ? '<span class="sec">' + esc(l.ciudad_sede) + '</span>' : '') + (lineaSinIva(l) ? '<br>' + SIN_IVA : '') + '</td><td>' + esc(l.descripcion) +
            (l.ficha_tecnica ? '<span class="sec">' + esc(String(l.ficha_tecnica).split(/\r?\n/).filter(Boolean).join(' · ')) + '</span>' : '') + '</td><td style="text-align:right">' + U.fmt.num(l.cantidad) + '</td>' +
            '<td style="text-align:right;white-space:nowrap">' + dinero(l.precio_unitario, m) + '</td><td style="text-align:right;white-space:nowrap">' + (Number(l.descuento_porcentaje) ? U.fmt.num(l.descuento_porcentaje) + ' %' : '—') + '</td>' +
            '<td style="text-align:right;white-space:nowrap"><b>' + dinero(l.neto_linea, m) + '</b></td></tr>').join('') + '</tbody></table>' +
          '<dl class="ic-datos ic-totales-ficha"><dt>Subtotal</dt><dd>' + dinero(cot.subtotal_bruto, m) + '</dd>' + (Number(cot.descuento_total) ? '<dt>Descuentos</dt><dd>- ' + dinero(cot.descuento_total, m) + '</dd>' : '') +
          (function () { const sin = det.filter(lineaSinIva).reduce((x, l) => x + Number(l.neto_linea || 0), 0); return sin ? '<dt>Base con IVA</dt><dd>' + dinero(Number(cot.subtotal_neto) - sin, m) + '</dd><dt>Base sin IVA</dt><dd>' + dinero(sin, m) + '</dd>' : ''; })() +
          '<dt>IVA</dt><dd>' + dinero(cot.iva_total, m) + '</dd><dt><b>Total</b></dt><dd><b>' + dinero(cot.total, m) + '</b></dd></dl></div></div>' +
        '<div class="ic-bloque"><div class="cab"><h2>Cliente</h2></div><div class="cuerpo"><dl class="ic-datos">' +
          fila('Empresa', cot.cliente_razon_social) + fila('NIT', cot.cliente_nit) + fila('Contacto', cot.contacto_nombre) + fila('Teléfono', cot.contacto_telefono) + fila('Correo', cot.contacto_email) +
          fila('Dirección', [cot.cliente_direccion, cot.cliente_ciudad].filter(Boolean).join(' · ')) + fila('Moneda', m + (cot.trm_referencia ? ' · TRM ' + U.fmt.cop(cot.trm_referencia) : '')) + '</dl></div></div>' +
        '<div class="ic-bloque"><div class="cab"><h2>Seguimiento</h2></div><div class="cuerpo"><dl class="ic-datos">' +
          fila('Estado', ESTADOS[ev] ? ESTADOS[ev][0] : ev) + fila('Enviada', cot.fecha_envio ? U.fmt.fechaHora(cot.fecha_envio) : '') + fila('Cerrada', cot.fecha_cierre ? U.fmt.fechaHora(cot.fecha_cierre) : '') + fila('Orden de compra (OC)', cot.estado === 'GANADA' ? cot.oc : '') +
          fila('Motivo de pérdida', nombreMotivo(cot)) + fila('Comentario', cot.estado === 'PERDIDA' ? cot.comentario_perdida : '') +
          fila('Línea de negocio', cot.linea_negocio ? (LINEAS.find((x) => x[0] === cot.linea_negocio) || [0, cot.linea_negocio])[1] : '') +
          fila('Revisión de', cot.cotizacion_origen_id ? (D.cotizaciones.find((x) => x.Title === cot.cotizacion_origen_id) || {}).numero_visible : '') + '</dl>' +
          (revisiones.length ? '<p class="ic-conteo" style="margin-top:10px">Otras versiones: ' + revisiones.map((r) => '<a href="#cotizaciones/' + esc(r.Title) + '">' + esc(r.numero_visible) + '</a>').join(' · ') + '</p>' : '') +
          (cot.observaciones_internas ? '<p class="ic-conteo" style="margin-top:10px;white-space:pre-line"><b>Notas internas:</b> ' + esc(cot.observaciones_internas) + '</p>' : '') + '</div></div>' +
        '<div class="ic-bloque" style="grid-column:1 / -1"><div class="cab"><h2>Introducción y condiciones (como salen en el PDF)</h2></div><div class="cuerpo">' +
          (cot.titulo_seccion ? '<p><b>' + esc(cot.titulo_seccion) + '</b></p>' : '') + '<p style="white-space:pre-line">' + esc(cot.texto_introduccion || '') + '</p>' +
          conds.map((x) => '<p><b>' + esc(x.titulo) + ':</b> <span style="white-space:pre-line">' + esc(x.texto) + '</span></p>').join('') + '</div></div>' +
        (App.interacciones ? '<div class="ic-bloque" style="grid-column:1 / -1" id="zIntCot"></div>' : '') +
      '</div>';
    c.querySelectorAll('[data-acc]').forEach((b) => { b.onclick = () => accion(c, cot, b.dataset.acc, b); });
    if (App.interacciones) App.interacciones.bloqueCotizacion(U.$('#zIntCot', c), cot);
  }
  const fila = (k, v) => v ? '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>' : '';
  // Nombre del motivo: el vigente en COT_MotivosPerdida; si es una cotización antigua, el de la lista fija
  function nombreMotivo(cot) {
    if (cot.motivo_perdida_id) { const m = (D.motivos || []).find((x) => x.Title === cot.motivo_perdida_id); return m ? m.nombre : cot.motivo_perdida_id; }
    return cot.motivo_perdida ? (MOTIVOS.find((x) => x[0] === cot.motivo_perdida) || [0, cot.motivo_perdida])[1] : '';
  }

  // OC del cliente en una cotización ganada: se pide al marcarla ganada (opcional; puede llegar después) y se registra o cambia desde la ficha.
  // Devuelve el texto (vacío si no la escribió) o null si canceló.
  function pedirOC(cot, titulo, boton, texto) {
    return new Promise((fin) => {
      let listo = false; const salir = (v) => { if (listo) return; listo = true; U.cerrarModal(); fin(v); };
      U.modal(titulo, '<form class="ic-form" id="fOC" novalidate>' + (texto ? '<p style="margin-top:0">' + esc(texto) + '</p>' : '') + '<div class="ic-campos">' +
        U.campo({ name: 'oc', label: 'Orden de compra (OC) del cliente', valor: cot.oc || '', c: 'c12', ph: 'Número de la OC', ayuda: 'Si todavía no la tiene, déjela en blanco y regístrela después con «Registrar OC».' }) +
        '</div><div class="ic-acciones"><button type="button" class="ic-btn sec" id="bOCno">Cancelar</button><button class="ic-btn" id="bOCsi">' + esc(boton) + '</button></div></form>', (m) => {
        U.$('#bOCno', m).onclick = () => salir(null);
        U.$('#fOC', m).onsubmit = (ev) => { ev.preventDefault(); salir(String(U.leerForm(ev.target).oc || '').trim()); };
        const i = U.$('[name=oc]', m); if (i) i.focus();
      });
    });
  }
  async function guardarOC(cot, campos) { await G.actualizar('COT_Cotizaciones', cot._id, campos); }
  const errOC = (e) => /\boc\b|Field|campo/i.test(String(e && e.message || '')) && !(e && e.status === 403) ? 'No se guardó la OC: falta la columna «oc» en COT_Cotizaciones. Un administrador debe abrir el Instalador de Comercial y dar clic en «Crear estructura».' : U.mensajeError(e);
  async function accion(c, cot, acc, boton) {
    const recargar = async (msg) => { await cargar(true); await vistaFicha(c, cot.Title); if (msg) U.aviso(msg, 'ok'); };
    const cambiar = async (campos, accionAud, msg) => {
      try { await G.actualizar('COT_Cotizaciones', cot._id, campos, cot._etag); await auditar(cot.Title, accionAud, { estado: cot.estado }, campos); await recargar(msg); }
      catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
    };
    if (acc === 'pdf') {
      if (!String(param('SITIO_DOCUMENTAL_URL') || '').trim()) { U.aviso('Falta configurar el sitio documental en Administración › Parámetros.', 'warn', 7000); return; }
      if (!await U.confirmar('Generar el PDF', 'Se genera el PDF y se archiva en SharePoint. Mientras no la marque como enviada la puede volver a editar con el mismo número; después de enviada, los cambios quedan en una revisión. ¿Continuar?', 'Generar PDF')) return;
      await U.conCarga(boton, async () => { try { await emitirPdf(cot); await recargar('PDF generado y archivado'); } catch (e) { U.aviso(U.mensajeError(e), 'err', 10000); } });
    } else if (acc === 'reabrir') {
      if (!await U.confirmar('Editar la cotización', 'Todavía no se ha enviado al cliente, así que se reabre como borrador con el mismo número (' + cot.numero_visible + ') y la fecha de hoy.\nCuando genere el PDF otra vez, reemplaza al anterior en SharePoint. ¿Continuar?', 'Editar')) return;
      await U.conCarga(boton, async () => {
        try {
          const f = hoy(), campos = { estado: 'BORRADOR', fecha: f, fecha_vencimiento: sumarHabiles(f, Number(param('VIGENCIA_DIAS_HABILES') || 10)) };
          await G.actualizar('COT_Cotizaciones', cot._id, campos, cot._etag);
          await auditar(cot.Title, 'CAMBIO_ESTADO', { estado: cot.estado }, Object.assign({ nota: 'Reabierta para editar' }, campos));
          await cargar(true); location.hash = '#cotizaciones/' + cot.Title + '/editar';
        } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
      });
    } else if (acc === 'previa') {
      const win = window.open('', '_blank');
      await U.conCarga(boton, async () => { try { const { doc } = await armarPdf(cot, true); const url = URL.createObjectURL(doc.output('blob')); if (win) win.location.href = url; else doc.save('Vista_previa.pdf'); } catch (e) { if (win) win.close(); U.aviso(U.mensajeError(e), 'err', 8000); } });
    } else if (acc === 'excel') {
      await U.conCarga(boton, async () => {
        try {
          const [det, conds] = await Promise.all([leerDetalle(cot.Title), leerConds(cot.Title)]);
          const e = empresaDe(cot.empresa_id) || {};
          await App.cotExcel.exportar(cot, det, conds, { params: D.params, comercial: usuario(cot.comercial_id), codigoCliente: e.codigo_cliente || e.codigo_cliente_anterior || '' });
        } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); }
      });
    } else if (acc === 'descargar') {
      await U.conCarga(boton, async () => { try { const { doc } = await armarPdf(cot); doc.save(cot.numero_visible + '.pdf'); } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); } });
    } else if (acc === 'enviada') {
      if (await U.confirmar('Marcar como enviada', '¿Ya envió el PDF al cliente?', 'Sí, enviada')) await cambiar({ estado: 'ENVIADA', fecha_envio: new Date().toISOString() }, 'CAMBIO_ESTADO', 'Cotización marcada como enviada');
    } else if (acc === 'negociacion') {
      await cambiar({ estado: 'EN_NEGOCIACION' }, 'CAMBIO_ESTADO', 'En negociación');
    } else if (acc === 'oc') {
      const oc = await pedirOC(cot, 'Orden de compra · ' + cot.numero_visible, 'Guardar');
      if (oc === null) return;
      try { await guardarOC(cot, { oc }); await auditar(cot.Title, 'ACTUALIZAR', { oc: cot.oc || '' }, { oc }); await recargar(oc ? 'OC registrada' : 'OC borrada'); }
      catch (er) { U.aviso(errOC(er), 'err', 9000); }
    } else if (acc === 'ganada') {
      const e = empresaDe(cot.empresa_id);
      const pasa = e && e.estado_comercial !== 'CLIENTE';
      const oc = await pedirOC(cot, 'Cotización ganada', 'Marcar ganada', '¡Felicitaciones! Se marca ' + cot.numero_visible + ' como ganada.' + (pasa ? ' ' + e.razon_social + ' pasa de prospecto a CLIENTE y recibe su código de cliente.' : ''));
      if (oc === null) return;
      try {
        await G.actualizar('COT_Cotizaciones', cot._id, { estado: 'GANADA', fecha_cierre: new Date().toISOString() }, cot._etag);
        await auditar(cot.Title, 'CAMBIO_ESTADO', { estado: cot.estado }, { estado: 'GANADA' });
        if (oc) { try { await guardarOC(cot, { oc }); } catch (er) { U.aviso(errOC(er), 'warn', 10000); } }
        if (pasa) {
          let cod = pad(await G.siguiente('CLI'), 4);
          while (App.empresas.datos.empresas.some((x) => x.codigo_cliente === cod)) cod = pad(await G.siguiente('CLI'), 4);   // por si hay códigos creados a mano
          await G.actualizar('MAE_Empresas', e._id, { estado_comercial: 'CLIENTE', codigo_cliente: cod });
          App.admin && App.admin.auditar && await App.admin.auditar('EMPRESA', e.Title, 'CAMBIO_ESTADO', { estado_comercial: 'PROSPECTO' }, { estado_comercial: 'CLIENTE', codigo_cliente: cod, por: cot.numero_visible });
        }
        await recargar('Cotización ganada' + (pasa ? ': ' + e.razon_social + ' ya es cliente' : ''));
      } catch (er) { U.aviso(U.mensajeError(er), 'err', 8000); }
    } else if (acc === 'perdida') {
      const lista = D.motivos ? D.motivos.filter((x) => x.estado !== 'INACTIVO') : null;
      const op = lista ? lista.map((x) => [x.Title, x.nombre]) : MOTIVOS;
      const pide = (v) => lista ? !!(lista.find((x) => x.Title === v) || {}).pide_comentario : v === 'OTRO';
      U.modal('Cotización perdida · ' + cot.numero_visible, '<form class="ic-form" id="fPer" novalidate><div class="ic-campos">' +
        U.campo({ name: 'motivo', label: 'Motivo', t: 'select', op, req: true, c: 'c12', ayuda: App.usuario.es_admin ? 'Las opciones se administran en Administración › Motivos de pérdida.' : '' }) +
        U.campo({ name: 'detalle', label: 'Comentario', t: 'textarea', filas: 3, c: 'c12', ph: 'Ej.: compraron a otro proveedor a $ 1.200.000; volver a contactar en enero' }) +
        '</div><div class="ic-acciones"><button type="button" class="ic-btn sec" id="bC">Cancelar</button><button class="ic-btn peligro" id="bG">Marcar perdida</button></div></form>', (m) => {
        U.$('#bC', m).onclick = U.cerrarModal;
        const lbl = U.$('label[for=f_detalle]', m), sel = U.$('[name=motivo]', m);
        sel.onchange = () => { lbl.innerHTML = 'Comentario' + (pide(sel.value) ? ' <span class="req">*</span>' : ' (opcional)'); };
        sel.onchange();
        U.$('#fPer', m).onsubmit = async (ev) => {
          ev.preventDefault(); const v = U.leerForm(ev.target), err = {};
          if (!v.motivo) err.motivo = 'Elija el motivo';
          if (v.motivo && pide(v.motivo) && !v.detalle) err.detalle = 'Este motivo pide un comentario';
          if (!U.marcarErrores(ev.target, err)) return;
          U.cerrarModal();
          const campos = { estado: 'PERDIDA', fecha_cierre: new Date().toISOString() };
          if (lista) { campos.motivo_perdida_id = v.motivo; campos.comentario_perdida = v.detalle; }
          else { campos.motivo_perdida = v.motivo; campos.observaciones_internas = notas(cot, v.detalle ? 'Perdida: ' + v.detalle : ''); }
          await cambiar(campos, 'CAMBIO_ESTADO', 'Cotización marcada como perdida');
        };
      });
    } else if (acc === 'anular') {
      U.modal('Anular cotización', '<form class="ic-form" id="fAn" novalidate><p style="margin:0 0 10px">La cotización ' + esc(cot.numero_visible) + ' queda anulada y no se puede reactivar. Su número no se vuelve a usar.</p><div class="ic-campos">' +
        U.campo({ name: 'motivo', label: 'Motivo', t: 'textarea', filas: 2, req: true, c: 'c12' }) +
        '</div><div class="ic-acciones"><button type="button" class="ic-btn sec" id="bC">Cancelar</button><button class="ic-btn peligro" id="bG">Anular</button></div></form>', (m) => {
        U.$('#bC', m).onclick = U.cerrarModal;
        U.$('#fAn', m).onsubmit = async (ev) => { ev.preventDefault(); const v = U.leerForm(ev.target); if (!U.marcarErrores(ev.target, v.motivo ? {} : { motivo: 'Escriba el motivo' })) return;
          U.cerrarModal(); await cambiar({ estado: 'ANULADA', fecha_cierre: new Date().toISOString(), observaciones_internas: notas(cot, 'Anulada: ' + v.motivo) }, 'ANULAR', 'Cotización anulada'); };
      });
    } else if (acc === 'revision') {
      if (!await U.confirmar(cot.estado === 'PERDIDA' ? 'Nueva revisión' : 'Editar con nueva revisión', (cot.estado === 'PERDIDA' ? '' : 'El cliente ya recibió ' + cot.numero_visible + ', así que no se modifica: ') + 'Se crea un borrador ' + cot.consecutivo + '-R' + (siguienteRevision(cot)) + ' con las mismas líneas y condiciones, tomando los precios y parámetros vigentes hoy. ' + cot.numero_visible + ' queda como Reemplazada. ¿Continuar?', 'Crear revisión')) return;
      await U.conCarga(boton, async () => { try { const id = await crearRevision(cot); U.aviso('Revisión creada', 'ok'); location.hash = '#cotizaciones/' + id + '/editar'; } catch (e) { U.aviso(U.mensajeError(e), 'err', 8000); } });
    }
  }
  const notas = (cot, extra) => [cot.observaciones_internas, extra ? extra + ' (' + App.usuario.iniciales + ', ' + hoy() + ')' : ''].filter(Boolean).join('\n');
  const siguienteRevision = (cot) => D.cotizaciones.filter((x) => x.consecutivo === cot.consecutivo).reduce((mx, x) => Math.max(mx, Number(x.revision || 0)), 0) + 1;

  // Revisión: nueva cotización con el mismo consecutivo; precios y textos vigentes hoy
  async function crearRevision(cot) {
    const [det, conds] = await Promise.all([leerDetalle(cot.Title), leerConds(cot.Title)]);
    const rev = siguienteRevision(cot), id = 'COT-' + pad(await G.siguiente('COT'), 6);
    const campos = {}; ['empresa_id', 'sucursal_id', 'contacto_id', 'cliente_nit', 'cliente_razon_social', 'cliente_ciudad', 'cliente_direccion', 'contacto_nombre', 'contacto_telefono', 'contacto_email',
      'moneda', 'trm_referencia', 'titulo_seccion', 'texto_introduccion'].concat(D.motivos ? ['linea_negocio'] : []).forEach((k) => { campos[k] = cot[k]; });
    await G.crear('COT_Cotizaciones', Object.assign(campos, { Title: id, consecutivo: cot.consecutivo, revision: rev, numero_visible: cot.consecutivo + '-R' + rev, cotizacion_origen_id: cot.Title,
      comercial_id: cot.comercial_id, fecha: hoy(), fecha_vencimiento: sumarHabiles(hoy(), Number(param('VIGENCIA_DIAS_HABILES') || 10)), estado: 'BORRADOR' }));
    // Líneas con el precio vigente del catálogo (si el producto sigue existiendo y tiene precio)
    let nD = await G.reservar('DET', det.length);
    const tot = { bruto: 0, desc: 0, neto: 0, iva: 0 };
    for (const l of det) {
      const pv = l.producto_id ? App.productos.precioVigente(l.producto_id, Number(l.cantidad)) : null;   // con precios por volumen, el rango de la cantidad
      const pu = pv && Number(pv.valor) > 0 && (pv.moneda || 'COP') === (cot.moneda || 'COP') ? Number(pv.valor) : Number(l.precio_unitario);
      const m = cot.moneda || 'COP', sub = redondear(Number(l.cantidad) * pu, m), dsc = redondear(sub * Number(l.descuento_porcentaje || 0) / 100, m), neto = sub - dsc;
      const pr = l.producto_id ? productoDe(l.producto_id) : null, conIva = pr ? aplicaIva(pr) : !!l.aplica_iva;   // IVA según el producto actual
      const iva = conIva ? ivaPct() : 0, ivaV = redondear(neto * iva / 100, m);
      tot.bruto += sub; tot.desc += dsc; tot.neto += neto; tot.iva += ivaV;
      await G.crear('COT_Detalle', { Title: 'DET-' + pad(nD++, 6), cotizacion_id: id, linea: l.linea, producto_id: l.producto_id, codigo: l.codigo, descripcion: l.descripcion, ficha_tecnica: l.ficha_tecnica,
        ciudad_sede: l.ciudad_sede, cantidad: l.cantidad, precio_unitario: pu, descuento_porcentaje: l.descuento_porcentaje, descuento_valor: dsc, subtotal_linea: sub, neto_linea: neto,
        aplica_iva: conIva, iva_porcentaje: iva, iva_valor: ivaV, total_linea: neto + ivaV });
    }
    await G.actualizar('COT_Cotizaciones', (await G.items('COT_Cotizaciones', { filtro: "fields/Title eq '" + id + "'" }))[0]._id,
      { subtotal_bruto: tot.bruto, descuento_total: tot.desc, subtotal_neto: tot.neto, iva_total: tot.iva, total: tot.bruto - tot.desc + tot.iva });
    let nC = await G.reservar('CCO', conds.length);
    for (const x of conds) await G.crear('COT_CotizacionCondiciones', { Title: 'CCO-' + pad(nC++, 6), cotizacion_id: id, condicion_id: x.condicion_id, tipo: x.tipo, titulo: x.titulo, texto: x.texto, orden: x.orden });
    await G.actualizar('COT_Cotizaciones', cot._id, { estado: 'REEMPLAZADA' });
    await auditar(id, 'REVISION', { origen: cot.numero_visible }, { numero: cot.consecutivo + '-R' + rev });
    await cargar(true);
    return id;   // se abre en edición: al guardar se recalculan totales y se re-resuelven las condiciones con los datos de hoy
  }

  App.cotizaciones = { cargar, datos: D, sumarHabiles, estadoVisible, nombreMotivo, ESTADOS, LINEAS, param };
})();
