/* =====================================================================
   APP-123 · Bonos por indicadores — app
   Vistas: #             resumen del trimestre y condiciones de entrada
           #tecnicos     bono de técnicos + captura mensual por técnico
           #coordinador  bono del Coordinador de Implementaciones + proyectos entregados
           #contabilidad bono de Contabilidad y Administración + captura mensual
           #parametros   metas, rangos, pesos y equipo del trimestre
           #cargar       cargar desde archivo (Mesa de Ayuda y Excel del bono) y descargar
   Datos: BON_Parametros, BON_Capturas, BON_Proyectos (IC Apps) y SYS_Festivos.
   ===================================================================== */
const App = { usuario: null, t: '', filasParam: [], capturas: [], proyectos: [], festivos: new Set() };

(function () {
  const U = IC.ui, esc = U.esc, G = IC.graph, C = BON.calc;
  const pad = (n, l) => String(n).padStart(l || 2, '0');
  const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const dia = (v) => (v ? String(v).slice(0, 10) : '');
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const mesTexto = (m) => m ? MESES[+m.slice(5, 7) - 1] + '-' + m.slice(0, 4) : '';
  const fechaCorta = (d) => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '';
  const copia = (o) => JSON.parse(JSON.stringify(o));
  const esDirector = () => App.usuario.email === 'operaciones@ideascontrol.com';

  // ---------- Formatos ----------
  const esPct = (k) => /%/.test(k.unidad || '');
  const fPct = (v, d) => (typeof v === 'number' ? (v * 100).toLocaleString('es-CO', { maximumFractionDigits: d === undefined ? 1 : d }) + ' %' : (v === null || v === undefined ? '' : String(v)));
  const fNum = (v, d) => (typeof v === 'number' ? v.toLocaleString('es-CO', { maximumFractionDigits: d === undefined ? 2 : d }) : (v === null || v === undefined ? '' : String(v)));
  const fRes = (k, v) => v === null || v === undefined ? 'N/A' : (esPct(k) ? fPct(v) : fNum(v, 2));
  const fPts = (v) => typeof v === 'number' ? fPct(v) : esc(v || '');
  const cop = (v) => U.fmt.cop(v);
  function chipEstado(e) {
    const c = e === 'Aplica' ? 'ok' : /^Pendiente/.test(e) ? 'pend' : /^No aplica/.test(e) ? 'no' : 'gris';
    return '<span class="bon-est ' + c + '">' + esc(e || '—') + '</span>';
  }
  const claseRango = (f) => f.tolerancia ? 'r3' : f.rango ? 'r' + f.rango : '';

  // ---------- Trimestres ----------
  function trimestreActual() { return C.trimestreDe(hoy()); }
  function trimestreMas(t, n) { const m = t.match(/^(\d{4})-T(\d)$/); let a = +m[1], q = +m[2] + n; while (q > 4) { q -= 4; a++; } while (q < 1) { q += 4; a--; } return a + '-T' + q; }
  function trimestres() {
    const s = new Set([trimestreActual(), trimestreMas(trimestreActual(), -1), App.t]);
    App.filasParam.forEach((p) => s.add(p.Title));
    App.capturas.forEach((c) => c.trimestre && s.add(c.trimestre));
    App.proyectos.forEach((p) => { const t = C.trimestreDe(p.fecha_entrega); if (t) s.add(t); });
    return Array.from(s).filter(Boolean).sort().reverse();
  }

  // ---------- Parámetros del trimestre ----------
  // Cada trimestre guarda su copia. Si aún no la tiene, hereda la del trimestre guardado más reciente anterior
  // (sin pesos ajustados, aprobaciones ni datos de EBITDA/liquidez: se definen de nuevo cada trimestre).
  function completar(P) {
    const D = copia(CFG.PARAMETROS);
    const r = Object.assign(D, P || {});
    ['tec', 'coo', 'con'].forEach((b) => { r[b] = Object.assign(copia(CFG.PARAMETROS[b]), (P || {})[b] || {}); });
    r.equipo = Object.assign(copia(CFG.PARAMETROS.equipo), (P || {}).equipo || {});
    return r;
  }
  function paramDe(t) {
    const fila = App.filasParam.find((p) => p.Title === t);
    if (fila) return { P: completar(fila.datos), propio: true, fila };
    const ant = App.filasParam.filter((p) => p.Title < t).sort((a, b) => b.Title.localeCompare(a.Title))[0];
    const P = completar(ant ? ant.datos : null);
    if (ant) {
      P.ebitda_real = null; P.liquidez = '';
      ['tec', 'coo', 'con'].forEach((b) => { P[b].aprobacion = ''; P[b].kpis.forEach((k) => { k.ajuste = null; }); });
    }
    return { P, propio: false, de: ant ? ant.Title : '' };
  }
  const P = () => paramDe(App.t).P;
  async function guardarParam(t, Pn) {
    const fila = App.filasParam.find((p) => p.Title === t);
    const campos = { datos: JSON.stringify(Pn), actualizado_por: App.usuario.email };
    if (fila) { await G.actualizar('BON_Parametros', fila._id, campos); fila.datos = copia(Pn); }
    else { const n = await G.crear('BON_Parametros', Object.assign({ Title: t }, campos)); n.datos = copia(Pn); App.filasParam.push(n); }
  }

  // ---------- Datos ----------
  function leerJSON(s, def) { try { return s ? JSON.parse(s) : def; } catch (e) { return def; } }
  function normCaptura(c) {
    c.valores = leerJSON(c.valores, {}); c.mes = dia(c.mes); c.trimestre = c.trimestre || C.trimestreDe(c.mes); return c;
  }
  function normProyecto(p) {
    ['fecha_comprometida', 'fecha_entrega'].forEach((k) => { p[k] = dia(p[k]); });
    ['csat', 'horas_presupuestadas', 'horas_reales', 'tickets_30d'].forEach((k) => { p[k] = C.num(p[k]); });
    p.trimestre = C.trimestreDe(p.fecha_entrega); return p;
  }
  async function cargar() {
    const [pa, ca, pr, fe] = await Promise.all([G.items('BON_Parametros', { top: 500 }), G.items('BON_Capturas', { top: 5000 }), G.items('BON_Proyectos', { top: 2000 }),
      G.items('SYS_Festivos', { top: 999 }).catch(() => [])]);
    App.filasParam = pa.map((p) => Object.assign(p, { datos: leerJSON(p.datos, null) }));
    App.capturas = ca.map(normCaptura);
    App.proyectos = pr.map(normProyecto);
    App.festivos = new Set(fe.map((f) => dia(f.fecha || f.Title)).filter(Boolean));
  }
  const capturasDe = (bono) => App.capturas.filter((c) => c.bono === bono && c.trimestre === App.t).sort((a, b) => a.mes.localeCompare(b.mes) || String(a.persona).localeCompare(String(b.persona)));
  const calcular = () => C.resumen(P(), App.capturas, App.proyectos, App.t, App.festivos);
  const slug = (s) => U.norm(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const claveCaptura = (bono, mes, persona) => bono.toUpperCase() + '-' + mes.slice(0, 7) + (bono === 'tec' ? '-' + slug(persona) : '');

  // Crea o actualiza la captura de (bono, mes, persona). valores se mezcla con lo que ya había.
  async function guardarCaptura(bono, mes, persona, valores, extra) {
    const ya = App.capturas.find((c) => c.bono === bono && c.mes === mes && (bono !== 'tec' || c.persona === persona));
    const v = Object.assign({}, ya ? ya.valores : {}, valores);
    const campos = Object.assign({ bono, mes, trimestre: C.trimestreDe(mes), persona, valores: JSON.stringify(v), actualizado_por: App.usuario.email }, extra || {});
    if (ya) {
      if (extra && extra.origen && ya.origen && ya.origen.indexOf(extra.origen) < 0) campos.origen = ya.origen + ' · ' + extra.origen;
      await G.actualizar('BON_Capturas', ya._id, campos); Object.assign(ya, campos, { valores: v }); return 'act';
    }
    const n = await G.crear('BON_Capturas', Object.assign({ Title: claveCaptura(bono, mes, persona) }, campos));
    App.capturas.push(normCaptura(n)); return 'nuevo';
  }

  // ---------- Encabezado ----------
  function pintarEncabezado() {
    const u = App.usuario;
    document.getElementById('encabezado').innerHTML =
      '<a href="#"><img class="logo" src="' + CFG.logo + '" alt="Ideas Control"></a>' +
      '<div class="app-nombre"><b>' + esc(CFG.app.nombre) + '</b><span>' + CFG.app.id + ' · v' + CFG.app.version + '</span></div><div class="espacio"></div>' +
      '<nav class="bon-nav"><a href="#" data-r="">Resumen</a><a href="#tecnicos" data-r="tecnicos">Técnicos</a><a href="#coordinador" data-r="coordinador">Coordinador IMP</a>' +
      '<a href="#contabilidad" data-r="contabilidad">Contabilidad</a><a href="#parametros" data-r="parametros">Parámetros</a><a href="#cargar" data-r="cargar">Cargar</a></nav>' +
      '<div class="ic-user">' + IC.portal.boton() + '<div class="datos"><b>' + esc(u.nombre) + '</b><span>' + esc(CFG.usuarios[u.email] || 'Talento Humano') + '</span></div>' +
      '<div class="ic-avatar" title="' + esc(u.email) + '">' + esc(u.iniciales) + '</div><button class="ic-btn sec chico" id="btnSalir">Salir</button></div>';
    document.getElementById('encabezado').hidden = false;
    document.getElementById('btnSalir').onclick = () => IC.auth.salir();
  }
  const marcarNav = (r) => document.querySelectorAll('.bon-nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === r));
  function barraTrimestre(titulo, sub, botones) {
    const pr = paramDe(App.t);
    return '<div class="ic-barra bon-barra"><div><h1 class="ic-titulo">' + esc(titulo) + '</h1><p class="ic-subtitulo">' + sub + '</p></div><span class="espacio"></span>' +
      '<label class="bon-trim">Trimestre <select id="selT">' + trimestres().map((t) => '<option' + (t === App.t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' + (botones || '') + '</div>' +
      (pr.propio ? '' : '<div class="ic-alerta chica">' + esc(App.t) + ' aún no tiene parámetros guardados: se calcula con ' + (pr.de ? 'los de ' + esc(pr.de) : 'los del Excel v7') + '. Revísalos y guárdalos en <a href="#parametros">Parámetros</a>.</div>');
  }
  function enlazarTrimestre(c, repintar) {
    const s = c.querySelector('#selT'); if (s) s.onchange = () => { App.t = s.value; try { sessionStorage.setItem('bon_t', App.t); } catch (e) { /* */ } repintar(); };
  }
  // Avisos de definición: KPIs incompletos y pesos que no suman 100 %
  function avisosDefinicion(Pn, bonos) {
    const out = [];
    bonos.forEach((b) => {
      const p = Pn[b], suma = C.sumaPesos(p.kpis);
      if (Math.round(suma * 10000) !== 10000) out.push(CFG.bonos[b] + ': los pesos suman ' + fPct(suma) + ' (deben sumar 100 %).');
      p.kpis.forEach((k) => { const d = C.definicion(k); if (d.slice(0, 8) !== 'Definida') out.push(CFG.bonos[b] + ' · ' + k.nombre + ': ' + d + '.'); });
    });
    return out.length ? '<div class="ic-alerta chica">' + out.map(esc).join('<br>') + ' <a href="#parametros">Ir a Parámetros</a></div>' : '';
  }

  // =====================================================================
  // RESUMEN (hojas «Resumen bonos» y condiciones de entrada de «Parámetros»)
  // =====================================================================
  function vistaResumen(c) {
    const Pn = P(), r = calcular(), cond = r.condiciones;
    const pctIn = (v) => v === null || v === undefined || v === '' ? '' : Math.round(Number(v) * 10000) / 100;
    c.innerHTML = barraTrimestre('Resumen de bonos', 'Bono trimestral por indicadores. Se paga el mes siguiente al cierre del trimestre, solo si se cumplen las condiciones de entrada.',
      '<button class="ic-btn sec" id="bXls">Descargar Excel</button>') +
      avisosDefinicion(Pn, ['tec', 'coo', 'con']) +
      '<section class="ic-bloque"><div class="cab"><h2>Condiciones de entrada</h2><span class="bon-cond ' + (cond === 'Cumplen' ? 'ok' : cond === 'No cumplen' ? 'no' : 'pend') + '">' + esc(cond) + '</span></div><div class="cuerpo">' +
      '<form class="ic-form" id="fCond"><div class="ic-campos">' +
      U.campo({ name: 'ebitda_meta', label: 'Meta EBITDA ajustado del periodo (%)', valor: pctIn(Pn.ebitda_meta), c: 'c3', modo: 'decimal', ayuda: 'Según presupuesto anual. Recomendación: mínimo 20 %.' }) +
      U.campo({ name: 'ebitda_real', label: 'EBITDA ajustado real del trimestre (%)', valor: pctIn(Pn.ebitda_real), c: 'c3', modo: 'decimal', ayuda: 'Dato de Contabilidad al cierre del trimestre.' }) +
      U.campo({ name: 'liquidez', label: '¿Hay liquidez para pagar sin préstamos?', t: 'select', op: [['Sí', 'Sí'], ['No', 'No']], valor: Pn.liquidez, c: 'c4', ayuda: 'Sin comprometer nómina, impuestos, proveedores críticos ni obligaciones financieras.' }) +
      '<div class="ic-campo c2 bon-fin"><button class="ic-btn" type="submit">Guardar</button></div></div>' +
      '<p class="ic-conteo" style="margin:4px 0 0">Si no se cumplen, ningún bono se paga en el trimestre. Mientras falte un dato, los bonos quedan «Pendiente condiciones de entrada».</p></form></div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Bonos del trimestre ' + esc(App.t) + '</h2></div><div class="cuerpo bon-scroll"><table class="ic-tabla bon-tabla"><thead><tr>' +
      '<th>Bono</th><th>Persona</th><th class="num">Puntaje</th><th>Estado</th><th class="num">Bono potencial</th><th class="num">Bono a pagar</th><th class="num">Límite trimestral</th></tr></thead><tbody>' +
      r.filas.map((f) => '<tr><td><a href="#' + { tec: 'tecnicos', coo: 'coordinador', con: 'contabilidad' }[f.bono] + '">' + esc(f.bono === 'tec' ? 'Técnicos' : f.bono === 'coo' ? 'Coordinador IMP' : 'Contabilidad') + '</a></td>' +
        '<td><b>' + esc(f.persona) + '</b></td><td class="num">' + fPts(f.puntaje) + '</td><td>' + chipEstado(f.estado) + '</td><td class="num">' + cop(f.potencial) + '</td><td class="num"><b>' + cop(f.pagar) + '</b></td><td class="num">' + cop(f.base) + '</td></tr>').join('') +
      '<tr class="tot"><td colspan="4"><b>FONDO TOTAL DE INCENTIVOS</b></td><td class="num">' + cop(r.total.potencial) + '</td><td class="num">' + cop(r.total.pagar) + '</td><td class="num">' + cop(r.total.limite) + '</td></tr></tbody></table>' +
      '<p class="ic-conteo">Bono potencial = lo que se pagaría si se cumplen las condiciones de entrada. Bono a pagar = solo con estado «Aplica». Bono = bono base trimestral × puntaje.</p></div></section>';
    enlazarTrimestre(c, () => vistaResumen(c));
    c.querySelector('#bXls').onclick = () => BON.cargar.exportar();
    const f = c.querySelector('#fCond');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = U.leerForm(f), errores = {};
      const pct = (k) => { if (d[k] === '') return null; const v = Number(String(d[k]).replace(',', '.')); if (isNaN(v)) { errores[k] = 'Escribe un número (ej. 20).'; return null; } return v / 100; };
      const meta = pct('ebitda_meta'), real = pct('ebitda_real');
      if (!U.marcarErrores(f, errores)) return;
      const Pn2 = P(); Pn2.ebitda_meta = meta; Pn2.ebitda_real = real; Pn2.liquidez = d.liquidez;
      try { await U.conCarga(f.querySelector('button[type=submit]'), () => guardarParam(App.t, Pn2)); U.aviso('Condiciones de entrada guardadas.', 'ok'); vistaResumen(c); }
      catch (err) { U.aviso(U.mensajeError(err), 'error'); }
    };
  }

  // =====================================================================
  // Bloque de cálculo genérico (Coordinador y Contabilidad)
  // =====================================================================
  function tablaIndicadores(b, r, etiquetas) {
    return '<div class="bon-scroll"><table class="ic-tabla bon-tabla"><thead><tr><th>Indicador</th><th class="num">' + etiquetas[0] + '</th><th class="num">' + etiquetas[1] + '</th><th class="num">Resultado</th>' +
      '<th class="num">Rango 1 · Meta</th><th class="num">Rango 2 · Desde</th><th class="num">Peso base</th><th class="num">Peso aplicable</th><th class="num">Puntos</th><th class="num">Pts máx.</th><th class="num">Peso efectivo</th></tr></thead><tbody>' +
      r.filas.map((f) => { const k = f.kpi; return '<tr><td title="' + esc(k.como) + '"><b>' + esc(k.nombre) + '</b></td><td class="num">' + fNum(f.base) + '</td><td class="num">' + fNum(f.cumplidos) + '</td><td class="num">' + fRes(k, f.resultado) + '</td>' +
        '<td class="num">' + fRes(k, C.num(k.r1)) + ' · ' + fPct(C.num(k.r1p), 0) + '</td><td class="num">' + (C.num(k.r2) === null ? '—' : fRes(k, C.num(k.r2)) + ' · ' + fPct(C.num(k.r2p), 0)) + '</td>' +
        '<td class="num">' + fPct(C.num(k.peso)) + '</td><td class="num">' + fPct(f.peso_aplicable) + '</td><td class="num pts ' + claseRango(f) + '">' + fPts(f.puntos) + '</td>' +
        '<td class="num">' + (f.resultado === null ? 'N/A' : C.completa(k) ? fPct(f.peso_aplicable * C.num(k.r1p)) : 'TBD') + '</td><td class="num">' + (f.peso_efectivo === null ? 'N/A' : fPct(f.peso_efectivo)) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td><b>Total</b></td><td></td><td></td><td></td><td></td><td></td><td class="num">' + fPct(C.sumaPesos(b.kpis)) + '</td><td class="num">' + fPct(r.pesoAplicable) + '</td><td class="num">' + fPct(r.filas.reduce((a, f) => a + (typeof f.puntos === 'number' ? f.puntos : 0), 0)) + '</td><td></td><td></td></tr>' +
      '</tbody></table></div><p class="ic-conteo">Puntos: verde = Rango 1 (meta) · amarillo = Rango 2 · rojo = Rango 3. N/A = sin base en el trimestre: el KPI se quita y su peso se redistribuye (Peso efectivo). Pasa el cursor por el indicador para ver cómo se mide.</p>';
  }
  function bloqueResultado(bono, b, r) {
    const aprob = r.sinDatos > 0 ? '<div class="ic-alerta chica">KPI sin datos este trimestre: ' + esc(r.sinDatosTexto) + '. El Director de Operaciones debe confirmar la redistribución de pesos. ' +
      '<label class="bon-aprob"><input type="checkbox" id="chkAprob"' + (b.aprobacion === 'Sí' ? ' checked' : '') + (esDirector() ? '' : ' disabled') + '> Redistribución aprobada por el Director de Operaciones</label></div>' : '';
    return aprob + '<div class="ic-kpis bon-res"><div class="ic-kpi"><div class="valor">' + fPts(r.puntaje) + '</div><div class="etiqueta">Puntaje (sobre pesos aplicables) · mínimo ' + fPct(C.num(b.minimo), 0) + '</div></div>' +
      '<div class="ic-kpi"><div class="valor bon-v-est">' + chipEstado(r.estado) + '</div><div class="etiqueta">Estado</div></div>' +
      '<div class="ic-kpi"><div class="valor">' + cop(r.potencial) + '</div><div class="etiqueta">Bono potencial</div></div>' +
      '<div class="ic-kpi"><div class="valor">' + cop(r.pagar) + '</div><div class="etiqueta">Bono a pagar · base ' + cop(C.baseTrimestral(b)) + '</div></div></div>';
  }
  function enlazarAprobacion(c, bono, repintar) {
    const k = c.querySelector('#chkAprob'); if (!k) return;
    k.onchange = async () => {
      const Pn = P(); Pn[bono].aprobacion = k.checked ? 'Sí' : '';
      try { await guardarParam(App.t, Pn); U.aviso(k.checked ? 'Redistribución aprobada.' : 'Aprobación retirada.', 'ok'); repintar(); } catch (e) { U.aviso(U.mensajeError(e), 'error'); k.checked = !k.checked; }
    };
  }
  // Encabezados cortos de la tabla de capturas (el nombre completo queda en el título y en el formulario)
  const CORTO = { cerrados: 'Cerrados', en_sla: 'En SLA', encuestas: 'Encuestas CSAT', suma_csat: 'Suma CSAT', bien: 'Bien actualizados', inmediato: 'Cerrados de inmediato / sin actualizar',
    iniciados: 'Proyectos iniciados', fichas: 'Fichas a tiempo', act_prog: 'Actualiz. programadas', act_ok: 'Actualiz. a tiempo', bloqueos: 'Bloqueos', bloq_ok: 'Bloqueos registrados bien',
    ceremonias: 'Ceremonias programadas', cer_ok: 'Ceremonias a tiempo', fecha_cierre: 'Cierre real', entrega_pyg: 'PyG', entrega_conciliacion: 'Conciliación', entrega_flujo: 'Flujo de caja',
    obligaciones: 'Obligaciones', obl_ok: 'Obligaciones a tiempo', revisados: 'Registros revisados', con_error: 'Registros con error' };
  // Tabla de capturas mensuales (con edición y borrado)
  function tablaCapturas(bono, lista, conPersona, extraCols) {
    const cols = CFG.capturas[bono];
    if (!lista.length) return '<p class="ic-conteo">Aún no hay meses registrados en ' + esc(App.t) + '. Usa «+ Registrar mes» o <a href="#cargar">carga un archivo</a>.</p>';
    const incons = (c) => (CFG.consistencia[bono] || []).filter(([a, b2]) => C.num(c.valores[a]) !== null && C.num(c.valores[a]) > (C.num(c.valores[b2]) || 0)).map((x) => x[0]);
    return '<div class="bon-scroll"><table class="ic-tabla bon-tabla bon-cap"><thead><tr><th>Mes</th>' + (conPersona ? '<th>Persona</th>' : '') +
      cols.map((x) => '<th class="num" title="' + esc(x[1]) + '">' + esc(CORTO[x[0]] || x[1]) + '</th>').join('') + (extraCols ? extraCols.cab : '') + '<th>Origen</th><th>Observaciones</th><th></th></tr></thead><tbody>' +
      lista.map((c) => {
        const mal = incons(c); if (bono === 'tec') { const e = C.num(c.valores.encuestas), s = C.num(c.valores.suma_csat); if (s !== null && (s > 5 * (e || 0) || s < (e || 0))) mal.push('suma_csat'); }
        return '<tr data-id="' + esc(c._id) + '"><td>' + esc(mesTexto(c.mes)) + '</td>' + (conPersona ? '<td><b>' + esc(c.persona) + '</b></td>' : '') +
          cols.map((x) => { const v = c.valores[x[0]]; return '<td class="num' + (mal.indexOf(x[0]) >= 0 ? ' mal' : '') + (v === null || v === undefined || v === '' ? ' falta' : '') + '">' + (v === null || v === undefined || v === '' ? '—' : esc(x[2] === 'fecha' ? fechaCorta(v) : fNum(Number(v), 0))) + '</td>'; }).join('') +
          (extraCols ? extraCols.fila(c) : '') + '<td class="sec">' + esc(c.origen || '') + '</td><td class="sec">' + esc(c.observaciones || '') + '</td>' +
          '<td class="bon-acc"><button class="ic-btn sec chico" data-ed="' + esc(c._id) + '">Editar</button> <button class="ic-btn sec chico peligro" data-del="' + esc(c._id) + '" title="Eliminar">×</button></td></tr>';
      }).join('') + '</tbody></table></div><p class="ic-conteo">— = dato sin registrar (cuenta como 0, igual que en el Excel). En rojo = dato inconsistente (los cumplidos no pueden superar la base).</p>';
  }
  function enlazarCapturas(c, bono, repintar) {
    c.querySelectorAll('[data-ed]').forEach((b) => { b.onclick = () => formCaptura(bono, App.capturas.find((x) => x._id === b.dataset.ed), repintar); });
    c.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = async () => {
        const x = App.capturas.find((k) => k._id === b.dataset.del); if (!x) return;
        if (!await U.confirmar('Eliminar registro', 'Se eliminará el registro de ' + mesTexto(x.mes) + (bono === 'tec' ? ' de ' + x.persona : '') + '.', 'Eliminar', true)) return;
        try { await G.eliminar('BON_Capturas', x._id); App.capturas = App.capturas.filter((k) => k !== x); U.aviso('Registro eliminado.', 'ok'); repintar(); } catch (e) { U.aviso(U.mensajeError(e), 'error'); }
      };
    });
  }

  // ---------- Formulario de captura mensual (carga manual) ----------
  function formCaptura(bono, it, repintar) {
    const Pn = P(), cols = CFG.capturas[bono], v = it ? it.valores : {};
    const meses = C.mesesDe(App.t);
    const personas = bono === 'tec' ? Pn.equipo.tecnicos.filter((x) => x.nombre).map((x) => [x.nombre, x.nombre + (x.activo === 'Sí' ? '' : ' (inactivo)')]) : [];
    const html = '<form class="ic-form" id="fCap"><div class="ic-campos">' +
      U.campo({ name: 'mes', label: 'Mes', t: 'month', valor: it ? it.mes.slice(0, 7) : (meses.filter((m) => m <= hoy()).pop() || meses[0]).slice(0, 7), c: 'c4', req: true, ayuda: bono === 'con' ? 'Periodo contable que se cierra (ej. octubre se cierra en noviembre).' : '' }) +
      (bono === 'tec' ? U.campo({ name: 'persona', label: 'Técnico', t: 'select', op: personas, valor: it ? it.persona : '', c: 'c8', req: true }) : '') +
      cols.map((x) => U.campo({ name: x[0], label: x[1], t: x[2] === 'fecha' ? 'date' : 'number', valor: v[x[0]] === null || v[x[0]] === undefined ? '' : v[x[0]], c: 'c4', modo: x[2] ? '' : 'numeric' })).join('') +
      U.campo({ name: 'observaciones', label: 'Observaciones', t: 'textarea', valor: it ? it.observaciones : '', c: 'c12', filas: 2 }) +
      '</div><div class="ic-acciones"><button type="button" class="ic-btn sec" id="bCan">Cancelar</button><button class="ic-btn" type="submit">Guardar</button></div></form>';
    U.modal((it ? 'Editar ' : 'Registrar ') + 'mes · ' + CFG.bonos[bono], html, (m) => {
      const f = m.querySelector('#fCap');
      m.querySelector('#bCan').onclick = U.cerrarModal;
      f.querySelectorAll('input[type=number]').forEach((i) => { i.min = 0; i.step = 1; });
      f.onsubmit = async (e) => {
        e.preventDefault();
        const d = U.leerForm(f), err = {}, val = {};
        if (!/^\d{4}-\d{2}$/.test(d.mes)) err.mes = 'Elige el mes.';
        const mes = d.mes + '-01';
        if (bono === 'tec' && !d.persona) err.persona = 'Elige el técnico.';
        cols.forEach((x) => {
          const s = d[x[0]];
          if (s === '') { val[x[0]] = null; return; }
          if (x[2] === 'fecha') { val[x[0]] = s; return; }
          const n = Number(s); if (!Number.isInteger(n) || n < 0) err[x[0]] = 'Número entero, 0 o mayor.'; else val[x[0]] = n;
        });
        (CFG.consistencia[bono] || []).forEach(([a, b2]) => { if (val[a] !== null && val[a] !== undefined && val[a] > (val[b2] || 0)) err[a] = 'No puede ser mayor que «' + cols.find((x) => x[0] === b2)[1] + '».'; });
        if (bono === 'tec' && val.suma_csat !== null && (val.suma_csat > 5 * (val.encuestas || 0) || val.suma_csat < (val.encuestas || 0))) err.suma_csat = 'Debe estar entre 1 × y 5 × las encuestas respondidas.';
        const otro = App.capturas.find((x) => x !== it && x.bono === bono && x.mes === mes && (bono !== 'tec' || x.persona === d.persona));
        if (otro) err.mes = 'Ese mes ya está registrado' + (bono === 'tec' ? ' para ' + d.persona : '') + ': edita ese registro.';
        if (!U.marcarErrores(f, err)) return;
        const persona = bono === 'tec' ? d.persona : (bono === 'coo' ? Pn.equipo.coordinador.nombre : Pn.equipo.contabilidad.nombre);
        try {
          await U.conCarga(f.querySelector('button[type=submit]'), async () => {
            if (it) {
              const campos = { mes, trimestre: C.trimestreDe(mes), persona, valores: JSON.stringify(val), observaciones: d.observaciones, actualizado_por: App.usuario.email };
              if (!/Manual/.test(it.origen || '')) campos.origen = (it.origen ? it.origen + ' · ' : '') + 'Manual';
              await G.actualizar('BON_Capturas', it._id, campos); Object.assign(it, campos, { valores: val });
            } else {
              const n = await G.crear('BON_Capturas', { Title: claveCaptura(bono, mes, persona), bono, mes, trimestre: C.trimestreDe(mes), persona, valores: JSON.stringify(val), origen: 'Manual', observaciones: d.observaciones, actualizado_por: App.usuario.email });
              App.capturas.push(normCaptura(n));
            }
          });
          U.cerrarModal(); U.aviso('Mes guardado.', 'ok');
          if (C.trimestreDe(mes) !== App.t) { App.t = C.trimestreDe(mes); }
          repintar();
        } catch (e2) { U.aviso(U.mensajeError(e2), 'error'); }
      };
    });
  }

  // =====================================================================
  // TÉCNICOS (hojas «Bono técnicos» y «Captura técnicos»)
  // =====================================================================
  function vistaTecnicos(c) {
    const Pn = P(), b = Pn.tec, K = b.kpis, r = C.tecnicos(Pn, App.capturas, App.t), lista = capturasDe('tec');
    const sinNombre = lista.filter((x) => !Pn.equipo.tecnicos.some((t) => t.nombre === x.persona));
    const conFalta = lista.filter((x) => ['en_sla', 'encuestas', 'suma_csat', 'bien', 'inmediato'].some((k) => x.valores[k] === null || x.valores[k] === undefined || x.valores[k] === ''));
    const hayS = r.some((x) => x.sinDatos > 0);
    const meta = (k) => fRes(k, C.num(k.r1)) + ' → ' + fPct(C.num(k.peso) * C.num(k.r1p)) + '<br><small>R2 ' + (C.num(k.r2) === null ? '—' : fRes(k, C.num(k.r2)) + ' → ' + fPct(C.num(k.peso) * C.num(k.r2p))) + '</small>';
    c.innerHTML = barraTrimestre('Bono técnicos', 'Bono ' + (b.activo === 'Sí' ? 'ACTIVO' : 'DESACTIVADO') + ' · base trimestral ' + cop(C.baseTrimestral(b)) + ' por técnico · puntaje mínimo ' + fPct(C.num(b.minimo), 0) +
      ' · llave CSAT ' + (b.llave === 'Sí' ? 'activa (piso ' + fNum(C.num(b.piso)) + ')' : 'inactiva') + ' · tolerancia cero en Mesa de Ayuda ' + (b.tolerancia === 'Sí' ? 'activa' : 'inactiva'),
      '<a class="ic-btn sec" href="#cargar">Cargar Mesa de Ayuda</a><button class="ic-btn" id="bNuevo">+ Registrar mes</button>') +
      avisosDefinicion(Pn, ['tec']) +
      (hayS ? '<div class="ic-alerta chica">' + r.filter((x) => x.sinDatos > 0).length + ' técnico(s) con KPI sin datos: el Director debe confirmar la redistribución de pesos. ' +
        '<label class="bon-aprob"><input type="checkbox" id="chkAprob"' + (b.aprobacion === 'Sí' ? ' checked' : '') + (esDirector() ? '' : ' disabled') + '> Redistribución aprobada por el Director de Operaciones</label></div>' : '') +
      (conFalta.length ? '<div class="ic-alerta chica">' + conFalta.length + ' registro(s) del trimestre tienen datos sin registrar (—): SLA, CSAT o actualización. Cuentan como 0 hasta que se completen; la Mesa de Ayuda solo trae los tiquetes cerrados.</div>' : '') +
      (sinNombre.length ? '<div class="ic-alerta chica">Hay registros de personas que no están en el equipo (' + esc(Array.from(new Set(sinNombre.map((x) => x.persona))).join(', ')) + '): no entran al cálculo. Agrégalas en <a href="#parametros">Parámetros › Equipo</a>.</div>' : '') +
      '<section class="ic-bloque"><div class="cab"><h2>Cálculo del trimestre ' + esc(App.t) + '</h2></div><div class="cuerpo bon-scroll"><table class="ic-tabla bon-tabla bon-tec"><thead>' +
      '<tr class="grp"><th></th><th colspan="6">Datos del trimestre</th><th colspan="3">Indicadores</th><th colspan="3">Puntos</th><th colspan="4">Resultado</th><th></th></tr>' +
      '<tr><th>Técnico</th><th class="num">Cerrados</th><th class="num">En SLA</th><th class="num">Encuestas</th><th class="num">Suma calif.</th><th class="num">Bien actualizados</th><th class="num">Creados/cerrados inmediato</th>' +
      '<th class="num">CSAT (prom.)</th><th class="num">SLA</th><th class="num">Actualización Mesa de Ayuda</th><th class="num">Pts CSAT</th><th class="num">Pts SLA</th><th class="num">Pts Mesa de Ayuda</th>' +
      '<th class="num">Puntaje</th><th>Estado</th><th class="num">Bono potencial</th><th class="num">Bono a pagar</th><th>KPIs sin datos</th></tr>' +
      '<tr class="meta"><td>Rango 1 · Meta → pts</td><td colspan="6"></td>' + K.map((k) => '<td class="num">' + meta(k) + '</td>').join('') + '<td colspan="8"></td></tr></thead><tbody>' +
      (r.length ? r.map((x) => '<tr><td><b>' + esc(x.persona) + '</b>' + (x.meses ? '<br><small class="sec">' + x.meses + ' mes(es)</small>' : '') + '</td>' +
        ['cerrados', 'en_sla', 'encuestas', 'suma_csat', 'bien', 'inmediato'].map((k) => '<td class="num">' + fNum(x.datos[k], 0) + '</td>').join('') +
        x.filas.map((f) => '<td class="num">' + fRes(f.kpi, f.resultado) + '</td>').join('') +
        x.filas.map((f) => '<td class="num pts ' + claseRango(f) + '"' + (f.tolerancia ? ' title="Tolerancia cero: hubo tiquetes creados y cerrados de inmediato o sin actualizar"' : '') + '>' + fPts(f.puntos) + '</td>').join('') +
        '<td class="num"><b>' + fPts(x.puntaje) + '</b></td><td>' + chipEstado(x.estado) + '</td><td class="num">' + cop(x.potencial) + '</td><td class="num"><b>' + cop(x.pagar) + '</b></td><td class="sec">' + esc(x.sinDatosTexto) + '</td></tr>').join('')
        : '<tr><td colspan="18" class="ic-conteo">No hay técnicos en el equipo. Agrégalos en <a href="#parametros">Parámetros</a>.</td></tr>') +
      '</tbody></table><p class="ic-conteo">CSAT = suma de calificaciones / encuestas · SLA = cerrados en SLA / cerrados · Actualización = bien actualizados / cerrados. Puntaje = puntos / pesos aplicables. Llave CSAT: con encuestas y promedio bajo el piso, no hay bono. Tolerancia cero: un solo tiquete creado y cerrado de inmediato o sin actualizar deja en 0 el KPI de Mesa de Ayuda.</p></div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Captura mensual por técnico</h2></div><div class="cuerpo">' + tablaCapturas('tec', lista, true) + '</div></section>';
    const repintar = () => vistaTecnicos(c);
    enlazarTrimestre(c, repintar); enlazarAprobacion(c, 'tec', repintar); enlazarCapturas(c, 'tec', repintar);
    c.querySelector('#bNuevo').onclick = () => formCaptura('tec', null, repintar);
  }

  // =====================================================================
  // COORDINADOR IMP (hojas «Bono Coordinador IMP», «Captura Coordinador IMP» y «Proyectos Coordinador IMP»)
  // =====================================================================
  function vistaCoordinador(c) {
    const Pn = P(), b = Pn.coo, r = C.coordinador(Pn, App.capturas, App.proyectos, App.t), lista = capturasDe('coo');
    const pro = App.proyectos.filter((p) => p.trimestre === App.t || (!p.fecha_entrega && !p.trimestre)).sort((a, b2) => String(a.fecha_entrega).localeCompare(String(b2.fecha_entrega)));
    const sino = (v) => v === 'Sí' ? 'Sí' : v === 'No' ? 'No' : '—';
    c.innerHTML = barraTrimestre('Bono Coordinador Implementaciones', esc(Pn.equipo.coordinador.nombre) + ' · bono ' + (b.activo === 'Sí' ? 'ACTIVO' : 'DESACTIVADO') + ' · base trimestral ' + cop(C.baseTrimestral(b)) + ' · puntaje mínimo ' + fPct(C.num(b.minimo), 0),
      '<a class="ic-btn sec" href="#cargar">Cargar archivo</a><button class="ic-btn sec" id="bProy">+ Proyecto entregado</button><button class="ic-btn" id="bNuevo">+ Registrar mes</button>') +
      avisosDefinicion(Pn, ['coo']) +
      '<section class="ic-bloque"><div class="cab"><h2>Indicadores y puntos · ' + esc(App.t) + '</h2></div><div class="cuerpo">' + tablaIndicadores(b, r, ['Base (programados · encuestas)', 'Cumplidos · suma calif. CSAT']) + bloqueResultado('coo', b, r) + '</div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Captura mensual</h2></div><div class="cuerpo">' + tablaCapturas('coo', lista, false) + '</div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Proyectos entregados en ' + esc(App.t) + '</h2></div><div class="cuerpo">' +
      '<p class="ic-conteo" style="margin-top:0">Una fila por proyecto, se registra al entregarlo. El CSAT del cliente (1–5) suma al bono (promedio del trimestre); cumplimiento del plan, horas y tickets post salida en vivo son solo retroalimentación. Un proyecto cuenta en el trimestre en que se entrega.</p>' +
      (pro.length ? '<div class="bon-scroll"><table class="ic-tabla bon-tabla"><thead><tr><th>Proyecto</th><th>Cliente</th><th>Tipo</th><th>Comprometida</th><th>Entrega real</th><th>Retraso por cliente</th><th class="num">A tiempo</th><th class="num">CSAT</th><th class="num">Horas pres.</th><th class="num">Horas reales</th><th class="num">Tickets 30 días</th><th>Acta firmada</th><th>Observaciones</th><th></th></tr></thead><tbody>' +
        pro.map((p) => { const a = C.proyectoATiempo(p); return '<tr><td><b>' + esc(p.proyecto) + '</b></td><td>' + esc(p.cliente || '') + '</td><td>' + esc(p.tipo || '') + '</td><td>' + fechaCorta(p.fecha_comprometida) + '</td><td>' + (p.fecha_entrega ? fechaCorta(p.fecha_entrega) : '<span class="sec">sin entregar</span>') + '</td>' +
          '<td>' + sino(p.retraso_cliente) + '</td><td class="num">' + (a === null ? '' : a) + '</td><td class="num">' + fNum(p.csat, 0) + '</td><td class="num">' + fNum(p.horas_presupuestadas) + '</td><td class="num">' + fNum(p.horas_reales) + '</td><td class="num">' + fNum(p.tickets_30d, 0) + '</td><td>' + sino(p.acta_firmada) + '</td><td class="sec">' + esc(p.observaciones || '') + '</td>' +
          '<td class="bon-acc"><button class="ic-btn sec chico" data-pe="' + esc(p._id) + '">Editar</button> <button class="ic-btn sec chico peligro" data-pd="' + esc(p._id) + '" title="Eliminar">×</button></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="ic-conteo">Sin proyectos entregados en ' + esc(App.t) + '.</p>') +
      '<div class="bon-retro"><b>Retroalimentación</b> · Proyectos entregados: ' + r.retro.entregados + ' · Cumplimiento del plan (a tiempo): ' + (r.retro.cumplimiento === null ? '—' : fPct(r.retro.cumplimiento, 0)) +
      ' · CSAT % con 4 o 5: ' + (r.retro.csat45 === null ? '—' : fPct(r.retro.csat45, 0)) + ' · CSAT promedio: ' + (r.retro.csatProm === null ? '—' : fNum(r.retro.csatProm, 2)) + '</div></div></section>';
    const repintar = () => vistaCoordinador(c);
    enlazarTrimestre(c, repintar); enlazarAprobacion(c, 'coo', repintar); enlazarCapturas(c, 'coo', repintar);
    c.querySelector('#bNuevo').onclick = () => formCaptura('coo', null, repintar);
    c.querySelector('#bProy').onclick = () => formProyecto(null, repintar);
    c.querySelectorAll('[data-pe]').forEach((x) => { x.onclick = () => formProyecto(App.proyectos.find((p) => p._id === x.dataset.pe), repintar); });
    c.querySelectorAll('[data-pd]').forEach((x) => {
      x.onclick = async () => {
        const p = App.proyectos.find((k) => k._id === x.dataset.pd); if (!p || !await U.confirmar('Eliminar proyecto', 'Se eliminará «' + p.proyecto + '» de los proyectos entregados.', 'Eliminar', true)) return;
        try { await G.eliminar('BON_Proyectos', p._id); App.proyectos = App.proyectos.filter((k) => k !== p); repintar(); } catch (e) { U.aviso(U.mensajeError(e), 'error'); }
      };
    });
  }
  function formProyecto(p, repintar) {
    p = p || {};
    const sn = [['Sí', 'Sí'], ['No', 'No']];
    const html = '<form class="ic-form" id="fPro"><div class="ic-campos">' +
      U.campo({ name: 'proyecto', label: 'Proyecto', valor: p.proyecto, c: 'c6', req: true }) + U.campo({ name: 'cliente', label: 'Cliente', valor: p.cliente, c: 'c6' }) +
      U.campo({ name: 'tipo', label: 'Tipo', t: 'select', op: CFG.tiposProyecto.map((x) => [x, x]), valor: p.tipo, c: 'c4' }) +
      U.campo({ name: 'fecha_comprometida', label: 'Fecha comprometida', t: 'date', valor: p.fecha_comprometida, c: 'c4' }) +
      U.campo({ name: 'fecha_entrega', label: 'Fecha de entrega real', t: 'date', valor: p.fecha_entrega, c: 'c4', req: true, ayuda: 'Define el trimestre en que cuenta.' }) +
      U.campo({ name: 'retraso_cliente', label: 'Retraso por causa del cliente (documentado)', t: 'select', op: sn, valor: p.retraso_cliente, c: 'c6' }) +
      U.campo({ name: 'csat', label: 'CSAT del cliente (1–5)', t: 'number', valor: p.csat, c: 'c6', ayuda: 'Vacío = sin encuesta (no entra al promedio).' }) +
      U.campo({ name: 'horas_presupuestadas', label: 'Horas presupuestadas', t: 'number', valor: p.horas_presupuestadas, c: 'c4' }) +
      U.campo({ name: 'horas_reales', label: 'Horas reales', t: 'number', valor: p.horas_reales, c: 'c4' }) +
      U.campo({ name: 'tickets_30d', label: 'Tickets en 30 días post salida en vivo', t: 'number', valor: p.tickets_30d, c: 'c4' }) +
      U.campo({ name: 'acta_firmada', label: 'Acta de entrega firmada', t: 'select', op: sn, valor: p.acta_firmada, c: 'c6' }) +
      U.campo({ name: 'observaciones', label: 'Observaciones', t: 'textarea', valor: p.observaciones, c: 'c12', filas: 2 }) +
      '</div><div class="ic-acciones"><button type="button" class="ic-btn sec" id="bCan">Cancelar</button><button class="ic-btn" type="submit">Guardar</button></div></form>';
    U.modal(p._id ? 'Editar proyecto entregado' : 'Proyecto entregado', html, (m) => {
      const f = m.querySelector('#fPro'); m.querySelector('#bCan').onclick = U.cerrarModal;
      f.onsubmit = async (e) => {
        e.preventDefault();
        const d = U.leerForm(f), err = {};
        if (!d.proyecto) err.proyecto = 'Escribe el proyecto.';
        if (!d.fecha_entrega) err.fecha_entrega = 'Escribe la fecha de entrega.';
        if (d.csat !== '' && !(Number.isInteger(Number(d.csat)) && Number(d.csat) >= 1 && Number(d.csat) <= 5)) err.csat = 'Número entero de 1 a 5.';
        ['horas_presupuestadas', 'horas_reales', 'tickets_30d'].forEach((k) => { if (d[k] !== '' && !(Number(d[k]) >= 0)) err[k] = 'Número, 0 o mayor.'; });
        if (!U.marcarErrores(f, err)) return;
        const campos = Object.assign({}, d, { trimestre: C.trimestreDe(d.fecha_entrega), actualizado_por: App.usuario.email });
        ['csat', 'horas_presupuestadas', 'horas_reales', 'tickets_30d'].forEach((k) => { campos[k] = d[k] === '' ? null : Number(d[k]); });
        try {
          await U.conCarga(f.querySelector('button[type=submit]'), async () => {
            if (p._id) { await G.actualizar('BON_Proyectos', p._id, campos); Object.assign(p, campos); normProyecto(p); }
            else { const n = await G.reservar('BONP', 1); const it = await G.crear('BON_Proyectos', Object.assign({ Title: 'BONP-' + pad(n, 4) }, campos)); App.proyectos.push(normProyecto(it)); }
          });
          U.cerrarModal(); U.aviso('Proyecto guardado.', 'ok');
          if (campos.trimestre !== App.t) App.t = campos.trimestre;
          repintar();
        } catch (e2) { U.aviso(U.mensajeError(e2), 'error'); }
      };
    });
  }

  // =====================================================================
  // CONTABILIDAD (hojas «Bono Contabilidad» y «Captura Contabilidad»)
  // =====================================================================
  function vistaContabilidad(c) {
    const Pn = P(), b = Pn.con, r = C.contabilidad(Pn, App.capturas, App.t, App.festivos), lista = capturasDe('con');
    const extra = { cab: '<th>Fecha límite cierre</th><th class="num">Cierre a tiempo</th><th>Fecha límite informes</th><th class="num">Informes a tiempo (0–3)</th>',
      fila: (x) => { const k = C.filaContable(x, b, App.festivos); return '<td class="calc">' + fechaCorta(k.limite_cierre) + '</td><td class="num calc">' + (k.cierre_ok === null ? '' : k.cierre_ok) + '</td><td class="calc">' + fechaCorta(k.limite_informes) + '</td><td class="num calc">' + k.informes_ok + '</td>'; } };
    c.innerHTML = barraTrimestre('Bono Contabilidad y Administración', esc(Pn.equipo.contabilidad.nombre) + ' · bono ' + (b.activo === 'Sí' ? 'ACTIVO' : 'DESACTIVADO') + ' · base trimestral ' + cop(C.baseTrimestral(b)) + ' · puntaje mínimo ' + fPct(C.num(b.minimo), 0) +
      ' · cierre al día hábil ' + b.dia_cierre + ' e informes al día hábil ' + b.dia_informes + ' del mes siguiente',
      '<a class="ic-btn sec" href="#cargar">Cargar archivo</a><button class="ic-btn" id="bNuevo">+ Registrar mes</button>') +
      avisosDefinicion(Pn, ['con']) +
      (App.festivos.size ? '' : '<div class="ic-alerta chica">No se pudieron leer los festivos (SYS_Festivos): las fechas límite solo descuentan fines de semana.</div>') +
      '<section class="ic-bloque"><div class="cab"><h2>Indicadores y puntos · ' + esc(App.t) + '</h2></div><div class="cuerpo">' + tablaIndicadores(b, r, ['Base (programados)', 'Cumplidos']) + bloqueResultado('con', b, r) + '</div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Captura mensual</h2></div><div class="cuerpo"><p class="ic-conteo" style="margin-top:0">Una fila por mes cerrado: el mes es el periodo contable que se cierra. Las columnas grises se calculan con los días hábiles de Parámetros y los festivos de Colombia.</p>' +
      tablaCapturas('con', lista, false, extra) + '</div></section>';
    const repintar = () => vistaContabilidad(c);
    enlazarTrimestre(c, repintar); enlazarAprobacion(c, 'con', repintar); enlazarCapturas(c, 'con', repintar);
    c.querySelector('#bNuevo').onclick = () => formCaptura('con', null, repintar);
  }

  // =====================================================================
  // PARÁMETROS (hojas «Parámetros», «Equipo» e «Instrucciones» › bono base)
  // =====================================================================
  function vistaParametros(c) {
    const pr = paramDe(App.t), Pn = pr.P;
    const pct = (v) => v === null || v === undefined || v === '' ? '' : Math.round(Number(v) * 100000) / 1000;
    const sn = (name, v) => '<select name="' + name + '"><option' + (v === 'Sí' ? ' selected' : '') + '>Sí</option><option' + (v === 'No' ? ' selected' : '') + '>No</option></select>';
    const inp = (name, v, w) => '<input name="' + name + '" value="' + esc(v === null || v === undefined ? '' : v) + '" inputmode="decimal" style="width:' + (w || 70) + 'px">';
    const kpiTabla = (bono) => '<div class="bon-scroll"><table class="ic-tabla bon-tabla bon-par"><thead><tr><th>Indicador</th><th>Sentido</th><th>Unidad</th><th class="num">Peso %</th><th class="num">Rango 1 · Desde (meta)</th><th class="num">Rango 1 · % del peso</th>' +
      '<th class="num">Rango 2 · Desde</th><th class="num">Rango 2 · % del peso</th><th class="num">Rango 3 · % del peso</th><th class="num">Peso ajustado por Director % (opcional)</th><th>Estado de la definición</th></tr></thead><tbody>' +
      Pn[bono].kpis.map((k, i) => { const p = bono + '.' + i + '.', pc = esPct(k); return '<tr><td title="' + esc(k.como) + '"><b>' + esc(k.nombre) + '</b><br><small class="sec">' + esc(k.como) + '</small></td>' +
        '<td><select name="' + p + 'sentido"><option' + (k.sentido !== 'Menor es mejor' ? ' selected' : '') + '>Mayor es mejor</option><option' + (k.sentido === 'Menor es mejor' ? ' selected' : '') + '>Menor es mejor</option></select></td><td class="sec">' + esc(k.unidad) + '</td>' +
        '<td class="num">' + inp(p + 'peso', pct(k.peso)) + '</td><td class="num">' + inp(p + 'r1', pc ? pct(k.r1) : k.r1) + (pc ? ' %' : '') + '</td><td class="num">' + inp(p + 'r1p', pct(k.r1p)) + '</td>' +
        '<td class="num">' + inp(p + 'r2', pc ? pct(k.r2) : k.r2) + (pc ? ' %' : '') + '</td><td class="num">' + inp(p + 'r2p', pct(k.r2p)) + '</td><td class="num">' + inp(p + 'r3p', pct(k.r3p)) + '</td>' +
        '<td class="num">' + inp(p + 'ajuste', pct(k.ajuste)) + '</td><td class="sec">' + esc(C.definicion(k)) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td><b>Total pesos</b></td><td></td><td></td><td class="num"><b>' + fPct(C.sumaPesos(Pn[bono].kpis)) + '</b></td><td colspan="7" class="sec">' + (Math.round(C.sumaPesos(Pn[bono].kpis) * 10000) !== 10000 ? '⚠ Los pesos deben sumar 100 %' : '') + '</td></tr></tbody></table></div>';
    const cab = (bono, extra) => '<div class="ic-campos bon-par-cab">' +
      '<div class="ic-campo c2"><label>Bono activo</label>' + sn(bono + '.activo', Pn[bono].activo) + '</div>' +
      '<div class="ic-campo c3"><label>Bono base mensual (COP)</label>' + inp(bono + '.base_mensual', Pn[bono].base_mensual, 130) + '<span class="ayuda">Trimestral: ' + cop(C.baseTrimestral(Pn[bono])) + '</span></div>' +
      '<div class="ic-campo c2"><label>Puntaje mínimo %</label>' + inp(bono + '.minimo', pct(Pn[bono].minimo)) + '</div>' + (extra || '') + '</div>';
    const eq = Pn.equipo;
    c.innerHTML = barraTrimestre('Parámetros · metas y rangos', '3 rangos por KPI: Rango 1 (desde la meta) paga su % del peso, Rango 2 paga un % menor y Rango 3 (por debajo del Rango 2) paga su % (normalmente 0 %). Escribe los porcentajes como número (90 = 90 %).',
      '<button class="ic-btn" id="bGuardar">Guardar parámetros de ' + esc(App.t) + '</button>') +
      '<form id="fPar">' +
      '<section class="ic-bloque"><div class="cab"><h2>Bono técnicos</h2></div><div class="cuerpo">' + cab('tec',
        '<div class="ic-campo c2"><label>Llave CSAT activa</label>' + sn('tec.llave', Pn.tec.llave) + '</div><div class="ic-campo c2"><label>Piso CSAT llave (1–5)</label>' + inp('tec.piso', Pn.tec.piso) + '</div>' +
        '<div class="ic-campo c3"><label>Tolerancia cero en Actualización Mesa de Ayuda</label>' + sn('tec.tolerancia', Pn.tec.tolerancia) + '</div>') + kpiTabla('tec') + '</div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Bono Coordinador Implementaciones</h2></div><div class="cuerpo">' + cab('coo') + kpiTabla('coo') + '</div></section>' +
      '<section class="ic-bloque"><div class="cab"><h2>Bono Contabilidad y Administración</h2></div><div class="cuerpo">' + cab('con',
        '<div class="ic-campo c3"><label>Día hábil límite cierre contable</label>' + inp('con.dia_cierre', Pn.con.dia_cierre) + '</div><div class="ic-campo c3"><label>Día hábil límite informes financieros</label>' + inp('con.dia_informes', Pn.con.dia_informes) + '</div>') + kpiTabla('con') + '</div></section>' +
      '<p class="ic-conteo">KPI sin datos en el trimestre: se quita de la fórmula y su peso se reparte entre los KPIs con datos. Por defecto se reparte en proporción al peso base; si el Director define otro reparto, lo escribe en «Peso ajustado por Director» (se normaliza al 100 % entre los KPIs con datos) y aprueba la redistribución en la pestaña del bono. Los pesos ajustados solo se usan para quien tenga un KPI sin datos y no pasan al trimestre siguiente.</p>' +
      '<section class="ic-bloque"><div class="cab"><h2>Equipo</h2></div><div class="cuerpo">' +
      '<table class="ic-tabla bon-tabla bon-eq"><thead><tr><th>Técnico</th><th>Cargo</th><th>Activo</th><th>Nombre en la Mesa de Ayuda</th><th></th></tr></thead><tbody id="tbTec">' +
      eq.tecnicos.map((t, i) => filaTecnico(t, i)).join('') + '</tbody></table><button type="button" class="ic-btn sec chico" id="bAddTec" style="margin-top:8px">+ Técnico</button>' +
      '<p class="ic-conteo">«Activo = No» lo excluye del bono. «Nombre en la Mesa de Ayuda» es como aparece en la columna «Asignado a» del reporte (si es distinto). Cambiar un nombre también lo cambia en sus registros mensuales.</p>' +
      '<div class="ic-campos" style="margin-top:12px"><div class="ic-campo c4"><label>Coordinador Implementaciones</label>' + inp('eq.coo.nombre', eq.coordinador.nombre, 260) + '</div><div class="ic-campo c4"><label>Cargo</label>' + inp('eq.coo.cargo', eq.coordinador.cargo, 260) + '</div><div class="ic-campo c2"><label>Activo</label>' + sn('eq.coo.activo', eq.coordinador.activo) + '</div></div>' +
      '<div class="ic-campos"><div class="ic-campo c4"><label>Contabilidad y Administración</label>' + inp('eq.con.nombre', eq.contabilidad.nombre, 260) + '</div><div class="ic-campo c4"><label>Cargo</label>' + inp('eq.con.cargo', eq.contabilidad.cargo, 260) + '</div><div class="ic-campo c2"><label>Activo</label>' + sn('eq.con.activo', eq.contabilidad.activo) + '</div></div>' +
      '</div></section></form>';
    enlazarTrimestre(c, () => vistaParametros(c));
    const tb = c.querySelector('#tbTec');
    const enlazarQuitar = () => tb.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => b.closest('tr').remove(); });
    enlazarQuitar();
    c.querySelector('#bAddTec').onclick = () => { tb.insertAdjacentHTML('beforeend', filaTecnico({ nombre: '', cargo: 'Técnico de soporte', activo: 'Sí', alias: '' }, -1)); enlazarQuitar(); };
    c.querySelector('#bGuardar').onclick = async (ev) => {
      const f = c.querySelector('#fPar'), val = {}, errores = [];
      f.querySelectorAll('[name]').forEach((el) => { val[el.name] = String(el.value || '').trim(); });
      const numero = (s, etiqueta, esPorc) => { if (s === '') return null; const n = Number(s.replace(',', '.')); if (isNaN(n)) { errores.push(etiqueta + ': «' + s + '» no es un número.'); return null; } return esPorc ? n / 100 : n; };
      const Pn2 = copia(Pn);
      ['tec', 'coo', 'con'].forEach((bono) => {
        const B = Pn2[bono];
        B.activo = val[bono + '.activo']; B.base_mensual = numero(val[bono + '.base_mensual'], CFG.bonos[bono] + ' · bono base', false); B.minimo = numero(val[bono + '.minimo'], CFG.bonos[bono] + ' · puntaje mínimo', true);
        if (bono === 'tec') { B.llave = val['tec.llave']; B.piso = numero(val['tec.piso'], 'Piso CSAT', false); B.tolerancia = val['tec.tolerancia']; }
        if (bono === 'con') { B.dia_cierre = numero(val['con.dia_cierre'], 'Día hábil cierre', false); B.dia_informes = numero(val['con.dia_informes'], 'Día hábil informes', false); }
        B.kpis.forEach((k, i) => {
          const p = bono + '.' + i + '.', pc = esPct(k), et = CFG.bonos[bono] + ' · ' + k.nombre;
          k.sentido = val[p + 'sentido']; k.peso = numero(val[p + 'peso'], et + ' · peso', true);
          k.r1 = numero(val[p + 'r1'], et + ' · Rango 1', pc); k.r1p = numero(val[p + 'r1p'], et + ' · % Rango 1', true);
          k.r2 = numero(val[p + 'r2'], et + ' · Rango 2', pc); k.r2p = numero(val[p + 'r2p'], et + ' · % Rango 2', true);
          k.r3p = numero(val[p + 'r3p'], et + ' · % Rango 3', true); k.ajuste = numero(val[p + 'ajuste'], et + ' · peso ajustado', true);
        });
      });
      const renombres = [];
      const tecs = Array.from(tb.querySelectorAll('tr')).map((tr) => {
        const g = (n) => String(tr.querySelector('[data-c="' + n + '"]').value || '').trim();
        const o = { nombre: g('nombre'), cargo: g('cargo'), activo: g('activo'), alias: g('alias') };
        const antes = tr.dataset.antes || '';
        if (antes && o.nombre && antes !== o.nombre) renombres.push([antes, o.nombre]);
        return o;
      }).filter((t) => t.nombre);
      const nombres = tecs.map((t) => U.norm(t.nombre));
      if (nombres.some((n, i) => nombres.indexOf(n) !== i)) errores.push('Hay técnicos con el mismo nombre.');
      Pn2.equipo = { tecnicos: tecs, coordinador: { nombre: val['eq.coo.nombre'] || 'Coordinador IMP', cargo: val['eq.coo.cargo'], activo: val['eq.coo.activo'] },
        contabilidad: { nombre: val['eq.con.nombre'] || 'Contabilidad', cargo: val['eq.con.cargo'], activo: val['eq.con.activo'] } };
      if (errores.length) { U.aviso(errores.slice(0, 4).join(' · '), 'error', 9000); return; }
      try {
        await U.conCarga(ev.target, async () => {
          await guardarParam(App.t, Pn2);
          for (const [a, n] of renombres) for (const x of App.capturas.filter((k) => k.bono === 'tec' && k.persona === a)) { await G.actualizar('BON_Capturas', x._id, { persona: n }); x.persona = n; }
        });
        U.aviso('Parámetros de ' + App.t + ' guardados' + (renombres.length ? ' (y ' + renombres.length + ' nombre(s) actualizados en los registros)' : '') + '.', 'ok');
        vistaParametros(c);
      } catch (e) { U.aviso(U.mensajeError(e), 'error'); }
    };
  }
  function filaTecnico(t, i) {
    const sel = (v) => '<select data-c="activo"><option' + (v !== 'No' ? ' selected' : '') + '>Sí</option><option' + (v === 'No' ? ' selected' : '') + '>No</option></select>';
    return '<tr data-antes="' + esc(i >= 0 ? t.nombre : '') + '"><td><input data-c="nombre" value="' + esc(t.nombre) + '" style="width:220px"></td><td><input data-c="cargo" value="' + esc(t.cargo || '') + '" style="width:180px"></td><td>' + sel(t.activo) + '</td>' +
      '<td><input data-c="alias" value="' + esc(t.alias || '') + '" style="width:220px" placeholder="Igual al nombre"></td><td><button type="button" class="ic-btn sec chico peligro" data-q="1" title="Quitar">×</button></td></tr>';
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
      if (!cuenta) { U.pantalla(raiz, { logo: CFG.logo, titulo: CFG.app.nombre, texto: 'Ingresa con tu cuenta de Microsoft de Ideas Control.', boton: 'Iniciar sesión', alClic: () => IC.auth.entrar() }); return; }
      try { sessionStorage.removeItem('ic_volver_url'); } catch (e) { /* sin almacenamiento */ }
      const email = String(cuenta.username || '').toLowerCase();
      if (!(email in CFG.usuarios)) { U.pantalla(raiz, { logo: CFG.logo, titulo: 'Sin acceso', texto: 'Esta app es solo para las personas autorizadas por la Dirección de Operaciones.', boton: 'Volver al portal', alClic: () => IC.portal.volver() }); return; }
      App.usuario = { nombre: cuenta.name || email, email, iniciales: U.fmt.iniciales(cuenta.name || email) };
      await G.sitio(CFG.sitio.host, CFG.sitio.ruta);
      await cargar();
      let t0 = ''; try { t0 = sessionStorage.getItem('bon_t') || ''; } catch (e) { /* */ }
      App.t = /^\d{4}-T[1-4]$/.test(t0) ? t0 : trimestreActual();
      pintarEncabezado();
      U.enrutar({ '': () => vistaResumen(raiz), tecnicos: () => vistaTecnicos(raiz), coordinador: () => vistaCoordinador(raiz), contabilidad: () => vistaContabilidad(raiz),
        parametros: () => vistaParametros(raiz), cargar: () => BON.cargar.vista(raiz) }, marcarNav);
    } catch (e) {
      console.error(e);
      const falta = /No existe la lista BON_/.test(e.message);
      U.pantalla(raiz, { logo: CFG.logo, titulo: falta ? 'Falta instalar la app' : 'No se pudo cargar la app',
        texto: falta ? 'Las listas BON_Parametros, BON_Capturas y BON_Proyectos aún no existen en IC Apps. Abre el instalador (Programacion/Instalador/) y haz clic en «Crear estructura».' : U.mensajeError(e), boton: falta ? 'Abrir el instalador' : 'Reintentar', alClic: () => { if (falta) window.open('/ideascontrol/Programacion/Instalador/', '_blank'); else location.reload(); } });
    }
  }

  // Carga desde Excel: el mes (y técnico) se reemplaza completo con lo del archivo
  async function reemplazarCaptura(bono, mes, persona, valores, extra) {
    const ya = App.capturas.find((c) => c.bono === bono && c.mes === mes && (bono !== 'tec' || c.persona === persona));
    const campos = Object.assign({ bono, mes, trimestre: C.trimestreDe(mes), persona, valores: JSON.stringify(valores), actualizado_por: App.usuario.email }, extra || {});
    if (ya) { await G.actualizar('BON_Capturas', ya._id, campos); Object.assign(ya, campos, { valores }); return 'act'; }
    const n = await G.crear('BON_Capturas', Object.assign({ Title: claveCaptura(bono, mes, persona) }, campos));
    App.capturas.push(normCaptura(n)); return 'nuevo';
  }
  async function guardarProyecto(p) {
    const ya = App.proyectos.find((x) => U.norm(x.proyecto).trim() === U.norm(p.proyecto).trim() && x.fecha_entrega === p.fecha_entrega);
    const campos = Object.assign({}, p, { actualizado_por: App.usuario.email });
    if (ya) { await G.actualizar('BON_Proyectos', ya._id, campos); Object.assign(ya, campos); normProyecto(ya); return 'act'; }
    const n = await G.reservar('BONP', 1);
    App.proyectos.push(normProyecto(await G.crear('BON_Proyectos', Object.assign({ Title: 'BONP-' + pad(n, 4) }, campos)))); return 'nuevo';
  }

  // Lo que usa cargar.js
  BON.app = { P, paramDe, guardarParam, guardarCaptura, reemplazarCaptura, guardarProyecto, calcular, capturasDe, slug, mesTexto, fechaCorta, copia, hoy, fPct, fNum, fRes, cop, trimestres,
    capturasDeTodas: () => App.capturas, proyectosDe: (t) => App.proyectos.filter((p) => p.trimestre === t), trimestreSel: () => App.t, festivos: () => App.festivos };
  window.addEventListener('DOMContentLoaded', arrancar);
})();
