-- Migration: 20261207175000_grant_select_views_dimensoes
-- Rollback: supabase/rollbacks/20261207175000_rollback.sql
--
-- Objetivo: dar leitura ao papel `authenticated` nas duas views de auditoria de
-- dimensoes, para que a tela de qualidade de dimensoes e peso
-- (/admin/descontinuados) consiga abrir. Hoje so `service_role` le, e o front
-- recebe `permission denied for view`.
--
-- Estado medido em producao (doufsxqlfjyuvxuezpln, 2026-12-07):
--   v_products_dimensions_audit      security_invoker=true  authenticated SELECT=false
--   v_dimensions_source_divergence   security_invoker=true  authenticated SELECT=false
--   suppliers (tabela base)          RLS=true, 5 politicas, authenticated SELECT=false
--                                    mas authenticated JA tem INSERT/UPDATE/DELETE
--                                    e a politica `suppliers_authenticated_read`
--                                    (SELECT, role authenticated, USING true) existe
--                                    sem o GRANT correspondente — politica morta.
--
-- Por que suppliers entra aqui: as duas views sao `security_invoker=true`, logo
-- rodam com os privilegios de quem chama. Sem SELECT em `suppliers` o GRANT nas
-- views nao resolve nada — a consulta falha na tabela base. O GRANT abaixo apenas
-- habilita a politica de leitura que o proprio banco ja declara para
-- `authenticated`; a RLS continua valendo e filtrando as linhas.
--
-- `products` (a outra base) ja tem SELECT para authenticated, com RLS e 5 politicas.
--
-- O que a tela passa a mostrar (contado no banco em 2026-12-07, produtos ativos):
--   426 sem nenhuma dimensao · 378 sem peso · 2.951 sem fonte declarada
--   22 com medida fisicamente impossivel (todas acima de 2 m, severity=critical),
--      ex.: ER143B 330 x 1400 cm pesando 1,6 kg; IS-01500 500 cm pesando 219 g.
--   Frete e calculado por medida e peso: cada um desses erra o frete do pedido.

BEGIN;

GRANT SELECT ON public.suppliers TO authenticated;
GRANT SELECT ON public.v_products_dimensions_audit TO authenticated;
GRANT SELECT ON public.v_dimensions_source_divergence TO authenticated;

COMMIT;
