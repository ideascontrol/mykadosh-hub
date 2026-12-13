-- =====================================================================
-- Mesa de Ayuda IC · 0004 · Reglas de negocio en la base de datos (2312-MAN-OPE §6 y §7)
-- Horas hábiles en hora de Colombia, prioridad, SLA, transiciones de estado, asignación,
-- historial automático y acciones del cliente (confirmar u observar la solución).
-- =====================================================================

-- Ausencias de técnicos (copia de Programación / Novedades): el técnico ausente no recibe tickets nuevos.
create table public.ausencias_tecnicos (
  id          bigint generated always as identity primary key,
  tecnico_id  text not null,
  desde       date not null,
  hasta       date not null check (hasta >= desde),
  tipo        text,
  actualizado_en timestamptz not null default now()
);
create index on public.ausencias_tecnicos (tecnico_id, desde, hasta);
alter table public.ausencias_tecnicos enable row level security;
revoke all on public.ausencias_tecnicos from anon, authenticated;
create policy ausencias_tecnicos_leer on public.ausencias_tecnicos for select to authenticated using ((select public.es_agente()));
create policy ausencias_tecnicos_admin_ins on public.ausencias_tecnicos for insert to authenticated with check ((select public.es_admin()));
create policy ausencias_tecnicos_admin_upd on public.ausencias_tecnicos for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy ausencias_tecnicos_admin_del on public.ausencias_tecnicos for delete to authenticated using ((select public.es_admin()));
grant select, insert, update, delete on public.ausencias_tecnicos to authenticated;

-- ---------------------------------------------------------------------
-- Parámetros y calendario hábil
-- ---------------------------------------------------------------------
create or replace function public.cfg(_clave text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select p.valor from public.parametros p where p.clave = _clave;
$$;

create or replace function public.hoy_local() returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone (public.cfg('zona_horaria') #>> '{}'))::date;
$$;

create or replace function public.es_habil(_d date) returns boolean
language sql stable security definer set search_path = '' as $$
  select extract(isodow from _d)::int in (select jsonb_array_elements_text(public.cfg('horario_soporte') -> 'dias')::int)
     and not exists (select 1 from public.festivos f where f.fecha = _d);
$$;

-- Suma minutos dentro del horario de soporte (lunes a viernes 8:00–17:00, sin festivos), en hora de Colombia.
create or replace function public.sumar_minutos_habiles(_desde timestamptz, _minutos int) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare
  tz text := public.cfg('zona_horaria') #>> '{}';
  h jsonb := public.cfg('horario_soporte');
  ini time := (h ->> 'inicio')::time;
  fin time := (h ->> 'fin')::time;
  t timestamp; d date; resto int := _minutos; disp int; vueltas int := 0;
begin
  if _desde is null or _minutos is null then return null; end if;
  t := _desde at time zone tz;
  loop
    vueltas := vueltas + 1;
    if vueltas > 800 then raise exception 'sumar_minutos_habiles: rango demasiado largo'; end if;
    d := t::date;
    if public.es_habil(d) then
      if t < d + ini then t := d + ini; end if;
      if t < d + fin then
        disp := floor(extract(epoch from (d + fin) - t) / 60);
        if resto <= disp then
          return (t + make_interval(mins => resto)) at time zone tz;
        end if;
        resto := resto - disp;
      end if;
    end if;
    t := (d + 1) + ini;
  end loop;
end $$;

-- Minutos hábiles entre dos instantes.
create or replace function public.minutos_habiles(_desde timestamptz, _hasta timestamptz) returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  tz text := public.cfg('zona_horaria') #>> '{}';
  h jsonb := public.cfg('horario_soporte');
  ini time := (h ->> 'inicio')::time;
  fin time := (h ->> 'fin')::time;
  a timestamp; b timestamp; d date; total numeric := 0; x timestamp; y timestamp;
begin
  if _desde is null or _hasta is null or _hasta <= _desde then return 0; end if;
  a := _desde at time zone tz; b := _hasta at time zone tz;
  d := a::date;
  while d <= b::date loop
    if public.es_habil(d) then
      x := greatest(a, d + ini); y := least(b, d + fin);
      if y > x then total := total + extract(epoch from y - x) / 60; end if;
    end if;
    d := d + 1;
  end loop;
  return floor(total)::int;
end $$;

-- ---------------------------------------------------------------------
-- Apoyos
-- ---------------------------------------------------------------------
create or replace function public.nombre_usuario(_u uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select a.nombre from public.agentes a where a.user_id = _u),
    (select btrim(c.nombres || ' ' || coalesce(c.apellidos, '')) from public.contactos c where c.user_id = _u),
    'Sistema');
$$;

-- Nombre del agente asignado (el cliente no puede leer la tabla de agentes)
create or replace function public.agente_nombre(_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select a.nombre from public.agentes a where a.id = _id;
$$;

-- Técnico de oficina del día (rotación) y, si no hay, el Director de Operaciones (2312-MAN-OPE §6.4)
create or replace function public.responsable_asignar(_fecha date default null) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select a.id from public.rotacion_oficina r join public.agentes a on a.tecnico_id = r.tecnico_id and a.estado = 'ACTIVO'
      where r.fecha = coalesce(_fecha, public.hoy_local())
        and not exists (select 1 from public.ausencias_tecnicos x where x.tecnico_id = r.tecnico_id and r.fecha between x.desde and x.hasta)),
    (select a.id from public.agentes a where a.es_director and a.estado = 'ACTIVO' order by a.creado_en limit 1));
$$;

-- Técnico por defecto del cliente, si está activo y no está ausente hoy
create or replace function public.tecnico_por_defecto(_empresa text) returns uuid
language sql stable security definer set search_path = '' as $$
  select a.id from public.empresas e
    join public.agentes a on a.tecnico_id = e.tecnico_default and a.estado = 'ACTIVO'
   where e.id = _empresa
     and not exists (select 1 from public.ausencias_tecnicos x
                      where x.tecnico_id = a.tecnico_id and public.hoy_local() between x.desde and x.hasta);
$$;

-- Vencimientos del SLA desde la creación del ticket (2312-MAN-OPE §7.3); el contrato del cliente prevalece.
create or replace function public.calcular_sla(_t public.tickets) returns public.tickets
language plpgsql stable security definer set search_path = '' as $$
declare r_min int; s_min int;
begin
  if _t.prioridad is null then
    _t.vence_respuesta := null; _t.vence_resolucion := null; return _t;
  end if;
  select coalesce(c.respuesta_min, p.respuesta_min), coalesce(c.resolucion_min, p.resolucion_min)
    into r_min, s_min
    from public.sla_politicas p
    left join public.sla_contrato c on c.empresa_id = _t.empresa_id and c.tipo = p.tipo and c.prioridad = p.prioridad
   where p.tipo = _t.tipo and p.prioridad = _t.prioridad;
  _t.vence_respuesta  := public.sumar_minutos_habiles(_t.creado_en, r_min);
  _t.vence_resolucion := public.sumar_minutos_habiles(_t.creado_en, s_min + coalesce(_t.minutos_esperando, 0));
  return _t;
end $$;

-- ---------------------------------------------------------------------
-- Trigger principal del ticket (antes de guardar)
-- ---------------------------------------------------------------------
create or replace function public.tickets_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := public.cfg('matriz_prioridad');
  ok boolean;
  sigue text[];
  es_ag boolean := public.es_agente();
begin
  -- Coherencia de la clasificación (2313-CAT-OPE)
  if new.subcategoria is not null and not exists (select 1 from public.cat_subcategorias s where s.codigo = new.subcategoria and s.categoria = new.categoria) then
    raise exception 'La subcategoría % no pertenece a la categoría %', new.subcategoria, coalesce(new.categoria, '(vacía)');
  end if;
  if new.tipologia_id is not null and not exists (select 1 from public.cat_tipologias t where t.id = new.tipologia_id and t.subcategoria = new.subcategoria) then
    raise exception 'La tipología no pertenece a la subcategoría %', coalesce(new.subcategoria, '(vacía)');
  end if;
  if (new.causa_raiz_id is not null and not exists (select 1 from public.cat_cierre c where c.id = new.causa_raiz_id and c.campo = 'CAUSA_RAIZ'))
     or (new.tipo_solucion_id is not null and not exists (select 1 from public.cat_cierre c where c.id = new.tipo_solucion_id and c.campo = 'TIPO_SOLUCION'))
     or (new.nivel_resolvio_id is not null and not exists (select 1 from public.cat_cierre c where c.id = new.nivel_resolvio_id and c.campo = 'NIVEL_RESOLVIO'))
     or (new.alcance_id is not null and not exists (select 1 from public.cat_cierre c where c.id = new.alcance_id and c.campo = 'ALCANCE'))
     or (new.kb_id is not null and not exists (select 1 from public.cat_cierre c where c.id = new.kb_id and c.campo = 'KB')) then
    raise exception 'Un campo de cierre tiene una opción que no le corresponde';
  end if;

  if tg_op = 'INSERT' then
    new.estado := 'ABIERTO';
    new.creado_en := now();
    if auth.uid() is not null then new.creado_por := auth.uid(); end if;
    -- El cliente solo describe el caso; la clasificación fina y la atención las registra IC
    if auth.uid() is not null and not es_ag then
      new.asignado_a := null; new.nivel := 'N1'; new.prioridad := null; new.impacto := null; new.urgencia := null;
      new.tipologia_id := null; new.incidente_mayor := false; new.caso_fabricante := null; new.espera_motivo := null;
      new.solucion := null; new.causa := null; new.razon_cierre := null; new.razon_cancelacion := null;
      new.causa_raiz_id := null; new.tipo_solucion_id := null; new.nivel_resolvio_id := null; new.alcance_id := null; new.kb_id := null;
    end if;
    new.minutos_esperando := 0; new.reaperturas := 0; new.esperando_desde := null;
    new.primera_respuesta_en := null; new.resuelto_en := null; new.cerrado_en := null;
    if new.impacto is not null and new.urgencia is not null then
      new.prioridad := m -> new.impacto ->> new.urgencia;
    end if;
    -- Asignación (§6.4): técnico por defecto del cliente; si no, queda por asignar
    if new.asignado_a is null then
      new.asignado_a := public.tecnico_por_defecto(new.empresa_id);
    end if;
    if new.asignado_a is not null then new.asignado_en := now(); end if;
    new := public.calcular_sla(new);
    new.actualizado_en := now();
    return new;
  end if;

  -- UPDATE
  if old.estado in ('CERRADO', 'CANCELADO') then
    raise exception 'El ticket % está %: queda en solo lectura', old.id, lower(old.estado);
  end if;
  if new.id <> old.id or new.empresa_id <> old.empresa_id or new.creado_en <> old.creado_en
     or new.creado_por is distinct from old.creado_por or new.canal <> old.canal then
    raise exception 'No se pueden cambiar el número, la empresa, el canal ni la fecha de creación del ticket';
  end if;
  -- Campos que solo calcula la base de datos
  new.minutos_esperando := old.minutos_esperando; new.reaperturas := old.reaperturas;
  new.esperando_desde := old.esperando_desde; new.resuelto_en := old.resuelto_en; new.cerrado_en := old.cerrado_en;
  -- Primera respuesta: solo la marca una acción del personal de IC (comentario visible o cambio de estado)
  if old.primera_respuesta_en is null and es_ag and new.primera_respuesta_en is not null then
    new.primera_respuesta_en := now();
  else
    new.primera_respuesta_en := old.primera_respuesta_en;
  end if;
  new.alerta_sla_en := old.alerta_sla_en; new.aviso_sin_asignar_en := old.aviso_sin_asignar_en;

  if (new.impacto is distinct from old.impacto or new.urgencia is distinct from old.urgencia)
     and new.impacto is not null and new.urgencia is not null then
    new.prioridad := m -> new.impacto ->> new.urgencia;
  end if;
  if new.asignado_a is distinct from old.asignado_a then
    new.asignado_en := case when new.asignado_a is null then null else now() end;
  end if;

  if new.estado <> old.estado then
    sigue := case old.estado
      when 'ABIERTO'           then array['EN_PROGRESO','ESPERANDO_CLIENTE','EN_ESPERA_INTERNA','RESUELTO','CANCELADO']
      when 'EN_PROGRESO'       then array['ESPERANDO_CLIENTE','EN_ESPERA_INTERNA','RESUELTO','CANCELADO']
      when 'ESPERANDO_CLIENTE' then array['EN_PROGRESO','EN_ESPERA_INTERNA','RESUELTO','CERRADO','CANCELADO']
      when 'EN_ESPERA_INTERNA' then array['EN_PROGRESO','ESPERANDO_CLIENTE','RESUELTO','CANCELADO']
      when 'RESUELTO'          then array['EN_PROGRESO','CERRADO']
      else array[]::text[] end;
    if not (new.estado = any (sigue)) then
      raise exception 'No se puede pasar de % a %', old.estado, new.estado;
    end if;
    if new.estado = 'CERRADO' and old.estado = 'ESPERANDO_CLIENTE' and new.razon_cierre <> 'Falta de respuesta del cliente' then
      raise exception 'Desde Esperando Cliente solo se cierra por falta de respuesta del cliente';
    end if;
    if new.estado = 'CERRADO' and not exists (select 1 from public.cat_listas l where l.lista = 'RAZON_CIERRE' and l.valor = new.razon_cierre) then
      raise exception 'Razón de cierre no válida: %', new.razon_cierre;
    end if;
    if new.estado = 'CANCELADO' and not exists (select 1 from public.cat_listas l where l.lista = 'RAZON_CANCELACION' and l.valor = new.razon_cancelacion) then
      raise exception 'Razón de cancelación no válida: %', new.razon_cancelacion;
    end if;
    if new.estado = 'RESUELTO' and coalesce(btrim(new.solucion), '') = '' then
      raise exception 'Para pasar a Resuelto hay que registrar la solución';
    end if;
    -- Esperando Cliente: único estado que pausa el SLA
    if old.estado = 'ESPERANDO_CLIENTE' then
      new.minutos_esperando := old.minutos_esperando + public.minutos_habiles(old.esperando_desde, now());
      new.esperando_desde := null;
    end if;
    if new.estado = 'ESPERANDO_CLIENTE' then new.esperando_desde := now(); end if;
    if new.estado = 'RESUELTO' then new.resuelto_en := now(); end if;
    if old.estado = 'RESUELTO' and new.estado = 'EN_PROGRESO' then
      new.reaperturas := old.reaperturas + 1; new.resuelto_en := null;
    end if;
    if new.estado in ('CERRADO', 'CANCELADO') then
      new.cerrado_en := now();
      if es_ag then new.cerrado_por := (select a.id from public.agentes a where a.user_id = auth.uid()); end if;
    end if;
    -- Primera respuesta: el primer cambio de estado hecho por el personal de IC
    if old.primera_respuesta_en is null and es_ag and new.estado <> 'CANCELADO' then
      new.primera_respuesta_en := now();
    end if;
  end if;

  if new.tipo is distinct from old.tipo or new.prioridad is distinct from old.prioridad
     or new.minutos_esperando <> old.minutos_esperando then
    new := public.calcular_sla(new);
  end if;
  new.actualizado_en := now();
  return new;
end $$;

create trigger tickets_antes before insert or update on public.tickets
  for each row execute function public.tickets_antes();

-- ---------------------------------------------------------------------
-- Historial automático (después de guardar)
-- ---------------------------------------------------------------------
create or replace function public.tickets_historial() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); n text := public.nombre_usuario(auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.ticket_eventos (ticket_id, tipo, a, texto, autor_user, autor_nombre)
      values (new.id, 'CREADO', 'ABIERTO', 'Ticket creado por ' || lower(new.canal), u, n);
    if new.asignado_a is not null then
      insert into public.ticket_eventos (ticket_id, tipo, a, texto, autor_user, autor_nombre)
        values (new.id, 'ASIGNACION', public.agente_nombre(new.asignado_a), 'Asignado al técnico por defecto del cliente', u, n);
    end if;
    return new;
  end if;
  if new.estado <> old.estado then
    insert into public.ticket_eventos (ticket_id, tipo, de, a, texto, autor_user, autor_nombre)
      values (new.id, 'ESTADO', old.estado, new.estado,
              case when new.estado = 'CERRADO' then new.razon_cierre when new.estado = 'CANCELADO' then new.razon_cancelacion
                   when old.estado = 'RESUELTO' and new.estado = 'EN_PROGRESO' then 'Reapertura' end, u, n);
  end if;
  if new.asignado_a is distinct from old.asignado_a then
    insert into public.ticket_eventos (ticket_id, tipo, de, a, autor_user, autor_nombre)
      values (new.id, 'ASIGNACION', public.agente_nombre(old.asignado_a), coalesce(public.agente_nombre(new.asignado_a), 'Por asignar'), u, n);
  end if;
  if new.prioridad is distinct from old.prioridad then
    insert into public.ticket_eventos (ticket_id, tipo, de, a, autor_user, autor_nombre)
      values (new.id, 'PRIORIDAD', old.prioridad, new.prioridad, u, n);
  end if;
  if new.nivel <> old.nivel then
    insert into public.ticket_eventos (ticket_id, tipo, de, a, autor_user, autor_nombre)
      values (new.id, 'ESCALAMIENTO', old.nivel, new.nivel, u, n);
  end if;
  if new.categoria is distinct from old.categoria or new.subcategoria is distinct from old.subcategoria
     or new.tipologia_id is distinct from old.tipologia_id or new.tipo <> old.tipo then
    insert into public.ticket_eventos (ticket_id, tipo, interno, texto, autor_user, autor_nombre)
      values (new.id, 'CLASIFICACION', true,
              concat_ws(' · ', new.tipo, new.categoria, new.subcategoria, (select t.nombre from public.cat_tipologias t where t.id = new.tipologia_id)), u, n);
  end if;
  return new;
end $$;

create trigger tickets_historial after insert or update on public.tickets
  for each row execute function public.tickets_historial();

-- ---------------------------------------------------------------------
-- Comentarios: primera respuesta y respuesta del cliente en Esperando Cliente
-- ---------------------------------------------------------------------
create or replace function public.eventos_despues() returns trigger
language plpgsql security definer set search_path = '' as $$
declare es_ag boolean;
begin
  if new.tipo <> 'COMENTARIO' then return new; end if;
  es_ag := exists (select 1 from public.agentes a where a.user_id = new.autor_user and a.estado = 'ACTIVO');
  if es_ag and not new.interno then
    update public.tickets set primera_respuesta_en = now()
     where id = new.ticket_id and primera_respuesta_en is null and estado not in ('CERRADO','CANCELADO');
  elsif not es_ag then
    -- El cliente respondió: el ticket vuelve a En Progreso y el SLA se reanuda (2300-MAN-OPE §18.1)
    update public.tickets set estado = 'EN_PROGRESO' where id = new.ticket_id and estado = 'ESPERANDO_CLIENTE';
  end if;
  return new;
end $$;

create trigger eventos_despues after insert on public.ticket_eventos
  for each row execute function public.eventos_despues();


-- ---------------------------------------------------------------------
-- Acciones del cliente sobre un ticket Resuelto (§6.5)
-- ---------------------------------------------------------------------
create or replace function public.cliente_confirmar(_ticket bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.tickets set estado = 'CERRADO', razon_cierre = 'Solución confirmada por el cliente'
   where id = _ticket and empresa_id = public.mi_empresa() and estado = 'RESUELTO';
  if not found then raise exception 'El ticket no está resuelto o no pertenece a tu empresa'; end if;
end $$;

create or replace function public.cliente_observar(_ticket bigint, _texto text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(btrim(_texto), '') = '' then raise exception 'Escribe tu observación'; end if;
  update public.tickets set estado = 'EN_PROGRESO'
   where id = _ticket and empresa_id = public.mi_empresa() and estado = 'RESUELTO';
  if not found then raise exception 'El ticket no está resuelto o no pertenece a tu empresa'; end if;
  insert into public.ticket_eventos (ticket_id, tipo, interno, texto, autor_user, autor_nombre)
    values (_ticket, 'COMENTARIO', false, _texto, auth.uid(), public.nombre_usuario(auth.uid()));
end $$;

-- La asignación la hace el trigger (técnico por defecto): la política ya no exige asignado_a vacío
drop policy tickets_crear on public.tickets;
create policy tickets_crear on public.tickets for insert to authenticated
  with check ((select public.es_agente())
    or (empresa_id = (select public.mi_empresa()) and contacto_id = (select public.mi_contacto()) and canal = 'APP'));

-- Permisos de ejecución: nada para anónimos; el cliente solo usa sus dos acciones y el nombre del agente
revoke execute on function public.cfg(text), public.hoy_local(), public.es_habil(date), public.sumar_minutos_habiles(timestamptz, int),
  public.minutos_habiles(timestamptz, timestamptz), public.nombre_usuario(uuid), public.agente_nombre(uuid),
  public.responsable_asignar(date), public.tecnico_por_defecto(text), public.calcular_sla(public.tickets),
  public.tickets_antes(), public.tickets_historial(), public.eventos_despues(),
  public.cliente_confirmar(bigint), public.cliente_observar(bigint, text) from public, anon, authenticated;
grant execute on function public.agente_nombre(uuid), public.cliente_confirmar(bigint), public.cliente_observar(bigint, text),
  public.sumar_minutos_habiles(timestamptz, int), public.minutos_habiles(timestamptz, timestamptz), public.responsable_asignar(date)
  to authenticated;

-- ---------------------------------------------------------------------
-- Festivos de Colombia 2026–2027 (copia de SYS_Festivos; la sincronización del Portal los mantiene)
-- ---------------------------------------------------------------------
insert into public.festivos (fecha, nombre) values
  ('2026-01-01', 'Año Nuevo'),
  ('2026-01-12', 'Reyes Magos'),
  ('2026-03-23', 'San José'),
  ('2026-04-02', 'Jueves Santo'),
  ('2026-04-03', 'Viernes Santo'),
  ('2026-05-01', 'Día del Trabajo'),
  ('2026-05-18', 'Ascensión'),
  ('2026-06-08', 'Corpus Christi'),
  ('2026-06-15', 'Sagrado Corazón'),
  ('2026-06-29', 'San Pedro y San Pablo'),
  ('2026-07-20', 'Independencia'),
  ('2026-08-07', 'Batalla de Boyacá'),
  ('2026-08-17', 'Asunción de la Virgen'),
  ('2026-10-12', 'Día de la Raza'),
  ('2026-11-02', 'Todos los Santos'),
  ('2026-11-16', 'Independencia de Cartagena'),
  ('2026-12-08', 'Inmaculada Concepción'),
  ('2026-12-25', 'Navidad'),
  ('2027-01-01', 'Año Nuevo'),
  ('2027-01-11', 'Reyes Magos'),
  ('2027-03-22', 'San José'),
  ('2027-03-25', 'Jueves Santo'),
  ('2027-03-26', 'Viernes Santo'),
  ('2027-05-01', 'Día del Trabajo'),
  ('2027-05-10', 'Ascensión'),
  ('2027-05-31', 'Corpus Christi'),
  ('2027-06-07', 'Sagrado Corazón'),
  ('2027-07-05', 'San Pedro y San Pablo'),
  ('2027-07-20', 'Independencia'),
  ('2027-08-07', 'Batalla de Boyacá'),
  ('2027-08-16', 'Asunción de la Virgen'),
  ('2027-10-18', 'Día de la Raza'),
  ('2027-11-01', 'Todos los Santos'),
  ('2027-11-15', 'Independencia de Cartagena'),
  ('2027-12-08', 'Inmaculada Concepción'),
  ('2027-12-25', 'Navidad')
on conflict (fecha) do nothing;
