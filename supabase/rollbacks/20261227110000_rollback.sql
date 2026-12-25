-- Rollback de 20261227110000_numero_de_pedido_nao_repete
--
-- Restaura public.generate_order_number_v5 exatamente como estava em producao antes da migration
-- (corpo lido de pg_get_functiondef em 18/12/2026). Reverter traz de volta o bug conhecido:
-- count(*) + 1 nao e monotonico e, com orders_order_number_key UNIQUE (order_number), uma unica
-- exclusao de pedido volta a travar a criacao de pedidos do ano (SQLSTATE 23505).
--
-- Nao mexe no gatilho trg_orders_gen_number nem em GRANTs: a migration tambem nao mexeu.

CREATE OR REPLACE FUNCTION public.generate_order_number_v5()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE year_suffix TEXT := to_char(now(), 'YY'); next_val INTEGER;
BEGIN
    IF NEW.order_number IS NULL OR NEW.order_number = '' THEN
        SELECT count(*) + 1 INTO next_val FROM public.orders
        WHERE order_number LIKE 'PED-' || year_suffix || '-%';
        NEW.order_number := 'PED-' || year_suffix || '-' || lpad(next_val::text, 4, '0');
    END IF;
    RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.generate_order_number_v5() IS NULL;
