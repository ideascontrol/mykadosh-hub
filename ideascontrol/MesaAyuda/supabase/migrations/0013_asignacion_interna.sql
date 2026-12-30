-- Mesa de Ayuda IC · 0013 · Los cambios de técnico quedan solo para el equipo interno (decisión del 29-dic-2026)
-- tickets_historial() igual a la vigente, con una diferencia: los eventos ASIGNACION se guardan con interno = true,
-- así el cliente no los ve en su historial (la política eventos_leer ya oculta lo interno a los clientes).
-- Los eventos ASIGNACION anteriores no cambian: la bitácora es inmutable.
-- Requiere la Fase 2A (paso 2A). Ejecutar como postgres.
begin;
do $pre$
declare v_ctl jsonb := pg_catalog.obj_description('platform'::regnamespace, 'pg_namespace')::jsonb;
begin
  if current_user <> 'postgres' then raise exception '0013: debe ejecutarse como postgres'; end if;
  if v_ctl->>'paso' is distinct from '2A' then raise exception '0013: se esperaba el paso 2A; actual %', v_ctl->>'paso'; end if;
end
$pre$;

create or replace function public.tickets_historial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare u uuid := auth.uid(); n text := public.nombre_usuario(auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.ticket_eventos (ticket_id, tipo, a, texto, autor_user, autor_nombre)
      values (new.id, 'CREADO', 'ABIERTO', 'Ticket creado por ' || lower(new.canal), u, n);
    if new.asignado_a is not null then
      insert into public.ticket_eventos (ticket_id, tipo, interno, a, texto, autor_user, autor_nombre)
        values (new.id, 'ASIGNACION', true, public.agente_nombre(new.asignado_a), 'Asignado al técnico por defecto del cliente', u, n);
    end if;
    if new.estado = 'EN_PROGRESO' then
      insert into public.ticket_eventos (ticket_id, tipo, de, a, texto, autor_user, autor_nombre)
        values (new.id, 'ESTADO', 'ABIERTO', 'EN_PROGRESO', 'Al asignar el caso', u, n);
    end if;
    return new;
  end if;
  if new.estado <> old.estado then
    insert into public.ticket_eventos (ticket_id, tipo, de, a, texto, autor_user, autor_nombre)
      values (new.id, 'ESTADO', old.estado, new.estado,
              case when new.estado = 'CERRADO' then new.razon_cierre when new.estado = 'CANCELADO' then new.razon_cancelacion
                   when old.estado = 'RESUELTO' and new.estado = 'EN_PROGRESO' then 'Reapertura'
                   when old.estado = 'ABIERTO' and new.estado = 'EN_PROGRESO' and new.asignado_a is distinct from old.asignado_a then 'Al asignar el caso' end, u, n);
  end if;
  if new.asignado_a is distinct from old.asignado_a then
    insert into public.ticket_eventos (ticket_id, tipo, interno, de, a, autor_user, autor_nombre)
      values (new.id, 'ASIGNACION', true, public.agente_nombre(old.asignado_a), coalesce(public.agente_nombre(new.asignado_a), 'Por asignar'), u, n);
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
end $function$;

do $ctl$
declare v_ctl jsonb := pg_catalog.obj_description('platform'::regnamespace, 'pg_namespace')::jsonb;
begin
  execute pg_catalog.format('comment on schema platform is %L',
    (v_ctl || pg_catalog.jsonb_build_object('linea_base', platform.huella_linea_base(),
      'cambios_posteriores', coalesce(v_ctl->'cambios_posteriores', '[]'::jsonb) || pg_catalog.to_jsonb('0013_asignacion_interna'::text)))::text);
end
$ctl$;
commit;
