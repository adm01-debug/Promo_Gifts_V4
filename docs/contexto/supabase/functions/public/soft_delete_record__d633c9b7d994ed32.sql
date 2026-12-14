CREATE OR REPLACE FUNCTION public.soft_delete_record(p_table_name text, p_record_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_sql TEXT;
    v_rows_affected INT;
BEGIN
    IF p_table_name NOT IN ('products', 'clients', 'suppliers', 'quotes', 'orders', 'collections', 'categories') THEN
        RAISE EXCEPTION 'Invalid table name: %', p_table_name;
    END IF;

    v_sql := format(
        'UPDATE public.%I SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL',
        p_table_name
    );

    EXECUTE v_sql USING p_record_id;
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;

    RETURN v_rows_affected > 0;
END;
$function$
