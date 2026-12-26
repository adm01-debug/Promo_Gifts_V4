-- Rollback de supabase/migrations/20261227170000_linter_views_e_backups.sql
-- Restaura o estado que o linter encontrou antes da migration.

-- 1) vw_products_min_quantity volta a rodar com privilégios do owner.
alter view public.vw_products_min_quantity reset (security_invoker);

-- 2) Backups voltam a ficar sem RLS. Os grants de anon/authenticated/PUBLIC
--    não voltam: anon já não tinha acesso (REST 401 medido em 2026-12-21).
alter table if exists public._bkp_products_padronizacao_id_20261221 disable row level security;
alter table if exists public._bkp_profiles_org_20261206 disable row level security;
