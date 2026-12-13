-- =====================================================================
-- Mesa de Ayuda IC · 0003 · Ajustes de seguridad y rendimiento (asesor de Supabase)
-- 1. rls_auto_enable() (función de Supabase para activar RLS en tablas nuevas): nadie la llama por la API.
-- 2. Políticas de administrador separadas por acción (una sola política de lectura por tabla).
-- 3. auth.uid() evaluado una sola vez por consulta.
-- 4. Índices de las llaves foráneas que se consultan.
-- =====================================================================

revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- 2. Administrador: insertar / actualizar / borrar en políticas propias; la lectura queda en *_leer.
do $$
declare t text;
begin
  foreach t in array array['empresas','sedes','contactos','agentes','cat_categorias','cat_subcategorias','cat_tipologias',
    'cat_cierre','cat_listas','parametros','sla_politicas','sla_contrato','festivos','rotacion_oficina'] loop
    execute format('drop policy %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.es_admin()))', t || '_admin_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()))', t || '_admin_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.es_admin()))', t || '_admin_del', t);
  end loop;
end $$;

drop policy enc_versiones_admin on public.encuesta_versiones;
create policy enc_versiones_admin_ins on public.encuesta_versiones for insert to authenticated with check ((select public.es_admin()));
create policy enc_versiones_admin_upd on public.encuesta_versiones for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy enc_versiones_admin_del on public.encuesta_versiones for delete to authenticated using ((select public.es_admin()));
drop policy enc_preguntas_admin on public.encuesta_preguntas;
create policy enc_preguntas_admin_ins on public.encuesta_preguntas for insert to authenticated with check ((select public.es_admin()));
create policy enc_preguntas_admin_upd on public.encuesta_preguntas for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy enc_preguntas_admin_del on public.encuesta_preguntas for delete to authenticated using ((select public.es_admin()));

-- 3. Una política de inserción por tabla y auth.uid() evaluado una vez
drop policy contactos_leer on public.contactos;
create policy contactos_leer on public.contactos for select to authenticated
  using ((select public.es_agente()) or user_id = (select auth.uid()));

drop policy tickets_crear_agente on public.tickets;
drop policy tickets_crear_cliente on public.tickets;
create policy tickets_crear on public.tickets for insert to authenticated
  with check ((select public.es_agente())
    or (empresa_id = (select public.mi_empresa()) and contacto_id = (select public.mi_contacto())
        and canal = 'APP' and estado = 'ABIERTO' and asignado_a is null));

drop policy eventos_agente on public.ticket_eventos;
drop policy eventos_cliente on public.ticket_eventos;
create policy eventos_crear on public.ticket_eventos for insert to authenticated
  with check (autor_user = (select auth.uid()) and (
    (select public.es_agente())
    or (tipo = 'COMENTARIO' and not interno
        and exists (select 1 from public.tickets t where t.id = ticket_id and t.empresa_id = (select public.mi_empresa())))));

drop policy adjuntos_agente on public.adjuntos;
drop policy adjuntos_cliente on public.adjuntos;
create policy adjuntos_crear on public.adjuntos for insert to authenticated
  with check (subido_por = (select auth.uid()) and (
    (select public.es_agente())
    or (not interno and empresa_id = (select public.mi_empresa())
        and exists (select 1 from public.tickets t where t.id = ticket_id and t.empresa_id = (select public.mi_empresa())))));

-- 4. Índices de llaves foráneas
create index on public.adjuntos (empresa_id);
create index on public.cat_subcategorias (categoria);
create index on public.contactos (sede_id);
create index on public.encuesta_envios (version_id);
create index on public.encuesta_envios (contacto_id);
create index on public.encuesta_respuestas (pregunta_id);
create index on public.notificaciones (ticket_id);
create index on public.sla_contrato (tipo, prioridad);
create index on public.tickets (contacto_id);
create index on public.tickets (sede_id);
create index on public.tickets (categoria);
create index on public.tickets (subcategoria);
create index on public.tickets (tipologia_id);
create index on public.tickets (ticket_origen);
