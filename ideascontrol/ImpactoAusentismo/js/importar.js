/* =====================================================================
   Calculadora de Impacto del Ausentismo — IMPORTACIÓN Y VALIDACIÓN
   Lee la plantilla oficial (Excel con hojas PLANTILLA_POBLACION y PLANTILLA_AUSENCIAS,
   o dos archivos CSV con los mismos encabezados), valida según la Especificación §7
   y entrega los datos en el formato normalizado del motor.
   El archivo se lee SOLO en el navegador: no se envía ni se guarda en ningún servidor.
   SheetJS no ejecuta fórmulas ni macros: solo se leen valores.
   ===================================================================== */
(function (root) {
  'use strict';

  // Columnas exactas del Modelo Excel Auditado (no cambiar nombres)
  const COL_POB = ['Periodo', 'Area', 'Sede', 'Turno', 'Trabajadores_Promedio', 'Dias_Laborales_Periodo', 'Horas_Jornada_Dia', 'Salario_Promedio_Mensual'];
  const COL_AUS = ['Periodo', 'Area', 'Sede', 'Turno', 'Categoria_Ausencia', 'Casos', 'Dias_Ausencia_Laborales', 'Trabajadores_Afectados', 'Horas_Extra_Cobertura', 'Costo_Horas_Extra', 'Costo_Reemplazos', 'Horas_Administrativas', 'Costo_Administrativo'];
  const HOJAS_POB = ['PLANTILLA_POBLACION', 'POBLACION'], HOJAS_AUS = ['PLANTILLA_AUSENCIAS', 'AUSENCIAS'];
  const MAX_FILAS = 5000, MAX_BYTES = 5 * 1024 * 1024, EXT = /\.(xlsx|xls|csv)$/i;

  const clave = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

  /* ---------- Lectura ---------- */
  function leerBuffer(file) {
    return new Promise((ok, mal) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => mal(new Error('No se pudo leer el archivo ' + file.name)); fr.readAsArrayBuffer(file); });
  }
  function filasDe(ws) {
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
  }
  // files: FileList/array. Devuelve { pob: matriz, aus: matriz, nombres } o lanza errores legibles
  async function leerArchivos(files) {
    files = Array.from(files || []);
    if (!files.length) throw new Error('Selecciona la plantilla diligenciada (Excel) o los dos archivos CSV.');
    for (const f of files) {
      if (!EXT.test(f.name)) throw new Error('«' + f.name + '» no es un formato admitido. Usa la plantilla en Excel (.xlsx) o archivos .csv.');
      if (f.size > MAX_BYTES) throw new Error('«' + f.name + '» supera 5 MB. La plantilla es de datos agregados: revisa que no tenga información de más.');
      if (!f.size) throw new Error('«' + f.name + '» está vacío.');
    }
    let pob = null, aus = null;
    for (const f of files) {
      const buf = await leerBuffer(f);
      let wb;
      try { wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true, cellFormula: false, cellHTML: false, cellStyles: false, raw: /\.csv$/i.test(f.name) ? false : undefined }); }
      catch (e) { throw new Error('No se pudo abrir «' + f.name + '». Verifica que sea un archivo de Excel o CSV válido.'); }
      if (/\.csv$/i.test(f.name)) {
        const m = filasDe(wb.Sheets[wb.SheetNames[0]]), enc = (m[0] || []).map(clave);
        if (enc.indexOf(clave('Categoria_Ausencia')) >= 0) aus = m; else if (enc.indexOf(clave('Trabajadores_Promedio')) >= 0) pob = m;
        else throw new Error('«' + f.name + '» no tiene los encabezados de la plantilla (población o ausencias).');
      } else {
        const buscar = (nombres) => wb.SheetNames.find((n) => nombres.some((x) => clave(x) === clave(n)));
        const hp = buscar(HOJAS_POB), ha = buscar(HOJAS_AUS);
        if (hp) pob = filasDe(wb.Sheets[hp]);
        if (ha) aus = filasDe(wb.Sheets[ha]);
        if (!hp && !ha) throw new Error('«' + f.name + '» no tiene las hojas PLANTILLA_POBLACION y PLANTILLA_AUSENCIAS. Descarga y usa la plantilla oficial.');
      }
    }
    if (!pob) throw new Error('Falta la información de POBLACIÓN (hoja PLANTILLA_POBLACION o CSV con Trabajadores_Promedio).');
    if (!aus) throw new Error('Falta la información de AUSENCIAS (hoja PLANTILLA_AUSENCIAS o CSV con Categoria_Ausencia).');
    return { pob, aus, nombres: files.map((f) => f.name) };
  }

  /* ---------- Conversión de valores ---------- */
  function periodo(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date && !isNaN(v)) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0');
    if (typeof v === 'number' && root.XLSX) { const d = XLSX.SSF.parse_date_code(v); if (d && d.y > 1990) return d.y + '-' + String(d.m).padStart(2, '0'); return null; }
    const s = String(v).trim(); let m;
    if ((m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/.exec(s))) return valido(+m[1], +m[2]);
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s))) return valido(+m[3], +m[2]);   // DD/MM/AAAA
    if ((m = /^(\d{1,2})[-/.](\d{4})$/.exec(s))) return valido(+m[2], +m[1]);                 // MM/AAAA
    return null;
  }
  const valido = (y, mm) => (y > 1990 && y < 2100 && mm >= 1 && mm <= 12 ? y + '-' + String(mm).padStart(2, '0') : null);
  // Números: 1234.5 · 1.234,5 · 1,234.5 · $ 1.234 → NaN si no es número
  function numero(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    let s = String(v).replace(/[$\s%]/g, '').replace(/COP/i, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (s.indexOf(',') >= 0) s = /,\d{3}$/.test(s) && s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
  }
  const texto = (v) => String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[=+\-@]+/, '').slice(0, 80);

  /* ---------- Validación (Especificación §7) ---------- */
  function validar(crudo, PARAM) {
    const E = [], W = [];
    const err = (hoja, fila, msg) => E.push({ hoja, fila, msg });
    const adv = (hoja, fila, msg) => W.push({ hoja, fila, msg });
    const enc = (m, cols, hoja) => {
      const h = (m[0] || []).map(clave), idx = {};
      const faltan = cols.filter((c) => { const i = h.indexOf(clave(c)); idx[c] = i; return i < 0; });
      if (faltan.length) err(hoja, 1, 'Faltan columnas obligatorias: ' + faltan.join(', ') + '. Usa la plantilla oficial sin cambiar los encabezados.');
      const extra = (m[0] || []).filter((x, i) => x != null && String(x).trim() && cols.map(clave).indexOf(h[i]) < 0);
      if (extra.length) adv(hoja, 1, 'Se ignoran columnas que no son de la plantilla: ' + extra.join(', ') + '.');
      return faltan.length ? null : idx;
    };
    const ip = enc(crudo.pob, COL_POB, 'Población'), ia = enc(crudo.aus, COL_AUS, 'Ausencias');
    if (!ip || !ia) return { errores: E, advertencias: W, datos: null };

    const vacia = (r) => !r || r.every((x) => x == null || String(x).trim() === '');
    const filasP = crudo.pob.slice(1).map((r, i) => ({ r, n: i + 2 })).filter((x) => !vacia(x.r));
    const filasA = crudo.aus.slice(1).map((r, i) => ({ r, n: i + 2 })).filter((x) => !vacia(x.r));
    if (!filasP.length) err('Población', 2, 'La hoja de población no tiene datos.');
    if (filasP.length > MAX_FILAS) err('Población', MAX_FILAS + 2, 'Supera el máximo de ' + MAX_FILAS + ' filas.');
    if (filasA.length > MAX_FILAS) err('Ausencias', MAX_FILAS + 2, 'Supera el máximo de ' + MAX_FILAS + ' filas.');
    if (E.length) return { errores: E, advertencias: W, datos: null };

    const dims = (r, idx, hoja, n) => {
      const p = periodo(r[idx.Periodo]);
      if (!p) err(hoja, n, 'Periodo vacío o con formato no válido («' + (r[idx.Periodo] == null ? '' : r[idx.Periodo]) + '»). Usa el primer día del mes (2026-01-01) o AAAA-MM.');
      const o = { periodo: p };
      ['Area', 'Sede', 'Turno'].forEach((c) => { const t = texto(r[idx[c]]); if (!t) err(hoja, n, 'La columna ' + c + ' está vacía.'); o[c === 'Area' ? 'area' : c.toLowerCase()] = t; });
      return o;
    };
    const valNum = (r, idx, col, hoja, n, req, def) => {
      const v = numero(r[idx[col]]);
      if (v == null) { if (req) err(hoja, n, col + ' está vacío.'); return def != null ? def : 0; }
      if (isNaN(v)) { err(hoja, n, col + ' no es un número («' + r[idx[col]] + '»).'); return 0; }
      if (v < 0) { err(hoja, n, col + ' no puede ser negativo (' + v + ').'); return 0; }
      return v;
    };

    /* Población */
    const pob = [], kp = new Map();
    let salSupuesto = 0, horasSupuesto = 0;
    filasP.forEach(({ r, n }) => {
      const H = 'Población', o = dims(r, ip, H, n);
      o.trabajadores = valNum(r, ip, 'Trabajadores_Promedio', H, n, true);
      o.dias = valNum(r, ip, 'Dias_Laborales_Periodo', H, n, true);
      if (o.dias && (o.dias < 1 || o.dias > 31)) err(H, n, 'Dias_Laborales_Periodo debe estar entre 1 y 31 (días laborales del mes); se recibió ' + o.dias + '.');
      const hv = numero(r[ip.Horas_Jornada_Dia]);
      if (hv == null) { o.horas = PARAM.jornada; horasSupuesto++; } else o.horas = valNum(r, ip, 'Horas_Jornada_Dia', H, n, false, PARAM.jornada);
      if (o.horas > 24) err(H, n, 'Horas_Jornada_Dia no puede superar 24.');
      const sv = numero(r[ip.Salario_Promedio_Mensual]);
      if (sv == null) { o.salario = PARAM.salarioDefecto; salSupuesto++; } else o.salario = valNum(r, ip, 'Salario_Promedio_Mensual', H, n, false, PARAM.salarioDefecto);
      if (o.trabajadores === 0) adv(H, n, 'Trabajadores_Promedio es 0: el segmento no suma días disponibles.');
      if (o.salario === 0) adv(H, n, 'Salario_Promedio_Mensual es 0: el costo salarial de ese segmento será $0.');
      o.meses = 1;
      const k = [o.periodo, o.area, o.sede, o.turno].join('|');
      if (o.periodo && kp.has(k)) err(H, n, 'Fila duplicada: ya existe en la fila ' + kp.get(k).n + ' la misma combinación Periodo + Área + Sede + Turno.');
      else kp.set(k, { n, o, dias: 0, afect: 0 });
      pob.push(o);
    });
    if (salSupuesto) adv('Población', null, salSupuesto + ' fila(s) sin salario: se usa el salario de referencia del modelo ($' + PARAM.salarioDefecto.toLocaleString('es-CO') + ') como supuesto.');
    if (horasSupuesto) adv('Población', null, horasSupuesto + ' fila(s) sin horas de jornada: se usan ' + PARAM.jornada + ' h (parámetro del modelo).');

    /* Ausencias */
    const aus = [], ka = new Map(), refCat = (root.AUS && root.AUS.motor ? root.AUS.motor.CATEGORIAS_REF : []).map(clave), catsFuera = new Set();
    filasA.forEach(({ r, n }) => {
      const H = 'Ausencias', o = dims(r, ia, H, n);
      o.categoria = texto(r[ia.Categoria_Ausencia]);
      if (!o.categoria) err(H, n, 'Categoria_Ausencia está vacía.');
      else if (refCat.length && refCat.indexOf(clave(o.categoria)) < 0) catsFuera.add(o.categoria);
      o.casos = valNum(r, ia, 'Casos', H, n, true);
      o.dias = valNum(r, ia, 'Dias_Ausencia_Laborales', H, n, true);
      o.afectados = valNum(r, ia, 'Trabajadores_Afectados', H, n, false);
      o.heHoras = valNum(r, ia, 'Horas_Extra_Cobertura', H, n, false);
      o.heCosto = valNum(r, ia, 'Costo_Horas_Extra', H, n, false);
      o.reemplazos = valNum(r, ia, 'Costo_Reemplazos', H, n, false);
      o.admHoras = valNum(r, ia, 'Horas_Administrativas', H, n, false);
      o.admCosto = valNum(r, ia, 'Costo_Administrativo', H, n, false);
      if (o.casos % 1) adv(H, n, 'Casos tiene decimales (' + o.casos + '); los casos son eventos y normalmente son enteros.');
      if (o.casos > 0 && o.dias === 0) adv(H, n, 'Hay casos pero 0 días de ausencia.');
      if (o.dias > 0 && o.casos === 0) adv(H, n, 'Hay días de ausencia pero 0 casos.');
      if (o.casos > 0 && o.dias > 0 && o.dias < o.casos) adv(H, n, 'Los días laborales de ausencia (' + o.dias + ') son inferiores al número de casos (' + o.casos + '). Verifica que ambos valores correspondan al mismo período y que los casos representen ausencias de días completos.');
      if (o.afectados > o.casos && o.casos > 0) adv(H, n, 'Trabajadores_Afectados (' + o.afectados + ') es mayor que Casos (' + o.casos + ').');
      if (o.heHoras > 0 && o.heCosto === 0) adv(H, n, 'Hay horas extra de cobertura sin costo informado.');
      if (o.admHoras > 0 && o.admCosto === 0) adv(H, n, 'Hay horas administrativas sin costo informado.');
      const kd = [o.periodo, o.area, o.sede, o.turno].join('|'), k = kd + '|' + o.categoria;
      if (o.periodo && ka.has(k)) err(H, n, 'Fila duplicada: ya existe en la fila ' + ka.get(k) + ' la misma combinación Periodo + Área + Sede + Turno + Categoría.');
      else ka.set(k, n);
      const p = kp.get(kd);
      if (o.periodo && o.area && o.sede && o.turno && !p) err(H, n, 'La combinación ' + [o.periodo, o.area, o.sede, o.turno].join(' · ') + ' no existe en la hoja de población.');
      else if (p) { p.dias += o.dias; p.afect += o.afectados; }
      aus.push(o);
    });
    if (catsFuera.size) adv('Ausencias', null, 'Categorías fuera del catálogo de referencia (' + (root.AUS ? root.AUS.motor.CATEGORIAS_REF.join(', ') : '') + '): ' + Array.from(catsFuera).join(', ') + '. Se procesan tal como vienen.');

    /* Coherencia población ↔ ausencias */
    kp.forEach((p) => {
      const disp = p.o.trabajadores * p.o.dias;
      if (p.dias > disp + 1e-9) err('Ausencias', null, 'En ' + [p.o.periodo, p.o.area, p.o.sede, p.o.turno].join(' · ') + ' los días de ausencia (' + p.dias + ') superan los días disponibles (' + disp + ' = trabajadores × días laborales).');
      else if (disp && p.dias / disp > 0.5) adv('Ausencias', null, 'En ' + [p.o.periodo, p.o.area, p.o.sede, p.o.turno].join(' · ') + ' la ausencia es el ' + Math.round(p.dias / disp * 100) + ' % de los días disponibles: revisa el dato.');
      if (p.afect > p.o.trabajadores && p.o.trabajadores > 0) adv('Ausencias', null, 'En ' + [p.o.periodo, p.o.area, p.o.sede, p.o.turno].join(' · ') + ' los afectados (' + p.afect + ') superan a los trabajadores (' + p.o.trabajadores + '); los afectados por categoría pueden repetirse.');
    });

    /* Cobertura */
    const meses = Array.from(new Set(pob.map((x) => x.periodo).filter(Boolean))).sort();
    if (meses.length > 1) {
      const falt = [];
      let [y, m] = meses[0].split('-').map(Number);
      const fin = meses[meses.length - 1];
      for (let g = 0; g < 240; g++) { const p = y + '-' + String(m).padStart(2, '0'); if (p > fin) break; if (meses.indexOf(p) < 0) falt.push(p); m++; if (m > 12) { m = 1; y++; } }
      if (falt.length) adv('Población', null, 'Faltan meses en el periodo: ' + falt.join(', ') + '. Los indicadores se calculan solo con los meses informados.');
    }
    const mesesAus = new Set(aus.map((x) => x.periodo));
    meses.forEach((p) => { if (!mesesAus.has(p)) adv('Ausencias', null, 'El periodo ' + p + ' no tiene filas de ausencias: se tomará como 0 ausencias.'); });
    if (aus.length && aus.every((x) => !x.heCosto && !x.reemplazos && !x.admCosto)) adv('Ausencias', null, 'No se informaron costos de horas extra, reemplazos ni administración: el impacto solo incluirá el costo salarial estimado.');

    const datos = E.length ? null : { fuente: 'CLIENTE', pob, aus, meta: { archivos: crudo.nombres || [], meses, origenCostos: 'reportado', filas: { poblacion: pob.length, ausencias: aus.length } } };
    return { errores: E, advertencias: W, datos };
  }

  const api = { COL_POB, COL_AUS, leerArchivos, validar, periodo, numero };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.AUS = root.AUS || {}; root.AUS.importar = api; }
})(typeof window !== 'undefined' ? window : this);
