-- P0 #5 (resto): fecha os buckets `mockup-assets` e `avatars`.
--
-- Estado anterior: os dois buckets nasceram `public = true` (avatars desde a
-- criação do bucket; mockup-assets por 20260617215342_repair_mockup_assets_bucket_drift).
-- Com bucket público + `SELECT` liberado em storage.objects, qualquer pessoa com a
-- URL lê o objeto, e o objeto é servido pela CDN sem verificar sessão: mockup do
-- cliente, logo da empresa e foto de perfil ficam abertos para sempre na internet.
--
-- Estratégia: o banco guarda só o CAMINHO (`mockups.asset_path`, `profiles.avatar_path`);
-- URL é assinada na hora, com validade curta. As URLs antigas em `mockups.mockup_url`,
-- `mockups.layout_url`, `mockups.logo_url` e `profiles.avatar_url` continuam existindo
-- para não haver regressão: o front prefere o caminho quando ele existe.

-- 1) Colunas de caminho
-- A tabela real de mockups gerados é `generated_mockups`. `mockups` recebe as
-- mesmas colunas quando existir (é a tabela legada citada em `layout_url`).
ALTER TABLE IF EXISTS public.mockups
  ADD COLUMN IF NOT EXISTS asset_path text,
  ADD COLUMN IF NOT EXISTS layout_asset_path text,
  ADD COLUMN IF NOT EXISTS logo_asset_path text;

ALTER TABLE public.generated_mockups
  ADD COLUMN IF NOT EXISTS asset_path text,
  ADD COLUMN IF NOT EXISTS layout_asset_path text,
  ADD COLUMN IF NOT EXISTS logo_asset_path text;

COMMENT ON COLUMN public.generated_mockups.asset_path IS
  'Caminho do mockup dentro do bucket mockup-assets (sem URL). Preferir este campo a mockup_url: a URL é assinada na leitura.';
COMMENT ON COLUMN public.generated_mockups.layout_asset_path IS
  'Caminho do layout dentro do bucket mockup-assets.';
COMMENT ON COLUMN public.generated_mockups.logo_asset_path IS
  'Caminho do logo aplicado dentro do bucket mockup-assets.';

-- `mockups` é legada e pode não existir (ALTER TABLE IF EXISTS acima): comentário só se existir.
DO $mk_comment$
BEGIN
  IF to_regclass('public.mockups') IS NOT NULL THEN
    COMMENT ON COLUMN public.mockups.asset_path IS
      'Caminho do mockup dentro do bucket mockup-assets (sem URL). Preferir este campo a mockup_url: a URL é assinada na leitura.';
    COMMENT ON COLUMN public.mockups.layout_asset_path IS
      'Caminho do layout dentro do bucket mockup-assets.';
    COMMENT ON COLUMN public.mockups.logo_asset_path IS
      'Caminho do logo aplicado dentro do bucket mockup-assets.';
  END IF;
END
$mk_comment$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_path text;

COMMENT ON COLUMN public.profiles.avatar_path IS
  'Caminho da foto dentro do bucket avatars (prefixo = user_id). Preferir este campo a avatar_url.';

-- 2) Backfill: extrai o caminho das URLs públicas antigas.
UPDATE public.generated_mockups
   SET asset_path = split_part(mockup_url, '/object/public/mockup-assets/', 2)
 WHERE asset_path IS NULL
   AND mockup_url LIKE '%/object/public/mockup-assets/%';

UPDATE public.generated_mockups
   SET layout_asset_path = split_part(layout_url, '/object/public/mockup-assets/', 2)
 WHERE layout_asset_path IS NULL
   AND layout_url LIKE '%/object/public/mockup-assets/%';

UPDATE public.generated_mockups
   SET logo_asset_path = split_part(logo_url, '/object/public/mockup-assets/', 2)
 WHERE logo_asset_path IS NULL
   AND logo_url LIKE '%/object/public/mockup-assets/%';

DO $mk_backfill$
BEGIN
  IF to_regclass('public.mockups') IS NOT NULL THEN
    UPDATE public.mockups
       SET asset_path = split_part(mockup_url, '/object/public/mockup-assets/', 2)
     WHERE asset_path IS NULL
       AND mockup_url LIKE '%/object/public/mockup-assets/%';

    UPDATE public.mockups
       SET layout_asset_path = split_part(layout_url, '/object/public/mockup-assets/', 2)
     WHERE layout_asset_path IS NULL
       AND layout_url LIKE '%/object/public/mockup-assets/%';

    UPDATE public.mockups
       SET logo_asset_path = split_part(logo_url, '/object/public/mockup-assets/', 2)
     WHERE logo_asset_path IS NULL
       AND logo_url LIKE '%/object/public/mockup-assets/%';
  END IF;
END
$mk_backfill$;

UPDATE public.profiles
   SET avatar_path = split_part(avatar_url, '/object/public/avatars/', 2)
 WHERE avatar_path IS NULL
   AND avatar_url LIKE '%/object/public/avatars/%';

-- 3) Fecha os buckets
UPDATE storage.buckets SET public = false WHERE id IN ('avatars', 'mockup-assets');

-- 4) Leitura: só objeto do próprio dono (pasta raiz = user_id) ou admin.
--    `has_role` já é SECURITY DEFINER com search_path fixo.
DROP POLICY IF EXISTS "Anyone can view mockup assets" ON storage.objects;
DROP POLICY IF EXISTS mockup_assets_owner_select ON storage.objects;
CREATE POLICY mockup_assets_owner_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'mockup-assets'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.has_role((SELECT auth.uid()), 'admin')
    )
  );

DROP POLICY IF EXISTS avatars_owner_select ON storage.objects;
CREATE POLICY avatars_owner_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.has_role((SELECT auth.uid()), 'admin')
    )
  );

-- 5) O anônimo (link de aprovação) continua enxergando o mockup que é a imagem da
--    própria proposta, mas só através da URL assinada gerada pela edge
--    `get-approval-mockup` com service_role — RLS de storage.objects não vale para
--    service_role. Nenhuma policy `anon` é criada aqui de propósito.