-- 0007 · Paso 3 · Ingreso del personal de IC con su cuenta Microsoft (Entra ID, inquilino IDEAS CONTROL SAS)
-- El agente se registra antes por correo en public.agentes. La primera vez que entra con Microsoft,
-- su usuario de Supabase queda vinculado a ese registro (por correo y solo si entró con Azure y el dominio es del personal).

-- 1. Vincular el usuario de Supabase con el agente
create or replace function public.vincular_agente() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare
  correo text := lower(coalesce(new.email, ''));
  dominio text := split_part(correo, '@', 2);
  nombre_ms text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), '');
begin
  if correo = '' or not coalesce(new.raw_app_meta_data -> 'providers' ? 'azure', new.raw_app_meta_data ->> 'provider' = 'azure', false) then
    return new;
  end if;
  if not coalesce(public.cfg('dominios_personal') ? dominio, false) then
    return new;
  end if;
  update public.agentes a
     set user_id = new.id,
         nombre  = coalesce(nombre_ms, a.nombre)
   where a.email = correo and a.estado = 'ACTIVO' and a.user_id is null;
  return new;
end $$;
revoke all on function public.vincular_agente() from public, anon, authenticated;

drop trigger if exists vincular_agente on auth.users;
create trigger vincular_agente
  after insert or update of email, raw_app_meta_data, last_sign_in_at on auth.users
  for each row execute function public.vincular_agente();

-- 2. Perfil de quien inició sesión (para la pantalla de ingreso)
create or replace function public.mi_perfil() returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select coalesce(
    (select jsonb_build_object('tipo', 'AGENTE', 'nombre', a.nombre, 'email', a.email, 'rol', a.rol, 'nivel', a.nivel,
                               'es_director', a.es_director, 'es_gerencia', a.es_gerencia, 'tecnico_id', a.tecnico_id)
       from public.agentes a where a.user_id = auth.uid() and a.estado = 'ACTIVO'),
    (select jsonb_build_object('tipo', 'CONTACTO', 'nombre', trim(c.nombres || ' ' || coalesce(c.apellidos, '')), 'email', c.email, 'empresa_id', c.empresa_id)
       from public.contactos c where c.user_id = auth.uid() and c.estado = 'ACTIVO'),
    (select jsonb_build_object('tipo', 'SIN_ACCESO', 'email', u.email) from auth.users u where u.id = auth.uid())
  );
$$;
revoke all on function public.mi_perfil() from public, anon;
grant execute on function public.mi_perfil() to authenticated;

-- 3. Primeros agentes (18 dic 2026, autorizado por Martín). El nombre se completa con el de Microsoft al primer ingreso.
insert into public.agentes (email, nombre, rol, es_director, es_gerencia) values
  ('operaciones@ideascontrol.com', 'Martín Molina', 'ADMIN',  true,  false),
  ('patricia@ideascontrol.com',    'Patricia',      'AGENTE', false, true),
  ('margarita@ideascontrol.com',   'Margarita',     'AGENTE', false, true)
on conflict (email) do nothing;
