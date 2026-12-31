-- Rollback de 20261227100000_kit_publico_por_token.sql
--
-- Reversão total e segura: a migration só CRIA duas funções e reescreve um
-- COMMENT. Nenhuma tabela, coluna, policy ou dado é tocado, então remover as
-- funções devolve o banco ao estado anterior byte a byte — com uma consequência
-- de produto, não de dados: a rota pública /kit/:token passa a responder
-- "link inválido" para todo token, porque o front depende destas duas RPCs.
--
-- Os tokens já gerados continuam na tabela e voltam a funcionar assim que a
-- migration for reaplicada. Nada é perdido.

DROP FUNCTION IF EXISTS public.get_kit_public_by_token(text);
DROP FUNCTION IF EXISTS public.mark_kit_viewed(text);

-- COMMENT volta ao texto que estava em produção antes (baseline
-- 20261224231000_baseline_schema.sql:94454).
COMMENT ON TABLE public.kit_share_tokens IS
  'LEGADO (catalogado 2026-12-09, mantido, nao apagar): Nenhum no app (0 ocorrências em src/ e edges). No banco: record_public_token_failure expira tokens ativos (baseline:69756) e os gatilhos trg_owner__kit_share_tokens__seller_id, trg_validate_kit_share_token_status e trg_dispatch_webhook_kit_share… || Anterior: Migrado do Lovable em 2026-05-22 (Lote C). Tokens públicos de compartilhamento de kits customizados.';
