/* =====================================================================
   APP-123 · Bonos por indicadores — cargar desde archivo y descargar Excel
   1) Reporte de la Mesa de Ayuda (tickets_AAAA-MM-DD.csv): tiquetes cerrados
      por técnico y mes → «Tiquetes cerrados» de la captura de técnicos.
   2) Excel del bono (formato IC_Metricas_Bonos_Tecnicos_PM_v7): hojas Captura
      técnicos, Captura Coordinador IMP, Captura Contabilidad y Proyectos
      Coordinador IMP; opcional, Parámetros y Equipo.
   3) Descargar el Excel del trimestre (mismo formato: sirve de plantilla).
   ===================================================================== */
(function () {
  const U = IC.ui, esc = U.esc, G = IC.graph, C = BON.calc;
  let A = null;   // BON.app (se toma al usar, porque app.js carga después)
  const pad = (n) => String(n).padStart(2, '0');

  function cargarXLSX() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar la librería de Excel.')); document.head.appendChild(s); });
  }

  // ---------- Fechas de archivos ----------
  // Serial de Excel, «dd/mm/aaaa [hh:mm]», «aaaa-mm-dd» o Date → «aaaa-mm-dd»
  function fechaDe(v) {
    if (v === null || v === undefined || v === '') return '';
    if (v instanceof Date && !isNaN(v)) return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate());
    if (typeof v === 'number' && window.XLSX) { const d = XLSX.SSF.parse_date_code(v); return d ? d.y + '-' + pad(d.m) + '-' + pad(d.d) : ''; }
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return m[3] + '-' + pad(m[2]) + '-' + pad(m[1]);
    return '';
  }
  const nombreNorm = (s) => U.norm(s).replace(/\s+/g, ' ').trim();

  // ---------- CSV (separador ; o ,) ----------
  function leerCSV(txt) {
    txt = txt.replace(/^﻿/, '');
    const l1 = txt.split(/\r?\n/)[0] || '', sep = (l1.match(/;/g) || []).length >= (l1.match(/,/g) || []).length ? ';' : ',';
    const filas = []; let fila = [], campo = '', q = false;
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (q) { if (ch === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else q = false; } else campo += ch; continue; }
      if (ch === '"') q = true;
      else if (ch === sep) { fila.push(campo); campo = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; fila.push(campo); filas.push(fila); fila = []; campo = ''; }
      else campo += ch;
    }
    if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
    return filas.filter((f) => f.some((x) => String(x).trim() !== ''));
  }

  // =====================================================================
  // 1) MESA DE AYUDA
  // =====================================================================
  async function leerTickets(file) {
    let filas;
    if (/\.csv$|\.txt$/i.test(file.name)) filas = leerCSV(await file.text());
    else { await cargarXLSX(); const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }); filas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true }); }
    if (!filas.length) throw new Error('El archivo está vacío.');
    const cab = filas[0].map((h) => U.norm(h).trim());
    const col = (re) => cab.findIndex((h) => re.test(h));
    const ix = { n: col(/^n|numero|^id$/), asig: col(/asignado/), est: col(/^estado/), cre: col(/^creado|fecha de creacion/), res: col(/^resuelto|fecha de (resolucion|cierre)/) };
    const faltan = [['asig', 'Asignado a'], ['est', 'Estado'], ['cre', 'Creado']].filter(([k]) => ix[k] < 0).map((x) => '«' + x[1] + '»');
    if (faltan.length) throw new Error('No encuentro la(s) columna(s) ' + faltan.join(', ') + ' en el archivo. ¿Es el reporte de tiquetes de la Mesa de Ayuda?');
    return filas.slice(1).map((f) => ({ n: ix.n >= 0 ? f[ix.n] : '', asignado: String(f[ix.asig] || '').replace(/\s+/g, ' ').trim(), estado: String(f[ix.est] || '').trim(),
      creado: fechaDe(f[ix.cre]), resuelto: ix.res >= 0 ? fechaDe(f[ix.res]) : '' })).filter((t) => t.asignado || t.estado);
  }
  // Técnico del equipo que corresponde a un nombre de la Mesa de Ayuda: por el «nombre en la Mesa de Ayuda»,
  // por nombre igual o si todas las palabras del nombre más corto están en el otro (ej. «David Loaiza» ↔ «David Andrés Loaiza»)
  function emparejar(nombre, tecnicos) {
    const n = nombreNorm(nombre); if (!n) return '';
    const t1 = tecnicos.find((t) => t.alias && nombreNorm(t.alias) === n) || tecnicos.find((t) => nombreNorm(t.nombre) === n);
    if (t1) return t1.nombre;
    const pal = (s) => nombreNorm(s).split(' ').filter((w) => w.length > 2);
    const cand = tecnicos.filter((t) => { const a = pal(t.nombre), b = pal(n); const [c, l] = a.length <= b.length ? [a, b] : [b, a]; return c.length >= 2 && c.every((w) => l.indexOf(w) >= 0); });
    return cand.length === 1 ? cand[0].nombre : '';
  }
  const esCerrado = (e) => /^(cerrad|resuelt)/.test(U.norm(e));

  function vistaMesa(c, tickets, nombreArchivo) {
    const P0 = A.P(), tecs = P0.equipo.tecnicos.filter((t) => t.nombre);
    const asignados = Array.from(new Set(tickets.map((t) => t.asignado).filter(Boolean))).sort();
    const mapa = {}; asignados.forEach((a) => { mapa[a] = emparejar(a, tecs); });
    const estados = {}; tickets.forEach((t) => { estados[t.estado] = (estados[t.estado] || 0) + 1; });
    const ejemplo = tecs.length && tecs.every((t) => /^T[eé]cnico \d+$/i.test(t.nombre));
    const caja = c.querySelector('#resMesa');
    function pintar() {
      const regla = (caja.querySelector('#selRegla') || {}).value || 'resuelto';
      const mesDe = (t) => (regla === 'resuelto' && t.resuelto ? t.resuelto : t.creado).slice(0, 7) + '-01';
      const conteo = {}, abiertos = {};
      let porCreado = 0;
      tickets.forEach((t) => {
        const persona = mapa[t.asignado]; if (!persona || persona === '__omitir') return;
        const nombre = persona === '__nuevo' ? t.asignado : persona;
        if (!esCerrado(t.estado)) { abiertos[nombre] = (abiertos[nombre] || 0) + 1; return; }
        if (!t.creado && !t.resuelto) return;
        if (regla === 'resuelto' && !t.resuelto) porCreado++;
        const k = nombre + '|' + mesDe(t); conteo[k] = (conteo[k] || 0) + 1;
      });
      const filas = Object.keys(conteo).sort((a, b) => a.split('|')[1].localeCompare(b.split('|')[1]) || a.localeCompare(b)).map((k) => {
        const [persona, mes] = k.split('|');
        const ya = A.capturasDeTodas().find((x) => x.bono === 'tec' && x.mes === mes && x.persona === persona);
        return { persona, mes, n: conteo[k], actual: ya ? ya.valores.cerrados : null };
      });
      const opciones = (a) => '<select data-a="' + esc(a) + '"><option value="">— Elige —</option><option value="__omitir"' + (mapa[a] === '__omitir' ? ' selected' : '') + '>No es técnico (omitir)</option>' +
        tecs.map((t) => '<option' + (mapa[a] === t.nombre ? ' selected' : '') + ' value="' + esc(t.nombre) + '">' + esc(t.nombre) + '</option>').join('') +
        '<option value="__nuevo"' + (mapa[a] === '__nuevo' ? ' selected' : '') + '>+ Agregar al equipo como técnico</option></select>';
      const pendientes = asignados.filter((a) => !mapa[a]);
      caja.innerHTML = '<div class="ic-alerta chica">«' + esc(nombreArchivo) + '»: ' + tickets.length + ' tiquetes · ' + Object.keys(estados).map((e) => esc(e) + ' ' + estados[e]).join(' · ') + '.<br>' +
        '<b>Qué trae el reporte para el bono:</b> solo los <b>tiquetes cerrados por técnico y mes</b> (columna «Tiquetes cerrados»). ' +
        '<b>No trae</b> el cumplimiento de SLA (no tiene el SLA ni el tiempo de respuesta, y la fecha «Resuelto» viene vacía en muchos tiquetes), ni las encuestas CSAT, ni si el tiquete quedó bien actualizado o se creó y cerró de inmediato: esos datos se registran a mano en Técnicos › Editar.</div>' +
        (ejemplo ? '<div class="ic-alerta chica">El equipo todavía tiene los nombres de ejemplo del Excel (Técnico 1, 2, 3). Elige «+ Agregar al equipo como técnico» para cada técnico real; luego puedes desactivar o quitar los de ejemplo en Parámetros › Equipo.</div>' : '') +
        '<h3 class="bon-h3">1. ¿Quién es quién?</h3><table class="ic-tabla bon-tabla"><thead><tr><th>«Asignado a» en el reporte</th><th class="num">Tiquetes</th><th>Técnico del bono</th></tr></thead><tbody>' +
        asignados.map((a) => '<tr><td><b>' + esc(a) + '</b></td><td class="num">' + tickets.filter((t) => t.asignado === a).length + '</td><td>' + opciones(a) + '</td></tr>').join('') + '</tbody></table>' +
        (pendientes.length ? '<p class="ic-conteo">Falta elegir: ' + esc(pendientes.join(', ')) + '. Mientras no se elija, sus tiquetes no se cargan.</p>' : '') +
        '<h3 class="bon-h3">2. Mes de cada tiquete cerrado</h3><select id="selRegla"><option value="resuelto"' + (regla === 'resuelto' ? ' selected' : '') + '>Fecha «Resuelto»; si está vacía, fecha «Creado»</option><option value="creado"' + (regla === 'creado' ? ' selected' : '') + '>Fecha «Creado»</option></select>' +
        (regla === 'resuelto' && porCreado ? ' <span class="ic-conteo">' + porCreado + ' tiquete(s) cerrado(s) sin fecha «Resuelto» se cuentan en su mes de creación.</span>' : '') +
        '<h3 class="bon-h3">3. Tiquetes cerrados que se van a cargar</h3>' +
        (filas.length ? '<table class="ic-tabla bon-tabla"><thead><tr><th><input type="checkbox" id="chkTodos" checked></th><th>Técnico</th><th>Mes</th><th>Trimestre</th><th class="num">Cerrados (reporte)</th><th class="num">Valor actual en la app</th><th class="num">Abiertos o en espera (no cuentan)</th></tr></thead><tbody>' +
          filas.map((f, i) => '<tr><td><input type="checkbox" data-i="' + i + '" checked></td><td><b>' + esc(f.persona) + '</b>' + (tecs.some((t) => t.nombre === f.persona) ? '' : ' <span class="bon-est pend">nuevo en el equipo</span>') + '</td><td>' + esc(A.mesTexto(f.mes)) + '</td><td>' + C.trimestreDe(f.mes) + '</td><td class="num"><b>' + f.n + '</b></td>' +
            '<td class="num' + (f.actual !== null && f.actual !== undefined && f.actual !== f.n ? ' cambia' : '') + '">' + (f.actual === null || f.actual === undefined ? '—' : f.actual) + '</td><td class="num sec">' + (abiertos[f.persona] && i === filas.findIndex((x) => x.persona === f.persona) ? abiertos[f.persona] + ' en total' : '') + '</td></tr>').join('') +
          '</tbody></table><p class="ic-conteo">Si el técnico ya tiene ese mes registrado, solo se reemplaza «Tiquetes cerrados»; los demás datos del mes se conservan. Si no lo tiene, se crea el mes con los otros datos en blanco (—) para completarlos a mano.</p>' +
          '<div class="ic-acciones" style="justify-content:flex-start"><button class="ic-btn" id="bGuardarMesa">Guardar tiquetes cerrados</button></div>'
          : '<p class="ic-conteo">No hay tiquetes cerrados de técnicos para cargar con las elecciones actuales.</p>');
      caja.querySelectorAll('[data-a]').forEach((s) => { s.onchange = () => { mapa[s.dataset.a] = s.value; pintar(); }; });
      caja.querySelector('#selRegla').onchange = pintar;
      const todos = caja.querySelector('#chkTodos'); if (todos) todos.onchange = () => caja.querySelectorAll('[data-i]').forEach((k) => { k.checked = todos.checked; });
      const b = caja.querySelector('#bGuardarMesa');
      if (b) b.onclick = () => U.conCarga(b, async () => {
        const elegidas = Array.from(caja.querySelectorAll('[data-i]')).filter((k) => k.checked).map((k) => filas[+k.dataset.i]);
        if (!elegidas.length) { U.aviso('No hay filas marcadas.', 'error'); return; }
        try {
          // Equipo: técnicos nuevos y «nombre en la Mesa de Ayuda» de los emparejados a mano, en los parámetros de cada trimestre que se toca
          const nuevos = asignados.filter((a) => mapa[a] === '__nuevo');
          const alias = asignados.filter((a) => mapa[a] && mapa[a][0] !== '_' && nombreNorm(a) !== nombreNorm(mapa[a]));
          const ts = Array.from(new Set(elegidas.map((f) => C.trimestreDe(f.mes))));
          if (nuevos.length || alias.length) {
            for (const t of ts) {
              const Pt = A.paramDe(t).P;
              nuevos.forEach((a) => { if (!Pt.equipo.tecnicos.some((x) => nombreNorm(x.nombre) === nombreNorm(a))) Pt.equipo.tecnicos.push({ nombre: a, cargo: 'Técnico de soporte', activo: 'Sí', alias: '' }); });
              alias.forEach((a) => { const x = Pt.equipo.tecnicos.find((k) => k.nombre === mapa[a]); if (x && !x.alias) x.alias = a; });
              await A.guardarParam(t, Pt);
            }
          }
          let nuevosReg = 0, act = 0;
          for (const f of elegidas) { const r = await A.guardarCaptura('tec', f.mes, f.persona, { cerrados: f.n }, { origen: 'Mesa de Ayuda' }); if (r === 'nuevo') nuevosReg++; else act++; }
          U.aviso('Mesa de Ayuda cargada: ' + nuevosReg + ' mes(es) nuevo(s) y ' + act + ' actualizado(s). Completa SLA, CSAT y actualización en Técnicos.', 'ok', 9000);
          location.hash = '#tecnicos';
        } catch (e) { U.aviso(U.mensajeError(e), 'error'); }
      });
    }
    pintar();
  }

  // =====================================================================
  // 2) EXCEL DEL BONO (formato v7)
  // =====================================================================
  const HOJAS = { tec: 'Captura técnicos', coo: 'Captura Coordinador IMP', con: 'Captura Contabilidad', pro: 'Proyectos Coordinador IMP' };
  // Encabezados de cada hoja (fila 4 del Excel) → campo
  const COLS = {
    tec: [['mes (1er dia)', 'mes'], ['tecnico', 'persona'], ['tiquetes cerrados', 'cerrados'], ['cerrados dentro de sla', 'en_sla'], ['encuestas csat respondidas', 'encuestas'],
      ['suma de calificaciones csat', 'suma_csat'], ['tiquetes bien actualizados', 'bien'], ['creados y cerrados de inmediato', 'inmediato'], ['observaciones', 'observaciones']],
    coo: [['mes (1er dia)', 'mes'], ['proyectos iniciados', 'iniciados'], ['fichas de proyecto', 'fichas'], ['actualizaciones de tablero programadas', 'act_prog'], ['actualizaciones hechas', 'act_ok'],
      ['bloqueos', 'bloqueos'], ['registrados a tiempo', 'bloq_ok'], ['ceremonias e informes programados', 'ceremonias'], ['realizados a tiempo', 'cer_ok'], ['observaciones', 'observaciones']],
    con: [['mes (1er dia)', 'mes'], ['fecha real de cierre', 'fecha_cierre'], ['entrega pyg', 'entrega_pyg'], ['entrega conciliacion', 'entrega_conciliacion'], ['entrega flujo', 'entrega_flujo'],
      ['obligaciones tributarias', 'obligaciones'], ['presentadas y pagadas', 'obl_ok'], ['registros revisados', 'revisados'], ['registros con error', 'con_error'], ['observaciones', 'observaciones']],
    pro: [['proyecto', 'proyecto'], ['cliente', 'cliente'], ['tipo', 'tipo'], ['fecha comprometida', 'fecha_comprometida'], ['fecha de entrega real', 'fecha_entrega'], ['retraso por causa', 'retraso_cliente'],
      ['csat', 'csat'], ['horas presupuestadas', 'horas_presupuestadas'], ['horas reales', 'horas_reales'], ['tickets en 30', 'tickets_30d'], ['acta de entrega', 'acta_firmada'], ['observaciones', 'observaciones']]
  };
  function leerHoja(wb, clave) {
    const ws = wb.Sheets[HOJAS[clave]] || wb.Sheets[Object.keys(wb.Sheets).find((n) => U.norm(n).trim() === U.norm(HOJAS[clave]))];
    if (!ws) return null;
    const filas = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
    const iCab = filas.findIndex((f, i) => i < 12 && f.some((x) => /^(mes \(1er dia\)|proyecto)$/.test(U.norm(x).trim())));
    if (iCab < 0) return { error: 'No encuentro la fila de encabezados.' };
    const cab = filas[iCab].map((h) => U.norm(h).trim());
    const ix = COLS[clave].map(([txt, campo]) => [campo, cab.findIndex((h) => h.indexOf(txt) === 0 || (txt.length > 8 && h.indexOf(txt) >= 0))]);
    const out = { filas: [], ejemplos: 0, errores: [] };
    filas.slice(iCab + 1).forEach((f, k) => {
      const o = {}; ix.forEach(([campo, i]) => { o[campo] = i >= 0 ? f[i] : ''; });
      const vacia = Object.keys(o).every((x) => x === 'observaciones' || o[x] === '' || o[x] === null);
      if (vacia) return;
      if (/EJEMPLO/i.test(String(o.observaciones || ''))) { out.ejemplos++; return; }
      o._fila = iCab + 2 + k; out.filas.push(o);
    });
    return out;
  }
  // Convierte y valida una fila leída
  function prepararCaptura(clave, o, tecs) {
    const mes = fechaDe(o.mes); if (!mes) return { error: 'Fila ' + o._fila + ': falta el mes.' };
    const v = {}, errs = [];
    CFG.capturas[clave].forEach(([campo, , tipo]) => {
      const x = o[campo];
      if (x === '' || x === null || x === undefined) { v[campo] = null; return; }
      if (tipo === 'fecha') { v[campo] = fechaDe(x) || null; if (!v[campo]) errs.push(campo); return; }
      const n = Number(x); if (!Number.isInteger(n) || n < 0) errs.push(campo); else v[campo] = n;
    });
    if (errs.length) return { error: 'Fila ' + o._fila + ': valor no válido en ' + errs.join(', ') + '.' };
    const persona = clave === 'tec' ? String(o.persona || '').replace(/\s+/g, ' ').trim() : '';
    if (clave === 'tec' && !persona) return { error: 'Fila ' + o._fila + ': falta el técnico.' };
    const inc = (CFG.consistencia[clave] || []).filter(([a, b]) => v[a] !== null && v[a] > (v[b] || 0)).map((x) => x[0]);
    return { mes: mes.slice(0, 7) + '-01', persona: clave === 'tec' ? (emparejar(persona, tecs) || persona) : '', valores: v, observaciones: String(o.observaciones || '').trim(), aviso: inc.length ? 'Fila ' + o._fila + ': dato inconsistente en ' + inc.join(', ') + ' (se carga igual, queda en rojo).' : '' };
  }
  function prepararProyecto(o) {
    const fe = fechaDe(o.fecha_entrega);
    if (!String(o.proyecto || '').trim()) return { error: 'Fila ' + o._fila + ': falta el proyecto.' };
    if (!fe) return { omitir: true };   // sin entregar: no cuenta en ningún trimestre
    const n = (x) => x === '' || x === null || isNaN(Number(x)) ? null : Number(x);
    return { proyecto: String(o.proyecto).trim(), cliente: String(o.cliente || '').trim(), tipo: String(o.tipo || '').trim(), fecha_comprometida: fechaDe(o.fecha_comprometida), fecha_entrega: fe,
      retraso_cliente: String(o.retraso_cliente || '').trim(), csat: n(o.csat), horas_presupuestadas: n(o.horas_presupuestadas), horas_reales: n(o.horas_reales), tickets_30d: n(o.tickets_30d),
      acta_firmada: String(o.acta_firmada || '').trim(), observaciones: String(o.observaciones || '').trim(), trimestre: C.trimestreDe(fe) };
  }
  // Parámetros y Equipo del Excel (mismas celdas del v7)
  function leerParametros(wb) {
    const ws = wb.Sheets['Parámetros'], we = wb.Sheets.Equipo, wi = wb.Sheets.Instrucciones;
    if (!ws) return null;
    // Solo el formato del Excel v7 (celdas fijas); el Excel que descarga la app no se lee como parámetros
    if (!ws.A20 || U.norm(ws.A20.v).trim() !== 'indicador' || !ws.A4 || !/trimestre/.test(U.norm(ws.A4.v))) return null;
    const v = (h, ref) => { const c = h && h[ref]; return c ? c.v : null; };
    const n = (h, ref) => { const x = v(h, ref); return x === null || x === '' || isNaN(Number(x)) ? null : Number(x); };
    const s = (h, ref) => { const x = v(h, ref); return x === null ? '' : String(x).trim(); };
    const P = A.copia(CFG.PARAMETROS);
    P.ebitda_meta = n(ws, 'B7'); P.ebitda_real = n(ws, 'B8'); P.liquidez = s(ws, 'B9');
    const kp = (B, fila0) => B.kpis.forEach((k, i) => { const r = fila0 + i; k.sentido = s(ws, 'C' + r) || k.sentido; k.peso = n(ws, 'E' + r); k.r1 = n(ws, 'F' + r); k.r1p = n(ws, 'G' + r); k.r2 = n(ws, 'H' + r); k.r2p = n(ws, 'I' + r); k.r3p = n(ws, 'M' + r); k.ajuste = n(ws, 'N' + r); });
    P.tec.activo = s(ws, 'B13'); P.tec.minimo = n(ws, 'B15'); P.tec.llave = s(ws, 'B16'); P.tec.piso = n(ws, 'B17'); P.tec.tolerancia = s(ws, 'B18'); P.tec.aprobacion = s(ws, 'B19'); kp(P.tec, 21);
    P.coo.activo = s(ws, 'B29'); P.coo.minimo = n(ws, 'B31'); P.coo.aprobacion = s(ws, 'B32'); kp(P.coo, 34);
    P.con.activo = s(ws, 'B43'); P.con.minimo = n(ws, 'B45'); P.con.dia_cierre = n(ws, 'B46'); P.con.dia_informes = n(ws, 'B47'); P.con.aprobacion = s(ws, 'B48'); kp(P.con, 50);
    if (wi) { [['tec', 'D55'], ['coo', 'D56'], ['con', 'D57']].forEach(([b, ref]) => { const x = n(wi, ref); if (x !== null) P[b].base_mensual = x; }); }
    if (we) {
      const tecs = []; for (let r = 5; r <= 10; r++) { const nom = s(we, 'A' + r); if (nom) tecs.push({ nombre: nom, cargo: s(we, 'B' + r), activo: s(we, 'C' + r) || 'Sí', alias: '' }); }
      P.equipo = { tecnicos: tecs, coordinador: { nombre: s(we, 'A15') || 'Coordinador IMP', cargo: s(we, 'B15'), activo: s(we, 'C15') || 'Sí' }, contabilidad: { nombre: s(we, 'A20') || 'Contabilidad', cargo: s(we, 'B20'), activo: s(we, 'C20') || 'Sí' } };
    }
    return { P, trimestre: s(ws, 'B4') };
  }

  function vistaExcel(c, wb, nombre) {
    const caja = c.querySelector('#resXls'), tecs = A.P().equipo.tecnicos;
    const res = {}, errores = [], avisos = [];
    ['tec', 'coo', 'con'].forEach((k) => {
      const h = leerHoja(wb, k); if (!h) { res[k] = null; return; }
      if (h.error) { errores.push(HOJAS[k] + ': ' + h.error); res[k] = null; return; }
      res[k] = { ejemplos: h.ejemplos, filas: [] };
      h.filas.forEach((o) => { const p = prepararCaptura(k, o, tecs); if (p.error) errores.push(HOJAS[k] + ' · ' + p.error); else { res[k].filas.push(p); if (p.aviso) avisos.push(HOJAS[k] + ' · ' + p.aviso); } });
    });
    const hp = leerHoja(wb, 'pro'); res.pro = null;
    if (hp && !hp.error) { res.pro = { ejemplos: hp.ejemplos, filas: [], omitidos: 0 }; hp.filas.forEach((o) => { const p = prepararProyecto(o); if (p.error) errores.push(HOJAS.pro + ' · ' + p.error); else if (p.omitir) res.pro.omitidos++; else res.pro.filas.push(p); }); }
    const par = leerParametros(wb);
    const fueraEquipo = res.tec ? Array.from(new Set(res.tec.filas.map((f) => f.persona).filter((p) => !tecs.some((t) => t.nombre === p)))) : [];
    const lin = (k, et) => res[k] ? '<tr><td>' + esc(HOJAS[k]) + '</td><td class="num"><b>' + res[k].filas.length + '</b></td><td class="num">' + res[k].ejemplos + '</td><td class="sec">' + et + '</td></tr>' : '<tr><td>' + esc(HOJAS[k]) + '</td><td colspan="3" class="sec">No está en el archivo</td></tr>';
    caja.innerHTML = '<table class="ic-tabla bon-tabla"><thead><tr><th>Hoja</th><th class="num">Filas para cargar</th><th class="num">Filas de EJEMPLO (se omiten)</th><th></th></tr></thead><tbody>' +
      lin('tec', 'Una fila por técnico y mes') + lin('coo', 'Una fila por mes') + lin('con', 'Una fila por mes cerrado') + lin('pro', res.pro && res.pro.omitidos ? res.pro.omitidos + ' sin fecha de entrega (no cuentan)' : 'Proyectos entregados') + '</tbody></table>' +
      (errores.length ? '<div class="ic-alerta chica"><b>No se cargan (' + errores.length + '):</b><br>' + errores.slice(0, 12).map(esc).join('<br>') + (errores.length > 12 ? '<br>…' : '') + '</div>' : '') +
      (avisos.length ? '<div class="ic-alerta chica">' + avisos.slice(0, 8).map(esc).join('<br>') + '</div>' : '') +
      (fueraEquipo.length ? '<div class="ic-alerta chica">Técnicos que no están en el equipo: ' + esc(fueraEquipo.join(', ')) + '. Se cargan, pero no entran al cálculo hasta que los agregues en Parámetros › Equipo (o marques «traer Parámetros y Equipo»).</div>' : '') +
      (par ? '<label class="ic-check" style="margin:10px 0"><input type="checkbox" id="chkPar"> <span>Traer también <b>Parámetros y Equipo</b> de este archivo para ' + esc(par.trimestre || A.trimestreSel()) + ' (reemplaza metas, rangos, pesos, bono base y equipo de ese trimestre)</span></label>' : '') +
      '<p class="ic-conteo">El mismo mes (y técnico) que ya exista en la app se reemplaza con los datos del archivo. Los proyectos se agregan; si ya existe uno con el mismo nombre y fecha de entrega, se actualiza.</p>' +
      '<div class="ic-acciones" style="justify-content:flex-start"><button class="ic-btn" id="bGuardarXls">Cargar a la app</button></div>';
    caja.querySelector('#bGuardarXls').onclick = (ev) => U.conCarga(ev.target, async () => {
      try {
        let n = 0, np = 0;
        const chk = caja.querySelector('#chkPar');
        if (chk && chk.checked && par) { const t = /^\d{4}-T[1-4]$/.test(par.trimestre) ? par.trimestre : A.trimestreSel(); await A.guardarParam(t, par.P); }
        for (const k of ['tec', 'coo', 'con']) {
          if (!res[k]) continue;
          const Pn = A.P(), persona = (f) => k === 'tec' ? f.persona : (k === 'coo' ? Pn.equipo.coordinador.nombre : Pn.equipo.contabilidad.nombre);
          for (const f of res[k].filas) {
            await A.reemplazarCaptura(k, f.mes, persona(f), f.valores, { origen: 'Excel', observaciones: f.observaciones }); n++;
          }
        }
        if (res.pro) for (const p of res.pro.filas) { await A.guardarProyecto(p); np++; }
        U.aviso('Excel cargado: ' + n + ' registro(s) mensual(es) y ' + np + ' proyecto(s).', 'ok', 8000);
        location.hash = '#';
      } catch (e) { U.aviso(U.mensajeError(e), 'error'); }
    });
  }

  // =====================================================================
  // 3) DESCARGAR EXCEL (mismo formato del v7: se puede volver a cargar)
  // =====================================================================
  async function exportar() {
    await cargarXLSX();
    const t = A.trimestreSel(), Pn = A.P(), r = A.calcular(), wb = XLSX.utils.book_new();
    const hoja = (nombre, aoa, anchos) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = (anchos || []).map((w) => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, nombre); return ws; };
    const nv = (x) => typeof x === 'number' ? x : (x === null || x === undefined ? '' : x);
    const fx = (d) => { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd); };
    hoja('Resumen bonos', [['Resumen de bonos del trimestre'], ['Trimestre: ' + t + '   ·   Condiciones de entrada: ' + r.condiciones], [],
      ['Bono', 'Persona', 'Puntaje', 'Estado', 'Bono potencial', 'Bono a pagar', 'Límite trimestral']]
      .concat(r.filas.map((f) => [f.bono === 'tec' ? 'Técnicos' : f.bono === 'coo' ? 'Coordinador IMP' : 'Contabilidad', f.persona, nv(f.puntaje), f.estado, f.potencial, f.pagar, f.base]),
        [['FONDO TOTAL DE INCENTIVOS', '', '', '', r.total.potencial, r.total.pagar, r.total.limite]]), [26, 26, 10, 40, 16, 16, 16]);
    hoja('Bono técnicos', [['Bono trimestral – Técnicos · ' + t], [], ['Técnico', 'Cerrados', 'En SLA', 'Encuestas', 'Suma calif.', 'Bien actualizados', 'Creados/cerrados inmediato', 'CSAT (prom.)', 'SLA', 'Actualización Mesa de Ayuda', 'Pts CSAT', 'Pts SLA', 'Pts Mesa de Ayuda', 'Puntaje', 'Estado', 'Bono potencial', 'Bono a pagar', 'Peso aplicable', 'KPIs sin datos']]
      .concat(r.tec.map((x) => [x.persona, x.datos.cerrados, x.datos.en_sla, x.datos.encuestas, x.datos.suma_csat, x.datos.bien, x.datos.inmediato].concat(x.filas.map((f) => f.resultado === null ? 'N/A' : f.resultado), x.filas.map((f) => nv(f.puntos)), [nv(x.puntaje), x.estado, x.potencial, x.pagar, x.pesoAplicable, x.sinDatosTexto]))), [22, 9, 9, 10, 10, 12, 12, 11, 9, 12, 9, 9, 11, 9, 36, 14, 14, 10, 20]);
    const tablaB = (nombre, titulo, rr, et) => {
      const aoa = [[titulo + ' · ' + t], [], ['Indicador', et[0], et[1], 'Resultado', 'Rango 1 · Meta', 'Rango 1 · % peso', 'Rango 2 · Desde', 'Rango 2 · % peso', 'Peso base', 'Peso aplicable', 'Puntos', 'Peso efectivo']];
      rr.filas.forEach((f) => aoa.push([f.kpi.nombre, f.base, f.cumplidos, f.resultado === null ? 'N/A' : f.resultado, nv(C.num(f.kpi.r1)), nv(C.num(f.kpi.r1p)), nv(C.num(f.kpi.r2)), nv(C.num(f.kpi.r2p)), nv(C.num(f.kpi.peso)), f.peso_aplicable, nv(f.puntos), f.peso_efectivo === null ? 'N/A' : f.peso_efectivo]));
      aoa.push([], ['Puntaje (sobre pesos aplicables)', nv(rr.puntaje)], ['Estado', rr.estado], ['Bono potencial', rr.potencial], ['Bono a pagar', rr.pagar]);
      return hoja(nombre, aoa, [40, 14, 14, 11, 12, 12, 12, 12, 10, 12, 10, 12]);
    };
    tablaB('Bono Coordinador IMP', 'Bono trimestral – Coordinador Implementaciones', r.coo, ['Base (programados · encuestas)', 'Cumplidos · suma calif. CSAT']);
    tablaB('Bono Contabilidad', 'Bono trimestral – Contabilidad y Administración', r.con, ['Base (programados)', 'Cumplidos']);
    // Capturas: filas 1-3 de título, encabezados en la fila 4 (como el v7)
    const caps = (bono) => A.capturasDeTodas().filter((x) => x.bono === bono && x.trimestre === t).sort((a, b) => a.mes.localeCompare(b.mes) || String(a.persona).localeCompare(String(b.persona)));
    const vv = (x, k, fecha) => { const v = x.valores[k]; return v === null || v === undefined || v === '' ? '' : (fecha ? fx(v) : v); };
    hoja('Captura técnicos', [['Captura mensual por técnico'], ['Una fila por técnico por mes · datos de la Mesa de Ayuda de tickets de IC'], [],
      ['Mes (1er día)', 'Trimestre', 'Técnico'].concat(CFG.capturas.tec.map((x) => x[1]), ['Observaciones'])]
      .concat(caps('tec').map((x) => [fx(x.mes), x.trimestre, x.persona].concat(CFG.capturas.tec.map((k) => vv(x, k[0])), [x.observaciones || '']))), [12, 10, 26, 10, 12, 12, 14, 16, 18, 30]);
    hoja('Captura Coordinador IMP', [['Captura mensual – Coordinador Implementaciones'], ['Una fila por mes'], [],
      ['Mes (1er día)', 'Trimestre'].concat(CFG.capturas.coo.map((x) => x[1]), ['Observaciones'])]
      .concat(caps('coo').map((x) => [fx(x.mes), x.trimestre].concat(CFG.capturas.coo.map((k) => vv(x, k[0])), [x.observaciones || '']))), [12, 10, 12, 14, 14, 14, 12, 14, 14, 12, 30]);
    hoja('Captura Contabilidad', [['Captura mensual – Contabilidad y Administración'], ['Una fila por mes cerrado · el Mes es el periodo contable que se cierra'], [],
      ['Mes (1er día)', 'Trimestre', 'Fecha límite cierre', 'Fecha real de cierre', 'Cierre a tiempo (1/0)', 'Fecha límite informes', 'Entrega PyG', 'Entrega conciliación bancaria', 'Entrega flujo de caja', 'Informes a tiempo (0–3)', 'Obligaciones tributarias del mes', 'Presentadas y pagadas a tiempo', 'Registros revisados', 'Registros con error', 'Observaciones']]
      .concat(caps('con').map((x) => { const k = C.filaContable(x, Pn.con, A.festivos()); return [fx(x.mes), x.trimestre, fx(k.limite_cierre), vv(x, 'fecha_cierre', 1), k.cierre_ok === null ? '' : k.cierre_ok, fx(k.limite_informes), vv(x, 'entrega_pyg', 1), vv(x, 'entrega_conciliacion', 1), vv(x, 'entrega_flujo', 1), k.informes_ok, vv(x, 'obligaciones'), vv(x, 'obl_ok'), vv(x, 'revisados'), vv(x, 'con_error'), x.observaciones || '']; })), [12, 10, 12, 12, 10, 12, 12, 14, 12, 10, 12, 12, 12, 12, 30]);
    hoja('Proyectos Coordinador IMP', [['Proyectos entregados – Coordinador Implementaciones'], ['Una fila por proyecto · se registra al entregar el proyecto'], [],
      ['Proyecto', 'Cliente', 'Tipo', 'Fecha comprometida', 'Fecha de entrega real', 'Trimestre', 'Retraso por causa del cliente (documentado)', 'A tiempo', 'CSAT del cliente (1–5)', 'Horas presupuestadas', 'Horas reales', 'Tickets en 30 días post salida en vivo', 'Acta de entrega firmada', 'Observaciones']]
      .concat(A.proyectosDe(t).map((p) => { const a = C.proyectoATiempo(p); return [p.proyecto, p.cliente || '', p.tipo || '', fx(p.fecha_comprometida), fx(p.fecha_entrega), p.trimestre, p.retraso_cliente || '', a === null ? '' : a, nv(p.csat), nv(p.horas_presupuestadas), nv(p.horas_reales), nv(p.tickets_30d), p.acta_firmada || '', p.observaciones || '']; })), [28, 20, 14, 12, 12, 10, 14, 8, 10, 10, 10, 12, 10, 30]);
    const filaK = (b) => Pn[b].kpis.map((k) => [k.nombre, k.como, k.sentido, k.unidad, nv(k.peso), nv(k.r1), nv(k.r1p), nv(k.r2), nv(k.r2p), C.definicion(k), nv(k.r3p), nv(k.ajuste)]);
    const cabK = ['Indicador', 'Cómo se mide', 'Sentido', 'Unidad', 'Peso', 'Rango 1 · Desde (meta)', 'Rango 1 · % del peso', 'Rango 2 · Desde', 'Rango 2 · % del peso', 'Estado de la definición', 'Rango 3 · % del peso', 'Peso ajustado por Director (opcional)'];
    hoja('Parámetros', [['Parámetros · Metas y rangos · ' + t], [], ['Meta EBITDA ajustado (%)', nv(Pn.ebitda_meta)], ['EBITDA ajustado real (%)', nv(Pn.ebitda_real)], ['¿Hay liquidez?', Pn.liquidez || ''], ['Condiciones de entrada', r.condiciones], [],
      ['BONO TÉCNICOS'], ['Bono activo', Pn.tec.activo], ['Bono base mensual (COP)', Pn.tec.base_mensual], ['Puntaje mínimo', nv(Pn.tec.minimo)], ['Llave CSAT activa', Pn.tec.llave], ['Piso CSAT', nv(Pn.tec.piso)], ['Tolerancia cero', Pn.tec.tolerancia], ['Redistribución aprobada', Pn.tec.aprobacion || ''], cabK].concat(filaK('tec'),
      [[], ['BONO COORDINADOR IMPLEMENTACIONES'], ['Bono activo', Pn.coo.activo], ['Bono base mensual (COP)', Pn.coo.base_mensual], ['Puntaje mínimo', nv(Pn.coo.minimo)], ['Redistribución aprobada', Pn.coo.aprobacion || ''], cabK], filaK('coo'),
      [[], ['BONO CONTABILIDAD Y ADMINISTRACIÓN'], ['Bono activo', Pn.con.activo], ['Bono base mensual (COP)', Pn.con.base_mensual], ['Puntaje mínimo', nv(Pn.con.minimo)], ['Día hábil límite cierre', nv(Pn.con.dia_cierre)], ['Día hábil límite informes', nv(Pn.con.dia_informes)], ['Redistribución aprobada', Pn.con.aprobacion || ''], cabK], filaK('con'),
      [[], ['EQUIPO'], ['Nombre', 'Cargo', 'Activo', 'Nombre en la Mesa de Ayuda']], Pn.equipo.tecnicos.map((x) => [x.nombre, x.cargo || '', x.activo, x.alias || '']),
      [[Pn.equipo.coordinador.nombre, Pn.equipo.coordinador.cargo || '', Pn.equipo.coordinador.activo], [Pn.equipo.contabilidad.nombre, Pn.equipo.contabilidad.cargo || '', Pn.equipo.contabilidad.activo]]), [34, 40, 16, 16, 8, 12, 10, 12, 10, 24, 10, 14]);
    // Formatos de fecha y porcentaje
    wb.SheetNames.forEach((n) => { const ws = wb.Sheets[n]; Object.keys(ws).forEach((k) => { const c = ws[k]; if (k[0] === '!' || !c) return; if (c.t === 'd' || c.v instanceof Date) c.z = 'dd/mm/yyyy'; }); });
    XLSX.writeFile(wb, 'IC_Bonos_' + t + '_' + A.hoy() + '.xlsx', { cellDates: true });
  }

  // =====================================================================
  // VISTA «Cargar»
  // =====================================================================
  function vista(c) {
    A = BON.app;
    c.innerHTML = '<div class="ic-barra"><div><h1 class="ic-titulo">Cargar desde archivo</h1><p class="ic-subtitulo">La carga manual se hace en cada pestaña (Técnicos, Coordinador IMP, Contabilidad) con «+ Registrar mes» y «Editar».</p></div></div>' +
      '<section class="ic-bloque"><div class="cab"><h2>Reporte de la Mesa de Ayuda</h2></div><div class="cuerpo"><p class="ic-conteo" style="margin-top:0">Archivo de tiquetes exportado de la Mesa de Ayuda (p. ej. <b>tickets_2026-12-08.csv</b>, separado por punto y coma; también sirve en Excel). Llena «Tiquetes cerrados» por técnico y mes.</p>' +
      '<input type="file" id="fMesa" accept=".csv,.txt,.xlsx,.xls"><div id="resMesa"></div></div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Excel del bono</h2></div><div class="cuerpo"><p class="ic-conteo" style="margin-top:0">Formato <b>IC_Metricas_Bonos_Tecnicos_PM_v7.xlsx</b> o el que descargas aquí: se leen las hojas Captura técnicos, Captura Coordinador IMP, Captura Contabilidad y Proyectos Coordinador IMP. Las filas marcadas «EJEMPLO» se omiten.</p>' +
      '<input type="file" id="fXls" accept=".xlsx,.xlsm,.xls"><div id="resXls"></div></div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Descargar</h2></div><div class="cuerpo"><p class="ic-conteo" style="margin-top:0">Excel del trimestre ' + esc(A.trimestreSel()) + ' con el resumen, el cálculo de cada bono, las capturas, los proyectos y los parámetros. Las hojas de captura tienen el mismo formato del v7: sirven de plantilla para llenar y volver a cargar.</p>' +
      '<button class="ic-btn sec" id="bDesc">Descargar Excel de ' + esc(A.trimestreSel()) + '</button></div></section>';
    c.querySelector('#fMesa').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const caja = c.querySelector('#resMesa'); caja.innerHTML = '<p class="ic-conteo">Leyendo…</p>';
      try { const tk = await leerTickets(f); vistaMesa(c, tk, f.name); } catch (err) { caja.innerHTML = '<div class="ic-alerta chica">' + esc(err.message) + '</div>'; }
    };
    c.querySelector('#fXls').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const caja = c.querySelector('#resXls'); caja.innerHTML = '<p class="ic-conteo">Leyendo…</p>';
      try { await cargarXLSX(); vistaExcel(c, XLSX.read(await f.arrayBuffer(), { type: 'array' }), f.name); } catch (err) { caja.innerHTML = '<div class="ic-alerta chica">' + esc(U.mensajeError(err)) + '</div>'; }
    };
    c.querySelector('#bDesc').onclick = (ev) => U.conCarga(ev.target, () => exportar().catch((err) => U.aviso(U.mensajeError(err), 'error')));
  }

  BON.cargar = { vista, exportar: () => { A = BON.app; return exportar().catch((e) => U.aviso(U.mensajeError(e), 'error')); }, leerCSV, emparejar, fechaDe };
})();
