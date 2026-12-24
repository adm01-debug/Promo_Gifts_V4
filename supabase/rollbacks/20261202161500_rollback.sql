-- Rollback de supabase/migrations/20261202161500_seed_security_settings_geo_blocking.sql
--
-- Remove a linha `geo_blocking` SOMENTE se ela ainda estiver no valor
-- semeado pela migration. Se um admin ja configurou o bloqueio pela tela, o
-- setting_value mudou e o DELETE nao casa: a configuracao real nao e apagada
-- por um rollback.

DELETE FROM public.security_settings
WHERE setting_key = 'geo_blocking'
  AND setting_value = jsonb_build_object('enabled', false, 'mode', 'whitelist');
