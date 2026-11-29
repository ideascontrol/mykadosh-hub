/* =====================================================================
   TimeVision Demo — Pestaña 0: Calculadora de capacidad (CalculaCapacidad.xlsx)
   Captura los datos, muestra al instante cuántas personas se necesitan y,
   con «Simular 6 meses», genera los datos Plan vs Real de los tableros.
   ===================================================================== */
window.TV = window.TV || {};
TV.capacidad = (function () {
  'use strict';
  const U = IC.ui, esc = U.esc, S = TV.sim, CLAVE = 'tvCapacidad.v1', MIN_HORAS = 1000;
  let p = leer();

  function leer() {
    try { const x = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (x && x.red && x.red.length === S.BASE().red.length) { if (x.ausPago == null) x.ausPago = 100; return x; } } catch (e) { /* sin almacenamiento */ }
    return S.BASE();
  }
  function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(p)); } catch (e) { /* sin almacenamiento */ } }

  const nf = (d) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: d, minimumFractionDigits: d });
  const num = (v, d = 0) => nf(d).format(v || 0);
  const pct = (v, d = 1) => nf(d).format((v || 0) * 100) + ' %';
  const mill = (v, d = 1) => '$' + nf(d).format((v || 0) / 1e6) + ' M';

  function errores() {
    const e = [];
    if (!(p.horasReq >= MIN_HORAS)) e.push('Las horas requeridas al mes deben ser mínimo ' + num(MIN_HORAS) + '.');
    if (!(p.horasSem > 0 && p.horasSem <= 60)) e.push('Las horas semanales deben estar entre 1 y 60.');
    if (!(p.dias >= 1 && p.dias <= 6)) e.push('Los días de trabajo deben estar entre 1 y 6.');
    const tot = p.red.reduce((s, r) => s + (+r[1] || 0), 0);
    if (tot >= 60) e.push('Los reductores suman ' + num(tot, 2) + ' %: no quedaría tiempo productivo razonable.');
    p.red.forEach((r) => { if (!(r[2] <= r[1] && r[1] <= r[3])) e.push(r[0] + ': el % plan debe estar entre el mínimo y el máximo de la simulación.'); });
    if (!(p.ausPago >= 0 && p.ausPago <= 100)) e.push('El % de ausentismo pago debe estar entre 0 % y 100 %.');
    if (!(p.ratioSup >= 1 && p.ratioSenior >= 1)) e.push('Las proporciones de supervisión deben ser mayores que cero.');
    return e;
  }

  /* Formato de los campos: d2 = siempre 2 decimales · auto = entero, o 2 decimales si tiene decimales · mon = pesos · pct = porcentaje */
  function fmtIn(v, t) {
    v = +v || 0;
    const base = t === 'd2' || t === 'pct2' || (t !== 'mon' && v % 1) ? nf(2).format(v) : nf(0).format(v);
    return t === 'mon' ? '$ ' + base : t === 'pct' || t === 'pct2' ? base + ' %' : base;
  }
  // Acepta 1.900.000 · 3,5 · 3.5 · $ 2.200.000 · 44 %
  function leerIn(txt) {
    let x = String(txt).replace(/[$%\s]/g, '');
    if (x.indexOf(',') >= 0) x = x.replace(/\./g, '').replace(',', '.');
    else if (/\.\d{3}$/.test(x)) x = x.replace(/\./g, '');
    return parseFloat(x);
  }
  const hhmm = (h) => { const m = Math.round((h || 0) * 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const campo = (k, lbl, ayuda, tipo, sufijo) => '<label class="cp-f"><span>' + esc(lbl) + '</span><div class="cp-in"><input type="text" inputmode="decimal" data-k="' + k + '" data-f="' + tipo + '" value="' + esc(fmtIn(p[k], tipo)) + '">' + (sufijo ? '<em>' + sufijo + '</em>' : '') + '</div>' + (ayuda ? '<small>' + esc(ayuda) + '</small>' : '') + '</label>';

  function pintar(v) {
    v.insertAdjacentHTML('beforeend',
      '<div class="cp-grid"><section class="tv-card cp-form"><header><h3>Datos de entrada</h3><button class="cp-link" id="cpReset" title="Volver a los valores de CalculaCapacidad.xlsx">↺ Valores de referencia</button></header>' +
      '<h4>Demanda y jornada</h4><div class="cp-fs">' +
      campo('horasReq', 'Horas requeridas al mes', 'Horas-hombre productivas que necesita la operación (mínimo ' + num(MIN_HORAS) + ')', 'auto', 'h') +
      campo('horasSem', 'Horas semanales', 'Contrato por persona', 'auto', 'h') + campo('dias', 'Días de trabajo', '5 = lunes a viernes · 6 = lunes a sábado', 'auto', 'días') + campo('lunch', 'Almuerzo', 'No remunerado, fuera de la jornada', 'd2', 'h/día') +
      '</div><h4>Reductores de capacidad <small>% de las horas contratadas · el rango mín–máx se usa en la simulación</small></h4>' +
      '<table class="cp-red"><thead><tr><th>Reductor</th><th>% plan</th><th>Mín.</th><th>Máx.</th><th>h/mes</th></tr></thead><tbody>' +
      p.red.map((r, i) => '<tr><td>' + esc(r[0]) + (r[0] === 'Break' ? '<small>' + p.breaks + ' × ' + p.breakMin + ' min</small>' : '') + '</td>' +
        [1, 2, 3].map((j) => '<td><input type="text" inputmode="decimal" data-r="' + i + '" data-j="' + j + '" data-f="d2" value="' + fmtIn(r[j], 'd2') + '"></td>').join('') + '<td class="n" data-h="' + i + '"></td></tr>').join('') +
      '</tbody><tfoot><tr><td>Total</td><td class="n" id="cpTot"></td><td></td><td></td><td class="n" id="cpTotH"></td></tr></tfoot></table>' +
      '<h4>Equipo y costos</h4><div class="cp-fs">' +
      campo('ratioSup', 'Personas por supervisor', '1 supervisor por cada…', 'auto') + campo('ratioSenior', 'Personas por supervisor senior', '1 senior por cada…', 'auto') +
      campo('salOp', 'Salario operativo', 'Mensual por persona', 'mon') + campo('salSup', 'Salario supervisor', 'Mensual', 'mon') + campo('salSenior', 'Salario senior', 'Mensual', 'mon') + campo('carga', 'Carga prestacional', 'Prestaciones y aportes', 'pct') +
      campo('ausPago', '% de ausentismo pago', 'Parte de las horas de ausencia que paga la empresa', 'pct2') +
      '</div></section>' +
      '<section class="cp-res" id="cpRes"></section></div>');
    v.querySelectorAll('.cp-form input').forEach((inp) => {
      inp.oninput = () => {
        const x = leerIn(inp.value);
        if (inp.dataset.k) p[inp.dataset.k] = isNaN(x) ? 0 : x; else p.red[+inp.dataset.r][+inp.dataset.j] = isNaN(x) ? 0 : x;
        guardar(); resultados(v);
      };
      inp.onblur = () => { inp.value = fmtIn(inp.dataset.k ? p[inp.dataset.k] : p.red[+inp.dataset.r][+inp.dataset.j], inp.dataset.f); };
    });
    v.querySelector('#cpReset').onclick = () => { p = S.BASE(); guardar(); TV.capacidad.repintar(); };
    resultados(v);
  }

  function resultados(v) {
    const e = errores(), c = S.calcular(p), box = v.querySelector('#cpRes');
    p.red.forEach((r, i) => { const td = v.querySelector('[data-h="' + i + '"]'); if (td) td.textContent = num(c.redH[i], 2); });
    v.querySelector('#cpTot').textContent = pct(c.pctTot, 2); v.querySelector('#cpTotH').textContent = num(c.redH.reduce((s, x) => s + x, 0), 2);
    if (e.length) { box.innerHTML = '<div class="tv-card cp-err"><h3>Revise los datos</h3><ul>' + e.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>'; return; }
    const tot = c.costos.reduce((s, x) => s + x.total, 0), sim = TV.datosActuales && TV.datosActuales(), simP = sim && sim.meta.params;
    const igual = simP && JSON.stringify(simP.capacidad) === JSON.stringify(c) && simP.horasReq === p.horasReq;
    box.innerHTML =
      '<div class="cp-hero"><span>Personas que necesito</span><b>' + num(c.personas, 2) + '</b><p>Para cubrir <b>' + num(p.horasReq) + ' h</b> productivas al mes se requieren <b>' + num(c.contratar) + ' personas</b> (' + num(c.personas, 2) + ' redondeado hacia arriba), ' +
      '<b>' + c.sup + ' supervisor' + (c.sup === 1 ? '' : 'es') + '</b> y <b>' + c.senior + ' supervisor' + (c.senior === 1 ? '' : 'es') + ' senior</b>.</p>' +
      '<div class="cp-acc"><button class="cp-sim" id="cpSim">▶ ' + (igual ? 'Volver a simular' : 'Simular 6 meses Plan vs Real') + '</button>' + (igual ? '<a href="#resumen" class="cp-ver">Ver tableros →</a>' : '') + '</div>' +
      '<small>' + (igual ? 'Los tableros ya muestran esta simulación (feb – jul 2026).' : 'Genera 6 meses (feb – jul 2026) de marcaciones, novedades y costos con estos datos.') + '</small></div>' +
      '<div class="cp-kpis">' +
      k('Hrs contrato persona-mes', num(c.cap, 2) + ' h', num(p.horasSem) + ' h × ' + nf(2).format(S.SEMANAS_MES) + ' semanas') +
      k('Reductores', num(c.redH.reduce((s, x) => s + x, 0), 2) + ' h', pct(c.pctTot, 2) + ' de las horas contratadas') +
      k('Horas disponibles', num(c.disp, 2) + ' h', 'por persona al mes') +
      k('Productividad esperada', pct(c.prod, 2), 'disponibles ÷ horas contratadas') +
      k('Turno diario', hhmm(c.turnoDia), 'jornada con almuerzo: ' + hhmm(c.jornada)) +
      k('Horas cubiertas con ' + num(c.contratar), num(c.horasCubiertas) + ' h', 'margen ' + (c.horasCubiertas >= p.horasReq ? '+' : '') + num(c.horasCubiertas - p.horasReq) + ' h al mes') +
      '</div>' +
      '<section class="tv-card"><header><h3>De lo contratado a las horas disponibles</h3><span>Horas por persona al mes</span></header><div class="cp-barra">' +
      p.red.map((r, i) => '<i style="flex:' + c.redH[i] + ';background:' + ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2'][i % 6] + '" title="' + esc(r[0]) + ': ' + num(c.redH[i], 2) + ' h"></i>').join('') +
      '<i class="disp" style="flex:' + c.disp + '" title="Disponibles: ' + num(c.disp, 2) + ' h"><b>' + num(c.disp, 2) + ' h disponibles · ' + pct(c.prod, 2) + '</b></i></div>' +
      '<div class="cp-ley">' + p.red.map((r, i) => '<span><i style="background:' + ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2'][i % 6] + '"></i>' + esc(r[0]) + ' ' + num(c.redH[i], 2) + ' h</span>').join('') + '<span><i style="background:#DDE7F1"></i>Disponibles</span></div></section>' +
      '<section class="tv-card"><header><h3>Costo mensual del equipo</h3><span>Salario × (1 + ' + num(p.carga) + ' % carga prestacional)</span></header><div class="tv-tabla"><table><thead><tr><th>Rol</th><th class="n">Cantidad</th><th class="n">Salario</th><th class="n">Con carga</th><th class="n">Total mes</th></tr></thead><tbody>' +
      c.costos.map((x) => '<tr><td><b>' + esc(x.rol) + '</b></td><td class="n">' + num(x.cantidad, x.cantidad % 1 ? 2 : 0) + '</td><td class="n">$' + num(x.salario) + '</td><td class="n">$' + num(x.cargado) + '</td><td class="n"><b>' + mill(x.total, 2) + '</b></td></tr>').join('') +
      '<tr class="tot"><td>Total</td><td></td><td></td><td></td><td class="n">' + mill(tot, 2) + '</td></tr></tbody></table></div>' +
      '<p class="cp-nota">Con ' + num(c.contratar) + ' operativos contratados (número entero) el costo mensual es ' + mill(c.costoMesContratado, 2) + ' · 6 meses: ' + mill(c.costoMesContratado * 6, 1) + '.</p>' +
      '<p class="cp-nota">Ausentismo pago ' + pct(c.ausPago, 2) + ': ' + num(c.ausPagoH, 2) + ' de ' + num(c.ausH, 2) + ' h de ausencia por persona al mes se pagan sin trabajarse · ' + mill(c.ausPagoMes, 2) + ' al mes incluidos en el costo del equipo.</p></section>';
    box.querySelector('#cpSim').onclick = (ev) => {
      const b = ev.currentTarget; b.disabled = true; b.textContent = 'Simulando…';
      setTimeout(() => { TV.aplicarSimulacion(S.simular(p)); }, 30);
    };
  }
  const k = (lbl, val, sub) => '<div class="tv-kpi"><span>' + esc(lbl) + '</span><b>' + val + '</b><small>' + esc(sub) + '</small></div>';

  // Para arrancar: si lo guardado no es válido, se simula con los valores de referencia
  return { pintar, parametros: () => JSON.parse(JSON.stringify(errores().length ? S.BASE() : p)), repintar: () => { const v = document.getElementById('tvV'); if (v) { window.dispatchEvent(new HashChangeEvent('hashchange')); } } };
})();
