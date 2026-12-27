-- Rollback de 20270103209000_leitura_de_arquivos_de_personalizacao.sql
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
