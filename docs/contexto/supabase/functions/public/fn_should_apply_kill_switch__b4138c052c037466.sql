CREATE OR REPLACE FUNCTION public.fn_should_apply_kill_switch(p_switch_name text, p_bucket_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
DECLARE
    v_rollout INTEGER;
    v_enabled BOOLEAN;
BEGIN
    SELECT enabled, rollout_percentage INTO v_enabled, v_rollout
    FROM public.system_kill_switches
    WHERE switch_name = p_switch_name;

    IF NOT FOUND OR v_enabled THEN
        RETURN FALSE; -- Switch is ACTIVE (not killed)
    END IF;

    -- If enabled = false, check rollout
    -- Deterministic bucket between 0-99
    RETURN (abs(hashtext(p_bucket_key)) % 100) < v_rollout;
END;
$function$
