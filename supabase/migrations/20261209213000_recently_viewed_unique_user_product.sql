-- Migration: 20261209213000_recently_viewed_unique_user_product
-- Histórico "vistos recentemente" sincronizado entre dispositivos (public.recently_viewed_products).
--
-- Rollback: supabase/rollbacks/20261209213000_rollback.sql
-- (DROP INDEX do índice único; nenhum dado é tocado.)
--
-- Causa: a faixa "Vistos recentemente" só existia em localStorage
-- (src/stores/useRecentlyViewedStore.ts). A tabela (0 linhas, 4 policies por dono, trigger
-- trigger_limit_recently_viewed que mantém os 50 últimos) nunca recebeu escrita do front.
-- O front passa a fazer upsert (user_id, product_id) com viewed_at = agora; o upsert
-- (ON CONFLICT (user_id, product_id)) exige este índice único. Sem ele o mesmo produto
-- visto 2x geraria 2 linhas e comeria o limite de 50 do trigger.
--
-- Dedupe antes do índice: só remove duplicatas exatas (mesmo user_id + product_id),
-- mantendo a mais recente. Em produção a tabela tem 0 linhas (medido 2026-12-09), então
-- o DELETE é no-op; fica para o índice não falhar em outro ambiente.
-- GRANTs/policies já existem (authenticated: SELECT/INSERT/UPDATE/DELETE por dono); não mudam.

DELETE FROM public.recently_viewed_products a
USING public.recently_viewed_products b
WHERE a.user_id = b.user_id
  AND a.product_id = b.product_id
  AND (a.viewed_at, a.id) < (b.viewed_at, b.id);

CREATE UNIQUE INDEX IF NOT EXISTS recently_viewed_products_user_product_uidx
  ON public.recently_viewed_products (user_id, product_id);
