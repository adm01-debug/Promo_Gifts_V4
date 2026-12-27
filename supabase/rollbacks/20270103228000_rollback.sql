-- Rollback de 20270103228000_endereco_do_aviso_de_orcamento.sql
update public.outbound_webhooks
   set url = 'https://rapjswienfhkobhlamxb.supabase.co/functions/v1/receive-quote-sync',
       events = array['quote.sent', 'quote.approved', 'quote.rejected'], secret_ref = null, description = null, active = false
 where id = 'ba1be942-e8cd-47ca-bee5-741af211a885';
