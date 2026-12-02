/* =====================================================================
   APP-114 · Proyectos — Cronograma en Excel (ida y vuelta)
   Descargar: una fila por fase/tarea/hito. Las fechas plan son FÓRMULAS amarradas a las predecesoras,
   con días hábiles y festivos (misma regla de PRY.programar):
     inicio = MAX(inicio del proyecto, día hábil siguiente al fin de cada predecesora);
     y no antes del inicio fijado, si lo hay;
     fin = inicio + duración − 1 días hábiles (duración 0 o 1: el mismo día).
   Editables (amarillo): Responsable, Duración, Predecesoras, Inicio fijado (no antes de; cualquier tarea). Lo demás va bloqueado (sin clave).
   Actualizar desde Excel (líder/administrador): muestra qué cambia, pide comentario, guarda con bitácora y
   recalcula las fechas en la app. No cambia estados, avances ni fechas reales; no crea ni borra tareas.
   ===================================================================== */
(function () {
  const U = IC.ui, esc = U.esc;
  const AM = 'FFFFF4C2', GRIS = 'FFF1F4F7', AZUL = 'FF0E76BC', FASE = 'FFE8F1FA';
  const COL = { id: 1, tipo: 2, fase: 3, act: 4, resp: 5, dur: 6, pred: 7, fijo: 8, ini: 9, fin: 10, estado: 11, av: 12, base: 13 };
  const FILA_CAB = 5;

  function cargar(url, global) {
    if (window[global]) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = url; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar la librería de Excel. Revise la conexión.')); document.head.appendChild(s); });
  }
  const cargarExcelJS = () => cargar('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js', 'ExcelJS');
  const cargarXLSX = () => cargar('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', 'XLSX');
  const aDate = (s) => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const pad = (n) => String(n).padStart(2, '0');
  const isoUTC = (d) => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  // Fecha leída de Excel: número de serie, Date o texto dd/mm/aaaa o aaaa-mm-dd
  function leerFecha(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date) return isoUTC(new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate())));
    if (typeof v === 'number') return isoUTC(new Date(Math.round((v - 25569) * 86400000)));
    const s = String(v).trim(); let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return m[3] + '-' + pad(m[2]) + '-' + pad(m[1]);
    return null;
  }
  const normPred = (s) => String(s || '').split(/[;,\s]+/).filter(Boolean).join(';');
  // Filas en el orden del cronograma: cada fase seguida de sus tareas
  function ordenadas(T) {
    const fases = T.filter(PRY.esFase).sort((a, b) => a.orden - b.orden), out = [];
    fases.forEach((f) => { out.push(f); T.filter((t) => !PRY.esFase(t) && t.id_padre === f.tarea_id).sort((a, b) => a.orden - b.orden).forEach((t) => out.push(t)); });
    T.filter((t) => !PRY.esFase(t) && !fases.some((f) => f.tarea_id === t.id_padre)).sort((a, b) => a.orden - b.orden).forEach((t) => out.push(t));
    return out;
  }
  // Responsables: texto visible ↔ valor guardado
  function responsables() {
    const op = App.par.opciones(''), porTexto = {};
    op.forEach(([v, txt, g]) => { const k = txt + (porTexto[txt] ? ' (' + g + ')' : ''); porTexto[k] = v; });
    return porTexto;
  }

  // =====================================================================
  // DESCARGAR
  // =====================================================================
  async function descargar() {
    await cargarExcelJS();
    const S = App.pry.S, p = S.p, filas = ordenadas(S.tareas), fila = {};
    filas.forEach((t, i) => { fila[t.tarea_id] = FILA_CAB + 1 + i; });
    const wb = new ExcelJS.Workbook(); wb.creator = 'Ideas Control · Proyectos';
    const ws = wb.addWorksheet('Cronograma', { views: [{ state: 'frozen', ySplit: FILA_CAB, xSplit: 4 }] });
    const wf = wb.addWorksheet('Festivos'), wr = wb.addWorksheet('Responsables');
    // Festivos (los mismos de la app)
    const fest = Object.keys(PRY.D.festivos).sort();
    wf.getCell('A1').value = 'Festivos (de la app; no los cambie aquí)'; wf.getCell('A1').font = { bold: true };
    fest.forEach((f, i) => { const c = wf.getCell('A' + (i + 2)); c.value = aDate(f); c.numFmt = 'dd/mm/yyyy'; wf.getCell('B' + (i + 2)).value = PRY.D.festivos[f]; });
    wf.getColumn(1).width = 14; wf.getColumn(2).width = 36;
    const nF = Math.max(fest.length, 1), FEST = 'Festivos!$A$2:$A$' + (nF + 1);
    // Responsables (lista para el desplegable)
    const resp = responsables(), nombres = Object.keys(resp);
    wr.getCell('A1').value = 'Responsables disponibles'; wr.getCell('A1').font = { bold: true };
    nombres.forEach((n, i) => { wr.getCell('A' + (i + 2)).value = n; }); wr.getColumn(1).width = 44;
    const txtResp = (v) => { const k = nombres.find((n) => String(resp[n]).toLowerCase() === String(v || '').toLowerCase()); return k || (v ? App.par.nombre(v) || '' : ''); };

    // Encabezado del archivo
    ws.getCell('A1').value = 'Cronograma · ' + p.nombre; ws.getCell('A1').font = { bold: true, size: 14, color: { argb: AZUL } };
    ws.getCell('A2').value = 'Proyecto'; ws.getCell('B2').value = p.Title; ws.getCell('C2').value = p.cliente;
    ws.getCell('A3').value = 'Inicio del proyecto'; ws.getCell('B3').value = aDate(p.inicio || PRY.hoy()); ws.getCell('B3').numFmt = 'dd/mm/yyyy';
    ws.getCell('C3').value = { formula: 'WORKDAY(B3-1,1,' + FEST + ')' }; ws.getCell('C3').numFmt = 'dd/mm/yyyy';
    ws.getCell('D3').value = '← primer día hábil. Amarillo = puede editar; lo demás se calcula. Descargado el ' + PRY.textoFecha(PRY.hoy(), true) + ' por ' + App.usuario.nombre + '.';
    ws.getCell('D3').font = { italic: true, color: { argb: 'FF5B6770' } };
    ['A2', 'A3'].forEach((k) => { ws.getCell(k).font = { bold: true }; });
    const cab = ['ID', 'Tipo', 'Fase', 'Actividad', 'Responsable', 'Duración (días hábiles)', 'Predecesoras (IDs con ;)', 'Inicio fijado (no antes de)', 'Inicio plan', 'Fin plan', 'Estado', '% avance', 'Fin línea base'];
    const anchos = [8, 9, 24, 52, 28, 12, 16, 16, 13, 13, 13, 9, 13];
    cab.forEach((h, i) => { const c = ws.getCell(FILA_CAB, i + 1); c.value = h; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } }; c.alignment = { wrapText: true, vertical: 'middle' }; ws.getColumn(i + 1).width = anchos[i]; });
    ws.getRow(FILA_CAB).height = 32;

    const L = (col, r) => ws.getColumn(col).letter + r;
    filas.forEach((t) => {
      const r = fila[t.tarea_id], fase = PRY.esFase(t), row = ws.getRow(r);
      const set = (col, v, fmt) => { const c = row.getCell(col); c.value = v; if (fmt) c.numFmt = fmt; return c; };
      set(COL.id, t.tarea_id); set(COL.tipo, t.tipo); set(COL.fase, fase ? '' : t.fase); set(COL.act, t.actividad);
      set(COL.estado, fase ? '' : t.estado); set(COL.av, fase ? null : (t.estado === 'Completada' ? 100 : Number(t.porcentaje) || 0));
      const b = S.base && S.base[t.tarea_id]; set(COL.base, b && b.f ? aDate(b.f) : null, 'dd/mm/yyyy');
      if (fase) {
        const hs = filas.filter((x) => !PRY.esFase(x) && x.id_padre === t.tarea_id).map((x) => fila[x.tarea_id]);
        if (hs.length) { const a = Math.min(...hs), z = Math.max(...hs); set(COL.ini, { formula: 'MIN(' + L(COL.ini, a) + ':' + L(COL.ini, z) + ')' }, 'dd/mm/yyyy'); set(COL.fin, { formula: 'MAX(' + L(COL.fin, a) + ':' + L(COL.fin, z) + ')' }, 'dd/mm/yyyy'); }
        row.eachCell({ includeEmpty: true }, (c, n) => { if (n <= cab.length) { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FASE } }; c.font = { bold: true }; } });
        return;
      }
      set(COL.resp, txtResp(t.responsable_email));
      set(COL.dur, t.duracion == null ? null : Number(t.duracion));
      set(COL.pred, t.predecesoras || '');
      const preds = PRY.listaPred(t).filter((id) => fila[id] && !PRY.esFase(S.tareas.find((x) => x.tarea_id === id) || {}));
      const fijoV = t.inicio_fijo || (preds.length ? '' : t.inicio_plan || '');
      set(COL.fijo, fijoV ? aDate(fijoV) : null, 'dd/mm/yyyy');
      const F = L(COL.fijo, r), fx = 'IF(' + F + '="",0,WORKDAY(' + F + '-1,1,' + FEST + '))';
      set(COL.ini, { formula: 'MAX($C$3,' + fx + preds.map((id) => ',WORKDAY(' + L(COL.fin, fila[id]) + ',1,' + FEST + ')').join('') + ')' }, 'dd/mm/yyyy');
      const D = L(COL.dur, r), I = L(COL.ini, r);
      set(COL.fin, { formula: 'IF(N(' + D + ')<=1,' + I + ',WORKDAY(' + I + ',' + D + '-1,' + FEST + '))' }, 'dd/mm/yyyy');
      if (PRY.esNA(t)) row.font = { color: { argb: 'FF8A96A0' }, italic: true };
      // Editables: amarillo y desbloqueados
      [COL.resp, COL.dur, COL.pred, COL.fijo].forEach((n) => { const c = row.getCell(n); c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AM } }; c.protection = { locked: false }; });
      if (nombres.length) row.getCell(COL.resp).dataValidation = { type: 'list', allowBlank: true, formulae: ['Responsables!$A$2:$A$' + (nombres.length + 1)], showErrorMessage: true, errorTitle: 'Responsable', error: 'Elija un nombre de la lista (hoja Responsables).' };
      row.getCell(COL.dur).dataValidation = { type: 'whole', operator: 'greaterThanOrEqual', formulae: [0], allowBlank: true, showErrorMessage: true, error: 'Número entero de días hábiles (0 = hito).' };
      row.getCell(COL.fijo).dataValidation = { type: 'date', operator: 'greaterThan', formulae: [new Date(Date.UTC(2000, 0, 1))], allowBlank: true, showErrorMessage: true, error: 'Escriba una fecha.' };
    });
    const ult = FILA_CAB + filas.length;
    for (let r = FILA_CAB; r <= ult; r++) ws.getRow(r).eachCell({ includeEmpty: true }, (c, n) => { if (n <= cab.length) c.border = { bottom: { style: 'hair', color: { argb: 'FFD6DEE5' } } }; });
    ws.autoFilter = { from: { row: FILA_CAB, column: 1 }, to: { row: ult, column: cab.length } };
    await ws.protect('', { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true, formatRows: true, autoFilter: true, sort: false });

    // Instrucciones
    const wi = wb.addWorksheet('Instrucciones');
    ['Cómo usar este archivo',
      '1. Edite solo las celdas amarillas: Responsable, Duración, Predecesoras e Inicio fijado. Inicio fijado = la tarea no empieza antes de esa fecha; vacío = empieza al terminar sus predecesoras (o con el proyecto).',
      '   Una tarea no puede empezar antes de que terminen sus predecesoras: para adelantarla, quite o cambie la predecesora.',
      '2. Al cambiar una duración o un inicio fijado, Excel corre las fechas de todo lo que depende de esa tarea (días hábiles y festivos de Colombia).',
      '3. Si cambia las PREDECESORAS, las fórmulas de Excel no se reconectan: las fechas nuevas se calculan al subir el archivo a la app.',
      '4. Para aplicar los cambios: Proyectos › Cronograma › «Actualizar desde Excel» (líder del proyecto o administrador). La app le muestra qué cambia antes de guardar.',
      '5. No agregue ni borre filas: las tareas nuevas se crean en la app con «+ Tarea propia». Estados, avances y fechas reales se actualizan en la app tarea por tarea.',
      '6. Las celdas calculadas están bloqueadas sin clave (Revisar › Desproteger hoja) solo para evitar cambios por error.']
      .forEach((x, i) => { const c = wi.getCell('A' + (i + 1)); c.value = x; if (!i) c.font = { bold: true, size: 13 }; });
    wi.getColumn(1).width = 130;
    wb.views = [{ activeTab: 0 }];
    const buf = await wb.xlsx.writeBuffer();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = 'Cronograma_' + p.Title + '_' + PRY.hoy() + '.xlsx'; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  // =====================================================================
  // ACTUALIZAR DESDE EXCEL
  // =====================================================================
  async function leer(file) {
    await cargarXLSX();
    const S = App.pry.S, wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const ws = wb.Sheets.Cronograma; if (!ws) throw new Error('El archivo no tiene la hoja «Cronograma». Use el archivo descargado con «⬇ Excel».');
    const filas = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
    const proy = String((filas[1] || [])[1] || '').trim();
    if (proy !== S.p.Title) throw new Error('Este archivo es del proyecto «' + (proy || '?') + '», no de ' + S.p.Title + '.');
    const iCab = filas.findIndex((r) => String(r[0]).trim() === 'ID');
    if (iCab < 0) throw new Error('No se encontró la fila de encabezados (columna «ID»).');
    const resp = responsables(), avisos = [], cambios = [];
    const copia = S.tareas.map((t) => Object.assign({}, t)), porId = {}; copia.forEach((t) => { porId[t.tarea_id] = t; });
    filas.slice(iCab + 1).forEach((r, k) => {
      const n = iCab + k + 2, id = String(r[COL.id - 1] || '').trim(); if (!id) return;
      const t = porId[id], orig = S.tareas.find((x) => x.tarea_id === id);
      if (!t) { avisos.push('Fila ' + n + ': «' + id + '» no existe en el proyecto (se ignora; las tareas nuevas se crean en la app).'); return; }
      if (PRY.esFase(t)) return;
      const c = {}, antes = {};
      // Duración
      const dT = String(r[COL.dur - 1]).trim().replace(',', '.'), dur = dT === '' ? null : Number(dT);
      if (dT !== '' && !(Number.isInteger(dur) && dur >= 0)) avisos.push('Fila ' + n + ' (' + id + '): duración «' + dT + '» no válida (se ignora).');
      else if ((dur == null ? null : dur) !== (t.duracion == null ? null : Number(t.duracion))) { c.duracion = dur; antes.duracion = t.duracion; }
      // Predecesoras
      const pr = normPred(r[COL.pred - 1]);
      if (pr !== normPred(t.predecesoras)) { c.predecesoras = pr; antes.predecesoras = t.predecesoras || ''; }
      // Inicio fijado (cualquier tarea): vacío = sin fijar
      const predsN = (c.predecesoras !== undefined ? c.predecesoras : t.predecesoras || ''), fijoAntes = orig.inicio_fijo || (normPred(orig.predecesoras) ? '' : orig.inicio_plan || '');
      const f = leerFecha(r[COL.fijo - 1]);
      if (f === null) avisos.push('Fila ' + n + ' (' + id + '): inicio fijado no es una fecha (se ignora).');
      else if ((f || '') !== fijoAntes) {
        const fx = f ? PRY.sigHabil(f) : '';
        c.inicio_fijo = fx || null; antes.inicio_fijo = orig.inicio_fijo || '';
        if (!predsN) { c.inicio_plan = fx || null; antes.inicio_plan = orig.inicio_plan || ''; }
      }
      // Responsable
      const rt = String(r[COL.resp - 1] || '').trim(), rv = rt ? resp[rt] : '';
      if (rt && rv === undefined) avisos.push('Fila ' + n + ' (' + id + '): responsable «' + rt + '» no está en la lista (se ignora).');
      else if (String(rv || '').toLowerCase() !== String(t.responsable_email || '').toLowerCase()) { c.responsable_email = rv || ''; c.responsable = rv ? App.par.nombre(rv) : ''; antes.responsable_email = t.responsable_email; antes.responsable = t.responsable || ''; }
      if (Object.keys(c).length) { Object.assign(t, c); cambios.push({ id, t: orig, campos: c, antes }); }
    });
    const errores = PRY.validarDependencias(copia);
    let fechas = [];
    if (!errores.length) { const r = PRY.programar(copia, S.p.inicio); fechas = r.cambios.filter((x) => !PRY.esFase(x.t)); }
    const finNuevo = copia.filter((t) => !PRY.esNA(t) && !PRY.esFase(t) && t.fin_plan).map((t) => t.fin_plan).sort().pop() || '';
    return { cambios, avisos, errores, fechas, finNuevo };
  }

  function actualizar(c) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx';
    inp.onchange = async () => {
      const file = inp.files[0]; if (!file) return;
      let R; try { R = await leer(file); } catch (e) { U.aviso(U.mensajeError(e), 'err', 9000); return; }
      const S = App.pry.S, ET = { duracion: 'Duración', predecesoras: 'Predecesoras', inicio_fijo: 'Inicio fijado', responsable: 'Responsable' };
      const val = (k, v) => (k === 'inicio_fijo' ? (v ? PRY.textoFecha(v, true) : '— (sin fijar)') : v === '' || v == null ? '—' : String(v));
      const filas = R.cambios.map((x) => '<tr><td><b>' + esc(x.id) + '</b><span class="sec">' + esc(x.t.actividad) + '</span></td><td>' +
        Object.keys(x.campos).filter((k) => k !== 'responsable_email' && k !== 'inicio_plan').map((k) => '<div><b>' + ET[k] + ':</b> ' + esc(val(k, x.antes[k])) + ' → ' + esc(val(k, x.campos[k])) + '</div>').join('') + '</td></tr>').join('');
      const ok = R.cambios.length && !R.errores.length;
      U.modal('Actualizar cronograma desde Excel', '<form class="ic-form" id="fX">' +
        (R.errores.length ? '<div class="ic-alerta"><b>No se puede aplicar:</b><ul>' + R.errores.slice(0, 8).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>Corrija el archivo y vuelva a subirlo.</div>' : '') +
        (R.cambios.length ? '<p style="margin-top:0"><b>' + R.cambios.length + ' tarea(s) con cambios</b>' + (ok ? ' · ' + R.fechas.length + ' tarea(s) cambiarían de fechas · cierre estimado: ' + esc(PRY.textoFecha(S.p.cierre_estimado, true) || '—') + ' → <b>' + esc(PRY.textoFecha(R.finNuevo, true) || '—') + '</b>' : '') + '</p>' +
          '<div class="ic-tabla-caja pry-scroll" style="max-height:320px"><table class="ic-tabla pry-mini"><thead><tr><th>Tarea</th><th>Cambios</th></tr></thead><tbody>' + filas + '</tbody></table></div>'
          : '<div class="ic-vacio">El archivo no tiene cambios frente al cronograma actual.</div>') +
        (R.avisos.length ? '<div class="ic-alerta chica"><b>Avisos:</b><ul>' + R.avisos.slice(0, 10).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' + (R.avisos.length > 10 ? '… y ' + (R.avisos.length - 10) + ' más.' : '') + '</div>' : '') +
        (S.base && ok ? '<p class="pry-nota">El proyecto tiene línea base aprobada: el atraso se seguirá midiendo contra ella. Si el cambio es un replanteamiento acordado, registre una nueva versión del plan en «Línea base y versiones».</p>' : '') +
        (ok ? '<div class="ic-campos">' + U.campo({ name: 'comentario', label: 'Motivo del cambio (queda en la bitácora)', req: true, t: 'textarea', filas: 2, c: 'c12' }) + '</div>' : '') +
        '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="xNo">' + (ok ? 'Cancelar' : 'Cerrar') + '</button>' + (ok ? '<button class="ic-btn" id="xOk">Aplicar cambios</button>' : '') + '</div></form>', (cu) => {
        const f = cu.querySelector('#fX'); cu.querySelector('#xNo').onclick = U.cerrarModal;
        f.onsubmit = async (e) => {
          e.preventDefault(); if (!ok) return;
          const v = U.leerForm(f); if (!U.marcarErrores(f, v.comentario ? {} : { comentario: 'Explique el motivo' })) return;
          try {
            await U.conCarga(cu.querySelector('#xOk'), async () => {
              await App.pry.guardar(R.cambios.map((x) => ({ t: x.t, campos: x.campos, antes: x.antes })), v.comentario + ' (actualizado desde Excel)', '');
              await App.pry.reprogramar(v.comentario + ' (actualizado desde Excel)');
              await App.pry.sincronizar();
            });
            U.cerrarModal(); U.aviso('Cronograma actualizado desde Excel: ' + R.cambios.length + ' tarea(s)', 'ok', 6000);
            App.vistas.proyecto(c);
          } catch (e2) { U.aviso(U.mensajeError(e2), 'err', 9000); }
        };
      });
    };
    inp.click();
  }

  App.cronoXls = { descargar, actualizar, _leer: leer };
})();
