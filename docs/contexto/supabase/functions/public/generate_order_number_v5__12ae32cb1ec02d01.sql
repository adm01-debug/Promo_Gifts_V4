CREATE OR REPLACE FUNCTION public.generate_order_number_v5()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  year_suffix TEXT;
  prefixo     TEXT;
  next_val    INTEGER;
BEGIN
  IF NEW.order_number IS NULL OR NEW.order_number = '' THEN
    year_suffix := to_char(now(), 'YY');
    prefixo     := 'PED-' || year_suffix || '-';

    -- GUARD: serializa a numeracao deste ano dentro da transacao. Sem isso, dois INSERT simultaneos
    -- leem o mesmo maximo, geram o mesmo numero e o segundo morre em orders_order_number_key.
    PERFORM pg_advisory_xact_lock(hashtext('public.orders:order_number:' || year_suffix));

    -- GUARD: MAX(sufixo) + 1, nunca count(*) + 1. count(*) nao e monotonico; com ele, excluir um
    -- pedido fazia o proximo numero colidir com um numero existente e travava a criacao de pedidos.
    SELECT COALESCE(MAX(substring(o.order_number FROM char_length(prefixo) + 1)::INTEGER), 0) + 1
      INTO next_val
      FROM public.orders o
     WHERE o.order_number LIKE prefixo || '%'
       AND substring(o.order_number FROM char_length(prefixo) + 1) ~ '^[0-9]+$';

    NEW.order_number := prefixo || lpad(next_val::TEXT, 4, '0');
  END IF;

  RETURN NEW;
END;
$function$
