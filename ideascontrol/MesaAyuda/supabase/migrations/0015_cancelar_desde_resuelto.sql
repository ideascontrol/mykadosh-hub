-- 0015 · Un ticket Resuelto también se puede cancelar, con su razón (decisión del Director de Operaciones, 30-dic-2026)
-- Cambio único en public.tickets_antes(): RESUELTO pasa a admitir CANCELADO (además de EN_PROGRESO y CERRADO).
-- La razón de cancelación ya es obligatoria y debe estar en la lista RAZON_CANCELACION (regla vigente).
-- El bloqueo de Resuelto (0014) sigue: al cancelar no se pueden cambiar asignación, clasificación ni solución.
-- Requiere la Fase 2A y 0014. Ejecutar como postgres.
begin;
do $pre$
declare v_ctl jsonb := pg_catalog.obj_description('platform'::regnamespace, 'pg_namespace')::jsonb;
begin
  if current_user <> 'postgres' then raise exception '0015: debe ejecutarse como postgres'; end if;
  if v_ctl->>'paso' is distinct from '2A' then raise exception '0015: se esperaba el paso 2A; actual %', v_ctl->>'paso'; end if;
end
$pre$;

do $$
declare
  d text;
  esperado constant text := '9125f88298473841277824ef744036d8';
  antes constant text := 'when ''RESUELTO''          then array[''EN_PROGRESO'',''CERRADO'']';
  despues constant text := 'when ''RESUELTO''          then array[''EN_PROGRESO'',''CERRADO'',''CANCELADO'']';
begin
  d := pg_get_functiondef('public.tickets_antes()'::regprocedure);
  if md5(d) <> esperado then
    raise exception '0015: public.tickets_antes() no es la versión esperada (md5 %). No se aplica.', md5(d);
  end if;
  if position(antes in d) = 0 then raise exception '0015: no se encontró la transición de RESUELTO'; end if;
  execute replace(d, antes, despues);
end $$;

do $ctl$
declare v_ctl jsonb := pg_catalog.obj_description('platform'::regnamespace, 'pg_namespace')::jsonb;
begin
  execute pg_catalog.format('comment on schema platform is %L',
    (v_ctl || pg_catalog.jsonb_build_object('linea_base', platform.huella_linea_base(),
      'cambios_posteriores', coalesce(v_ctl->'cambios_posteriores', '[]'::jsonb) || pg_catalog.to_jsonb('0015_cancelar_desde_resuelto'::text)))::text);
end
$ctl$;
commit;
