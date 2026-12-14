CREATE OR REPLACE FUNCTION public.fn_gate_view_admin(_views text[])
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  r record;
  v_def text;
  aplicadas text[] := '{}';
begin
  for r in
    select c.oid, c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind = 'v'
       and c.relname = any (_views)
     order by c.relname
  loop
    -- pg_get_viewdef termina com ';'; sem removê-lo o corpo não pode ser usado
    -- como subquery em CREATE OR REPLACE VIEW.
    v_def := regexp_replace(pg_get_viewdef(r.oid, true), '[\s;]+$', '');

    if position('is_admin_or_above' in v_def) > 0 then
      continue;
    end if;

    insert into public.view_gate_backup (view_name, def_original)
    values (r.relname, v_def)
    on conflict (view_name) do nothing;

    execute format(
      'create or replace view public.%I as select * from (%s) as _orig where auth.uid() is null or public.is_admin_or_above(auth.uid())',
      r.relname, v_def
    );
    aplicadas := aplicadas || r.relname;
  end loop;

  return coalesce(array_to_string(aplicadas, ', '), '');
end;
$function$
