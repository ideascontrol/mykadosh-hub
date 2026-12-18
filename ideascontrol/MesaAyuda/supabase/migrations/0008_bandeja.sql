-- 0008 · Paso 4 · Bandeja de trabajo del personal (2312-MAN-OPE §2.3 y §7)
-- Vista con los datos de la lista y el tiempo restante del SLA en minutos hábiles.
-- security_invoker: respeta la seguridad por filas de tickets (el agente ve todo; nadie más la usa).
--   meta         RESPUESTA mientras no hay primera respuesta; luego RESOLUCION. Nula si el ticket ya no está activo.
--   sla_min      tiempo pactado (contrato del cliente o 2302-ACU-OPE) para esa meta.
--   restante_min minutos hábiles hasta el vencimiento (negativo si venció). En pausa se congela donde empezó la pausa.
--   consumido    fracción del SLA consumida (1 - restante/sla). La bandeja resalta en riesgo con parametros.alerta_sla_pct.

create or replace view public.bandeja_tickets with (security_invoker = true) as
select t.id, t.asunto, t.estado, t.tipo, t.prioridad, t.nivel, t.linea, t.equipo_servicio,
       t.empresa_id, e.razon_social as empresa, s.nombre as sede, t.ciudad,
       t.reportante_nombre, t.reportante_correo, t.contacto_no_registrado, t.incidente_mayor,
       t.asignado_a, ag.nombre as asignado_nombre, t.espera_motivo, t.caso_fabricante,
       t.creado_en, t.actualizado_en, t.primera_respuesta_en, t.resuelto_en, t.cerrado_en,
       m.meta, m.vence, m.sla_min, r.restante_min,
       case when m.sla_min > 0 then round(1 - r.restante_min::numeric / m.sla_min, 3) end as consumido,
       (m.meta = 'RESOLUCION' and public.sla_en_pausa(t.estado, t.espera_motivo)) as en_pausa
  from public.tickets t
  join public.empresas e on e.id = t.empresa_id
  left join public.sedes s on s.id = t.sede_id
  left join public.agentes ag on ag.id = t.asignado_a
  left join lateral (
    select x.meta, x.vence,
           (select case when x.meta = 'RESPUESTA' then coalesce(c.respuesta_min, p.respuesta_min) else coalesce(c.resolucion_min, p.resolucion_min) end
              from public.sla_politicas p
              left join public.sla_contrato c on c.empresa_id = t.empresa_id and c.tipo = p.tipo and c.prioridad = p.prioridad
             where p.tipo = t.tipo and p.prioridad = t.prioridad) as sla_min
      from (select case when t.estado not in ('ABIERTO','EN_PROGRESO','ESPERANDO_CLIENTE','EN_ESPERA_INTERNA') then null
                        when t.primera_respuesta_en is null then 'RESPUESTA' else 'RESOLUCION' end as meta,
                   case when t.estado not in ('ABIERTO','EN_PROGRESO','ESPERANDO_CLIENTE','EN_ESPERA_INTERNA') then null
                        when t.primera_respuesta_en is null then t.vence_respuesta else t.vence_resolucion end as vence) x
  ) m on true
  left join lateral (
    select case when m.vence is null then null
                when ref < m.vence then public.minutos_habiles(ref, m.vence)
                else -public.minutos_habiles(m.vence, ref) end as restante_min
      from (select case when m.meta = 'RESOLUCION' and public.sla_en_pausa(t.estado, t.espera_motivo)
                        then coalesce(t.esperando_desde, now()) else now() end as ref) z
  ) r on true;

revoke all on public.bandeja_tickets from anon;
grant select on public.bandeja_tickets to authenticated;
