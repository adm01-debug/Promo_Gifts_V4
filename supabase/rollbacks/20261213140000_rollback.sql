-- Desfaz o coletor semanal do feed SPOT CustomizationTables.
SELECT cron.unschedule('spot-cust-weekly-sync')
 WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'spot-cust-weekly-sync');

DROP FUNCTION IF EXISTS public.fn_spot_customization_sync_tick(boolean);
DROP FUNCTION IF EXISTS public.fn_spot_customization_ingest(jsonb, uuid);
-- Dados: nenhum. O Bronze (`supplier_customization_raw`) e o log (`spot_stock_collect_log`)
-- já existiam antes desta migration; as linhas novas ficam e são idempotentes pelo content_hash.
