-- 0010 · Esquema «demo»: histórico FICTICIO para probar reportes e indicadores (pedido de Martín, 18 dic 2026)
-- Vive aparte de los datos reales (esquema public). Empresas, contactos, casos y encuestas son inventados.
-- Se llena con supabase/demo/generar_historico.sql y se puede borrar entero (drop schema demo cascade) con autorización.
-- Solo lo lee el personal de IC (es_agente). La API de Supabase no publica este esquema hasta que se agregue en
-- Settings › Data API › Exposed schemas.

create schema if not exists demo;
comment on schema demo is 'Histórico ficticio de la Mesa de Ayuda para pruebas de reportes. No son datos reales.';

create table demo.empresas (
  id              text primary key,
  razon_social    text not null,
  nit             text,
  ciudad          text not null,
  sector          text,
  tecnico_default text,
  cobertura       text not null default 'ESTANDAR'
);
create table demo.contactos (
  id          int primary key,
  empresa_id  text not null references demo.empresas(id),
  nombres     text not null,
  apellidos   text not null,
  email       text not null,
  cargo       text
);
create table demo.agentes (
  id      text primary key,
  nombre  text not null,
  rol     text not null default 'AGENTE'
);
create table demo.tickets (
  id                 int primary key,
  empresa_id         text not null references demo.empresas(id),
  contacto_id        int references demo.contactos(id),
  canal              text not null,
  linea              text,
  equipo_servicio    text,
  asunto             text,
  tipo               text not null,
  categoria          text,
  subcategoria       text,
  tipologia_id       int,
  impacto            text,
  urgencia           text,
  prioridad          text,
  nivel              text not null,
  modalidad          text,
  incidente_mayor    boolean not null default false,
  estado             text not null,
  asignado_a         text references demo.agentes(id),
  creado_en          timestamptz not null,
  -- duraciones en minutos hábiles (horario de soporte), usadas para calcular las fechas
  min_respuesta      int,
  min_resolucion     int,
  min_pausa          int not null default 0,
  min_cierre         int,
  primera_respuesta_en timestamptz,
  resuelto_en        timestamptz,
  cerrado_en         timestamptz,
  sla_respuesta_min  int,
  sla_resolucion_min int,
  vence_respuesta    timestamptz,
  vence_resolucion   timestamptz,
  cumple_respuesta   boolean,
  cumple_resolucion  boolean,
  reaperturas        int not null default 0,
  razon_cierre       text,
  razon_cancelacion  text,
  causa_raiz_id      int,
  tipo_solucion_id   int,
  nivel_resolvio_id  int,
  alcance_id         int
);
create index on demo.tickets (creado_en);
create index on demo.tickets (empresa_id);
create index on demo.tickets (asignado_a);
create table demo.encuesta_envios (
  id            int primary key,
  ticket_id     int not null references demo.tickets(id),
  contacto_id   int references demo.contactos(id),
  enviado_en    timestamptz not null,
  vence_en      timestamptz not null,
  respondido_en timestamptz
);
create index on demo.encuesta_envios (ticket_id);
create table demo.encuesta_respuestas (
  envio_id     int not null references demo.encuesta_envios(id),
  pregunta_id  int not null,          -- public.encuesta_preguntas (CSAT v1, 2308-FOR-OPE)
  valor_num    int,
  valor_texto  text,
  primary key (envio_id, pregunta_id)
);

do $$
declare t text;
begin
  foreach t in array array['empresas','contactos','agentes','tickets','encuesta_envios','encuesta_respuestas'] loop
    execute format('alter table demo.%I enable row level security', t);
    execute format('create policy %I on demo.%I for select to authenticated using (public.es_agente())', t || '_leer', t);
  end loop;
end $$;
grant usage on schema demo to authenticated;
grant select on all tables in schema demo to authenticated;
revoke all on schema demo from anon;
