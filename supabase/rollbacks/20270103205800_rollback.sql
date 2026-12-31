-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103205800_leitura_de_arquivos_de_personalizacao.sql
drop policy if exists personalization_images_staff_insert on storage.objects;
drop policy if exists personalization_images_owner_select on storage.objects;
create policy personalization_images_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'personalization-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Acesso de leitura para usuários autenticados em personalizatio" on storage.objects;
create policy "Acesso de leitura para usuários autenticados em personalizatio" on storage.objects
  for select to authenticated using (bucket_id = 'personalization-images');
drop policy if exists "Authenticated users can view personalization images" on storage.objects;
create policy "Authenticated users can view personalization images" on storage.objects
  for select to authenticated using (bucket_id = 'personalization-images');
drop policy if exists "Acesso de inserção para usuários autenticados em personaliza" on storage.objects;
create policy "Acesso de inserção para usuários autenticados em personaliza" on storage.objects
  for insert to authenticated with check (bucket_id = 'personalization-images');
drop policy if exists "Authenticated users can upload personalization images" on storage.objects;
create policy "Authenticated users can upload personalization images" on storage.objects
  for insert to authenticated with check (bucket_id = 'personalization-images');
drop function if exists public.pode_ler_arquivo_de_personalizacao(text);
commit;
