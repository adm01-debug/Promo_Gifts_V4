-- Rollback de 20270103095000_foto_desconto_padrao_e_teto_aprovacao.sql
-- Desfaz a tabela de apoio da foto do "antes" das regras comerciais do orcamento.
-- E a 20270103100000 que restaura os DADOS (pelo desfazer dela); este arquivo so
-- cuida do que ESTA migration criou: a tabela public.seller_discount_limits_antes_20270103100000.
-- Nada de negocio mora aqui; nenhuma linha de seller_discount_limits e apagada.

begin;

drop table if exists public.seller_discount_limits_antes_20270103100000;

commit;