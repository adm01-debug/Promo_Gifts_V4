-- Migration: 20261202161500_seed_security_settings_geo_blocking
-- Cria a linha `geo_blocking` em public.security_settings.
--
-- Causa: src/hooks/admin/useGeoBlocking.ts le
--   security_settings where setting_key = 'geo_blocking'
-- e grava com UPDATE ... eq('setting_key','geo_blocking'). A tabela esta
-- vazia em producao (select setting_key from public.security_settings => 0
-- linhas, medido em 2026-12-02), entao a leitura devolve nada e o UPDATE do
-- toggle casa 0 linhas sem erro: o admin ve os campos no padrao, salva e
-- acredita que configurou. A PK e (setting_key) -- nao existe coluna `id`.
--
-- Valor semeado: {"enabled": false, "mode": "whitelist"}, exatamente o
-- default que o hook ja usa em memoria (useGeoBlocking.ts:22-25). Semear com
-- enabled=false nao bloqueia ninguem: isCountryAllowed() devolve true quando
-- enabled e false, e geo_allowed_countries tem 0 linhas. A migration nao
-- altera politica de acesso de usuario nenhum -- so da ao toggle uma linha
-- para escrever.
--
-- Idempotente (ON CONFLICT DO NOTHING): se a linha ja existir, nada muda.
--
-- Rollback: supabase/rollbacks/20261202161500_rollback.sql

INSERT INTO public.security_settings (setting_key, setting_value, description)
VALUES (
  'geo_blocking',
  jsonb_build_object('enabled', false, 'mode', 'whitelist'),
  'Bloqueio geografico por pais (whitelist). Lido/escrito por src/hooks/admin/useGeoBlocking.ts.'
)
ON CONFLICT (setting_key) DO NOTHING;
