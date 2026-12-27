-- As 6 tabelas de atributos e materiais: quem é de uma organização não alcança a linha de outra.
begin;
\ir _lib.sql

insert into public.organizations (id, name, slug) values ('00000000-0000-4000-e000-000000000002', 'Outra org', 'outra-org');
update public.user_organizations set role = 'admin' where user_id = pg_temp.u('vendA');
update public.profiles set organization_id = pg_temp.org() where user_id in (select id from _p);

do $$
declare
  o uuid; f uuid; g uuid; t uuid; s text;
begin
  foreach o in array array[pg_temp.org(), '00000000-0000-4000-e000-000000000002'::uuid] loop
    s := left(replace(o::text, '-', ''), 6) || right(o::text, 2);
    insert into public.suppliers (name, code, organization_id) values ('Forn ' || s, 'F' || s, o) returning id into f;
    insert into public.attribute_definitions (organization_id, name, slug, display_name) values (o, 'a' || s, 'a' || s, 'a');
    insert into public.attribute_groups (organization_id, name, slug) values (o, 'g' || s, 'g' || s);
    insert into public.material_groups (organization_id, name, slug) values (o, 'mg' || s, 'mg' || s) returning id into g;
    insert into public.material_types (organization_id, group_id, name, slug) values (o, g, 'mt' || s, 'mt' || s) returning id into t;
    insert into public.material_variations (organization_id, type_id, name, slug) values (o, t, 'mv' || s, 'mv' || s);
    insert into public.supplier_attribute_definitions (organization_id, supplier_id, api_attribute_key) values (o, f, 'k' || s);
    insert into public.supplier_materials (supplier_id, api_material_key) values (f, 'k' || s);
  end loop;
end $$;

create temp table _t (tabela text primary key, de_b text not null, le_outra boolean not null);
insert into _t select x, format('organization_id = %L', '00000000-0000-4000-e000-000000000002'), x = 'material_types'
  from unnest(array['attribute_definitions','attribute_groups','material_types','material_variations','supplier_attribute_definitions']) x;
insert into _t values ('supplier_materials', format('supplier_id in (select id from public.suppliers where organization_id = %L)', '00000000-0000-4000-e000-000000000002'), false);

select pg_temp.confere(tabela || ': controle, existe linha da outra organização',
  (xpath('/row/c/text()', query_to_xml(format('select count(*) > 0 as c from public.%I where %s', tabela, de_b), false, true, '')))[1]::text, 'true') from _t;
-- material_types é catálogo de leitura pública; nas demais a leitura é por organização.
select pg_temp.negado(tabela || ': não lê linha de outra organização',
  pg_temp.tenta('vendA', format('select 1 from public.%I where %s', tabela, de_b))) from _t where not le_outra;
select pg_temp.negado(tabela || ': admin de uma org não altera a de outra',
  pg_temp.tenta('vendA', format('update public.%I set updated_at = now() where %s', tabela, de_b))) from _t;
select pg_temp.negado(tabela || ': admin de uma org não apaga a de outra',
  pg_temp.tenta('vendA', format('delete from public.%I where %s', tabela, de_b))) from _t;

\ir _fim.sql
rollback;
