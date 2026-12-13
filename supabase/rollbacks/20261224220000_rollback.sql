-- Rollback de 20261224220000_desativa_webhook_champions_projeto_antigo
-- Reativa o webhook "Promo Champions Sync" (estado vivo de 13/12/2026). Aponta para projeto morto: não usar.
UPDATE public.outbound_webhooks
   SET active = true
 WHERE id = 'ba1be942-e8cd-47ca-bee5-741af211a885'
   AND url NOT LIKE '%doufsxqlfjyuvxuezpln%'
   AND url NOT LIKE '%usyxfpqlsspldubptrdl%';
