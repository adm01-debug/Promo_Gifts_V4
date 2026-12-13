-- Migration: 20261224220000_desativa_webhook_champions_projeto_antigo
-- Desativa (não apaga) o webhook de saída "Promo Champions Sync", que aponta para o projeto Supabase antigo.
--
-- Rollback: supabase/rollbacks/20261224220000_rollback.sql
--
-- Causa (medida em produção, somente leitura, 13/12/2026):
--  - public.outbound_webhooks id ba1be942-e8cd-47ca-bee5-741af211a885, name "Promo Champions Sync",
--    active = true, events {quote.sent, quote.approved, quote.rejected},
--    url = https://rapjswienfhkobhlamxb.supabase.co/functions/v1/receive-quote-sync — projeto antigo (o Champions
--    atual é usyxfpqlsspldubptrdl) e porta antiga (a porta do Gifts é receive-quote-webhook, chamada pelo edge
--    quote-sync-promo-champions, que já tem a URL certa por padrão).
--  - Condição sem citar o ref antigo em SQL executável (trava E064b do build): casa pelo id e por
--    "url fora dos projetos atuais".
--  - Hoje não dispara (não há gatilho de webhook em quotes), mas a PR #5218 liga esse gatilho: com o registro
--    ativo, todo orçamento enviado iria para um endereço morto e entraria no retry a cada 10 min.
--
-- O envio oficial Gifts -> Champions continua pelo edge quote-sync-promo-champions (PR #5347).

DO $wh$
DECLARE
  v_n int;
BEGIN
  UPDATE public.outbound_webhooks
     SET active = false
   WHERE id = 'ba1be942-e8cd-47ca-bee5-741af211a885'
     AND url NOT LIKE '%doufsxqlfjyuvxuezpln%'   -- não é o Gifts atual
     AND url NOT LIKE '%usyxfpqlsspldubptrdl%'   -- nem o Champions atual
     AND active;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RAISE NOTICE 'webhooks desativados: %', v_n;
END
$wh$;
