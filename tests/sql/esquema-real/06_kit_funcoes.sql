-- Contrato e comportamento das funções do montador de kit, chamadas como o front chama.
begin;
\ir _lib.sql

select pg_temp.confere(f.nome || ': parâmetros que o front envia',
         coalesce((select pg_get_function_identity_arguments(p.oid) from pg_proc p
                    where p.proname = f.nome and p.pronamespace = 'public'::regnamespace), 'não existe'), f.args)
from (values
  ('save_custom_kit_atomic', 'p_request_id uuid, p_kit_id uuid, p_expected_revision integer, p_payload jsonb'),
  ('set_custom_kit_favorite', '_kit_id uuid, _is_favorite boolean'),
  ('set_custom_kit_pinned', '_kit_id uuid, _is_pinned boolean'),
  ('create_kit_quote_transactional', '_request_id uuid, _quote jsonb, _items jsonb'),
  ('fn_check_item_fits', 'p_packaging_id uuid, p_product_id uuid, p_current_used_liters numeric'),
  ('fn_calculate_kit_dimensions', 'p_kit_id uuid'),
  ('increment_kit_template_usage', '_template_id uuid')
) f(nome, args);

select pg_temp.confere(p.proname || ': visitante não executa; logado executa',
         concat(has_function_privilege('anon', p.oid, 'execute'), ' ', has_function_privilege('authenticated', p.oid, 'execute')), 'f t')
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('save_custom_kit_atomic', 'set_custom_kit_favorite', 'set_custom_kit_pinned', 'create_kit_quote_transactional',
                    'fn_check_item_fits', 'fn_calculate_kit_dimensions', 'increment_kit_template_usage');

create temp table _c (payload jsonb not null);
insert into _c values (jsonb_build_object('name', 'Kit A', 'items_data', '[]'::jsonb, 'personalization_data', '{}'::jsonb,
  'kit_quantity', 3, 'box_price', 1, 'items_price', 7.99, 'personalization_price', 0, 'total_price', 8.99, 'volume_usage_percent', 10));
grant select on _c to authenticated;

create function pg_temp.salva(req int, kit text, rev text) returns text language sql as $$
  select format('select public.save_custom_kit_atomic(%L, %s, %s, payload) from _c',
    '00000000-0000-4000-f000-' || lpad(req::text, 12, '0'), kit, rev) $$;
create function pg_temp.kit() returns text language sql as $$
  select format('%L', (select id from public.custom_kits where name = 'Kit A' limit 1)) $$;

select pg_temp.confere('salvar: total que não fecha com as parcelas é recusado',
  pg_temp.tenta('vendA', $q$select public.save_custom_kit_atomic(gen_random_uuid(), null, null, payload || '{"total_price": 26.97}') from _c$q$), 'erro:22023');
select pg_temp.confere('salvar: cria o kit', pg_temp.tenta('vendA', pg_temp.salva(1, 'null', 'null')), '1');
select pg_temp.confere('salvar: repetir o mesmo pedido responde', pg_temp.tenta('vendA', pg_temp.salva(1, 'null', 'null')), '1');
select pg_temp.confere('salvar: repetir o mesmo pedido não duplica', (select count(*)::text from public.custom_kits), '1');
select pg_temp.confere('salvar: atualiza com a revisão atual', pg_temp.tenta('vendA', pg_temp.salva(2, pg_temp.kit(), '0')), '1');
select pg_temp.confere('salvar: revisão antiga é recusada', pg_temp.tenta('vendA', pg_temp.salva(3, pg_temp.kit(), '0')), 'erro:40001');
select pg_temp.confere('salvar: a revisão ficou em 1', (select revision::text from public.custom_kits), '1');
select pg_temp.confere('salvar: outro vendedor não sobrescreve', pg_temp.tenta('vendB', pg_temp.salva(4, pg_temp.kit(), '1')), 'erro:40001');
select pg_temp.confere('favorito: outro vendedor não marca',
  pg_temp.tenta('vendB', format('select public.set_custom_kit_favorite(%s, true)', pg_temp.kit())), 'erro:42501');
select pg_temp.confere('destaque: outro vendedor não fixa',
  pg_temp.tenta('vendB', format('select public.set_custom_kit_pinned(%s, true)', pg_temp.kit())), 'erro:42501');
select pg_temp.confere('favorito: dono marca',
  pg_temp.tenta('vendA', format('select public.set_custom_kit_favorite(%s, true)', pg_temp.kit())), '1');

-- Só um kit em destaque por dono.
insert into public.custom_kits (user_id, name, is_pinned) values (pg_temp.u('vendA'), 'Kit A2', true);
select pg_temp.confere('destaque: dono fixa',
  pg_temp.tenta('vendA', format('select public.set_custom_kit_pinned(%s, true)', pg_temp.kit())), '1');
select pg_temp.confere('destaque: o anterior sai', (select string_agg(name, ',') from public.custom_kits where is_pinned), 'Kit A');

\ir _fim.sql
rollback;
