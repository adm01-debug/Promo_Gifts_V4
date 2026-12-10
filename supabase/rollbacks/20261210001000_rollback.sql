-- Rollback de 20261210001000_avatars_bucket_private.sql.
-- Restaura o estado exato de producao medido em 2026-12-09 (pg_policies).

drop policy if exists "avatars_select_authenticated" on storage.objects;

create policy "avatars_public_read"
  on storage.objects
  for select
  to public
  using (bucket_id = 'avatars' and name is not null and length(name) > 0);

update storage.buckets set public = true where id = 'avatars';
