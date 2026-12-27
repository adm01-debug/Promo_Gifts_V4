-- Rollback de 20270103227500_destino_supply.sql
-- Desliga o destino. O cadastro e as entregas ficam.
select public.eventos_destino_ativar('supply', false) where exists (select 1 from public.evento_destinos where nome = 'supply');
