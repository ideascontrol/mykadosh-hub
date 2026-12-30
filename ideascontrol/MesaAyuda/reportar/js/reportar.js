/* Mesa de Ayuda IC · formulario público para reportar un caso (2312-MAN-OPE §6.1)
   El visitante no inicia sesión: solo llama las funciones publico_* de la base de datos con la llave pública. */
(function () {
  'use strict';
  const C = window.MESA, $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

  // ---------- Llamadas a Supabase (sin librerías) ----------
  async function rpc(fn, cuerpo) {
    const r = await fetch(C.supabaseUrl + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: { apikey: C.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo || {})
    });
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* respuesta vacía */ }
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || 'No hay conexión con la Mesa de Ayuda. Intenta de nuevo.');
    return j;
  }
  async function subir(ruta, archivo) {
    const r = await fetch(C.supabaseUrl + '/storage/v1/object/adjuntos/' + ruta.split('/').map(encodeURIComponent).join('/'), {
      method: 'POST', headers: { apikey: C.supabaseKey, 'Content-Type': archivo.type || 'application/octet-stream', 'x-upsert': 'false' }, body: archivo
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
  }

  // ---------- Preparación ----------
  $('#lnkPol').href = $('#lnkPol2').href = C.politicaDatos;
  $('#nMax').textContent = C.adjuntosMax; $('#nMB').textContent = C.adjuntoMB;
  $('#equipo').insertAdjacentHTML('beforeend', C.equipos.map((e) => '<option>' + esc(e) + '</option>').join(''));
  const f = $('#f');
  let empresa = null, sedes = [], archivos = [];

  // ---------- Ayudas flotantes: al pasar el mouse o entrar a un campo se explica qué poner ----------
  const AYUDAS = {
    empresa: 'Escribe al menos 3 letras del nombre de tu empresa y elígela de la lista. Si no aparece, comunícate con Ideas Control.',
    sede: 'Si tu empresa tiene varias sedes, elige donde está el problema. Si no sabes, deja «No sé / otra».',
    ciudad: 'Ciudad donde está el equipo o el servicio que falla.',
    nombre: 'Tu nombre y apellido, para saber a quién contactar.',
    telefono: 'Un número donde el técnico pueda llamarte, de preferencia tu celular.',
    correo: 'Tu correo de la empresa: ahí te llega la confirmación con el número del caso. No sirven Gmail, Hotmail, Outlook ni Yahoo.',
    linea: 'Hardware: un equipo físico (lector biométrico, torniquete, cerradura). Software: la plataforma o una aplicación. Otro: lo demás.',
    equipo: 'Elige el equipo o servicio que presenta la falla.',
    serial: 'Opcional. Está en la etiqueta del equipo y ayuda a identificarlo más rápido.',
    asunto: 'Una frase corta que resuma el problema. Ej.: «El lector no registra huellas».',
    descripcion: 'Cuenta qué pasa, desde cuándo, a cuántas personas o equipos afecta y si ya intentaste algo.',
    archivos: 'Opcional. Fotos del equipo o del mensaje de error, o un PDF: hasta ' + C.adjuntosMax + ' archivos de ' + C.adjuntoMB + ' MB cada uno.',
    acepta: 'Debes aceptarla para enviar el caso: usamos tus datos solo para atenderlo.'
  };
  const globo = document.createElement('div'); globo.className = 'globo'; globo.setAttribute('role', 'tooltip'); globo.hidden = true;
  document.body.appendChild(globo);
  function campoDe(el) {
    if (!el || !el.closest) return null;
    const c = el.closest('.campo, .acepto'); if (!c || !f.contains(c)) return null;
    const k = c.classList.contains('acepto') ? 'acepta' : c.querySelector('[name=linea]') ? 'linea' : (c.querySelector('input:not([type=hidden]), select, textarea') || {}).id;
    return AYUDAS[k] ? { c, k } : null;
  }
  let globoDe = null;
  function mostrarGlobo(x) {
    if (!x) { globo.hidden = true; globoDe = null; return; }
    if (globoDe === x.c) return;
    globoDe = x.c; globo.textContent = AYUDAS[x.k]; globo.hidden = false;
    const r = x.c.getBoundingClientRect(), g = globo.getBoundingClientRect();
    const arriba = r.top - g.height - 8 > 0;
    globo.classList.toggle('abajo', !arriba);
    globo.style.left = Math.max(8, Math.min(r.left, window.innerWidth - g.width - 8)) + window.scrollX + 'px';
    globo.style.top = (arriba ? r.top - g.height - 8 : r.bottom + 8) + window.scrollY + 'px';
  }
  f.addEventListener('mouseover', (e) => mostrarGlobo(campoDe(e.target)));
  f.addEventListener('mouseleave', () => { if (!f.contains(document.activeElement)) mostrarGlobo(null); });
  f.addEventListener('focusin', (e) => mostrarGlobo(campoDe(e.target)));
  f.addEventListener('focusout', () => setTimeout(() => { if (!f.contains(document.activeElement)) mostrarGlobo(null); }, 50));
  window.addEventListener('scroll', () => { const c = globoDe; if (c) { globoDe = null; mostrarGlobo(campoDe(c.querySelector('input, select, textarea, label') || c)); } }, { passive: true });

  // ---------- Errores por campo ----------
  function marcar(campo, msg) {
    const e = f.querySelector('.err[data-para="' + campo + '"]'); if (e) e.textContent = msg || '';
    const c = e && e.closest('.campo'); if (c) c.classList.toggle('malo', !!msg);
  }
  f.addEventListener('input', (ev) => { const t = ev.target; marcar(t.name === 'linea' ? 'linea' : t.id === 'equipo' ? 'equipo' : t.id, ''); });
  f.addEventListener('change', (ev) => { const t = ev.target; if (t.name === 'linea') marcar('linea', ''); if (t.id === 'equipo') marcar('equipo', ''); if (t.id === 'acepta') marcar('acepta', ''); });
  const limpiarErrores = () => { f.querySelectorAll('.err').forEach((e) => { e.textContent = ''; }); f.querySelectorAll('.malo').forEach((c) => c.classList.remove('malo')); $('#errGen').hidden = true; };

  // ---------- Empresa: buscador ----------
  const inp = $('#empresa'), lista = $('#lista');
  let tBusca = 0, ultima = '', activo = -1, resultados = [];
  function cerrarLista() { lista.hidden = true; inp.setAttribute('aria-expanded', 'false'); activo = -1; }
  function pintarLista(q) {
    const nq = sinTildes(q);
    lista.innerHTML = resultados.map((e, i) => {
      const n = e.razon_social, k = sinTildes(n).indexOf(nq);
      const txt = k >= 0 ? esc(n.slice(0, k)) + '<b>' + esc(n.slice(k, k + q.length)) + '</b>' + esc(n.slice(k + q.length)) : esc(n);
      return '<button type="button" role="option" data-i="' + i + '"' + (i === activo ? ' class="act"' : '') + '>' + txt + '</button>';
    }).join('') + '<div class="nada">' + (resultados.length ? '¿No aparece tu empresa? ' : 'No encontramos esa empresa. ') + 'Comunícate con Ideas Control al ' + esc(C.telefonoIC) + '.</div>';
    lista.hidden = false; inp.setAttribute('aria-expanded', 'true');
    lista.querySelectorAll('button').forEach((b) => { b.onmousedown = (ev) => { ev.preventDefault(); elegir(resultados[+b.dataset.i]); }; });
  }
  inp.addEventListener('input', () => {
    const q = inp.value.trim(); empresa = null; marcar('empresa', '');
    clearTimeout(tBusca);
    if (q.length < 3) { cerrarLista(); return; }
    tBusca = setTimeout(async () => {
      ultima = q;
      try { const r = await rpc('publico_buscar_empresas', { q }); if (ultima !== q) return; resultados = r || []; activo = resultados.length ? 0 : -1; pintarLista(q); }
      catch (e) { marcar('empresa', e.message); }
    }, 250);
  });
  inp.addEventListener('keydown', (e) => {
    if (lista.hidden || !resultados.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); activo = (activo + 1) % resultados.length; pintarLista(inp.value.trim()); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); activo = (activo - 1 + resultados.length) % resultados.length; pintarLista(inp.value.trim()); }
    else if (e.key === 'Enter') { e.preventDefault(); if (activo >= 0) elegir(resultados[activo]); }
    else if (e.key === 'Escape') cerrarLista();
  });
  inp.addEventListener('blur', () => setTimeout(cerrarLista, 150));
  async function elegir(e) {
    empresa = e; inp.value = e.razon_social; inp.readOnly = true; $('#cambiarEmp').hidden = false; $('#ayEmp').hidden = true; cerrarLista(); marcar('empresa', '');
    sedes = [];
    try { sedes = (await rpc('publico_sedes', { p_empresa: e.id })) || []; } catch (er) { sedes = []; }
    $('#sede').innerHTML = '<option value="">No sé / otra</option>' + sedes.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.nombre + (s.ciudad ? ' · ' + s.ciudad : '')) + '</option>').join('');
    $('#cSede').hidden = !sedes.length; verCiudad();
  }
  $('#cambiarEmp').onclick = () => { empresa = null; sedes = []; inp.readOnly = false; inp.value = ''; $('#cambiarEmp').hidden = true; $('#ayEmp').hidden = false; $('#cSede').hidden = true; $('#cCiudad').hidden = true; inp.focus(); };
  // Sin sede elegida se pide la ciudad (la sede es opcional: no todas las empresas tienen sedes en el Portal)
  const verCiudad = () => { $('#cCiudad').hidden = !empresa || !!$('#sede').value; };
  $('#sede').onchange = verCiudad;

  // ---------- Adjuntos ----------
  const ext = (n) => String(n).split('.').pop().toLowerCase();
  const kb = (b) => b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  function pintarChips() {
    $('#chips').innerHTML = archivos.map((a, i) => '<span class="chip">' + esc(a.name) + ' · ' + kb(a.size) + '<button type="button" data-i="' + i + '" aria-label="Quitar ' + esc(a.name) + '">✕</button></span>').join('');
    $('#chips').querySelectorAll('button').forEach((b) => { b.onclick = () => { archivos.splice(+b.dataset.i, 1); pintarChips(); }; });
  }
  $('#archivos').onchange = (e) => {
    const malos = [];
    Array.from(e.target.files || []).forEach((a) => {
      if (C.tiposAdjunto.indexOf(ext(a.name)) < 0) malos.push(a.name + ': solo imágenes o PDF');
      else if (a.size > C.adjuntoMB * 1048576) malos.push(a.name + ': pesa más de ' + C.adjuntoMB + ' MB');
      else if (archivos.length >= C.adjuntosMax) malos.push(a.name + ': máximo ' + C.adjuntosMax + ' archivos');
      else archivos.push(a);
    });
    e.target.value = ''; pintarChips(); marcar('archivos', malos.join(' · '));
  };

  // ---------- Validación ----------
  function leer() {
    const v = (id) => ($('#' + id).value || '').trim();
    return {
      empresa_id: empresa ? empresa.id : '', sede_id: v('sede'), ciudad: v('ciudad'), nombre: v('nombre'), telefono: v('telefono'), correo: v('correo').toLowerCase(),
      linea: (f.querySelector('input[name=linea]:checked') || {}).value || '', equipo_servicio: v('equipo'), serial: v('serial'), asunto: v('asunto'), descripcion: v('descripcion'),
      acepta_datos: $('#acepta').checked, sitio_web: v('sitio_web')
    };
  }
  function validar(d) {
    const e = {};
    if (!d.empresa_id) e.empresa = 'Elige tu empresa de la lista. Si no aparece, comunícate con Ideas Control al ' + C.telefonoIC + '.';
    if (d.empresa_id && !d.sede_id && !d.ciudad) e.ciudad = 'Escribe la ciudad';
    if (d.nombre.length < 3) e.nombre = 'Escribe tu nombre completo';
    const tel = d.telefono.replace(/[^0-9+]/g, ''); if (tel.length < 7 || tel.length > 15) e.telefono = 'Escribe un teléfono válido';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.correo)) e.correo = 'Escribe un correo válido';
    else if (C.dominiosPersonales.indexOf(d.correo.split('@')[1]) >= 0) e.correo = 'Usa el correo de tu empresa: no se aceptan correos personales';
    if (!d.linea) e.linea = 'Elige el tipo de soporte';
    if (!d.equipo_servicio) e.equipo = 'Elige el equipo o servicio afectado';
    if (d.asunto.length < 5) e.asunto = 'Escribe el asunto';
    if (d.descripcion.length < 10) e.descripcion = 'Cuéntanos qué pasa';
    if (!d.acepta_datos) e.acepta = 'Debes aceptar la Política de Tratamiento de Datos Personales';
    return e;
  }

  // ---------- Envío ----------
  const nombreSeguro = (n, i) => (i + 1) + '-' + String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/-+/g, '-').slice(-80);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault(); limpiarErrores();
    const d = leer(), e = validar(d);
    if (Object.keys(e).length) { Object.keys(e).forEach((k) => marcar(k, e[k])); const p = f.querySelector('.malo, .err:not(:empty)'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const b = $('#enviar'); b.disabled = true; b.textContent = 'Enviando…';
    try {
      const r = await rpc('publico_crear_ticket', { p: d });
      const fallos = [];
      for (let i = 0; i < archivos.length; i++) {
        const a = archivos[i], ruta = r.carpeta + '/' + nombreSeguro(a.name, i);
        b.textContent = 'Subiendo archivo ' + (i + 1) + ' de ' + archivos.length + '…';
        try { await subir(ruta, a); await rpc('publico_registrar_adjunto', { p_ticket: r.numero, p_token: r.token, p_ruta: ruta, p_nombre: a.name, p_tipo: a.type || '', p_tamano: a.size }); }
        catch (er) { fallos.push(a.name); }
      }
      mostrarOk(r, d, archivos.length - fallos.length, fallos);
    } catch (er) {
      $('#errGen').textContent = er.message; $('#errGen').hidden = false;
    } finally { b.disabled = false; b.textContent = 'Enviar caso'; }
  });

  function mostrarOk(r, d, nAdj, fallos) {
    const sede = sedes.find((s) => s.id === d.sede_id);
    $('#okNum').textContent = 'Ticket N.º ' + r.numero;
    $('#okCorreo').textContent = d.correo;
    const fila = (k, v) => v ? '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>' : '';
    $('#okRes').innerHTML = fila('Empresa', empresa.razon_social) + fila('Sede', sede ? sede.nombre : '') + fila('Ciudad', sede ? sede.ciudad : d.ciudad) +
      fila('Tipo', d.linea + ' · ' + d.equipo_servicio) + fila('Asunto', d.asunto) + fila('Adjuntos', nAdj ? nAdj + (nAdj === 1 ? ' archivo' : ' archivos') : '');
    $('#okAdj').hidden = !fallos.length;
    $('#okAdj').textContent = fallos.length ? 'El caso quedó registrado, pero no se pudo subir: ' + fallos.join(', ') + '. Puedes enviarlo cuando el técnico te contacte.' : '';
    $('#vForm').hidden = true; $('#vOk').hidden = false; window.scrollTo(0, 0);
  }
  // Reportar otro caso: formulario en blanco (se vuelve a cargar la página sin dejar historial, así «Terminar» sigue pudiendo cerrar la pestaña)
  $('#otro').onclick = () => { location.replace(location.pathname + location.search); };
  // Terminar: cierra la pestaña. Si el navegador no lo permite (pestaña abierta a mano), lo indica.
  $('#terminar').onclick = () => {
    window.close();
    setTimeout(() => { $('#finMsg').hidden = false; }, 300);
  };
})();
