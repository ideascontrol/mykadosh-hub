/* =====================================================================
   Inventario instalado por cliente (lista ACT_Inventario de IC Apps)
   Una fila por equipo instalado (el serial es único). Se alimenta al firmar cada acta de instalación
   (APP-121) y se consulta en el Histórico del cliente.
   IC.inventario.cargar(empresa_id, cliente)  → filas (ACTIVO primero)
   IC.inventario.agregar(acta, equipos, extra) → crea las filas que falten (no duplica por acta + serial)
   IC.inventario.excel(empresa, filas)        → Blob .xlsx (ExcelJS, se carga al usarlo)
   IC.inventario.nombreArchivo(empresa)       → «Inventario_instalado_<RAZÓN SOCIAL>.xlsx»
   ===================================================================== */
window.IC = window.IC || {};
IC.inventario = (function () {
  const G = IC.graph, LISTA = 'ACT_Inventario';
  const EXCELJS = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
  const lit = (s) => String(s || '').replace(/'/g, "''");
  const pad = (n, k) => String(n).padStart(k || 6, '0');
  const dia = (v) => String(v || '').slice(0, 10);

  async function cargar(empresa_id, cliente) {
    let filas = [];
    if (empresa_id) filas = await G.items(LISTA, { filtro: "fields/empresa_id eq '" + lit(empresa_id) + "'", top: 5000 });
    else if (cliente) filas = await G.items(LISTA, { filtro: "fields/cliente eq '" + lit(cliente) + "'", top: 5000 });
    return filas.sort((a, b) => (a.estado === 'RETIRADO') - (b.estado === 'RETIRADO') || String(a.fecha_instalacion).localeCompare(String(b.fecha_instalacion)) || String(a.Title).localeCompare(String(b.Title)));
  }

  // equipos: [{ equipo, producto_id, codigo, modelo, serial, ubicacion, estado }] del acta
  async function agregar(a, equipos, extra) {
    extra = extra || {};
    const ya = await G.items(LISTA, { filtro: "fields/acta_id eq '" + lit(a.Title) + "'", top: 500 });
    const clave = (e) => (String(e.serial || '').trim().toUpperCase() || '') + '|' + String(e.equipo || '').trim().toUpperCase();
    const hechos = new Set(ya.map(clave));
    const nuevos = equipos.filter((e) => (e.equipo || e.serial) && !hechos.has(clave(e)));
    if (!nuevos.length) return { creados: 0, total: ya.length };
    const n0 = await G.reservar('EQI', nuevos.length);
    for (let i = 0; i < nuevos.length; i++) {
      const e = nuevos[i];
      const f = { Title: 'EQI-' + pad(n0 + i), empresa_id: a.empresa_id || '', cliente: a.cliente || '', nit: a.nit || '', sede: a.sede || '', ciudad: a.ciudad || '',
        producto_id: e.producto_id || '', codigo_producto: e.codigo || '', equipo: e.equipo || '', modelo: e.modelo || '', serial: String(e.serial || '').trim(),
        ubicacion: e.ubicacion || '', estado_equipo: e.estado || '', fecha_instalacion: dia(a.fecha) ? dia(a.fecha) + 'T12:00:00Z' : null,
        acta_id: a.Title, tecnico_nombre: a.tecnico_nombre || '', estado: 'ACTIVO', registrado_por: extra.por || '' };
      Object.keys(f).forEach((k) => { if (f[k] === '' || f[k] == null) delete f[k]; });
      await G.crear(LISTA, f);
    }
    return { creados: nuevos.length, total: ya.length + nuevos.length };
  }

  function cargarScript(src) {
    return new Promise((ok, mal) => { if (window.ExcelJS) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar ExcelJS')); document.head.appendChild(s); });
  }
  const fechaTxt = (v) => { const d = dia(v); return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; };

  async function excel(emp, filas) {
    await cargarScript(EXCELJS);
    const wb = new ExcelJS.Workbook(); wb.creator = 'Ideas Control'; wb.created = new Date();
    const ws = wb.addWorksheet('Inventario instalado', { views: [{ state: 'frozen', ySplit: 5 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 1 } });
    const cols = [['N°', 5], ['Equipo / producto', 30], ['Código', 12], ['Fabricante / modelo', 22], ['Serial / ID', 20], ['Sede', 18], ['Ubicación', 20], ['Ciudad', 12], ['Fecha de instalación', 13], ['Acta', 12], ['Técnico', 20], ['Estado del equipo', 15], ['Estado', 10]];
    ws.columns = cols.map((c) => ({ width: c[1] }));
    const activos = filas.filter((f) => f.estado !== 'RETIRADO').length;
    ws.mergeCells(1, 1, 1, cols.length); ws.getCell('A1').value = 'Inventario instalado · ' + (emp.razon_social || emp.cliente || '');
    ws.getCell('A1').font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF0E76BC' } };
    ws.mergeCells(2, 1, 2, cols.length); ws.getCell('A2').value = [emp.nit ? 'NIT ' + emp.nit : '', emp.codigo_cliente ? 'Código ' + emp.codigo_cliente : '', activos + ' equipo(s) activo(s)'].filter(Boolean).join('  ·  ');
    ws.mergeCells(3, 1, 3, cols.length); ws.getCell('A3').value = 'Actualizado el ' + fechaTxt(new Date().toISOString()) + ' desde las actas de entrega firmadas (APP-121). No editar a mano: el archivo se regenera con cada acta de instalación.';
    ['A2', 'A3'].forEach((c) => { ws.getCell(c).font = { name: 'Calibri', size: 10, color: { argb: 'FF5A5A5A' } }; });
    const cab = ws.getRow(5); cab.values = cols.map((c) => c[0]); cab.height = 30;
    cab.eachCell((c) => { c.font = { name: 'Calibri', bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E76BC' } }; c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; });
    filas.forEach((f, i) => {
      const r = ws.addRow([i + 1, f.equipo, f.codigo_producto, f.modelo, f.serial, f.sede, f.ubicacion, f.ciudad, fechaTxt(f.fecha_instalacion), f.acta_id, f.tecnico_nombre, f.estado_equipo, f.estado === 'RETIRADO' ? 'Retirado' : 'Activo']);
      r.eachCell((c) => { c.font = { name: 'Calibri', size: 10, color: { argb: f.estado === 'RETIRADO' ? 'FF999999' : 'FF222222' } }; c.alignment = { vertical: 'middle', wrapText: true }; c.border = { bottom: { style: 'thin', color: { argb: 'FFD6DEE6' } } }; });
      if (i % 2) r.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F8FB' } }; });
    });
    ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: cols.length } };
    const buf = await wb.xlsx.writeBuffer();
    return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const nombreArchivo = (emp) => 'Inventario_instalado_' + String(emp.razon_social || emp.cliente || 'cliente').replace(/[\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, '_').slice(0, 80).replace(/[._]+$/, '') + '.xlsx';

  return { cargar, agregar, excel, nombreArchivo, LISTA };
})();
