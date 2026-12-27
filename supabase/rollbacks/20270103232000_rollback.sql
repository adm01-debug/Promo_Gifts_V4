-- Rollback de 20270103232000_listas_e_revista_so_internas.sql
-- Volta exatamente as permissoes e politicas de 27/12/2026.
delete from public.esteira_rpcs_protegidas where motivo = 'endereco publico retirado (20270103232000)';
grant execute on function public.magazine_recipient_open(text, text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.magazine_recipient_progress(text, uuid, integer) to anon, authenticated;
grant execute on function public.magazine_recipient_link_create(uuid, text, text, text, text, text, text) to authenticated;
grant execute on function public.magazine_recipient_link_revoke(uuid) to authenticated;
grant execute on function public.get_colecao_publica(text) to anon, authenticated;
drop policy if exists collections_anon_shared_view on public.collections;
create policy collections_anon_shared_view on public.collections for select to anon
  using ((is_public = true) and (share_token is not null) and ((share_expires_at is null) or (share_expires_at > now())));
drop policy if exists collection_items_select on public.collection_items;
create policy collection_items_select on public.collection_items for select to public
  using ((exists (select 1 from public.collections where collections.id = collection_items.collection_id
                   and collections.user_id = (select (select auth.uid()))))
      or (exists (select 1 from public.collections c where c.id = collection_items.collection_id and c.is_public = true
                   and c.share_token is not null and (c.share_expires_at is null or c.share_expires_at > now()))));
drop policy if exists fl_anon_select_via_token on public.favorite_lists;
create policy fl_anon_select_via_token on public.favorite_lists for select to anon
  using ((shared_token is not null) and ((shared_expires_at is null) or (shared_expires_at > now())) and (is_archived = false));
drop policy if exists fi_anon_via_shared_list on public.favorite_items;
create policy fi_anon_via_shared_list on public.favorite_items for select to anon
  using (exists (select 1 from public.favorite_lists l where l.id = favorite_items.list_id and l.shared_token is not null
                  and (l.shared_expires_at is null or l.shared_expires_at > now()) and l.is_archived = false));
drop policy if exists users_select_own_comparisons on public.user_comparisons;
create policy users_select_own_comparisons on public.user_comparisons for select to public
  using (((is_public = true) and (share_token is not null) and ((share_expires_at is null) or (share_expires_at > now())))
      or ((select (select auth.uid())) = user_id));
