-- Rollback: supabase/rollbacks/20261210001000_rollback.sql
--
-- P0 #5 (fecha o bucket avatars). Medido em 2026-12-09: bucket publico, 0
-- objetos, 0 perfis com avatar_url -- nenhum backfill necessario, o risco e
-- so do dia em que a primeira foto subir.
--
-- Causa raiz: alem do bucket estar public=true (libera a URL publica estilo
-- CDN /storage/v1/object/public/avatars/<path>), existe uma policy de SELECT
-- em storage.objects para role "public" (avatars_public_read) -- ou seja,
-- ate chamadas autenticadas via createSignedUrl() liberariam o objeto para
-- QUALQUER chamador, anonimo inclusive, porque a policy nao exige
-- authenticated. As policies de escrita (avatars_auth_insert/update/delete)
-- NAO sao tocadas aqui: elas ja sao amplas de proposito (o admin sobe foto
-- para OUTRO usuario, path "<user_id-do-alvo>/avatar.<ext>", autenticado como
-- o admin, nao como o alvo) e apertar por dono quebraria esse fluxo.
--
-- Avatares passam a ser lidos por URL assinada (useSignedAvatarUrl), gerada
-- sob a policy nova (qualquer authenticated pode ler qualquer avatar -- a
-- tela de comentarios do orcamento mostra o avatar do autor para o outro
-- lado, entao nao pode ser so-dono).

update storage.buckets set public = false where id = 'avatars';

drop policy if exists "avatars_public_read" on storage.objects;

create policy "avatars_select_authenticated"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'avatars');
