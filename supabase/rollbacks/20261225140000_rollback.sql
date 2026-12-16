-- Rollback de 20261225140000_fotos_pela_api_do_fornecedor.sql
-- Para o cron e devolve a esteira ao fornecedor fixo 'XBZ'. Nao apaga foto nem linha da fila: as pendentes
-- de outros fornecedores saem da esteira como 'skipped', para nao serem gravadas como XBZ.
DO $rb$
DECLARE
  v_def text;
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'fotos-api-enfileirar') THEN
    PERFORM cron.unschedule('fotos-api-enfileirar');
  END IF;

  UPDATE public.xbz_gallery_staging g
     SET status = 'skipped', error_message = 'rollback 20261225140000', updated_at = now()
    FROM public.suppliers s
   WHERE s.id = g.supplier_id AND s.code <> 'XBZ' AND g.source = 'api'
     AND g.status IN ('pending', 'uploading', 'error');

  v_def := pg_get_functiondef('public.fn_xbz_harvest_image_batch()'::regprocedure);
  v_def := replace(v_def, E'\n               COALESCE((SELECT s.code FROM public.suppliers s WHERE s.id = xgs.supplier_id), ''XBZ'') AS supplier_code,', '');
  v_def := replace(v_def, 'v_rec.supplier_code, v_rec.supplier_code, false, true, c_org', '''XBZ'',''XBZ'', false, true, c_org');
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.fn_xbz_dispatch_image_batch(integer)'::regprocedure);
  v_def := replace(v_def, E',\n               COALESCE((SELECT s.code FROM public.suppliers s WHERE s.id = xgs.supplier_id), ''XBZ'') AS supplier_code', '');
  v_def := replace(v_def, '''supplier'',lower(v_img.supplier_code)', '''supplier'',''xbz''');
  EXECUTE v_def;

  DROP FUNCTION IF EXISTS public.fn_enfileirar_fotos_da_api(integer);
END
$rb$;
