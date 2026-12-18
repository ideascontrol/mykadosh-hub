-- 0006 · Formulario público para reportar casos sin cuenta (decisiones del Director de Operaciones, 13 y 17-dic-2026)
-- - La empresa se elige con un buscador (mínimo 3 letras, hasta 5 resultados); si no existe, no se puede continuar.
-- - La sede es opcional (no todas las empresas tienen sedes en el Portal); sin sede se pide la ciudad.
-- - Solo correos de empresa: se rechazan los dominios personales (Gmail, Hotmail…), la misma lista de las landings.
-- - Si el correo no es un contacto de esa empresa, el caso entra igual marcado «contacto no registrado».
-- - Hasta 3 adjuntos (imagen o PDF) de máximo 8 MB cada uno.
-- - Aceptación de la Política de Tratamiento de Datos (1106-MAN-GER) obligatoria.
-- El visitante anónimo NO lee ni escribe tablas: solo puede llamar estas funciones.

-- ---------- Campos nuevos del ticket ----------
alter table public.tickets
  add column if not exists linea                  text check (linea in ('Hardware','Software','Otro')),
  add column if not exists ciudad                 text,
  add column if not exists reportante_nombre      text,
  add column if not exists reportante_correo      text check (reportante_correo = lower(reportante_correo)),
  add column if not exists reportante_telefono    text,
  add column if not exists contacto_no_registrado boolean not null default false,
  add column if not exists acepta_datos_en        timestamptz,
  add column if not exists token_adjuntos         uuid;
comment on column public.tickets.contacto_no_registrado is 'El correo que reportó no es un contacto de la empresa en el Portal: hay que agregarlo en Clientes';
comment on column public.tickets.token_adjuntos is 'Clave de un solo uso para que el formulario público suba hasta 3 adjuntos en los 30 minutos siguientes';
create index if not exists tickets_reportante_idx on public.tickets (reportante_correo, creado_en);

-- ---------- Parámetros ----------
insert into public.parametros (clave, valor, descripcion) values
  ('correo_dominios_personales', '["gmail.com","googlemail.com","hotmail.com","hotmail.es","hotmail.co","outlook.com","outlook.es","live.com","live.com.mx","msn.com","yahoo.com","yahoo.es","yahoo.com.co","yahoo.com.mx","ymail.com","icloud.com","me.com","aol.com","protonmail.com","proton.me"]',
   'Dominios de correo personal que el formulario público rechaza (misma lista de las landings de IC)'),
  ('formulario_publico', '{"envios_por_correo_hora": 5, "adjuntos_max": 3, "adjunto_mb": 8, "minutos_para_adjuntar": 30}',
   'Límites del formulario público: casos por correo en una hora, adjuntos por caso, tamaño y plazo para subirlos')
on conflict (clave) do nothing;

-- Depósito de adjuntos: máximo 8 MB por archivo
update storage.buckets set file_size_limit = 8 * 1024 * 1024 where id = 'adjuntos';

-- ---------- Buscador de empresas ----------
create or replace function public.publico_buscar_empresas(q text)
returns table (id text, razon_social text)
language sql stable security definer set search_path = '' as $$
  select e.id, e.razon_social
    from public.empresas e
   where e.estado = 'ACTIVO'
     and length(btrim(coalesce(q, ''))) >= 3
     and strpos(e.razon_social, upper(btrim(q))) > 0
   order by strpos(e.razon_social, upper(btrim(q))), e.razon_social
   limit 5;
$$;

create or replace function public.publico_sedes(p_empresa text)
returns table (id text, nombre text, ciudad text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.nombre, s.ciudad from public.sedes s
   where s.empresa_id = p_empresa and s.estado = 'ACTIVO'
   order by s.nombre;
$$;

-- ---------- Crear el caso ----------
create or replace function public.publico_crear_ticket(p jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  lim jsonb := public.cfg('formulario_publico');
  correo text := lower(btrim(coalesce(p->>'correo', '')));
  dominio text := split_part(lower(btrim(coalesce(p->>'correo', ''))), '@', 2);
  emp public.empresas;
  sede public.sedes;
  cont uuid;
  t public.tickets;
  tel text := regexp_replace(coalesce(p->>'telefono', ''), '[^0-9+]', '', 'g');
begin
  -- Campo trampa: solo lo llenan los robots
  if coalesce(btrim(p->>'sitio_web'), '') <> '' then raise exception 'No se pudo registrar el caso'; end if;
  if coalesce((p->>'acepta_datos')::boolean, false) is not true then
    raise exception 'Debes aceptar la Política de Tratamiento de Datos Personales';
  end if;
  select * into emp from public.empresas e where e.id = p->>'empresa_id' and e.estado = 'ACTIVO';
  if emp.id is null then raise exception 'Elige tu empresa de la lista'; end if;
  if nullif(btrim(p->>'sede_id'), '') is not null then
    select * into sede from public.sedes s where s.id = p->>'sede_id' and s.empresa_id = emp.id and s.estado = 'ACTIVO';
    if sede.id is null then raise exception 'La sede no pertenece a la empresa'; end if;
  elsif coalesce(btrim(p->>'ciudad'), '') = '' then
    raise exception 'Escribe la ciudad';
  end if;
  if length(btrim(coalesce(p->>'nombre', ''))) < 3 then raise exception 'Escribe tu nombre completo'; end if;
  if length(tel) < 7 or length(tel) > 15 then raise exception 'Escribe un teléfono válido'; end if;
  if correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Escribe un correo válido'; end if;
  if public.cfg('correo_dominios_personales') ? dominio then
    raise exception 'Usa el correo de tu empresa: no se aceptan correos personales';
  end if;
  if coalesce(p->>'linea', '') not in ('Hardware', 'Software', 'Otro') then raise exception 'Elige el tipo de soporte'; end if;
  if not exists (select 1 from public.cat_listas l where l.lista = 'EQUIPO_SERVICIO' and l.valor = p->>'equipo_servicio') then
    raise exception 'Elige el equipo o servicio afectado';
  end if;
  if length(btrim(coalesce(p->>'asunto', ''))) < 5 then raise exception 'Escribe el asunto'; end if;
  if length(btrim(coalesce(p->>'descripcion', ''))) < 10 then raise exception 'Cuéntanos qué pasa'; end if;
  if (select count(*) from public.tickets x where x.reportante_correo = correo and x.creado_en > now() - interval '1 hour')
     >= coalesce((lim->>'envios_por_correo_hora')::int, 5) then
    raise exception 'Ya registraste varios casos en la última hora. Si es urgente, llama a Ideas Control al 321 318 4853';
  end if;

  select c.id into cont from public.contactos c where c.email = correo and c.empresa_id = emp.id and c.estado = 'ACTIVO';

  insert into public.tickets (empresa_id, sede_id, contacto_id, canal, asunto, descripcion, equipo_servicio, serial, linea, ciudad,
                              reportante_nombre, reportante_correo, reportante_telefono, contacto_no_registrado, acepta_datos_en, token_adjuntos)
  values (emp.id, sede.id, cont, 'APP', left(btrim(p->>'asunto'), 150), left(btrim(p->>'descripcion'), 4000),
          p->>'equipo_servicio', nullif(left(btrim(coalesce(p->>'serial', '')), 80), ''), p->>'linea',
          coalesce(sede.ciudad, left(btrim(p->>'ciudad'), 80)),
          left(btrim(p->>'nombre'), 120), correo, left(tel, 20), cont is null, now(), gen_random_uuid())
  returning * into t;

  return jsonb_build_object('numero', t.id, 'empresa_id', t.empresa_id, 'token', t.token_adjuntos,
                            'carpeta', t.empresa_id || '/' || t.id || '/' || t.token_adjuntos);
end $$;

-- ---------- Adjuntos del formulario ----------
-- Ruta: empresa_id/ticket/token/archivo. Solo con el token del caso, dentro de los 30 minutos y hasta 3 archivos.
create or replace function public.puede_subir_publico(p_nombre text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tickets t
     where t.id::text = (storage.foldername(p_nombre))[2]
       and t.empresa_id = (storage.foldername(p_nombre))[1]
       and t.token_adjuntos::text = (storage.foldername(p_nombre))[3]
       and t.creado_en > now() - make_interval(mins => coalesce((public.cfg('formulario_publico')->>'minutos_para_adjuntar')::int, 30))
       and lower(p_nombre) ~ '\.(jpg|jpeg|png|webp|heic|pdf)$'
       and (select count(*) from storage.objects o where o.bucket_id = 'adjuntos'
              and o.name like t.empresa_id || '/' || t.id || '/' || t.token_adjuntos || '/%')
           < coalesce((public.cfg('formulario_publico')->>'adjuntos_max')::int, 3));
$$;

create policy adjuntos_obj_subir_publico on storage.objects for insert to anon
  with check (bucket_id = 'adjuntos' and public.puede_subir_publico(name));

create or replace function public.publico_registrar_adjunto(p_ticket bigint, p_token uuid, p_ruta text, p_nombre text, p_tipo text, p_tamano bigint)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare t public.tickets;
begin
  select * into t from public.tickets x where x.id = p_ticket and x.token_adjuntos = p_token
     and x.creado_en > now() - interval '2 hours';
  if t.id is null then raise exception 'No se pudo registrar el adjunto'; end if;
  if p_ruta not like t.empresa_id || '/' || t.id || '/' || t.token_adjuntos || '/%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'adjuntos' and o.name = p_ruta) then
    raise exception 'No se pudo registrar el adjunto';
  end if;
  if (select count(*) from public.adjuntos a where a.ticket_id = t.id and a.subido_por is null)
     >= coalesce((public.cfg('formulario_publico')->>'adjuntos_max')::int, 3) then
    raise exception 'Máximo % archivos por caso', coalesce((public.cfg('formulario_publico')->>'adjuntos_max')::int, 3);
  end if;
  insert into public.adjuntos (ticket_id, empresa_id, nombre, tipo_mime, tamano, ruta, interno)
  values (t.id, t.empresa_id, left(p_nombre, 200), left(p_tipo, 100), p_tamano, p_ruta, false)
  on conflict (ruta) do nothing;
end $$;

-- ---------- Permisos: el anónimo solo ejecuta estas funciones ----------
revoke all on function public.publico_buscar_empresas(text), public.publico_sedes(text), public.publico_crear_ticket(jsonb),
  public.publico_registrar_adjunto(bigint, uuid, text, text, text, bigint), public.puede_subir_publico(text) from public;
grant execute on function public.publico_buscar_empresas(text), public.publico_sedes(text), public.publico_crear_ticket(jsonb),
  public.publico_registrar_adjunto(bigint, uuid, text, text, text, bigint), public.puede_subir_publico(text) to anon, authenticated;
