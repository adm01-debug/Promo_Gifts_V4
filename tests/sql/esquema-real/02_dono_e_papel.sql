-- Isolamento por dono (avisos, favoritos) e por papel (orçamentos).
begin;
\ir _lib.sql

insert into public.workspace_notifications (user_id, title, message)
  values (pg_temp.u('vendA'), 'aviso de A', 'm'), (pg_temp.u('vendB'), 'aviso de B', 'm');

select pg_temp.confere('avisos: dono lê o próprio', pg_temp.tenta('vendA', 'select 1 from public.workspace_notifications'), '1');
select pg_temp.confere('avisos: supervisor não lê aviso alheio', pg_temp.tenta('supervisor', 'select 1 from public.workspace_notifications'), '0');
select pg_temp.negado('avisos: visitante não lê', pg_temp.tenta('anon', 'select 1 from public.workspace_notifications'));
select pg_temp.negado('avisos: A não altera aviso de B',
  pg_temp.tenta('vendA', format('update public.workspace_notifications set is_read = true where user_id = %L', pg_temp.u('vendB'))));
select pg_temp.negado('avisos: A não apaga aviso de B',
  pg_temp.tenta('vendA', format('delete from public.workspace_notifications where user_id = %L', pg_temp.u('vendB'))));
select pg_temp.confere('avisos: A não cria aviso em nome de B',
  pg_temp.tenta('vendA', format('insert into public.workspace_notifications (user_id, title, message) values (%L, %L, %L)', pg_temp.u('vendB'), 't', 'm')), 'erro:42501');
select pg_temp.confere('avisos: dono marca o próprio como lido',
  pg_temp.tenta('vendA', 'update public.workspace_notifications set is_read = true'), '1');

insert into public.categories (id, name, slug) values ('00000000-0000-4000-b000-0000000000ca', 'Categoria de teste', 'categoria-de-teste');
insert into public.suppliers (id, name, code) values ('00000000-0000-4000-b000-0000000000f0', 'Fornecedor de teste', 'TESTE');
insert into public.products (id, name, sku, sku_promo, category_id, supplier_id) values
  ('00000000-0000-4000-b000-000000000001', 'Produto de teste', 'TESTE-RLS-1', 'TESTE-RLS-1',
   '00000000-0000-4000-b000-0000000000ca', '00000000-0000-4000-b000-0000000000f0');
insert into public.favorite_lists (id, user_id, name) values
  ('00000000-0000-4000-c000-00000000000a', pg_temp.u('vendA'), 'lista A'),
  ('00000000-0000-4000-c000-00000000000b', pg_temp.u('vendB'), 'lista B');
insert into public.favorite_items (list_id, user_id, product_id) values
  ('00000000-0000-4000-c000-00000000000b', pg_temp.u('vendB'), '00000000-0000-4000-b000-000000000001');
insert into public.user_favorites (user_id, product_id) values
  (pg_temp.u('vendB'), '00000000-0000-4000-b000-000000000001');

select pg_temp.confere('favoritos: A só vê a própria lista', pg_temp.tenta('vendA', 'select 1 from public.favorite_lists'), '1');
select pg_temp.confere('favoritos: A não vê item da lista de B', pg_temp.tenta('vendA', 'select 1 from public.favorite_items'), '0');
select pg_temp.confere('favoritos: A não vê favorito de B', pg_temp.tenta('vendA', 'select 1 from public.user_favorites'), '0');
select pg_temp.confere('favoritos: supervisor vê as listas', pg_temp.tenta('supervisor', 'select 1 from public.favorite_lists'), '2');
select pg_temp.confere('favoritos: A não grava item na lista de B',
  pg_temp.tenta('vendA', format('insert into public.favorite_items (list_id, user_id, product_id) values (%L, %L, %L)', '00000000-0000-4000-c000-00000000000b', pg_temp.u('vendA'), '00000000-0000-4000-b000-000000000001')), 'erro:42501');
select pg_temp.negado('favoritos: A não apaga o favorito de B', pg_temp.tenta('vendA', 'delete from public.user_favorites'));
select pg_temp.negado('favoritos: visitante não lê listas', pg_temp.tenta('anon', 'select 1 from public.favorite_lists'));

insert into public.quotes (id, quote_number, client_name, organization_id, seller_id, created_by, status) values
  ('00000000-0000-4000-d000-00000000000a', 'T-A', 'Cliente A', pg_temp.org(), pg_temp.u('vendA'), pg_temp.u('vendA'), 'draft'),
  ('00000000-0000-4000-d000-00000000000b', 'T-B', 'Cliente B', pg_temp.org(), pg_temp.u('vendB'), pg_temp.u('vendB'), 'draft');
insert into public.quote_items (quote_id, product_name, unit_price, subtotal, quantity, color_name) values
  ('00000000-0000-4000-d000-00000000000b', 'item de B', 7.99, 23.97, 3, 'Azul');

select pg_temp.confere('orçamentos: vendedor A vê só o seu', pg_temp.tenta('vendA', 'select 1 from public.quotes'), '1');
select pg_temp.confere('orçamentos: vendedor B vê só o seu', pg_temp.tenta('vendB', 'select 1 from public.quotes'), '1');
select pg_temp.confere('orçamentos: A não lê item de B', pg_temp.tenta('vendA', 'select 1 from public.quote_items'), '0');
select pg_temp.confere('orçamentos: supervisor vê todos', pg_temp.tenta('supervisor', 'select 1 from public.quotes'), '2');
select pg_temp.confere('orçamentos: dev vê todos', pg_temp.tenta('dev', 'select 1 from public.quotes'), '2');
select pg_temp.negado('orçamentos: visitante não lê', pg_temp.tenta('anon', 'select 1 from public.quotes'));
select pg_temp.negado('orçamentos: visitante não lê itens', pg_temp.tenta('anon', 'select 1 from public.quote_items'));
select pg_temp.negado('orçamentos: A não altera o de B',
  pg_temp.tenta('vendA', $q$update public.quotes set notes = 'x' where quote_number = 'T-B'$q$));
select pg_temp.negado('orçamentos: A não apaga o de B',
  pg_temp.tenta('vendA', $q$delete from public.quotes where quote_number = 'T-B'$q$));
select pg_temp.negado('orçamentos: A não põe item no de B',
  pg_temp.tenta('vendA', $q$insert into public.quote_items (quote_id, product_name, unit_price, subtotal, quantity, color_name) values ('00000000-0000-4000-d000-00000000000b', 'x', 1, 1, 1, 'Azul')$q$));
select pg_temp.negado('orçamentos: A não cria orçamento em nome de B',
  pg_temp.tenta('vendA', format($q$insert into public.quotes (quote_number, client_name, organization_id, seller_id) values ('T-C', 'x', %L, %L)$q$, pg_temp.org(), pg_temp.u('vendB'))));

\ir _fim.sql
rollback;
