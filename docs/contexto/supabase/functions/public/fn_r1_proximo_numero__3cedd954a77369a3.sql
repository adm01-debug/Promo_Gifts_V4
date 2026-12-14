CREATE OR REPLACE FUNCTION public.fn_r1_proximo_numero(p_family text, p_dry_run boolean DEFAULT true)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_status text;
  v_last   integer;
  v_max    integer;
  v_seq    integer;
BEGIN
  PERFORM public.fn_r1_exige_acesso(p_dry_run IS NOT TRUE);

  SELECT status INTO v_status FROM public.product_families WHERE code = p_family;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sigla % nao existe', p_family USING ERRCODE = '22023';
  END IF;

  IF p_dry_run IS TRUE THEN
    SELECT last_seq INTO v_last FROM public.product_code_counters WHERE family_code = p_family;
    SELECT max(seq) INTO v_max FROM public.product_code_registry WHERE family_code = p_family AND kind = 'produto';
    v_seq := greatest(COALESCE(v_last, 0), COALESCE(v_max, 0)) + 1;
  ELSE
    IF v_status IS DISTINCT FROM 'aprovada' THEN
      RAISE EXCEPTION 'sigla % nao esta aprovada (status %): nao reserva numero', p_family, v_status USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO public.product_code_counters AS c (family_code, last_seq)
    VALUES (p_family, 1)
    ON CONFLICT (family_code) DO UPDATE SET last_seq = c.last_seq + 1, updated_at = now()
    RETURNING last_seq INTO v_seq;
    IF v_seq <= COALESCE((SELECT max(seq) FROM public.product_code_registry
                           WHERE family_code = p_family AND kind = 'produto'), 0) THEN
      RAISE EXCEPTION 'contador atras do livro (%): recusado', p_family USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF v_seq > 999999 THEN
    RAISE EXCEPTION 'sigla % esgotada (999999)', p_family USING ERRCODE = 'P0001';
  END IF;
  RETURN public.fn_r1_formata_codigo(p_family, v_seq);
END;
$function$
