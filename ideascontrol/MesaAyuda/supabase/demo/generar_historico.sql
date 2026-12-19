-- Mesa de Ayuda IC · histórico FICTICIO de 6 meses (esquema demo, 0010_esquema_demo.sql)
-- Pedido de Martín (18 dic 2026): datos inventados para empezar a ver reportes. NO son clientes ni casos reales.
-- - 18 jun a 18 dic 2026. Días hábiles: 10 a 20 casos; fines de semana y festivos: 0 a 2 (reportes que llegan igual).
-- - Tipologías, prioridades (matriz 2300-MAN-OPE) y SLA (2302-ACU-OPE) tomados del catálogo real de la base.
-- - Tiempos en minutos hábiles con el horario y festivos reales (public.sumar_minutos_habiles).
-- - ~12 % de respuestas y ~18 % de resoluciones fuera del SLA; pausas, reaperturas, cancelados y casos aún abiertos.
-- - Encuesta CSAT v1 a cada caso cerrado; responde ~25 %. Calificación peor cuando el caso venció.
-- Se puede volver a generar: borra y llena de nuevo las tablas de demo (misma semilla = mismos datos).

truncate demo.encuesta_respuestas, demo.encuesta_envios, demo.tickets, demo.contactos, demo.empresas, demo.agentes;
select setseed(0.1842);   -- las respuestas de la encuesta se generaron con setseed(0.2718) tras una corrección

insert into demo.agentes (id, nombre, rol) values
  ('MM', 'Martín Molina', 'ADMIN'), ('AN', 'Andrés', 'AGENTE'), ('DA', 'David', 'AGENTE'), ('JP', 'Juan Pablo', 'AGENTE'), ('LE', 'Leonardo', 'AGENTE');

insert into demo.empresas (id, razon_social, nit, ciudad, sector, tecnico_default, cobertura)
select 'DEMO-' || lpad(o::text, 2, '0'), n, (900100000 + o * 7919)::text || '-' || (o % 10), c, s,
       (array['AN','DA','JP','LE'])[1 + (o % 4)], case when o % 7 = 0 then 'EXTENDIDA' else 'ESTANDAR' end
from unnest(
  array['LOGÍSTICA ANDINA DEL NORTE S.A.S.','ALIMENTOS LA SABANA REAL S.A.','CONFECCIONES TEJIDOS DEL VALLE S.A.S.','CLÍNICA SANTA MÓNICA DEL CAFÉ S.A.S.',
        'TRANSPORTES RÁPIDO CARIBE S.A.','SUPERMERCADOS DON EMILIO S.A.S.','FLORES DE LA SABANA EXPORT S.A.S.','METALMECÁNICA INDUSTRIAL ANTIOQUEÑA S.A.',
        'SEGURIDAD PRIVADA ESCUDO VERDE LTDA.','CALL CENTER CONEXIÓN TOTAL S.A.S.','HOTEL PLAZA COLONIAL S.A.S.','EMPAQUES Y CARTONES DEL PACÍFICO S.A.',
        'CONSTRUCTORA HORIZONTE URBANO S.A.S.','LABORATORIOS VIDA SANA S.A.','DISTRIBUIDORA FERRETERA EL TORNILLO S.A.S.','COLEGIO CAMPESTRE LOS ALPES',
        'AVÍCOLA EL GRANERO S.A.S.','TEXTILES MODA ANDINA S.A.','PLÁSTICOS INDUSTRIALES DEL SUR S.A.S.','RESTAURANTES SABOR CRIOLLO S.A.S.',
        'AGROINDUSTRIAL PALMAS DEL LLANO S.A.','SERVICIOS DE ASEO BRILLANTE S.A.S.','CONCESIONARIO MOTORES DEL CENTRO S.A.','IMPRESOS Y LITOGRAFÍA NACIONAL S.A.S.',
        'LÁCTEOS LA PRADERA S.A.S.','CENTRO LOGÍSTICO PUERTO SECO S.A.','UNIVERSIDAD TECNOLÓGICA DEL EJE','CEMENTOS Y AGREGADOS LA ROCA S.A.S.',
        'CADENA DE FARMACIAS SALUD YA S.A.S.','BEBIDAS REFRESCANTES TROPICAL S.A.','MUEBLES Y DISEÑO CASA VIVA S.A.S.','MINERA CERRO AZUL S.A.S.',
        'PANIFICADORA EL TRIGAL S.A.S.','ENERGÍA SOLAR DEL CARIBE S.A.S.','CONFITERÍA DULCE HOGAR S.A.','ASEGURADORA CONFIANZA PLENA S.A.',
        'CURTIEMBRES DEL ORIENTE S.A.S.','OPERADOR PORTUARIO BAHÍA S.A.','CÁRNICOS EL REBAÑO S.A.S.','TECNOLOGÍA Y SOFTWARE INNOVA S.A.S.'],
  array['Bogotá','Bogotá','Cali','Manizales','Barranquilla','Medellín','Chía','Medellín','Bogotá','Bogotá','Cartagena','Buenaventura','Bucaramanga','Bogotá',
        'Pereira','Medellín','Bucaramanga','Medellín','Cali','Bogotá','Villavicencio','Barranquilla','Bogotá','Bogotá','Tunja','Funza','Pereira','Sogamoso',
        'Cali','Barranquilla','Itagüí','Medellín','Bogotá','Santa Marta','Cali','Bogotá','Cúcuta','Cartagena','Montería','Medellín'],
  array['Logística','Alimentos','Textil','Salud','Transporte','Comercio','Agroindustria','Manufactura','Seguridad','BPO','Hotelería','Manufactura',
        'Construcción','Farmacéutico','Comercio','Educación','Agroindustria','Textil','Manufactura','Restaurantes','Agroindustria','Servicios','Automotriz','Manufactura',
        'Alimentos','Logística','Educación','Construcción','Comercio','Alimentos','Manufactura','Minería','Alimentos','Energía','Alimentos','Seguros',
        'Manufactura','Logística','Alimentos','Tecnología']
) with ordinality as x(n, c, s, o);

-- Contactos por empresa (nombres inventados; dominio .demo). Con esta semilla quedan 4 por empresa.
insert into demo.contactos (id, empresa_id, nombres, apellidos, email, cargo)
select row_number() over (order by e.id, g), e.id, nm, ap,
       lower(translate(split_part(nm, ' ', 1) || '.' || split_part(ap, ' ', 1), 'ÁÉÍÓÚáéíóúÑñ', 'AEIOUaeiouNn')) || '@' ||
       lower(translate(regexp_replace(split_part(e.razon_social, ' ', 1) || split_part(e.razon_social, ' ', 2), '[^A-Za-zÁÉÍÓÚÑ]', '', 'g'), 'ÁÉÍÓÚÑ', 'AEIOUN')) || '.demo',
       (array['Jefe de Gestión Humana','Analista de Nómina','Coordinador de TI','Director Administrativo','Auxiliar de Nómina','Jefe de Operaciones'])[1 + floor(random() * 6)::int]
from demo.empresas e
cross join lateral generate_series(1, 1 + floor(random() * 4)::int) g
cross join lateral (select (array['Laura','Carlos','Diana','Andrés Felipe','Paola','Jorge','Natalia','Sebastián','Catalina','Felipe','Juliana','Ricardo','Marcela','Óscar','Valentina','Camilo','Sandra','Mauricio','Ángela','Hernán'])[1 + floor(random() * 20)::int] nm,
                           (array['Gómez Ruiz','Restrepo Díaz','Martínez Rojas','Herrera Castaño','López Patiño','Ramírez Ortiz','Cárdenas Mejía','Suárez Vargas','Ospina Torres','Moreno Pardo','Quintero Salazar','Zapata Rendón','Ríos Cifuentes','Pérez Londoño','Jiménez Arango'])[1 + floor(random() * 15)::int] ap where g > 0 and e.id is not null) n;

do $$
declare
  m jsonb := public.cfg('matriz_prioridad');
  emp text[] := array(select id from demo.empresas order by id);
  d date; n int; k int; i int := 0;
  creado timestamptz; e text; cat text; sub text; tip int; v_tipo text; imp text; urg text; pri text;
  sr int; ss int; tec text; niv text; canc boolean; razon text; mc int; mr int; ms int; mp int;
  causa int; sol int; r double precision;
begin
  for d in select g::date from generate_series(date '2026-06-18', date '2026-12-18', interval '1 day') g loop
    n := case when public.es_habil(d) then 10 + floor(random() * 11)::int else floor(random() * 3)::int end;
    for k in 1..n loop
      r := random();
      creado := ((d + case when public.es_habil(d) and r < 0.88 then time '07:00' + (random() * interval '11 hours')
                           else time '00:00' + (random() * interval '24 hours') end) at time zone 'America/Bogota');
      if creado > now() then continue; end if;
      i := i + 1;
      e := emp[1 + floor(power(random(), 1.5) * array_length(emp, 1))::int];     -- unos clientes reportan más que otros
      r := random();
      cat := case when r < 0.40 then 'BIO' when r < 0.90 then 'SW' else 'GEN' end;
      select s.codigo into sub from public.cat_subcategorias s where s.categoria = cat and s.activo order by random() limit 1;
      select t.id into tip from public.cat_tipologias t where t.subcategoria = sub and t.activo order by random() limit 1;
      v_tipo := case when cat = 'GEN' then (case when random() < 0.8 then 'SOLICITUD' else 'INCIDENTE' end)
                   else (case when random() < 0.82 then 'INCIDENTE' else 'SOLICITUD' end) end;
      r := random(); imp := case when r < 0.15 then 'ALTO' when r < 0.60 then 'MEDIO' else 'BAJO' end;
      r := random(); urg := case when r < 0.20 then 'ALTA' when r < 0.70 then 'MEDIA' else 'BAJA' end;
      pri := m -> imp ->> urg;
      if v_tipo = 'SOLICITUD' and pri = 'CRITICA' then pri := 'ALTA'; end if;
      select p.respuesta_min, p.resolucion_min into sr, ss from public.sla_politicas p where p.tipo = v_tipo and p.prioridad = pri;
      r := random();
      tec := case when r < 0.03 then 'MM' when r < 0.73 then (select tecnico_default from demo.empresas where id = e)
                  else (array['AN','DA','JP','LE'])[1 + floor(random() * 4)::int] end;
      r := random(); niv := case when r < 0.60 then 'N1' when r < 0.92 or cat <> 'SW' then 'N2' else 'N3' end;
      canc := random() < 0.04;
      mr := case when random() < 0.12 then round(sr * (1.05 + random() * 1.5)) else greatest(5, round(sr * (0.08 + random() * 0.82))) end;
      ms := case when random() < 0.18 then round(ss * (1.05 + random() * 1.2)) else round(ss * (0.12 + random() * 0.80)) end;
      if niv = 'N3' then ms := round(ms * (1.3 + random())); end if;
      ms := greatest(ms, mr + 10);
      mp := case when random() < 0.30 then 30 + floor(random() * 900)::int else 0 end;
      r := random();
      razon := case when canc then null when r < 0.45 then 'Solución confirmada por el cliente'
                    when r < 0.90 then 'Solución aplicada sin observaciones en 3 días hábiles' else 'Falta de respuesta del cliente' end;
      mc := case when razon = 'Solución confirmada por el cliente' then 20 + floor(random() * 520)::int
                 when razon is not null then 1620 else null end;
      causa := case cat when 'BIO' then (array[4,4,4,8,8,1,2])[1 + floor(random() * 7)::int]
                        when 'SW' then (array[1,1,2,2,3,3,5,6,7])[1 + floor(random() * 9)::int]
                        else (array[1,7,7,3])[1 + floor(random() * 4)::int] end;
      sol := case causa when 1 then 9 when 2 then 10 when 3 then 11 when 4 then (array[12,12,13])[1 + floor(random() * 3)::int]
                        when 5 then 14 when 6 then (array[10,11,14])[1 + floor(random() * 3)::int] when 7 then (array[9,15])[1 + floor(random() * 2)::int]
                        else (array[9,13,15])[1 + floor(random() * 3)::int] end;
      insert into demo.tickets (id, empresa_id, contacto_id, canal, linea, equipo_servicio, asunto, tipo, categoria, subcategoria, tipologia_id,
        impacto, urgencia, prioridad, nivel, modalidad, incidente_mayor, estado, asignado_a, creado_en,
        min_respuesta, min_resolucion, min_pausa, min_cierre, sla_respuesta_min, sla_resolucion_min, reaperturas,
        razon_cierre, razon_cancelacion, causa_raiz_id, tipo_solucion_id, nivel_resolvio_id, alcance_id)
      values (i, e, (select c.id from demo.contactos c where c.empresa_id = e order by random() limit 1),
        (array['APP','APP','APP','APP','APP','APP','CORREO','CORREO','CORREO','CORREO','TELEFONO','TELEFONO','TELEFONO','WHATSAPP','WHATSAPP'])[1 + floor(random() * 15)::int],
        case cat when 'BIO' then 'Hardware' when 'SW' then 'Software' else 'Otro' end,
        case cat when 'BIO' then 'Biométrico' when 'SW' then 'Plataforma T&A' else 'Otro' end,
        (select t.nombre from public.cat_tipologias t where t.id = tip), v_tipo, cat, sub, tip, imp, urg, pri, niv,
        case when cat = 'BIO' and random() < 0.35 then 'EN_SITIO' else 'REMOTA' end,
        pri = 'CRITICA' and random() < 0.3,
        case when canc then 'CANCELADO' else 'CERRADO' end, tec, creado,
        case when canc then null else mr end, case when canc then null else ms end, case when canc then 0 else mp end, mc, sr, ss,
        case when not canc and random() < 0.04 then 1 else 0 end,
        razon, case when canc then (array['Duplicado','Error de registro','Solicitud retirada','Fuera de alcance'])[1 + floor(random() * 4)::int] end,
        case when canc then null else causa end, case when canc then null else sol end,
        case when canc then null when niv = 'N1' then 16 when niv = 'N2' then 17 else 18 end,
        case when canc then null else (array[19,19,19,19,19,20,20,20,21,22])[1 + floor(random() * 10)::int] end);
    end loop;
  end loop;
end $$;

-- Fechas a partir de las duraciones hábiles
update demo.tickets set
  vence_respuesta  = public.sumar_minutos_habiles(creado_en, sla_respuesta_min),
  vence_resolucion = public.sumar_minutos_habiles(creado_en, sla_resolucion_min + min_pausa),
  primera_respuesta_en = case when min_respuesta is not null then public.sumar_minutos_habiles(creado_en, min_respuesta) end,
  resuelto_en = case when min_resolucion is not null then public.sumar_minutos_habiles(creado_en, min_resolucion + min_pausa) end,
  cumple_respuesta = min_respuesta <= sla_respuesta_min,
  cumple_resolucion = min_resolucion <= sla_resolucion_min;
update demo.tickets set cerrado_en = public.sumar_minutos_habiles(coalesce(resuelto_en, creado_en), coalesce(min_cierre, 30 + floor(random() * 500)::int));

-- Casos recientes que aún no terminan (según la fecha de hoy)
update demo.tickets set estado = 'EN_PROGRESO', primera_respuesta_en = null, resuelto_en = null, cerrado_en = null,
       cumple_respuesta = null, cumple_resolucion = null, razon_cierre = null, causa_raiz_id = null, tipo_solucion_id = null, nivel_resolvio_id = null, alcance_id = null
 where estado = 'CERRADO' and primera_respuesta_en > now();
update demo.tickets set estado = (array['EN_PROGRESO','EN_PROGRESO','ESPERANDO_CLIENTE','EN_ESPERA_INTERNA'])[1 + floor(random() * 4)::int],
       resuelto_en = null, cerrado_en = null, cumple_resolucion = null, razon_cierre = null, causa_raiz_id = null, tipo_solucion_id = null, nivel_resolvio_id = null, alcance_id = null
 where estado = 'CERRADO' and resuelto_en > now();
update demo.tickets set estado = 'RESUELTO', cerrado_en = null, razon_cierre = null where estado = 'CERRADO' and cerrado_en > now();
update demo.tickets set cerrado_en = null where estado = 'CANCELADO' and cerrado_en > now();
update demo.tickets set estado = 'ABIERTO', asignado_a = null where estado = 'EN_PROGRESO' and creado_en > now() - interval '3 hours' and random() < 0.4;

-- Los casos que no han tenido primera respuesta o solución no llevan esos tiempos
update demo.tickets set min_respuesta = null where primera_respuesta_en is null;
update demo.tickets set min_resolucion = null where resuelto_en is null;

-- Encuesta CSAT v1 (2308-FOR-OPE) a los casos cerrados; responde ~25 %
insert into demo.encuesta_envios (id, ticket_id, contacto_id, enviado_en, vence_en, respondido_en)
select row_number() over (order by t.cerrado_en), t.id, t.contacto_id, t.cerrado_en, t.cerrado_en + interval '5 days',
       case when random() < 0.25 then t.cerrado_en + (random() * interval '72 hours') end
  from demo.tickets t where t.estado = 'CERRADO';
update demo.encuesta_envios set respondido_en = null where respondido_en > now();

insert into demo.encuesta_respuestas (envio_id, pregunta_id, valor_num, valor_texto)
select e.id, q.pid, q.num, q.txt
  from demo.encuesta_envios e
  join demo.tickets t on t.id = e.ticket_id
  cross join lateral (select case when t.cumple_resolucion then
                                   (array[5,5,5,5,5,5,5,5,5,5,5,4,4,4,4,4,4,3,3,2])[1 + floor(random() * 20)::int]
                                 else (array[5,5,5,5,5,4,4,4,4,4,4,3,3,3,3,3,2,2,1,1])[1 + floor(random() * 20)::int] end as b
                       where e.id is not null) s      -- e.id evita que Postgres reutilice el valor aleatorio entre filas
  cross join lateral (select * from (values
    (7,  s.b, null::text),
    (8,  null, case when s.b >= 4 then (array['Atención rápida y amable','El técnico resolvió el problema en la primera visita','Buena comunicación durante el caso','Solucionaron sin afectar la operación','Explicaron claramente la causa'])[1 + floor(random() * 5)::int]
                    when s.b = 3 then (array['Se resolvió, pero tardó más de lo esperado','Tuvimos que insistir para tener respuesta','La solución fue parcial'])[1 + floor(random() * 3)::int]
                    else (array['El caso tardó demasiado','Nos tocó llamar varias veces','El problema volvió a presentarse','No nos informaron el avance'])[1 + floor(random() * 4)::int] end),
    (9,  least(5, greatest(1, s.b + case when t.cumple_respuesta then floor(random() * 2)::int else -1 - floor(random() * 2)::int end)), null),
    (10, least(5, greatest(1, s.b + case when t.cumple_resolucion then 0 else -1 end + floor(random() * 2)::int - floor(random() * 2)::int)), null),
    (11, least(5, greatest(1, s.b + floor(random() * 2)::int - floor(random() * 2)::int)), null),
    (12, least(5, greatest(1, s.b + floor(random() * 2)::int)), null),
    (13, least(5, greatest(1, s.b + floor(random() * 2)::int - floor(random() * 2)::int)), null),
    (14, null, case when s.b >= 4 then (case when random() < 0.92 then 'Sí' else 'Parcialmente' end)
                    when s.b = 3 then (array['Sí','Sí','Sí','Sí','Sí','Sí','Parcialmente','Parcialmente','Parcialmente','No'])[1 + floor(random() * 10)::int]
                    else (array['Sí','Sí','Parcialmente','Parcialmente','No','No'])[1 + floor(random() * 6)::int] end),
    (15, null, case when (s.b <= 2 and random() < 0.7) or random() < 0.08 then 'Sí' else 'No' end),
    (16, null, case when random() < 0.4 then (array['Avisar por WhatsApp el avance del caso','Mantener al mismo técnico','Dar un tiempo estimado de solución','Capacitar a más personas de nuestro equipo','Seguir así'])[1 + floor(random() * 5)::int] end)
  ) v(pid, num, txt) where e.id is not null) as q
 where e.respondido_en is not null and (q.num is not null or q.txt is not null);
