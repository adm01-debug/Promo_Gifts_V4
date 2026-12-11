CREATE OR REPLACE FUNCTION public.fn_supplier_freshness_check()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  r          record;
  v_abertos  int := 0;
  v_mantidos int := 0;
  v_resolv   int := 0;
  v_novo     boolean;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND session_user NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'fn_supplier_freshness_check: acesso negado' USING ERRCODE = '42501';
  END IF;

  FOR r IN SELECT * FROM public.v_supplier_freshness WHERE situacao = 'parado' LOOP
    INSERT INTO public.supplier_freshness_alert_log
      (supplier_id, canal, situacao, severidade, mensagem, ultimo_dado_novo_em, atraso_horas, falhas)
    VALUES (r.supplier_id, r.canal, r.situacao, r.severidade_parado,
            'Fornecedor "' || r.supplier_name || '": canal ' || r.canal || ' parado, sem dado novo ha '
              || COALESCE(r.atraso_dias::text, 'sempre') || ' dia(s)'
              || CASE WHEN r.falhas > 0 THEN ' (' || r.falhas || ' falhas acumuladas)' ELSE '' END
              || CASE WHEN r.rodou_sem_dado_novo THEN ' - a rotina roda e nao traz dado novo' ELSE '' END,
            r.ultimo_dado_novo_em, r.atraso_horas, r.falhas)
    ON CONFLICT (supplier_id, canal) WHERE resolvido_em IS NULL DO UPDATE
      SET ultima_confirmacao_em = now(), atraso_horas = EXCLUDED.atraso_horas,
          falhas = EXCLUDED.falhas, ultimo_dado_novo_em = EXCLUDED.ultimo_dado_novo_em,
          mensagem = EXCLUDED.mensagem
    RETURNING (xmax = 0) INTO v_novo;
    IF v_novo THEN
      v_abertos := v_abertos + 1;
      RAISE WARNING 'ALERT[supplier_freshness]: Fornecedor % canal % parado (sem dado novo ha % dia(s))',
        r.supplier_name, r.canal, COALESCE(r.atraso_dias::text, 'sempre');
    ELSE
      v_mantidos := v_mantidos + 1;
    END IF;
  END LOOP;

  UPDATE public.supplier_freshness_alert_log a
     SET resolvido_em = now()
   WHERE a.resolvido_em IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.v_supplier_freshness f
                      WHERE f.supplier_id = a.supplier_id AND f.canal = a.canal AND f.situacao = 'parado');
  GET DIAGNOSTICS v_resolv = ROW_COUNT;

  RETURN jsonb_build_object('abertos', v_abertos, 'mantidos', v_mantidos, 'resolvidos', v_resolv, 'checked_at', now());
END;
$function$
