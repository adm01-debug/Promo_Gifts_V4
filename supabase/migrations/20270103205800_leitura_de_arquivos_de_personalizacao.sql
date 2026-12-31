-- Arquivos de personalizacao: cada um abre os que pode, e nao o deposito inteiro.
--
-- Rollback: supabase/rollbacks/20270103205800_rollback.sql
--
-- Le: quem enviou; supervisor ou acima; o coordenador da mesma empresa; o dono e os colaboradores do kit em que o arquivo esta; e
-- qualquer pessoa logada quando e foto de produto (pastas products e groups), que aparece no catalogo.
-- Envia: a propria pessoa na pasta dela, e supervisor ou acima em qualquer pasta (galeria de produto). A rotina
-- secure-upload grava em verified/<quem enviou>/<pasta>/..., com a chave do servidor, e nao depende destas regras.
-- Em 27/12/2026 o deposito tem 0 arquivos e nenhum cadastro aponta para ele. Nao muda dado. Reaplicavel.

create or replace function public.pode_ler_arquivo_de_personalizacao(p_caminho text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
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
$$;
revoke all on function public.pode_ler_arquivo_de_personalizacao(text) from public, anon;
grant execute on function public.pode_ler_arquivo_de_personalizacao(text) to authenticated, service_role;
comment on function public.pode_ler_arquivo_de_personalizacao(text) is
  'Quem esta logado pode abrir este arquivo do deposito personalization-images?';

drop policy if exists "Acesso de leitura para usuários autenticados em personalizatio" on storage.objects;
drop policy if exists "Authenticated users can view personalization images" on storage.objects;
drop policy if exists "Acesso de inserção para usuários autenticados em personaliza" on storage.objects;
drop policy if exists "Authenticated users can upload personalization images" on storage.objects;

drop policy if exists personalization_images_owner_select on storage.objects;
create policy personalization_images_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'personalization-images' and public.pode_ler_arquivo_de_personalizacao(name));

-- Enviar: a propria pessoa na pasta dela (o vendedor manda o logo do cliente e o montador de kit
-- usa esse envio) e supervisor ou acima em qualquer pasta (galeria de produto).
drop policy if exists personalization_images_owner_insert on storage.objects;
create policy personalization_images_owner_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'personalization-images'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or ((storage.foldername(name))[1] = 'verified' and (storage.foldername(name))[2] = (select auth.uid())::text)
      or public.is_supervisor_or_above((select auth.uid()))
    )
  );

do $$
declare
  v_abertas text;
begin
  select string_agg(policyname, '; ') into v_abertas
    from pg_catalog.pg_policies
   where schemaname = 'storage' and tablename = 'objects'
     and coalesce(qual, with_check) = '(bucket_id = ''personalization-images''::text)';
  if v_abertas is not null then
    raise exception 'ainda ha regra que libera o deposito inteiro: %', v_abertas;
  end if;
end $$;
