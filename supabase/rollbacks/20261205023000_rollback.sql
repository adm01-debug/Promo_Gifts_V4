-- Rollback: 20261205023000_anon_write_grants_telemetria_allowlist
--
-- A migration so REAFIRMA o INSERT que a 20261204233000 ja havia concedido
-- (GRANT idempotente), e o bloco DO$e22$ apenas VALIDA (nao altera nada).
-- Desfazer o GRANT seria reabrir a perda de telemetria publica; o estado
-- anterior e o posterior sao o mesmo em permissao.
--
-- Rollback intencionalmente vazio de efeito: registra que nada foi concedido a
-- mais. Se for preciso revogar de fato o INSERT anonimo (decisao de negocio:
-- parar de coletar telemetria de visitante), use:

--   REVOKE INSERT ON TABLE
--       public.analytics_events,
--       public.catalog_analytics,
--       public.favorite_item_reactions,
--       public.frontend_telemetry,
--       public.kill_switch_hits,
--       public.product_views,
--       public.search_analytics
--     FROM anon;

SELECT 1 WHERE false;