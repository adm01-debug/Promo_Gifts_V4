-- Revista e colecao deixam de ter endereco publico. Decisao do dono em 27/12/2026.
--
-- Rollback: supabase/rollbacks/20270103232000_rollback.sql
--
-- As rotinas do link por cliente e da colecao compartilhada ficam so no servidor, e a leitura por visitante sai das politicas.
-- Medido na producao em 27/12/2026: nenhum link por cliente criado, nenhuma colecao com link. Nenhum dado e apagado; revista,
-- colecao e o que ja foi publicado seguem para quem entra no sistema. Aplicar depois das telas sem o botao de compartilhar.
-- As funcoes de borda da revista publica saem do ar na mesma entrega das telas. Reaplicavel.

revoke all on function public.magazine_recipient_open(text, text, text, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.magazine_recipient_progress(text, uuid, integer) from public, anon, authenticated;
revoke all on function public.magazine_recipient_link_create(uuid, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.magazine_recipient_link_revoke(uuid) from public, anon, authenticated;
revoke all on function public.get_colecao_publica(text) from public, anon, authenticated;
insert into public.esteira_rpcs_protegidas (assinatura, motivo)
select 'public.' || f, 'endereco publico retirado (20270103232000)' from unnest(array[
  'magazine_recipient_open(text,text,text,text,text,text,text,text,text,text,text,text)', 'magazine_recipient_progress(text,uuid,integer)',
  'magazine_recipient_link_create(uuid,text,text,text,text,text,text)', 'magazine_recipient_link_revoke(uuid)', 'get_colecao_publica(text)']) f
on conflict (assinatura) do nothing;

drop policy if exists collections_anon_shared_view on public.collections;
drop policy if exists collection_items_select on public.collection_items;
create policy collection_items_select on public.collection_items for select to authenticated
  using (exists (select 1 from public.collections c where c.id = collection_items.collection_id and c.user_id = (select auth.uid())));
