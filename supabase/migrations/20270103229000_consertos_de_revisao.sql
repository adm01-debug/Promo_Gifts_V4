-- Tres consertos achados na releitura das revisoes antigas, cada um confirmado no banco vivo em 27/12/2026.
--
-- Rollback: supabase/rollbacks/20270103229000_rollback.sql
--
-- 1) Compras: v_compras_catalogo mostrava, na linha de cada cor, o identificador do produto no lugar do da variante. Na XBZ isso
--    atinge 9.623 das 14.245 linhas, e e por esse numero que o Supply poe a peca no carrinho do fornecedor. Conferido com o
--    retorno do fornecedor: o da variante casa com a referencia da cor. A cor sem identificador proprio fica sem nenhum, em vez
--    de mostrar o de outra (37 linhas hoje, todas sem estoque): o carrinho do Supply nao aceita linha sem ele.
-- 2) Previsao de ruptura: contava como futura a que ja aconteceu (5.041 de 7.978 em 30 dias), e dava por resolvida com qualquer
--    entrega, mesmo de uma peca.
-- 3) Mensagens com acento quebrado em fn_revoke_sessions_on_deactivate.
-- Aplicar depois da 20270102120000, que tambem regrava a visao. Reaplicavel.

do $$
begin
  if to_regprocedure('public.fn_custos_visiveis()') is null then
    raise exception 'aplique antes a 20270102120000';
  end if;
end $$;

create or replace view public.v_compras_catalogo with (security_invoker=on) as
SELECT p.id AS pim_product_id,
    v.id AS pim_variant_id,
    p.sku,
    p.sku_promo,
    p.name,
    p.supplier_id,
    s.code AS supplier_code,
    s.name AS supplier_name,
    COALESCE(v.supplier_sku, p.supplier_reference) AS supplier_reference,
    COALESCE(v.supplier_external_id, CASE WHEN NOT EXISTS (
        SELECT 1 FROM product_variants o WHERE o.product_id = p.id AND o.supplier_external_id = p.supplier_external_id AND o.id <> v.id
      ) THEN p.supplier_external_id END) AS supplier_external_id,
    (c_.cost_price)::numeric(10,2) AS cost_price,
    p.sale_price,
    p.suggested_price,
    p.ipi_rate,
    p.ncm_code,
    p.min_quantity,
    p.min_order_quantity,
    s.min_order_value,
    COALESCE(v.stock_quantity, p.stock_quantity) AS stock_quantity,
    p.is_stockout,
    p.last_stock_update_at,
    p.xbz_stock_reliability_text,
    v.color_id,
    v.color_name,
    v.color_code,
    v.color_hex,
    v.size_code,
    p.primary_image_url AS image_url,
    p.lead_time_days,
    p.price_updated_at,
    p.price_verified_at,
    p.price_freshness_threshold_days,
    p.updated_at
   FROM (((products p
     LEFT JOIN fn_custos_visiveis() c_(product_id, cost_price) ON ((c_.product_id = p.id)))
     JOIN suppliers s ON ((s.id = p.supplier_id)))
     LEFT JOIN product_variants v ON (((v.product_id = p.id) AND v.is_active)))
  WHERE (p.is_active AND (NOT COALESCE(p.is_deleted, false)) AND s.active AND s.is_product_supplier);

CREATE OR REPLACE FUNCTION public.fn_ruptura_forecast_7_15_30()
 RETURNS TABLE(horizonte_dias integer, novos_ruptura bigint, com_restock bigint, net_ruptura bigint, score_medio numeric, gap_total_un bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'acesso negado: funcao analitica requer papel admin'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY

  WITH alert AS (
    SELECT a.vss_id, a.cobertura_dias, a.score_composto, a.gap_unidades
    FROM public.mv_stock_rupture_alert a
  ),
  restock AS (
    SELECT vss.id AS vss_id,
           ARRAY[vss.next_quantity_1, vss.next_quantity_2, vss.next_quantity_3,
                 vss.next_quantity_4, vss.next_quantity_5, vss.next_quantity_6] AS qtys,
           ARRAY[vss.next_date_1, vss.next_date_2, vss.next_date_3,
                 vss.next_date_4, vss.next_date_5, vss.next_date_6] AS dates
    FROM public.variant_supplier_sources vss
  )
  SELECT h.horizonte_dias,
         c.novos_ruptura,
         c.com_restock,
         GREATEST(c.novos_ruptura - c.com_restock, 0) AS net_ruptura,
         c.score_medio,
         c.gap_total_un
  FROM (VALUES (7), (15), (30)) AS h(horizonte_dias)
  CROSS JOIN LATERAL (
    SELECT COUNT(*)::bigint AS novos_ruptura,
           -- so conta como resolvido se o que chega no prazo cobre a falta
           COUNT(*) FILTER (WHERE (
             SELECT sum(r.qtys[s.i]) FROM restock r, generate_subscripts(r.qtys, 1) AS s(i)
             WHERE r.vss_id = alert.vss_id
               AND r.qtys[s.i] > 0
               AND r.dates[s.i] BETWEEN CURRENT_DATE AND CURRENT_DATE + h.horizonte_dias
           ) >= greatest(alert.gap_unidades, 1))::bigint AS com_restock,
           ROUND(AVG(alert.score_composto), 1) AS score_medio,
           COALESCE(SUM(alert.gap_unidades), 0)::bigint AS gap_total_un
    FROM alert
    -- o que ja acabou nao e previsao
    WHERE alert.cobertura_dias > 0 AND alert.cobertura_dias <= h.horizonte_dias
  ) c
  ORDER BY h.horizonte_dias;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_revoke_sessions_on_deactivate(_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  _caller uuid := auth.uid();
  _target_active boolean;
  _sessions integer;
BEGIN
  IF _caller IS NULL THEN
    RAISE EXCEPTION 'insufficient_privilege: chamada sem usuário autenticado'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_supervisor_or_above(_caller) THEN
    RAISE EXCEPTION 'insufficient_privilege: requer supervisor ou acima'
      USING ERRCODE = '42501';
  END IF;

  IF _user_id = _caller THEN
    RAISE EXCEPTION 'self_revocation_denied: use o logout em outros dispositivos'
      USING ERRCODE = '42501';
  END IF;

  SELECT is_active INTO _target_active
    FROM public.profiles WHERE user_id = _user_id;

  IF _target_active IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF _target_active IS TRUE THEN
    RAISE EXCEPTION 'target_still_active: esta função só revoga sessão de usuário já desativado'
      USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO _sessions FROM auth.sessions WHERE user_id = _user_id;

  UPDATE auth.refresh_tokens rt
     SET revoked = true
    FROM auth.sessions s
   WHERE rt.session_id = s.id
     AND s.user_id = _user_id;

  UPDATE auth.sessions
     SET refresh_token_hmac_key = NULL
   WHERE user_id = _user_id;

  PERFORM public.revoke_all_user_tokens(_user_id);

  BEGIN
    INSERT INTO public.admin_audit_log
      (user_id, action, resource_type, resource_id, status, details)
    VALUES (
      _caller,
      'session.revoke_on_deactivate',
      'user',
      _user_id::text,
      'success',
      jsonb_build_object(
        'source', 'fn_revoke_sessions_on_deactivate',
        'sessions_found', _sessions
      )
    );
  EXCEPTION WHEN others THEN
    NULL;
  END;

  RETURN jsonb_build_object('revoked', true, 'sessions_found', _sessions);
END;
$function$;
