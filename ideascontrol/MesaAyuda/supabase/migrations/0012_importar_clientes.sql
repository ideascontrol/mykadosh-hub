-- Mesa de Ayuda IC · 0012 · Importación de clientes (empresas, sedes y contactos)
-- Una sola función para las dos formas de cargar clientes:
--   · origen PORTAL: sincronización desde el Portal de IDEAS CONTROL (listas MAE_Empresas, MAE_Sucursales, MAE_Contactos y OPE_Tecnicos),
--     la ejecuta un administrador desde la Mesa de Ayuda › Configuración › Clientes.
--   · origen CARGA_MASIVA: carga desde un archivo para clientes de otras organizaciones (plan de parametrización, Fase 2B).
-- Reglas:
--   · Las empresas se identifican por su código (empresa_id del Portal); las sedes por su código (sucursal_id); los contactos por su correo.
--   · Nada se borra. Con origen PORTAL y lista completa, una empresa que ya vino del Portal y deja de llegar queda INACTIVA.
--   · Un contacto cuyo correo ya está en otra empresa no se mueve: se informa para revisarlo.
--   · OPE_Tecnicos solo completa el código TEC de los agentes que ya existen (por correo); no crea agentes.
--   · p_simular = true calcula el resumen sin guardar nada.
-- Requiere la Fase 2A (paso 2A). Ejecutar como postgres.
begin;
do $pre$
declare v_ctl jsonb := pg_catalog.obj_description('platform'::regnamespace, 'pg_namespace')::jsonb;
begin
  if current_user <> 'postgres' then raise exception '0012: debe ejecutarse como postgres'; end if;
  if v_ctl->>'paso' is distinct from '2A' then raise exception '0012: se esperaba el paso 2A; actual %', v_ctl->>'paso'; end if;
  if pg_catalog.to_regprocedure('public.importar_clientes(jsonb,boolean)') is not null then raise exception '0012: la función ya existe'; end if;
end
$pre$;

create function public.importar_clientes(p_datos jsonb, p_simular boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_origen text := coalesce(p_datos->>'origen', 'PORTAL');
  v_completo boolean := coalesce((p_datos->>'completo')::boolean, false);
  v_ahora timestamptz := pg_catalog.now();
  r jsonb; v_id text; v_rs text; v_est text; v_email text; v_sede text; v_viejo record; v_n int;
  e_nuevas int := 0; e_act int := 0; e_igual int := 0; e_desact int := 0; e_err jsonb := '[]';
  s_nuevas int := 0; s_act int := 0; s_igual int := 0; s_err jsonb := '[]';
  c_nuevos int := 0; c_act int := 0; c_igual int := 0; c_err jsonb := '[]';
  t_enl int := 0; t_err jsonb := '[]';
  v_ids text[] := '{}'; v_res jsonb;
begin
  if not public.es_admin() then raise exception 'Solo un administrador de la Mesa de Ayuda puede importar clientes.'; end if;
  if v_origen not in ('PORTAL', 'CARGA_MASIVA') then raise exception 'Origen no válido: %', v_origen; end if;
  if pg_catalog.jsonb_typeof(p_datos->'empresas') is distinct from 'array' then raise exception 'Faltan las empresas.'; end if;
  if v_completo and pg_catalog.jsonb_array_length(p_datos->'empresas') = 0 then
    raise exception 'La lista completa llegó vacía: no se importa para no desactivar todas las empresas.'; end if;

  begin
    -- Empresas
    for r in select * from pg_catalog.jsonb_array_elements(p_datos->'empresas') loop
      v_id := pg_catalog.btrim(coalesce(r->>'id', ''));
      v_rs := pg_catalog.upper(pg_catalog.btrim(coalesce(r->>'razon_social', '')));
      v_est := case when pg_catalog.upper(coalesce(r->>'estado', '')) = 'INACTIVO' then 'INACTIVO' else 'ACTIVO' end;
      if v_id = '' or v_rs = '' then
        e_err := e_err || pg_catalog.jsonb_build_object('id', v_id, 'motivo', 'Falta el código o la razón social'); continue;
      end if;
      v_ids := v_ids || v_id;
      begin
        select * into v_viejo from public.empresas where id = v_id;
        if not found then
          insert into public.empresas (id, razon_social, nit, codigo_cliente, tecnico_default, estado, sincronizado_en)
          values (v_id, v_rs, nullif(pg_catalog.btrim(r->>'nit'), ''), nullif(pg_catalog.btrim(r->>'codigo_cliente'), ''),
                  nullif(pg_catalog.btrim(r->>'tecnico_default'), ''), v_est, case when v_origen = 'PORTAL' then v_ahora end);
          e_nuevas := e_nuevas + 1;
        elsif (v_viejo.razon_social, v_viejo.nit, v_viejo.codigo_cliente, v_viejo.tecnico_default, v_viejo.estado) is distinct from
              (v_rs, nullif(pg_catalog.btrim(r->>'nit'), ''), nullif(pg_catalog.btrim(r->>'codigo_cliente'), ''),
               nullif(pg_catalog.btrim(r->>'tecnico_default'), ''), v_est) then
          update public.empresas set razon_social = v_rs, nit = nullif(pg_catalog.btrim(r->>'nit'), ''),
                 codigo_cliente = nullif(pg_catalog.btrim(r->>'codigo_cliente'), ''), tecnico_default = nullif(pg_catalog.btrim(r->>'tecnico_default'), ''),
                 estado = v_est, actualizado_en = v_ahora,
                 sincronizado_en = case when v_origen = 'PORTAL' then v_ahora else sincronizado_en end
           where id = v_id;
          e_act := e_act + 1;
        else
          if v_origen = 'PORTAL' then update public.empresas set sincronizado_en = v_ahora where id = v_id; end if;
          e_igual := e_igual + 1;
        end if;
      exception when others then
        e_err := e_err || pg_catalog.jsonb_build_object('id', v_id, 'motivo', sqlerrm);
      end;
    end loop;
    if v_origen = 'PORTAL' and v_completo then
      update public.empresas set estado = 'INACTIVO', actualizado_en = v_ahora
       where sincronizado_en is not null and estado = 'ACTIVO' and id <> all (v_ids);
      get diagnostics e_desact = row_count;
    end if;

    -- Sedes
    for r in select * from pg_catalog.jsonb_array_elements(coalesce(p_datos->'sedes', '[]')) loop
      v_id := pg_catalog.btrim(coalesce(r->>'id', ''));
      v_est := case when pg_catalog.upper(coalesce(r->>'estado', '')) = 'INACTIVO' then 'INACTIVO' else 'ACTIVO' end;
      if v_id = '' or not exists (select 1 from public.empresas where id = r->>'empresa_id') then
        s_err := s_err || pg_catalog.jsonb_build_object('id', v_id, 'motivo', 'Falta el código o la empresa no existe en la Mesa'); continue;
      end if;
      begin
        select * into v_viejo from public.sedes where id = v_id;
        if not found then
          insert into public.sedes (id, empresa_id, nombre, ciudad, direccion, estado)
          values (v_id, r->>'empresa_id', coalesce(nullif(pg_catalog.btrim(r->>'nombre'), ''), v_id),
                  nullif(pg_catalog.btrim(r->>'ciudad'), ''), nullif(pg_catalog.btrim(r->>'direccion'), ''), v_est);
          s_nuevas := s_nuevas + 1;
        elsif v_viejo.empresa_id <> r->>'empresa_id' then
          s_err := s_err || pg_catalog.jsonb_build_object('id', v_id, 'motivo', 'La sede ya existe en otra empresa (' || v_viejo.empresa_id || ')');
        elsif (v_viejo.nombre, v_viejo.ciudad, v_viejo.direccion, v_viejo.estado) is distinct from
              (coalesce(nullif(pg_catalog.btrim(r->>'nombre'), ''), v_id), nullif(pg_catalog.btrim(r->>'ciudad'), ''),
               nullif(pg_catalog.btrim(r->>'direccion'), ''), v_est) then
          update public.sedes set nombre = coalesce(nullif(pg_catalog.btrim(r->>'nombre'), ''), v_id), ciudad = nullif(pg_catalog.btrim(r->>'ciudad'), ''),
                 direccion = nullif(pg_catalog.btrim(r->>'direccion'), ''), estado = v_est
           where id = v_id;
          s_act := s_act + 1;
        else
          s_igual := s_igual + 1;
        end if;
      exception when others then
        s_err := s_err || pg_catalog.jsonb_build_object('id', v_id, 'motivo', sqlerrm);
      end;
    end loop;

    -- Contactos (por correo)
    for r in select * from pg_catalog.jsonb_array_elements(coalesce(p_datos->'contactos', '[]')) loop
      v_email := pg_catalog.lower(pg_catalog.btrim(coalesce(r->>'email', '')));
      v_est := case when pg_catalog.upper(coalesce(r->>'estado', '')) = 'INACTIVO' then 'INACTIVO' else 'ACTIVO' end;
      if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
        c_err := c_err || pg_catalog.jsonb_build_object('email', v_email, 'empresa', r->>'empresa_id', 'motivo', 'Correo vacío o no válido'); continue;
      end if;
      if not exists (select 1 from public.empresas where id = r->>'empresa_id') then
        c_err := c_err || pg_catalog.jsonb_build_object('email', v_email, 'empresa', r->>'empresa_id', 'motivo', 'La empresa no existe en la Mesa'); continue;
      end if;
      v_sede := (select s.id from public.sedes s where s.id = nullif(r->>'sede_id', '') and s.empresa_id = r->>'empresa_id');
      begin
        select * into v_viejo from public.contactos where email = v_email;
        if not found then
          insert into public.contactos (empresa_id, sede_id, nombres, apellidos, email, telefono, estado)
          values (r->>'empresa_id', v_sede, coalesce(nullif(pg_catalog.btrim(r->>'nombres'), ''), v_email),
                  nullif(pg_catalog.btrim(r->>'apellidos'), ''), v_email, nullif(pg_catalog.btrim(r->>'telefono'), ''), v_est);
          c_nuevos := c_nuevos + 1;
        elsif v_viejo.empresa_id <> r->>'empresa_id' then
          c_err := c_err || pg_catalog.jsonb_build_object('email', v_email, 'empresa', r->>'empresa_id',
                     'motivo', 'El correo ya está registrado en otra empresa (' || v_viejo.empresa_id || ')');
        elsif (v_viejo.sede_id, v_viejo.nombres, v_viejo.apellidos, v_viejo.telefono, v_viejo.estado) is distinct from
              (v_sede, coalesce(nullif(pg_catalog.btrim(r->>'nombres'), ''), v_email), nullif(pg_catalog.btrim(r->>'apellidos'), ''),
               nullif(pg_catalog.btrim(r->>'telefono'), ''), v_est) then
          update public.contactos set sede_id = v_sede, nombres = coalesce(nullif(pg_catalog.btrim(r->>'nombres'), ''), v_email),
                 apellidos = nullif(pg_catalog.btrim(r->>'apellidos'), ''), telefono = nullif(pg_catalog.btrim(r->>'telefono'), ''), estado = v_est
           where id = v_viejo.id;
          c_act := c_act + 1;
        else
          c_igual := c_igual + 1;
        end if;
      exception when others then
        c_err := c_err || pg_catalog.jsonb_build_object('email', v_email, 'empresa', r->>'empresa_id', 'motivo', sqlerrm);
      end;
    end loop;

    -- Código TEC de los agentes existentes (por correo)
    for r in select * from pg_catalog.jsonb_array_elements(coalesce(p_datos->'tecnicos', '[]')) loop
      v_email := pg_catalog.lower(pg_catalog.btrim(coalesce(r->>'email', '')));
      v_id := nullif(pg_catalog.btrim(r->>'tecnico_id'), '');
      if v_id is null or v_email = '' then continue; end if;
      begin
        update public.agentes set tecnico_id = v_id where email = v_email and tecnico_id is distinct from v_id;
        get diagnostics v_n = row_count; t_enl := t_enl + v_n;
      exception when unique_violation then
        t_err := t_err || pg_catalog.jsonb_build_object('tecnico_id', v_id, 'email', v_email, 'motivo', 'Ese código TEC ya lo tiene otro agente');
      end;
    end loop;

    v_res := pg_catalog.jsonb_build_object(
      'origen', v_origen, 'simulacion', p_simular, 'fecha', v_ahora,
      'empresas', pg_catalog.jsonb_build_object('nuevas', e_nuevas, 'actualizadas', e_act, 'sin_cambio', e_igual, 'desactivadas', e_desact, 'errores', e_err),
      'sedes', pg_catalog.jsonb_build_object('nuevas', s_nuevas, 'actualizadas', s_act, 'sin_cambio', s_igual, 'errores', s_err),
      'contactos', pg_catalog.jsonb_build_object('nuevos', c_nuevos, 'actualizados', c_act, 'sin_cambio', c_igual, 'errores', c_err),
      'tecnicos', pg_catalog.jsonb_build_object('enlazados', t_enl, 'errores', t_err),
      'avisos', pg_catalog.jsonb_build_object(
        'empresas_con_tecnico_sin_agente', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('empresa', e.id, 'tecnico', e.tecnico_default) order by e.id)
            from public.empresas e where e.estado = 'ACTIVO' and e.tecnico_default is not null
             and not exists (select 1 from public.agentes a where a.tecnico_id = e.tecnico_default and a.estado = 'ACTIVO')), '[]'),
        'empresas_activas_sin_contacto', (select count(*) from public.empresas e where e.estado = 'ACTIVO'
             and not exists (select 1 from public.contactos c where c.empresa_id = e.id and c.estado = 'ACTIVO'))));

    if p_simular then raise exception using errcode = 'P0099', message = 'simulación'; end if;
    insert into public.auditoria (tabla, registro, accion, antes, despues, usuario)
    values ('empresas', v_origen, 'IMPORTACION', null, v_res, auth.uid());
  exception when sqlstate 'P0099' then
    null;   -- simulación: se deshace todo lo anterior y se devuelve el resumen
  end;
  return v_res;
end
$fn$;
comment on function public.importar_clientes(jsonb, boolean) is
  'Mesa de Ayuda 0012: importa empresas, sedes y contactos (origen PORTAL o CARGA_MASIVA) y completa el código TEC de los agentes. Solo administradores. p_simular = true no guarda nada. Devuelve un resumen.';
revoke all on function public.importar_clientes(jsonb, boolean) from public, anon, service_role;
grant execute on function public.importar_clientes(jsonb, boolean) to authenticated;

do $ctl$
declare v_ctl jsonb := pg_catalog.obj_description('platform'::regnamespace, 'pg_namespace')::jsonb;
begin
  -- La línea base incluye las funciones de public: se actualiza para que 2A_08 siga comparando contra el estado vigente.
  execute pg_catalog.format('comment on schema platform is %L',
    (v_ctl || pg_catalog.jsonb_build_object('linea_base', platform.huella_linea_base(),
      'cambios_posteriores', coalesce(v_ctl->'cambios_posteriores', '[]'::jsonb) || pg_catalog.to_jsonb('0012_importar_clientes'::text)))::text);
end
$ctl$;
commit;
