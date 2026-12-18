-- 0006b · El buscador de empresas del formulario público ignora las tildes (LOGISTICA encuentra LOGÍSTICA)
create or replace function public.publico_buscar_empresas(q text)
returns table (id text, razon_social text)
language sql stable security definer set search_path = '' as $$
  with b as (select translate(upper(btrim(coalesce(q, ''))), 'ÁÉÍÓÚÜÑ', 'AEIOUUN') as t)
  select e.id, e.razon_social
    from public.empresas e, b
   where e.estado = 'ACTIVO'
     and length(b.t) >= 3
     and strpos(translate(e.razon_social, 'ÁÉÍÓÚÜÑ', 'AEIOUUN'), b.t) > 0
   order by strpos(translate(e.razon_social, 'ÁÉÍÓÚÜÑ', 'AEIOUUN'), b.t), e.razon_social
   limit 5;
$$;
