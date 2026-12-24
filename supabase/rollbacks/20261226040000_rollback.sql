-- Rollback: 20261226040000_preco_conferido_pela_api
-- Para a rotina e remove a funcao. As datas ja gravadas ficam (sao leituras reais do fornecedor).
DO $r$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'preco-conferido-api') THEN
    PERFORM cron.unschedule('preco-conferido-api');
  END IF;
END
$r$;
DROP FUNCTION IF EXISTS public.fn_confirmar_preco_pela_api(integer);
