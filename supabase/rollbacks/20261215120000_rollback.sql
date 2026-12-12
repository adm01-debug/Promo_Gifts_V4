-- Rollback de 20261215120000_backfill_supplier_external_id_recorrente.sql
-- Remove o cron e a funcao. Os ids ja preenchidos NAO sao apagados: eles sao
-- dado correto e a migration 20261121223000 os reconstitui de qualquer forma.

select cron.unschedule('backfill-supplier-external-id')
where exists (select 1 from cron.job where jobname = 'backfill-supplier-external-id');

drop function if exists public.fn_backfill_supplier_external_id();