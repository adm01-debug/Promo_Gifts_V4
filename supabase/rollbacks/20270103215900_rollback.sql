-- Rollback de 20270103215900_acesso_a_uso_de_ia_e_revistas.sql
-- De proposito NAO devolve a leitura do uso de IA de todos.
grant execute on function public.magazine_add_items_atomic(uuid, timestamptz, jsonb) to authenticated, service_role;
grant execute on function public.magazine_remove_items_atomic(uuid, timestamptz, uuid[]) to authenticated, service_role;
grant execute on function public.magazine_reorder_items_atomic(uuid, timestamptz, uuid[]) to authenticated, service_role;
grant execute on function public.magazine_duplicate_atomic(uuid, text) to authenticated, service_role;
grant execute on function public.magazine_update_metadata_atomic(uuid, timestamptz, jsonb) to authenticated, service_role;
grant execute on function public.magazine_publish_atomic(uuid) to authenticated, service_role;
grant all on public.magazines, public.magazine_items to service_role;
