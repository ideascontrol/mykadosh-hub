-- 0011 · Indicadores de la Mesa de Ayuda (2312-MAN-OPE §10.1, indicadores de 2300-MAN-OPE §19)
-- public.indicadores(p jsonb): calcula el tablero con filtros por periodo, empresa, línea, técnico y prioridad.
-- public.indicadores_casos(p jsonb): la lista de casos detrás del tablero (paginada).
-- p.fuente = 'demo' (histórico ficticio, esquema demo) o 'real' (tickets reales). security invoker: aplica la
-- seguridad por filas (solo el personal de IC ve los datos).
--   Cumplimiento del SLA de resolución = cerrados dentro del SLA ÷ cerrados (meta ≥ 95 %).
--   Cumplimiento del SLA de respuesta  = casos con primera respuesta dentro del SLA ÷ casos con primera respuesta.
--   Tiempos en minutos hábiles (horario de soporte); la resolución no cuenta el tiempo en pausa.
--   Resolución en N1 = cerrados resueltos por N1 ÷ cerrados (meta ≥ 70 %). CSAT = promedio de la pregunta de
--   satisfacción general (meta ≥ 4,5); satisfechos = respuestas 4 o 5 ÷ respuestas.

create or replace function public.ind_base(p jsonb)
returns table (id bigint, creado_en timestamptz, mes date, empresa_id text, empresa text, linea text, categoria text, subcategoria text,
               sub_nombre text, tipologia text, prioridad text, nivel text, estado text, agente_id text, agente text,
               min_resp int, min_resol int, min_espera int, cumple_resp boolean, cumple_resol boolean, reaperturas int,
               razon_cierre text, causa_raiz text, tipo_solucion text, encuesta boolean, respondida boolean, csat int, asunto text)
language sql stable security invoker set search_path = public, demo as $$
  with prm as (
    select coalesce(p ->> 'fuente', 'demo') as fuente,
           coalesce(nullif(p ->> 'desde', '')::date, date '1900-01-01') as desde,
           coalesce(nullif(p ->> 'hasta', '')::date, date '2999-12-31') as hasta,
           nullif(p ->> 'empresa', '') as empresa, nullif(p ->> 'linea', '') as linea,
           nullif(p ->> 'agente', '') as agente, nullif(p ->> 'prioridad', '') as prioridad
  ),
  todo as (
    select t.id::bigint as id, t.creado_en, t.empresa_id, e.razon_social as empresa, t.linea, t.categoria, t.subcategoria, s.nombre as sub_nombre,
           tp.nombre as tipologia, t.prioridad, t.nivel, t.estado, t.asignado_a as agente_id, a.nombre as agente,
           t.min_respuesta as min_resp, t.min_resolucion as min_resol, t.min_pausa as min_espera,
           t.cumple_respuesta as cumple_resp, t.cumple_resolucion as cumple_resol, t.reaperturas, t.razon_cierre,
           cr.opcion as causa_raiz, ts.opcion as tipo_solucion, (en.id is not null) as encuesta, (en.respondido_en is not null) as respondida,
           (select r.valor_num from demo.encuesta_respuestas r where r.envio_id = en.id and r.pregunta_id = 7) as csat, t.asunto
      from demo.tickets t
      join demo.empresas e on e.id = t.empresa_id
      left join demo.agentes a on a.id = t.asignado_a
      left join public.cat_subcategorias s on s.codigo = t.subcategoria
      left join public.cat_tipologias tp on tp.id = t.tipologia_id
      left join public.cat_cierre cr on cr.id = t.causa_raiz_id
      left join public.cat_cierre ts on ts.id = t.tipo_solucion_id
      left join demo.encuesta_envios en on en.ticket_id = t.id
     where (select fuente from prm) = 'demo'
    union all
    select t.id, t.creado_en, t.empresa_id, e.razon_social, t.linea, t.categoria, t.subcategoria, s.nombre, tp.nombre,
           t.prioridad, t.nivel, t.estado, t.asignado_a::text, a.nombre,
           case when t.primera_respuesta_en is not null then public.minutos_habiles(t.creado_en, t.primera_respuesta_en) end,
           case when t.resuelto_en is not null then greatest(0, public.minutos_habiles(t.creado_en, t.resuelto_en) - t.minutos_esperando) end,
           t.minutos_esperando,
           case when t.primera_respuesta_en is not null and t.vence_respuesta is not null then t.primera_respuesta_en <= t.vence_respuesta end,
           case when t.resuelto_en is not null and t.vence_resolucion is not null then t.resuelto_en <= t.vence_resolucion end,
           t.reaperturas, t.razon_cierre, cr.opcion, ts.opcion, (en.id is not null), (en.respondido_en is not null),
           (select r.valor_num from public.encuesta_respuestas r join public.encuesta_preguntas q on q.id = r.pregunta_id and q.es_satisfaccion
             where r.envio_id = en.id limit 1), t.asunto
      from public.tickets t
      join public.empresas e on e.id = t.empresa_id
      left join public.agentes a on a.id = t.asignado_a
      left join public.cat_subcategorias s on s.codigo = t.subcategoria
      left join public.cat_tipologias tp on tp.id = t.tipologia_id
      left join public.cat_cierre cr on cr.id = t.causa_raiz_id
      left join public.cat_cierre ts on ts.id = t.tipo_solucion_id
      left join lateral (select x.id, x.respondido_en from public.encuesta_envios x where x.ticket_id = t.id order by x.enviado_en desc limit 1) en on true
     where (select fuente from prm) = 'real'
  )
  select x.id, x.creado_en, date_trunc('month', x.creado_en at time zone 'America/Bogota')::date, x.empresa_id, x.empresa, x.linea,
         x.categoria, x.subcategoria, x.sub_nombre, x.tipologia, x.prioridad, x.nivel, x.estado, x.agente_id, x.agente,
         x.min_resp, x.min_resol, x.min_espera, x.cumple_resp, x.cumple_resol, x.reaperturas, x.razon_cierre,
         x.causa_raiz, x.tipo_solucion, x.encuesta, x.respondida, x.csat, x.asunto
    from todo x cross join prm
   where (x.creado_en at time zone 'America/Bogota')::date between prm.desde and prm.hasta
     and (prm.empresa is null or x.empresa_id = prm.empresa)
     and (prm.linea is null or x.linea = prm.linea)
     and (prm.agente is null or x.agente_id = prm.agente)
     and (prm.prioridad is null or x.prioridad = prm.prioridad);
$$;

create or replace function public.indicadores(p jsonb)
returns jsonb language sql stable security invoker set search_path = public, demo as $$
  with f as materialized (select * from public.ind_base(p)),
  c as materialized (select * from f where estado = 'CERRADO')
  select jsonb_build_object(
    'kpis', jsonb_build_object(
      'total', (select count(*) from f),
      'cerrados', (select count(*) from c),
      'cancelados', (select count(*) from f where estado = 'CANCELADO'),
      'activos', (select count(*) from f where estado in ('ABIERTO','EN_PROGRESO','ESPERANDO_CLIENTE','EN_ESPERA_INTERNA','RESUELTO')),
      'cumple_resol', (select round(100.0 * avg(cumple_resol::int), 1) from c where cumple_resol is not null),
      'cumple_resp', (select round(100.0 * avg(cumple_resp::int), 1) from f where cumple_resp is not null),
      'prom_resp_min', (select round(avg(min_resp)) from f where min_resp is not null),
      'prom_resol_min', (select round(avg(min_resol)) from c where min_resol is not null),
      'n1', (select round(100.0 * avg((nivel = 'N1')::int), 1) from c),
      'reabiertos', (select round(100.0 * avg((reaperturas > 0)::int), 1) from c),
      'falta_respuesta', (select round(100.0 * avg((razon_cierre = 'Falta de respuesta del cliente')::int), 1) from c),
      'prom_espera_min', (select round(avg(min_espera)) from c),
      'n3', (select count(*) from f where nivel = 'N3'),
      'encuestas', (select count(*) from f where encuesta),
      'respondidas', (select count(*) from f where respondida),
      'tasa_encuesta', (select round(100.0 * count(*) filter (where respondida) / nullif(count(*) filter (where encuesta), 0), 1) from f),
      'csat', (select round(avg(csat), 2) from f where csat is not null),
      'satisfechos', (select round(100.0 * avg((csat >= 4)::int), 1) from f where csat is not null)),
    'por_mes', (select coalesce(jsonb_agg(jsonb_build_object('mes', mes, 'creados', n, 'cerrados', ce, 'cumple', cu, 'csat', cs) order by mes), '[]')
                  from (select mes, count(*) n, count(*) filter (where estado = 'CERRADO') ce,
                               round(100.0 * avg(cumple_resol::int) filter (where estado = 'CERRADO' and cumple_resol is not null), 1) cu,
                               round(avg(csat), 2) cs from f group by mes) m),
    'por_prioridad', (select coalesce(jsonb_agg(jsonb_build_object('k', prioridad, 'n', n, 'cerrados', ce, 'cumple_resol', cu, 'cumple_resp', cr, 'prom_resol', pr) order by o), '[]')
                  from (select prioridad, array_position(array['CRITICA','ALTA','MEDIA','BAJA'], prioridad) o, count(*) n,
                               count(*) filter (where estado = 'CERRADO') ce,
                               round(100.0 * avg(cumple_resol::int) filter (where estado = 'CERRADO' and cumple_resol is not null), 1) cu,
                               round(100.0 * avg(cumple_resp::int) filter (where cumple_resp is not null), 1) cr,
                               round(avg(min_resol) filter (where estado = 'CERRADO')) pr
                          from f where prioridad is not null group by prioridad) x),
    'por_tecnico', (select coalesce(jsonb_agg(jsonb_build_object('id', agente_id, 'k', agente, 'n', n, 'cerrados', ce, 'cumple_resol', cu, 'prom_resol', pr, 'csat', cs, 'n1', n1) order by n desc), '[]')
                  from (select agente_id, coalesce(agente, 'Sin asignar') agente, count(*) n, count(*) filter (where estado = 'CERRADO') ce,
                               round(100.0 * avg(cumple_resol::int) filter (where estado = 'CERRADO' and cumple_resol is not null), 1) cu,
                               round(avg(min_resol) filter (where estado = 'CERRADO')) pr, round(avg(csat), 2) cs,
                               round(100.0 * avg((nivel = 'N1')::int) filter (where estado = 'CERRADO'), 1) n1
                          from f group by agente_id, agente) x),
    'por_cliente', (select coalesce(jsonb_agg(jsonb_build_object('id', empresa_id, 'k', empresa, 'n', n, 'cumple_resol', cu, 'csat', cs) order by n desc), '[]')
                  from (select empresa_id, empresa, count(*) n,
                               round(100.0 * avg(cumple_resol::int) filter (where estado = 'CERRADO' and cumple_resol is not null), 1) cu, round(avg(csat), 2) cs
                          from f group by empresa_id, empresa order by count(*) desc limit 10) x),
    'por_categoria', (select coalesce(jsonb_agg(jsonb_build_object('k', coalesce(categoria, 'Sin clasificar'), 'n', n) order by n desc), '[]')
                  from (select categoria, count(*) n from f group by categoria) x),
    'por_subcategoria', (select coalesce(jsonb_agg(jsonb_build_object('k', coalesce(subcategoria || ' · ' || sub_nombre, 'Sin clasificar'), 'n', n) order by n desc), '[]')
                  from (select subcategoria, sub_nombre, count(*) n from f group by subcategoria, sub_nombre order by count(*) desc limit 10) x),
    'por_tipologia', (select coalesce(jsonb_agg(jsonb_build_object('k', coalesce(tipologia, 'Sin clasificar'), 'n', n) order by n desc), '[]')
                  from (select tipologia, count(*) n from f group by tipologia order by count(*) desc limit 10) x),
    'causa_raiz', (select coalesce(jsonb_agg(jsonb_build_object('k', causa_raiz, 'n', n) order by n desc), '[]')
                  from (select causa_raiz, count(*) n from c where causa_raiz is not null group by causa_raiz) x),
    'tipo_solucion', (select coalesce(jsonb_agg(jsonb_build_object('k', tipo_solucion, 'n', n) order by n desc), '[]')
                  from (select tipo_solucion, count(*) n from c where tipo_solucion is not null group by tipo_solucion) x),
    'csat_dist', (select coalesce(jsonb_agg(jsonb_build_object('k', csat, 'n', n) order by csat desc), '[]')
                  from (select csat, count(*) n from f where csat is not null group by csat) x),
    'opciones', jsonb_build_object(
      'empresas', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'k', k) order by k), '[]') from (select distinct empresa_id id, empresa k from public.ind_base(jsonb_build_object('fuente', p ->> 'fuente'))) e),
      'agentes', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'k', k) order by k), '[]') from (select distinct agente_id id, agente k from public.ind_base(jsonb_build_object('fuente', p ->> 'fuente')) where agente_id is not null) a),
      'rango', (select jsonb_build_object('desde', min((creado_en at time zone 'America/Bogota')::date), 'hasta', max((creado_en at time zone 'America/Bogota')::date)) from public.ind_base(jsonb_build_object('fuente', p ->> 'fuente'))))
  );
$$;

create or replace function public.indicadores_casos(p jsonb)
returns jsonb language sql stable security invoker set search_path = public, demo as $$
  with f as materialized (
    select * from public.ind_base(p) b
     where (nullif(p ->> 'q', '') is null or (b.id::text || ' ' || b.empresa || ' ' || coalesce(b.tipologia, '') || ' ' || coalesce(b.agente, '')) ilike '%' || (p ->> 'q') || '%')
       and (nullif(p ->> 'estado', '') is null or b.estado = p ->> 'estado')
       and (nullif(p ->> 'cumple', '') is null or b.cumple_resol = (p ->> 'cumple')::boolean))
  select jsonb_build_object('total', (select count(*) from f),
    'filas', (select coalesce(jsonb_agg(to_jsonb(x) order by x.creado_en desc), '[]') from (
      select id, creado_en, empresa, linea, subcategoria, tipologia, prioridad, nivel, estado, agente, min_resp, min_resol, min_espera,
             cumple_resp, cumple_resol, razon_cierre, causa_raiz, tipo_solucion, csat, respondida
        from f order by creado_en desc
       limit least(coalesce((p ->> 'limite')::int, 50), 200) offset coalesce((p ->> 'desde_fila')::int, 0)) x));
$$;

revoke all on function public.ind_base(jsonb), public.indicadores(jsonb), public.indicadores_casos(jsonb) from public, anon;
grant execute on function public.ind_base(jsonb), public.indicadores(jsonb), public.indicadores_casos(jsonb) to authenticated;
