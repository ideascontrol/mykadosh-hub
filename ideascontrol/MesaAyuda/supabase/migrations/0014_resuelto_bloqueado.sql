-- 0014 · Resuelto queda bloqueado y su reloj detenido (decisión del Director de Operaciones, 30-dic-2026)
--
-- 1. Un ticket en RESUELTO no admite cambios de asignación, clasificación ni solución. Solo se puede:
--    · reabrirlo (pasar a EN_PROGRESO): ahí sí se edita todo en la misma actualización, o
--    · cerrarlo (pasar a CERRADO) con su razón.
--    La bitácora sigue abierta (ticket_eventos no pasa por esta regla).
-- 2. Mientras está en RESUELTO, el SLA de resolución no corre. Al reabrir, el reloj sigue desde donde iba:
--    el tiempo hábil en RESUELTO se suma a minutos_esperando y el vencimiento se corre. Al cerrar no se suma
--    nada (el cumplimiento se mide con resuelto_en frente al vencimiento que había al resolver).
--
-- Se aplica sobre public.tickets_antes() con reemplazos de texto, como 0009. Verificación previa: md5.
-- Requiere la Fase 2A. Ejecutar como postgres.
begin;
do $pre$
declare v_ctl jsonb := pg_catalog.obj_description('platform'::regnamespace, 'pg_namespace')::jsonb;
begin
  if current_user <> 'postgres' then raise exception '0014: debe ejecutarse como postgres'; end if;
  if v_ctl->>'paso' is distinct from '2A' then raise exception '0014: se esperaba el paso 2A; actual %', v_ctl->>'paso'; end if;
end
$pre$;

do $$
declare
  d text; n text;
  esperado constant text := '0a779101f73d3f4b8e2c79d52b53d7b6';
  ancla1 constant text := '  if new.id <> old.id or new.empresa_id <> old.empresa_id or new.creado_en <> old.creado_en';
  ancla2 constant text := '  if new.tipo is distinct from old.tipo or new.prioridad is distinct from old.prioridad';
begin
  d := pg_get_functiondef('public.tickets_antes()'::regprocedure);
  if md5(d) <> esperado then
    raise exception '0014: public.tickets_antes() no es la versión esperada (md5 %). No se aplica.', md5(d);
  end if;
  if position(ancla1 in d) = 0 or position(ancla2 in d) = 0 then
    raise exception '0014: no se encontraron los puntos de inserción';
  end if;

  n := replace(d, ancla1,
    '  -- 0014: Resuelto bloqueado (solo reabrir o cerrar)' || chr(10) ||
    '  if old.estado = ''RESUELTO'' and new.estado <> ''EN_PROGRESO''' || chr(10) ||
    '     and row(new.asignado_a, new.tipo, new.nivel, new.categoria, new.subcategoria, new.tipologia_id, new.impacto, new.urgencia,' || chr(10) ||
    '             new.caso_fabricante, new.incidente_mayor, new.solucion, new.causa, new.espera_motivo, new.espera_responsable)' || chr(10) ||
    '         is distinct from' || chr(10) ||
    '         row(old.asignado_a, old.tipo, old.nivel, old.categoria, old.subcategoria, old.tipologia_id, old.impacto, old.urgencia,' || chr(10) ||
    '             old.caso_fabricante, old.incidente_mayor, old.solucion, old.causa, old.espera_motivo, old.espera_responsable) then' || chr(10) ||
    '    raise exception ''ticket_resuelto_bloqueado: el ticket % está resuelto; para cambiarlo hay que reabrirlo (En progreso)'', old.id;' || chr(10) ||
    '  end if;' || chr(10) || ancla1);

  n := replace(n, ancla2,
    '  -- 0014: reloj detenido en Resuelto; al reabrir sigue desde donde iba' || chr(10) ||
    '  if new.estado = ''RESUELTO'' and old.estado <> ''RESUELTO'' then' || chr(10) ||
    '    new.esperando_desde := now();' || chr(10) ||
    '  elsif old.estado = ''RESUELTO'' and new.estado = ''EN_PROGRESO'' then' || chr(10) ||
    '    if old.esperando_desde is not null then' || chr(10) ||
    '      new.minutos_esperando := old.minutos_esperando + public.minutos_habiles(old.esperando_desde, now());' || chr(10) ||
    '    end if;' || chr(10) ||
    '    new.esperando_desde := null;' || chr(10) ||
    '  elsif old.estado = ''RESUELTO'' and new.estado <> ''RESUELTO'' then' || chr(10) ||
    '    new.esperando_desde := null;' || chr(10) ||
    '  end if;' || chr(10) || ancla2);

  execute n;
end $$;

-- Tickets que ya están en Resuelto: su reloj queda detenido desde que se resolvieron.
-- (tickets_antes conserva esperando_desde, por eso se suspende solo durante este ajuste)
alter table public.tickets disable trigger tickets_antes;
alter table public.tickets disable trigger tickets_historial;
update public.tickets set esperando_desde = resuelto_en
 where estado = 'RESUELTO' and esperando_desde is null and resuelto_en is not null;
alter table public.tickets enable trigger tickets_historial;
alter table public.tickets enable trigger tickets_antes;

do $ctl$
declare v_ctl jsonb := pg_catalog.obj_description('platform'::regnamespace, 'pg_namespace')::jsonb;
begin
  execute pg_catalog.format('comment on schema platform is %L',
    (v_ctl || pg_catalog.jsonb_build_object('linea_base', platform.huella_linea_base(),
      'cambios_posteriores', coalesce(v_ctl->'cambios_posteriores', '[]'::jsonb) || pg_catalog.to_jsonb('0014_resuelto_bloqueado'::text)))::text);
end
$ctl$;
commit;
