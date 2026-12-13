-- =====================================================================
-- Mesa de Ayuda IC · 0001 · Esquema base (2312-MAN-OPE, capítulo 5)
-- Tablas, restricciones, funciones de rol, RLS y permisos.
-- Las reglas de negocio (prioridad, transiciones, SLA, avisos) van en 0003.
-- Convenciones: fechas timestamptz (UTC); los cálculos se hacen en America/Bogota.
-- El acceso anónimo (anon) no tiene permisos sobre ninguna tabla.
-- =====================================================================

-- ---------- Personas y clientes ----------
create table public.empresas (
  id              text primary key,                 -- EMP-000001 (app Clientes, MAE_Empresas)
  razon_social    text not null check (razon_social = upper(razon_social)),
  nit             text,
  codigo_cliente  text,
  tecnico_default text,                             -- TEC-xx (OPE_Tecnicos); se valida contra agentes al asignar
  cobertura       text not null default 'ESTANDAR' check (cobertura in ('ESTANDAR','EXTENDIDA')),
  estado          text not null default 'ACTIVO' check (estado in ('ACTIVO','INACTIVO')),
  sincronizado_en timestamptz,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

create table public.sedes (
  id          text primary key,                     -- SUC-… (MAE_Sucursales)
  empresa_id  text not null references public.empresas(id),
  nombre      text not null,
  ciudad      text,
  direccion   text,
  estado      text not null default 'ACTIVO' check (estado in ('ACTIVO','INACTIVO'))
);
create index on public.sedes (empresa_id);

create table public.contactos (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid unique references auth.users(id) on delete set null,
  empresa_id         text not null references public.empresas(id),
  sede_id            text references public.sedes(id),
  nombres            text not null,
  apellidos          text,
  email              text not null unique check (email = lower(email)),
  telefono           text,
  autoriza_datos     boolean not null default false,
  autoriza_datos_en  timestamptz,
  estado             text not null default 'ACTIVO' check (estado in ('ACTIVO','INACTIVO')),
  creado_en          timestamptz not null default now()
);
create index on public.contactos (empresa_id);

create table public.agentes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid unique references auth.users(id) on delete set null,
  email        text not null unique check (email = lower(email)),   -- dominio permitido: parametros.dominios_personal
  tecnico_id   text unique,                         -- TEC-xx de OPE_Tecnicos
  nombre       text not null,
  rol          text not null default 'AGENTE' check (rol in ('AGENTE','ADMIN')),
  nivel        text not null default 'N1' check (nivel in ('N1','N2')),
  es_director  boolean not null default false,      -- Director de Operaciones (avisos de 2 h, 75 % y encuesta)
  es_gerencia  boolean not null default false,      -- recibe escalamiento funcional
  estado       text not null default 'ACTIVO' check (estado in ('ACTIVO','INACTIVO')),
  creado_en    timestamptz not null default now()
);

-- ---------- Catálogos (2313-CAT-OPE y 2300-MAN-OPE) ----------
create table public.cat_categorias (
  codigo      text primary key,                     -- BIO, SW, GEN
  nombre      text not null,
  linea       text not null,                        -- Hardware, Software, Otro
  definicion  text,
  orden       int not null default 0,
  activo      boolean not null default true
);
create table public.cat_subcategorias (
  codigo      text primary key,                     -- BIO-01
  categoria   text not null references public.cat_categorias(codigo),
  nombre      text not null,
  definicion  text,
  activo      boolean not null default true
);
create table public.cat_tipologias (
  id           serial primary key,
  subcategoria text not null references public.cat_subcategorias(codigo),
  nombre       text not null,
  definicion   text,
  ejemplo      text,
  activo       boolean not null default true,
  unique (subcategoria, nombre)
);
create table public.cat_cierre (
  id          serial primary key,
  campo       text not null check (campo in ('CAUSA_RAIZ','TIPO_SOLUCION','NIVEL_RESOLVIO','ALCANCE','KB')),
  opcion      text not null,
  definicion  text,
  ejemplo     text,
  orden       int not null default 0,
  activo      boolean not null default true,
  unique (campo, opcion)
);
create table public.cat_listas (
  id      serial primary key,
  lista   text not null check (lista in ('RAZON_CIERRE','RAZON_CANCELACION','EQUIPO_SERVICIO','MOTIVO_ESPERA')),
  valor   text not null,
  orden   int not null default 0,
  activo  boolean not null default true,
  unique (lista, valor)
);

-- ---------- Parámetros, SLA, calendario y rotación ----------
create table public.parametros (
  clave        text primary key,
  valor        jsonb not null,
  descripcion  text
);
create table public.sla_politicas (                -- 2302-ACU-OPE · minutos hábiles (día hábil = 9 h)
  tipo            text not null check (tipo in ('INCIDENTE','SOLICITUD','CONSULTA','CAMBIO','PROBLEMA')),
  prioridad       text not null check (prioridad in ('CRITICA','ALTA','MEDIA','BAJA')),
  respuesta_min   int,
  resolucion_min  int,
  despacho_min    int,
  primary key (tipo, prioridad)
);
create table public.sla_contrato (                 -- tiempos pactados con un cliente (prevalecen)
  empresa_id      text not null references public.empresas(id),
  tipo            text not null,
  prioridad       text not null,
  respuesta_min   int,
  resolucion_min  int,
  despacho_min    int,
  primary key (empresa_id, tipo, prioridad),
  foreign key (tipo, prioridad) references public.sla_politicas(tipo, prioridad)
);
create table public.festivos (
  fecha   date primary key,
  nombre  text
);
create table public.rotacion_oficina (             -- copia de Programación (turnos de tipo Oficina)
  fecha           date primary key,
  tecnico_id      text not null,
  actualizado_en  timestamptz not null default now()
);

-- ---------- Tickets ----------
create table public.tickets (
  id                  bigint generated by default as identity primary key,   -- número del ticket
  empresa_id          text not null references public.empresas(id),
  sede_id             text references public.sedes(id),
  contacto_id         uuid references public.contactos(id),
  canal               text not null default 'APP' check (canal in ('APP','CORREO','TELEFONO','WHATSAPP')),
  asunto              text not null,
  descripcion         text not null,
  pasos_reproducir    text,
  impacto_negocio     text,
  -- Equipo o servicio afectado (2305-FOR-OPE §2)
  equipo_servicio     text,
  marca               text,
  modelo              text,
  serial              text,
  estado_inicial      text check (estado_inicial in ('OPERATIVO','PARCIAL','FUERA_DE_SERVICIO')),
  cantidad_afectada   int check (cantidad_afectada >= 0),
  -- Clasificación (2313-CAT-OPE y 2300-MAN-OPE §6–7)
  tipo                text not null default 'INCIDENTE' check (tipo in ('INCIDENTE','SOLICITUD','CONSULTA','CAMBIO','PROBLEMA')),
  categoria           text references public.cat_categorias(codigo),
  subcategoria        text references public.cat_subcategorias(codigo),
  tipologia_id        int references public.cat_tipologias(id),
  impacto             text check (impacto in ('ALTO','MEDIO','BAJO')),
  urgencia            text check (urgencia in ('ALTA','MEDIA','BAJA')),
  prioridad           text check (prioridad in ('CRITICA','ALTA','MEDIA','BAJA')),
  incidente_mayor     boolean not null default false,
  -- Estado y atención
  estado              text not null default 'ABIERTO' check (estado in ('ABIERTO','EN_PROGRESO','ESPERANDO_CLIENTE','EN_ESPERA_INTERNA','RESUELTO','CERRADO','CANCELADO')),
  nivel               text not null default 'N1' check (nivel in ('N1','N2','N3')),
  asignado_a          uuid references public.agentes(id),
  asignado_en         timestamptz,
  espera_motivo       text,                         -- valor de cat_listas MOTIVO_ESPERA (FABRICANTE, PROVEEDOR, OTRA_AREA…)
  espera_responsable  text,
  espera_detalle      text,
  caso_fabricante     text,                         -- número del caso del fabricante (obligatorio en N3 / espera fabricante)
  eta                 timestamptz,
  -- Atención en sitio y cambios (2305-FOR-OPE §8–9)
  modalidad           text check (modalidad in ('REMOTA','EN_SITIO','MIXTA')),
  motivo_visita       text,
  despacho_en         timestamptz,
  llegada_en          timestamptz,
  actividad_programacion text,                      -- ACT-… de Programación
  orden_servicio      text,
  implica_cambio      boolean not null default false,
  cambio_detalle      jsonb,
  -- Solución y cierre (2305-FOR-OPE §10–11, campos de cierre 2313-CAT-OPE)
  solucion            text,
  causa               text,
  recomendaciones     text,
  pendientes          text,
  causa_raiz_id       int references public.cat_cierre(id),
  tipo_solucion_id    int references public.cat_cierre(id),
  nivel_resolvio_id   int references public.cat_cierre(id),
  alcance_id          int references public.cat_cierre(id),
  kb_id               int references public.cat_cierre(id),
  razon_cierre        text,
  razon_cancelacion   text,
  -- Tiempos y control (calculados en 0003)
  creado_en           timestamptz not null default now(),
  primera_respuesta_en timestamptz,
  resuelto_en         timestamptz,
  cerrado_en          timestamptz,
  cerrado_por         uuid references public.agentes(id),
  vence_respuesta     timestamptz,
  vence_resolucion    timestamptz,
  minutos_esperando   int not null default 0,       -- minutos hábiles en Esperando Cliente (único estado que pausa el SLA)
  esperando_desde     timestamptz,
  alerta_sla_en       timestamptz,                  -- cuándo se marcó el 75 %
  aviso_sin_asignar_en timestamptz,
  reaperturas         int not null default 0,
  ticket_origen       bigint references public.tickets(id),
  creado_por          uuid references auth.users(id),
  actualizado_en      timestamptz not null default now(),
  -- Reglas de integridad
  constraint caso_fabricante_obligatorio check (
    not (nivel = 'N3' or (estado = 'EN_ESPERA_INTERNA' and espera_motivo = 'FABRICANTE'))
    or coalesce(btrim(caso_fabricante), '') <> ''),
  constraint espera_interna_completa check (
    estado <> 'EN_ESPERA_INTERNA'
    or (espera_motivo is not null and coalesce(btrim(espera_responsable), '') <> '')),
  constraint cerrado_con_razon check (estado <> 'CERRADO' or razon_cierre is not null),
  constraint cancelado_con_razon check (estado <> 'CANCELADO' or razon_cancelacion is not null)
);
create index on public.tickets (empresa_id);
create index on public.tickets (estado);
create index on public.tickets (asignado_a);
create index on public.tickets (creado_en);

create table public.ticket_eventos (                -- historial inmutable
  id           bigint generated always as identity primary key,
  ticket_id    bigint not null references public.tickets(id),
  tipo         text not null check (tipo in ('CREADO','ESTADO','ASIGNACION','PRIORIDAD','CLASIFICACION','ESCALAMIENTO','COMENTARIO','NOTA_INTERNA','SISTEMA','ENCUESTA')),
  interno      boolean not null default false,       -- true: no lo ve el cliente
  de           text,
  a            text,
  texto        text,
  autor_user   uuid references auth.users(id),
  autor_nombre text,
  creado_en    timestamptz not null default now()
);
create index on public.ticket_eventos (ticket_id);

create table public.adjuntos (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   bigint not null references public.tickets(id),
  empresa_id  text not null references public.empresas(id),
  nombre      text not null,
  tipo_mime   text,
  tamano      bigint,
  ruta        text not null unique,                 -- empresa_id/ticket_id/archivo en el depósito «adjuntos»
  interno     boolean not null default false,
  subido_por  uuid references auth.users(id),
  creado_en   timestamptz not null default now()
);
create index on public.adjuntos (ticket_id);

-- ---------- Encuesta CSAT (2308-FOR-OPE, configurable y por versiones) ----------
create table public.encuesta_versiones (
  id            serial primary key,
  numero        int not null unique,
  estado        text not null default 'BORRADOR' check (estado in ('BORRADOR','VIGENTE','RETIRADA')),
  titulo        text not null,
  introduccion  text,
  publicada_en  timestamptz,
  publicada_por uuid references auth.users(id)
);
create unique index una_encuesta_vigente on public.encuesta_versiones (estado) where estado = 'VIGENTE';

create table public.encuesta_preguntas (
  id               serial primary key,
  version_id       int not null references public.encuesta_versiones(id),
  seccion          text not null,
  orden            int not null,
  texto            text not null,
  tipo             text not null check (tipo in ('PRECARGADO','ESCALA_1_5','OPCION','SI_NO','TEXTO')),
  opciones         jsonb,
  obligatoria      boolean not null default false,
  es_satisfaccion  boolean not null default false,   -- pregunta base del CSAT (no se puede quitar)
  alerta_si        jsonb                             -- valores que generan alerta (p. ej. [1,2] o ["No"])
);
create unique index una_satisfaccion_por_version on public.encuesta_preguntas (version_id) where es_satisfaccion;

create table public.encuesta_envios (
  id              uuid primary key default gen_random_uuid(),
  ticket_id       bigint not null unique references public.tickets(id),
  version_id      int not null references public.encuesta_versiones(id),
  contacto_id     uuid references public.contactos(id),
  token           uuid not null unique default gen_random_uuid(),   -- enlace único sin ingresar
  enviado_en      timestamptz,
  recordatorio_en timestamptz,
  vence_en        timestamptz,
  respondido_en   timestamptz,
  alerta          boolean not null default false
);
create table public.encuesta_respuestas (
  id           bigint generated always as identity primary key,
  envio_id     uuid not null references public.encuesta_envios(id),
  pregunta_id  int not null references public.encuesta_preguntas(id),
  valor_num    int,
  valor_texto  text,
  unique (envio_id, pregunta_id)
);

-- ---------- Notificaciones y auditoría ----------
create table public.notificaciones (
  id           bigint generated always as identity primary key,
  evento       text not null,
  ticket_id    bigint references public.tickets(id),
  destinatario text not null,
  asunto       text not null,
  cuerpo       text not null,
  estado       text not null default 'PENDIENTE' check (estado in ('PENDIENTE','ENVIADO','ERROR')),
  intentos     int not null default 0,
  error        text,
  creado_en    timestamptz not null default now(),
  enviado_en   timestamptz
);
create index on public.notificaciones (estado);

create table public.auditoria (
  id        bigint generated always as identity primary key,
  tabla     text not null,
  registro  text,
  accion    text not null,
  antes     jsonb,
  despues   jsonb,
  usuario   uuid,
  creado_en timestamptz not null default now()
);

-- =====================================================================
-- Funciones de rol (las leen las reglas RLS)
-- =====================================================================
create or replace function public.es_agente() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agentes a where a.user_id = auth.uid() and a.estado = 'ACTIVO');
$$;
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agentes a where a.user_id = auth.uid() and a.estado = 'ACTIVO' and a.rol = 'ADMIN');
$$;
create or replace function public.mi_empresa() returns text
language sql stable security definer set search_path = '' as $$
  select c.empresa_id from public.contactos c where c.user_id = auth.uid() and c.estado = 'ACTIVO';
$$;
create or replace function public.mi_contacto() returns uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.contactos c where c.user_id = auth.uid() and c.estado = 'ACTIVO';
$$;
revoke execute on function public.es_agente(), public.es_admin(), public.mi_empresa(), public.mi_contacto() from public, anon;
grant execute on function public.es_agente(), public.es_admin(), public.mi_empresa(), public.mi_contacto() to authenticated;

-- El historial no se modifica ni se borra
create or replace function public.historial_inmutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'El historial del ticket no se puede modificar ni borrar';
end $$;
create trigger ticket_eventos_inmutable before update or delete on public.ticket_eventos
  for each row execute function public.historial_inmutable();
create trigger encuesta_respuestas_inmutable before update or delete on public.encuesta_respuestas
  for each row execute function public.historial_inmutable();

-- =====================================================================
-- RLS: activa en todas las tablas
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['empresas','sedes','contactos','agentes','cat_categorias','cat_subcategorias','cat_tipologias',
    'cat_cierre','cat_listas','parametros','sla_politicas','sla_contrato','festivos','rotacion_oficina','tickets',
    'ticket_eventos','adjuntos','encuesta_versiones','encuesta_preguntas','encuesta_envios','encuesta_respuestas',
    'notificaciones','auditoria'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Empresas y sedes: el agente ve todo; el contacto solo su empresa. Escribe el administrador (y la sincronización).
create policy empresas_leer on public.empresas for select to authenticated using (public.es_agente() or id = public.mi_empresa());
create policy empresas_admin on public.empresas for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy sedes_leer on public.sedes for select to authenticated using (public.es_agente() or empresa_id = public.mi_empresa());
create policy sedes_admin on public.sedes for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Contactos: el agente ve todos; el contacto solo su propio registro. Escribe el administrador.
create policy contactos_leer on public.contactos for select to authenticated using (public.es_agente() or user_id = auth.uid());
create policy contactos_admin on public.contactos for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Agentes: solo personal de IC. Escribe el administrador.
create policy agentes_leer on public.agentes for select to authenticated using (public.es_agente());
create policy agentes_admin on public.agentes for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Catálogos: los lee todo usuario con sesión (cliente y agente); los cambia el administrador.
do $$
declare t text;
begin
  foreach t in array array['cat_categorias','cat_subcategorias','cat_tipologias','cat_cierre','cat_listas'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.es_agente() or public.mi_empresa() is not null)', t || '_leer', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.es_admin()) with check (public.es_admin())', t || '_admin', t);
  end loop;
  -- Configuración interna: solo personal de IC
  foreach t in array array['parametros','sla_politicas','sla_contrato','festivos','rotacion_oficina'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.es_agente())', t || '_leer', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.es_admin()) with check (public.es_admin())', t || '_admin', t);
  end loop;
end $$;

-- Tickets
create policy tickets_leer on public.tickets for select to authenticated
  using (public.es_agente() or empresa_id = public.mi_empresa());
create policy tickets_crear_agente on public.tickets for insert to authenticated
  with check (public.es_agente());
create policy tickets_crear_cliente on public.tickets for insert to authenticated
  with check (empresa_id = public.mi_empresa() and contacto_id = public.mi_contacto() and canal = 'APP' and estado = 'ABIERTO' and asignado_a is null);
create policy tickets_actualizar_agente on public.tickets for update to authenticated
  using (public.es_agente()) with check (public.es_agente());
-- El cliente no actualiza el ticket directamente: confirma u observa con funciones controladas (0003).

-- Historial: el cliente ve lo no interno de su empresa y solo agrega comentarios.
create policy eventos_leer on public.ticket_eventos for select to authenticated
  using (public.es_agente() or (not interno and exists (select 1 from public.tickets t where t.id = ticket_id and t.empresa_id = public.mi_empresa())));
create policy eventos_agente on public.ticket_eventos for insert to authenticated
  with check (public.es_agente() and autor_user = auth.uid());
create policy eventos_cliente on public.ticket_eventos for insert to authenticated
  with check (tipo = 'COMENTARIO' and not interno and autor_user = auth.uid()
    and exists (select 1 from public.tickets t where t.id = ticket_id and t.empresa_id = public.mi_empresa()));

-- Adjuntos: mismas reglas que el historial.
create policy adjuntos_leer on public.adjuntos for select to authenticated
  using (public.es_agente() or (not interno and empresa_id = public.mi_empresa()));
create policy adjuntos_agente on public.adjuntos for insert to authenticated
  with check (public.es_agente() and subido_por = auth.uid());
create policy adjuntos_cliente on public.adjuntos for insert to authenticated
  with check (not interno and subido_por = auth.uid() and empresa_id = public.mi_empresa()
    and exists (select 1 from public.tickets t where t.id = ticket_id and t.empresa_id = public.mi_empresa()));

-- Encuesta: la arma el administrador; el cliente responde por el enlace único (función del servidor), sin sesión.
create policy enc_versiones_leer on public.encuesta_versiones for select to authenticated using (public.es_agente());
create policy enc_versiones_admin on public.encuesta_versiones for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy enc_preguntas_leer on public.encuesta_preguntas for select to authenticated using (public.es_agente());
create policy enc_preguntas_admin on public.encuesta_preguntas for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy enc_envios_leer on public.encuesta_envios for select to authenticated using (public.es_agente());
create policy enc_respuestas_leer on public.encuesta_respuestas for select to authenticated using (public.es_agente());

-- Notificaciones y auditoría: solo lectura del administrador; las escriben funciones del servidor.
create policy notificaciones_leer on public.notificaciones for select to authenticated using (public.es_admin());
create policy auditoria_leer on public.auditoria for select to authenticated using (public.es_admin());

-- =====================================================================
-- Permisos de la API (solo usuarios con sesión; RLS decide qué filas)
-- =====================================================================
grant select on public.empresas, public.sedes, public.contactos, public.agentes, public.cat_categorias, public.cat_subcategorias,
  public.cat_tipologias, public.cat_cierre, public.cat_listas, public.parametros, public.sla_politicas, public.sla_contrato,
  public.festivos, public.rotacion_oficina, public.tickets, public.ticket_eventos, public.adjuntos, public.encuesta_versiones,
  public.encuesta_preguntas, public.encuesta_envios, public.encuesta_respuestas, public.notificaciones, public.auditoria to authenticated;
grant insert, update, delete on public.empresas, public.sedes, public.contactos, public.agentes, public.cat_categorias,
  public.cat_subcategorias, public.cat_tipologias, public.cat_cierre, public.cat_listas, public.parametros, public.sla_politicas,
  public.sla_contrato, public.festivos, public.rotacion_oficina, public.encuesta_versiones, public.encuesta_preguntas to authenticated;
grant insert, update on public.tickets to authenticated;
grant insert on public.ticket_eventos, public.adjuntos to authenticated;
grant usage on all sequences in schema public to authenticated;

-- =====================================================================
-- Depósito privado de adjuntos: ruta = empresa_id/ticket_id/archivo
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('adjuntos', 'adjuntos', false, null)
on conflict (id) do nothing;

create policy adjuntos_obj_leer on storage.objects for select to authenticated
  using (bucket_id = 'adjuntos' and (public.es_agente() or (
    (storage.foldername(name))[1] = public.mi_empresa()
    and exists (select 1 from public.adjuntos x where x.ruta = name and not x.interno and x.empresa_id = public.mi_empresa()))));
create policy adjuntos_obj_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'adjuntos' and (public.es_agente() or (
    (storage.foldername(name))[1] = public.mi_empresa()
    and exists (select 1 from public.tickets t where t.id::text = (storage.foldername(name))[2] and t.empresa_id = public.mi_empresa()))));
