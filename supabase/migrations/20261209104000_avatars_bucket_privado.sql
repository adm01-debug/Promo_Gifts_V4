-- L131 (resto) — bucket `avatars` deixa de ser público.
--
-- Trabalho iniciado em 2026-12-06 (`claude/infra-buckets-privados-261206-0600`) e
-- finalizado aqui: o upload de foto passou a gravar o CAMINHO
-- (`profiles.avatar_path`) e a assinar a URL na leitura
-- (`src/lib/storage-assets.ts`), e o bucket fecha como o `mockup-assets`.
--
-- Antes: `avatars` era `public = true` e a policy `avatars_public_read` liberava
-- SELECT para `public`, sem dono — qualquer pessoa com a URL lia a foto de
-- perfil de qualquer usuário pela CDN, sem sessão.
--
-- Depois: leitura só para o dono da pasta `{user_id}/` ou supervisor+; a URL é
-- assinada (1h) por `resolveStorageAssetUrl`. Registros antigos com
-- `profiles.avatar_url` continuam gravados como fallback — o front prefere o
-- caminho quando ele existe.
--
-- Rollback: `supabase/rollbacks/20261209104000_rollback.sql`.

BEGIN;

-- 1) Caminho do objeto (fonte da verdade a partir daqui).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_path text;

COMMENT ON COLUMN public.profiles.avatar_path IS
  'Caminho da foto dentro do bucket privado avatars (prefixo = user_id). Preferir este campo a avatar_url: a URL é assinada na leitura.';

-- 2) Backfill dos registros que só têm a URL pública antiga.
UPDATE public.profiles
   SET avatar_path = split_part(avatar_url, '/object/public/avatars/', 2)
 WHERE avatar_path IS NULL
   AND avatar_url LIKE '%/object/public/avatars/%';

-- 3) Leitura por dono da pasta ou supervisor+. `avatars_auth_insert/update/delete`
--    (authenticated) seguem valendo para o upload.
DROP POLICY IF EXISTS avatars_public_read ON storage.objects;
DROP POLICY IF EXISTS avatars_owner_select ON storage.objects;

CREATE POLICY avatars_owner_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.is_supervisor_or_above((SELECT auth.uid()))
    )
  );

-- 4) Fecha o bucket: sem leitura anônima pela CDN.
UPDATE storage.buckets
   SET public = false
 WHERE id = 'avatars'
   AND public IS DISTINCT FROM false;

COMMIT;