/* =====================================================================
   APP-114 · Proyectos — Participantes del proyecto y lista de responsables
   - Personal de IC: misma lista agrupada de todas las apps (Ideas Control / Administrativo / Técnicos de campo),
     origen OPE_Tecnicos (IC.ui.opcionesPersonal).
   - Participantes del cliente, del fabricante o de terceros: viven SOLO en el proyecto (lista PRY_Participantes);
     no se crean en Clientes › Contactos. Pueden ser responsables de tareas.
   Valor guardado en responsable_email: el correo de la persona de IC; «TEC:<id>» si no tiene correo;
   «PAR:<id>» para un participante del proyecto.
   ===================================================================== */
(function () {
  const U = IC.ui, G = IC.graph, esc = U.esc;
  const TIPOS = ['Cliente', 'Fabricante', 'Tercero'];
  const P = { lista: [], sinLista: false };

  async function cargar(proyectoId) {
    try { P.lista = (await G.items('PRY_Participantes', { filtro: "fields/proyecto_id eq '" + proyectoId + "'", top: 500 })).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre))); P.sinLista = false; }
    catch (e) { P.lista = []; P.sinLista = true; }
    return P.lista;
  }
  const tecnicos = () => PRY.D.tecnicos || [];
  const valorTec = (t) => (t.email ? String(t.email) : 'TEC:' + t.Title).toLowerCase();   // siempre en minúscula para comparar

  // Opciones agrupadas para «Responsable»: [valor, texto, grupo]
  function opciones(actual) {
    actual = String(actual || '');
    const tecAct = tecnicos().find((t) => valorTec(t) === actual.toLowerCase());
    const op = U.opcionesPersonal(tecnicos(), tecAct ? tecAct.Title : '').map(([id, txt, g]) => { const t = tecnicos().find((x) => x.Title === id); return [valorTec(t), txt, g]; });
    TIPOS.forEach((tipo) => P.lista.filter((p) => p.tipo === tipo && (p.estado !== 'INACTIVO' || 'PAR:' + p.Title === actual))
      .forEach((p) => op.push(['PAR:' + p.Title, p.nombre + (p.cargo ? ' · ' + p.cargo : '') + (p.estado === 'INACTIVO' ? ' — inactivo' : ''), tipo === 'Cliente' ? 'Cliente' : tipo])));
    if (actual && !op.some((x) => String(x[0]).toLowerCase() === actual.toLowerCase())) op.push([actual, nombre(actual) || actual, 'Otros']);
    return op;
  }
  function nombre(valor) {
    const v = String(valor || ''); if (!v) return '';
    if (/^PAR:/.test(v)) { const p = P.lista.find((x) => 'PAR:' + x.Title === v); return p ? p.nombre : ''; }
    const t = tecnicos().find((x) => valorTec(x) === v.toLowerCase()); if (t) return t.nombre;
    const pe = PRY.persona(v); return pe ? pe.nombre : '';
  }
  // Organización sugerida al elegir un responsable (participante → su tipo; IC → IC)
  function organizacion(valor) {
    const v = String(valor || ''); if (!v) return '';
    if (/^PAR:/.test(v)) { const p = P.lista.find((x) => 'PAR:' + x.Title === v); return p ? p.tipo : ''; }
    return 'IC';
  }
  // Conecta el select de responsable con el de organización
  function enlazar(form) {
    const r = form.querySelector('[name=responsable_email]'), o = form.querySelector('[name=organizacion]');
    if (!r || !o) return;
    r.addEventListener('change', () => {
      const org = organizacion(r.value); if (!org) return;
      if (org !== 'IC' && o.value !== 'IC + Cliente') o.value = org;
      else if (org === 'IC' && TIPOS.indexOf(o.value) >= 0) o.value = 'IC';
    });
  }

  // =====================================================================
  // Pestaña «Participantes»
  // =====================================================================
  function vista(d, c) {
    const S = App.pry.S, p = S.p, puede = App.pry.editable();
    const tareasDe = (v) => S.tareas.filter((t) => !PRY.esFase(t) && !PRY.esNA(t) && String(t.responsable_email || '').toLowerCase() === String(v).toLowerCase());
    // Equipo IC: líder + responsables de tareas que no son participantes externos
    const ic = {};
    const sumar = (v, n, rol) => { if (!v || /^PAR:/.test(v)) return; const k = v.toLowerCase(); ic[k] = ic[k] || { v: k, nombre: n || nombre(k) || k, roles: new Set() }; if (rol) ic[k].roles.add(rol); };
    sumar(p.lider_email, p.lider, 'Líder del proyecto');
    S.tareas.forEach((t) => { if (!PRY.esFase(t) && t.responsable_email) sumar(t.responsable_email, t.responsable, 'Responsable de tareas'); });
    const filaIC = Object.values(ic).sort((a, b) => a.nombre.localeCompare(b.nombre)).map((x) => {
      const t = tecnicos().find((y) => valorTec(y) === x.v), n = tareasDe(x.v).length;
      return '<tr><td><b>' + esc(x.nombre) + '</b></td><td>' + esc(t ? (U.opcionesPersonal([t], t.Title)[0] || [])[2] || '' : '') + '</td><td>' + esc(Array.from(x.roles).join(' · ')) + '</td><td>' + esc(t && t.email ? t.email : (/@/.test(x.v) ? x.v : '')) + '</td><td class="num">' + n + '</td></tr>';
    }).join('');
    const ext = P.lista.slice().sort((a, b) => (a.estado === 'INACTIVO') - (b.estado === 'INACTIVO') || TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo) || String(a.nombre).localeCompare(String(b.nombre)));
    d.innerHTML =
      (P.sinLista ? '<div class="ic-alerta">Falta la lista <b>PRY_Participantes</b> en SharePoint. Un administrador debe abrir el <a href="/ideascontrol/Programacion/Instalador/" target="_blank">Instalador</a> y dar clic en «Crear estructura» (no duplica nada).</div>' : '') +
      '<div class="ic-tabla-caja pry-caja"><div class="pry-caja-cab"><h3>Cliente, fabricante y terceros</h3>' + (puede && !P.sinLista ? '<button class="ic-btn chico" id="parNu">+ Agregar participante</button>' : '') + '</div>' +
      '<p class="pry-nota" style="margin:0 0 10px">Personas que participan solo en este proyecto. No se agregan a los contactos del cliente en Comercial. Pueden ser responsables de tareas.</p>' +
      (ext.length ? '<table class="ic-tabla pry-mini"><thead><tr><th>Nombre</th><th>Organización</th><th>Cargo / rol en el proyecto</th><th>Correo</th><th>Teléfono</th><th class="num">Tareas</th><th></th></tr></thead><tbody>' +
        ext.map((x) => '<tr' + (x.estado === 'INACTIVO' ? ' style="opacity:.55"' : '') + '><td><b>' + esc(x.nombre) + '</b>' + (x.estado === 'INACTIVO' ? ' <span class="pry-tag">inactivo</span>' : '') + (x.empresa ? '<span class="sec">' + esc(x.empresa) + '</span>' : '') + '</td><td>' + esc(x.tipo) + '</td><td>' + esc([x.cargo, x.rol_proyecto].filter(Boolean).join(' · ')) + '</td><td>' + esc(x.email || '') + '</td><td>' + esc(x.telefono || '') + '</td><td class="num">' + tareasDe('PAR:' + x.Title).length + '</td><td>' + (puede ? '<button class="pry-lnk" data-par="' + esc(x.Title) + '">Editar</button>' : '') + '</td></tr>').join('') + '</tbody></table>'
        : '<div class="ic-vacio">Aún no hay participantes externos.' + (puede ? ' Agregue a las personas del cliente o del fabricante que tendrán tareas o asistirán a reuniones.' : '') + '</div>') + '</div>' +
      '<div class="ic-tabla-caja pry-caja"><div class="pry-caja-cab"><h3>Equipo de Ideas Control</h3></div><p class="pry-nota" style="margin:0 0 10px">Se arma solo con el líder y los responsables asignados en el cronograma. La lista de personas de IC se mantiene en Programación › Administración › Técnicos.</p>' +
      (filaIC ? '<table class="ic-tabla pry-mini"><thead><tr><th>Nombre</th><th>Vinculación</th><th>Rol</th><th>Correo</th><th class="num">Tareas</th></tr></thead><tbody>' + filaIC + '</tbody></table>' : '<div class="ic-vacio">Sin responsables asignados.</div>') + '</div>' +
      (p.participantes ? '<div class="ic-tabla-caja pry-caja"><h3>Notas de participantes (texto anterior)</h3><p style="white-space:pre-wrap;margin:0">' + esc(p.participantes) + '</p></div>' : '');
    const nu = d.querySelector('#parNu'); if (nu) nu.onclick = () => editar(null, c);
    d.querySelectorAll('[data-par]').forEach((b) => { b.onclick = () => editar(P.lista.find((x) => x.Title === b.dataset.par), c); });
  }

  async function editar(x, c) {
    const S = App.pry.S, p = S.p, nuevo = !x; x = x || { tipo: 'Cliente', empresa: p.cliente, estado: 'ACTIVO' };
    let contactos = []; try { contactos = p.empresa_id ? await PRY.contactos(p.empresa_id) : []; } catch (e) { /* sin contactos */ }
    const enUso = x.Title ? S.tareas.filter((t) => t.responsable_email === 'PAR:' + x.Title && !PRY.esFase(t)).length : 0;
    U.modal(nuevo ? 'Agregar participante' : 'Editar participante', '<form class="ic-form" id="fP">' +
      (nuevo && contactos.length ? '<div class="ic-campos">' + U.campo({ name: 'copiar', label: 'Copiar de un contacto del cliente (opcional)', t: 'select', op: contactos.map((k) => [k.Title, [k.nombres, k.apellidos].filter(Boolean).join(' ') + (k.cargo ? ' · ' + k.cargo : '')]), vacio: 'No: escribir los datos', c: 'c12' }) + '</div>' : '') +
      '<div class="ic-campos">' +
      U.campo({ name: 'nombre', label: 'Nombre completo', req: true, valor: x.nombre, c: 'c6' }) +
      U.campo({ name: 'tipo', label: 'Organización', t: 'select', op: TIPOS.map((t) => [t, t]), valor: x.tipo, vacio: false, c: 'c3' }) +
      U.campo({ name: 'empresa', label: 'Empresa', valor: x.empresa, c: 'c3' }) +
      U.campo({ name: 'cargo', label: 'Cargo', valor: x.cargo, c: 'c6' }) +
      U.campo({ name: 'rol_proyecto', label: 'Rol en el proyecto', valor: x.rol_proyecto, c: 'c6', ph: 'Ej.: aprobador, líder del cliente, soporte del fabricante' }) +
      U.campo({ name: 'email', label: 'Correo', valor: x.email, c: 'c6' }) + U.campo({ name: 'telefono', label: 'Teléfono', valor: x.telefono, c: 'c6' }) +
      (nuevo ? '' : U.campo({ name: 'estado', label: 'Estado', t: 'select', op: [['ACTIVO', 'Activo'], ['INACTIVO', 'Inactivo (ya no participa)']], valor: x.estado || 'ACTIVO', vacio: false, c: 'c6' })) + '</div>' +
      (enUso ? '<p class="pry-nota">Es responsable de ' + enUso + ' tarea(s). Si ya no participa, márquelo como inactivo: sus tareas conservan el nombre.</p>' : '') +
      '<div class="ic-acciones"><button type="button" class="ic-btn sec" id="pNo">Cancelar</button><button class="ic-btn" id="pOk">' + (nuevo ? 'Agregar' : 'Guardar') + '</button></div></form>', (cu) => {
      const f = cu.querySelector('#fP'); cu.querySelector('#pNo').onclick = U.cerrarModal;
      const cp = f.querySelector('[name=copiar]');
      if (cp) cp.onchange = () => { const k = contactos.find((y) => y.Title === cp.value); if (!k) return;
        f.nombre.value = [k.nombres, k.apellidos].filter(Boolean).join(' '); f.cargo.value = k.cargo || ''; f.email.value = k.email || ''; f.telefono.value = k.celular || k.telefono || ''; f.tipo.value = 'Cliente'; f.empresa.value = p.cliente || ''; };
      f.onsubmit = async (e) => {
        e.preventDefault(); const v = U.leerForm(f), err = {};
        if (!v.nombre) err.nombre = 'Obligatorio';
        if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) err.email = 'Correo no válido';
        if (!err.nombre && P.lista.some((y) => y !== x && y.Title !== x.Title && U.norm(y.nombre) === U.norm(v.nombre) && y.estado !== 'INACTIVO')) err.nombre = 'Ya está en el proyecto';
        if (!U.marcarErrores(f, err)) return;
        const campos = { nombre: v.nombre, tipo: v.tipo, empresa: v.empresa, cargo: v.cargo, rol_proyecto: v.rol_proyecto, email: String(v.email || '').toLowerCase(), telefono: v.telefono, estado: nuevo ? 'ACTIVO' : v.estado };
        try {
          await U.conCarga(cu.querySelector('#pOk'), async () => {
            if (nuevo) {
              const id = 'PRT-' + PRY.pad(await G.reservar('PRT', 1), 5);
              await G.crear('PRY_Participantes', Object.assign({ Title: id, proyecto_id: p.Title, agregado_por: App.usuario.nombre }, campos));
              await PRY.bitacora(p.Title, '', [{ campo: 'Participante agregado', antes: '', despues: v.nombre + ' · ' + v.tipo + (v.cargo ? ' · ' + v.cargo : '') }], '', '', App.usuario.nombre);
            } else {
              const ca = []; Object.keys(campos).forEach((k) => { if (String(campos[k] || '') !== String(x[k] || '')) ca.push({ campo: 'Participante ' + x.nombre + ' · ' + k.replace('_', ' '), antes: x[k] || '', despues: campos[k] || '' }); });
              if (!ca.length) return;
              await G.actualizar('PRY_Participantes', x._id, campos);
              // Si cambió el nombre, las tareas a su cargo muestran el nombre nuevo
              if (campos.nombre !== x.nombre) for (const t of S.tareas.filter((t) => t.responsable_email === 'PAR:' + x.Title)) { await G.actualizar('PRY_Tareas', t._id, { responsable: campos.nombre }); t.responsable = campos.nombre; }
              await PRY.bitacora(p.Title, '', ca, '', '', App.usuario.nombre);
            }
          });
          U.cerrarModal(); U.aviso(nuevo ? 'Participante agregado' : 'Participante actualizado', 'ok');
          await cargar(p.Title); App.vistas.proyecto(c);
        } catch (e2) { U.aviso(/PRY_Participantes/.test(e2.message || '') ? 'Falta la lista PRY_Participantes: ejecute el Instalador (Crear estructura).' : U.mensajeError(e2), 'err', 9000); }
      };
    });
  }

  App.par = { P, cargar, opciones, nombre, organizacion, enlazar, vista };
})();
