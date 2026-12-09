-- Rollback: 20261209210000_recently_viewed_unique_user_product
-- Remove o índice único (user_id, product_id). Nenhum dado é tocado.
-- Efeito no front: o upsert de recently_viewed_products passa a falhar (sem constraint para
-- ON CONFLICT); o erro é engolido e a faixa continua só em localStorage.
DROP INDEX IF EXISTS public.recently_viewed_products_user_product_uidx;
