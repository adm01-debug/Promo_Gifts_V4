CREATE OR REPLACE FUNCTION public.pode_ler_arquivo_de_personalizacao(p_caminho text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  with eu as (select auth.uid() as id, string_to_array(p_caminho, '/') as pasta)
  select coalesce((
    select eu.id is not null and (
         eu.pasta[1] = eu.id::text
      or (eu.pasta[1] = 'verified' and eu.pasta[2] = eu.id::text)
      or eu.pasta[1] in ('products', 'groups')
      or (eu.pasta[1] = 'verified' and eu.pasta[3] in ('products', 'groups'))
      or public.is_supervisor_or_above(eu.id)
      or (public.has_role(eu.id, 'coordenador'::public.app_role)
          and exists (select 1 from public.user_organizations o
                       where o.user_id::text = case when eu.pasta[1] = 'verified' then eu.pasta[2] else eu.pasta[1] end
                         and public.user_is_org_member(o.organization_id)))
      or exists (select 1 from public.custom_kits k
                  where (k.user_id = eu.id or public.is_kit_viewer(k.id, eu.id))
                    and position(p_caminho in k.personalization_data::text) > 0))
    from eu), false);
$function$
