-- 0005 · Pausa del SLA en espera de terceros (decisión del Director de Operaciones, 17-dic-2026)
-- El SLA se pausa en Esperando Cliente y en En Espera Interna cuando el motivo es un tercero (FABRICANTE o PROVEEDOR).
-- En Espera Interna por OTRA_AREA o TECNICO (dependencias internas de IC) NO pausa.
-- minutos_esperando pasa a significar: minutos hábiles en pausa (cliente o tercero).

create or replace function public.sla_en_pausa(_estado text, _motivo text) returns boolean
language sql immutable set search_path = '' as $$
  select _estado = 'ESPERANDO_CLIENTE' or (_estado = 'EN_ESPERA_INTERNA' and _motivo in ('FABRICANTE', 'PROVEEDOR'));
$$;

comment on column public.tickets.minutos_esperando is 'Minutos hábiles con el SLA en pausa: Esperando Cliente o En Espera Interna por fabricante o proveedor (2302-ACU-OPE §10)';
comment on column public.tickets.esperando_desde is 'Inicio de la pausa del SLA en curso (null si el SLA corre)';

-- Se reemplaza el bloque de pausa del trigger tickets_antes: ahora se evalúa también cuando cambia el motivo de espera
do $$
declare
  f text := pg_get_functiondef('public.tickets_antes'::regproc);
  viejo text := E'    if old.estado = ''ESPERANDO_CLIENTE'' then\n      new.minutos_esperando := old.minutos_esperando + public.minutos_habiles(old.esperando_desde, now());\n      new.esperando_desde := null;\n    end if;\n    if new.estado = ''ESPERANDO_CLIENTE'' then new.esperando_desde := now(); end if;\n';
  ancla text := E'  if new.tipo is distinct from old.tipo or new.prioridad is distinct from old.prioridad\n';
  nuevo text := E'  -- Pausa del SLA (2302-ACU-OPE §10): Esperando Cliente, o En Espera Interna por un tercero (fabricante o proveedor)\n'
    || E'  if public.sla_en_pausa(old.estado, old.espera_motivo) and not public.sla_en_pausa(new.estado, new.espera_motivo) then\n'
    || E'    if old.esperando_desde is not null then\n'
    || E'      new.minutos_esperando := old.minutos_esperando + public.minutos_habiles(old.esperando_desde, now());\n'
    || E'    end if;\n'
    || E'    new.esperando_desde := null;\n'
    || E'  elsif public.sla_en_pausa(new.estado, new.espera_motivo) and not public.sla_en_pausa(old.estado, old.espera_motivo) then\n'
    || E'    new.esperando_desde := now();\n'
    || E'  end if;\n';
begin
  if position(viejo in f) = 0 or position(ancla in f) = 0 then
    raise exception 'tickets_antes no tiene el texto esperado: revisar antes de aplicar 0005';
  end if;
  f := replace(f, viejo, '');
  f := replace(f, ancla, nuevo || ancla);
  execute f;
end $$;
