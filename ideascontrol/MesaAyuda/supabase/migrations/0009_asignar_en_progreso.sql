-- 0009 · Asignar el caso lo pasa a En progreso (decisión de Martín, 18 dic 2026)
-- - Ticket nuevo con técnico (por defecto del cliente o elegido por el agente): queda En progreso.
-- - Ticket Abierto al que se le asigna técnico: pasa a En progreso.
-- - Este paso automático NO cuenta como primera respuesta: el SLA de respuesta sigue corriendo hasta la primera
--   respuesta real (comentario visible para el cliente o un cambio de estado hecho por el agente).
-- Se modifica tickets_antes() y tickets_historial() sobre su definición vigente (igual que 0005).

do $$
declare d text; n text;
begin
  -- tickets_antes
  d := pg_get_functiondef('public.tickets_antes()'::regprocedure);
  n := d;
  n := replace(n, 'sigue text[];', 'sigue text[];' || chr(10) || '  auto_asig boolean := false;');
  n := replace(n,
    'if new.asignado_a is not null then new.asignado_en := now(); end if;',
    'if new.asignado_a is not null then new.asignado_en := now(); new.estado := ''EN_PROGRESO''; end if;');
  n := replace(n,
    '  if new.estado <> old.estado then' || chr(10) || '    sigue := case old.estado',
    '  if old.estado = ''ABIERTO'' and new.estado = ''ABIERTO'' and new.asignado_a is not null and new.asignado_a is distinct from old.asignado_a then' || chr(10) ||
    '    new.estado := ''EN_PROGRESO''; auto_asig := true;' || chr(10) ||
    '  end if;' || chr(10) ||
    '  if new.estado <> old.estado then' || chr(10) || '    sigue := case old.estado');
  n := replace(n,
    'if old.primera_respuesta_en is null and es_ag and new.estado <> ''CANCELADO'' then',
    'if old.primera_respuesta_en is null and es_ag and new.estado <> ''CANCELADO'' and not auto_asig then');
  if n = d or position('auto_asig := true' in n) = 0 or position('not auto_asig' in n) = 0
     or position('new.estado := ''EN_PROGRESO''; end if;' in n) = 0 then
    raise exception '0009: no se pudo ajustar tickets_antes()';
  end if;
  execute n;

  -- tickets_historial
  d := pg_get_functiondef('public.tickets_historial()'::regprocedure);
  n := replace(d,
    '''Asignado al técnico por defecto del cliente'', u, n);' || chr(10) || '    end if;',
    '''Asignado al técnico por defecto del cliente'', u, n);' || chr(10) || '    end if;' || chr(10) ||
    '    if new.estado = ''EN_PROGRESO'' then' || chr(10) ||
    '      insert into public.ticket_eventos (ticket_id, tipo, de, a, texto, autor_user, autor_nombre)' || chr(10) ||
    '        values (new.id, ''ESTADO'', ''ABIERTO'', ''EN_PROGRESO'', ''Al asignar el caso'', u, n);' || chr(10) ||
    '    end if;');
  n := replace(n,
    'when old.estado = ''RESUELTO'' and new.estado = ''EN_PROGRESO'' then ''Reapertura'' end',
    'when old.estado = ''RESUELTO'' and new.estado = ''EN_PROGRESO'' then ''Reapertura''' || chr(10) ||
    '                   when old.estado = ''ABIERTO'' and new.estado = ''EN_PROGRESO'' and new.asignado_a is distinct from old.asignado_a then ''Al asignar el caso'' end');
  if position('''Al asignar el caso'', u, n)' in n) = 0 or position('then ''Al asignar el caso'' end' in n) = 0 then
    raise exception '0009: no se pudo ajustar tickets_historial()';
  end if;
  execute n;
end $$;
