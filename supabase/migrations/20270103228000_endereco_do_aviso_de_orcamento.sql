-- Aviso de orcamento reaberto ao Champions: endereco do projeto atual, ainda desligado.
--
-- Rollback: supabase/rollbacks/20270103228000_rollback.sql
--
-- O cadastro apontava para um projeto que nao existe mais. O envio completo do orcamento segue pela quote-sync-promo-champions;
-- este aviso so conta que ele voltou para edicao (quote.draft) ou ficou pronto de novo (quote.pending).
-- Continua com active = false: quem liga e o coordenador, depois da porta receive-quote-sync no ar. Reaplicavel.
update public.outbound_webhooks
   set url = 'https://usyxfpqlsspldubptrdl.supabase.co/functions/v1/receive-quote-sync',
       events = array['quote.pending', 'quote.draft'],
       secret_ref = 'PROMOGIFTS_WEBHOOK_SECRET',
       description = 'Orcamento voltou para edicao ou ficou pronto de novo. O conteudo vai pelo envio completo.'
 where id = 'ba1be942-e8cd-47ca-bee5-741af211a885' and not active;
