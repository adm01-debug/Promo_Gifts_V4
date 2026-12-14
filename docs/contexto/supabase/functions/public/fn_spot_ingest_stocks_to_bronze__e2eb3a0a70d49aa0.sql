CREATE OR REPLACE FUNCTION public.fn_spot_ingest_stocks_to_bronze(p_stocks jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sid        CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_received   int;
  v_valid      int;
  v_matched    int;
  v_changed    int;
BEGIN
  IF p_stocks IS NULL OR jsonb_typeof(p_stocks) <> 'array' THEN
    RAISE EXCEPTION 'fn_spot_ingest_stocks_to_bronze: payload de estoque deve ser um array jsonb'
      USING ERRCODE = '22023';
  END IF;

  v_received := jsonb_array_length(p_stocks);

  WITH items AS (
    SELECT btrim(i.item ->> 'Sku') AS sku, i.item, i.ord
    FROM jsonb_array_elements(p_stocks) WITH ORDINALITY AS i(item, ord)
    WHERE jsonb_typeof(i.item) = 'object'
  ), dedup AS (          -- SKU repetido no payload: vale a ultima ocorrencia
    SELECT DISTINCT ON (sku)
           sku, item,
           encode(extensions.digest(item::text, 'sha256'), 'hex') AS h
    FROM items
    WHERE sku IS NOT NULL AND sku <> ''
    ORDER BY sku, ord DESC
  ), alvo AS (
    SELECT spr.id, d.item, d.h, (spr.stock_hash IS DISTINCT FROM d.h) AS mudou
    FROM dedup d
    JOIN public.supplier_products_raw spr
      ON spr.supplier_id = v_sid AND spr.supplier_sku = d.sku
  ), gravou AS (
    UPDATE public.supplier_products_raw spr
       SET stock_data      = a.item,
           stock_hash      = a.h,
           stock_synced_at = now(),
           stock_status    = CASE WHEN a.mudou THEN 'pending'::public.supplier_raw_status
                                  ELSE spr.stock_status END
      FROM alvo a
     WHERE spr.id = a.id
    RETURNING a.mudou
  )
  SELECT (SELECT count(*) FROM dedup),
         (SELECT count(*) FROM gravou),
         (SELECT count(*) FROM gravou WHERE mudou)
    INTO v_valid, v_matched, v_changed;

  RETURN jsonb_build_object(
    'items_received',     v_received,
    'items_valid',        v_valid,
    'bronze_updated',     v_matched,
    'bronze_changed',     v_changed,
    'bronze_unchanged',   v_matched - v_changed,
    'skus_not_in_bronze', v_valid - v_matched,
    'at',                 now()
  );
END;
$function$
