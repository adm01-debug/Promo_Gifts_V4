CREATE OR REPLACE FUNCTION public.fn_block_promo_code_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_setting('app.promo_code_correction', true) = 'on' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'código Promo de % já emitido (%): não pode ser alterado; correção só por fn_correct_promo_code',
    TG_TABLE_NAME, OLD.promo_code
    USING ERRCODE = 'P0001';
END;
$function$
