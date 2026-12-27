-- Supply como destino dos avisos de cotacao, desligado.
--
-- Rollback: supabase/rollbacks/20270103227500_rollback.sql
--
-- Leva so cotacao.solicitada e cotacao.cancelada. Assina com PROMO_EVENTOS_SUPPLY, a senha que o Supply guarda como
-- PROMO_EVENTOS_SUPPLY_GIFTS. Nasce desligado: ligar e eventos_destino_ativar('supply', true), depois das duas senhas nos cofres e do
-- teste de rota. Reaplicar nao liga nem desliga. Depende de 20270103227000.
select public.eventos_destino_salvar(
  'supply', 'https://lmypcdfsrgfftzhxawao.supabase.co/functions/v1/eventos-inbox',
  array['cotacao.solicitada', 'cotacao.cancelada'], 'PROMO_EVENTOS_SUPPLY',
  coalesce((select d.ativo from public.evento_destinos d where d.nome = 'supply'), false), 10);
