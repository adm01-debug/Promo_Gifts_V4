-- Rollback: 20261208200000_magic_up_leitura_por_supervisor
-- Remove somente as policies de leitura da supervisao. As policies "own" e o
-- helper is_coord_or_above nao sao tocados.

DROP POLICY IF EXISTS "brand_kits_coordinator read" ON public.magic_up_brand_kits;
DROP POLICY IF EXISTS "campaigns_coordinator read" ON public.magic_up_campaigns;
DROP POLICY IF EXISTS "comments_coordinator read" ON public.magic_up_comments;
DROP POLICY IF EXISTS "generations_coordinator read" ON public.magic_up_generations;
DROP POLICY IF EXISTS "public_shares_coordinator read" ON public.magic_up_public_shares;
DROP POLICY IF EXISTS "reactions_coordinator read" ON public.magic_up_reactions;
DROP POLICY IF EXISTS "generated_mockups_coordinator read" ON public.generated_mockups;
