-- Resgatado de banco Docker orfao (esquema 5a545b8cdab7); NAO e migration.
-- Itens: FUNCTION:check_query_denials
-- Origem: 42cfdb4c6690/postgres

CREATE FUNCTION public.check_query_denials() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_regra text;
  v_codigo text;
  v_total bigint;
  v_abertos jsonb := '[]'::jsonb;
  v_janela interval := interval '15 minutes';
  v_minimo bigint := 10;
BEGIN
  IF to_regclass('public.pg_stat_statements') IS NULL THEN
    RETURN jsonb_build_object('status', 'indisponivel', 'motivo', 'pg_stat_statements ausente');
  END IF;
  -- `query` traz o trecho `failed to <verbo> <schema>.<tabela>` que o PostgREST
  -- grava no ERROR. O verbo identifica a policy que negou sem precisar de
  -- access log, e o resto de mensagem varia (coluna, expressao), por isso
  -- agrupamos so pela regra.
  FOR v_regra, v_codigo, v_total IN
    SELECT (regexp_match(s.query, 'failed to (select|insert|update|delete) ([a-z_]+[.][a-z0-9_]+)'))[1]
             || ' ' || (regexp_match(s.query, 'failed to (select|insert|update|delete) ([a-z_]+[.][a-z0-9_]+)'))[2],
           COALESCE(s.query ILIKE '%row-level security%', false)::text,
           sum(s.calls)::bigint
      FROM public.pg_stat_statements s
     WHERE s.query ~ 'failed to (select|insert|update|delete) [a-z_]+[.][a-z0-9_]+'
       AND (s.query ILIKE '%row-level security%'
            OR s.query ILIKE '%permission denied for table%')
       AND s.stats_since > now() - v_janela
     GROUP BY 1, 2
    HAVING sum(s.calls) >= v_minimo
  LOOP
    v_abertos := v_abertos || jsonb_build_object('regra', v_regra, 'negadas', v_total);
    IF EXISTS (
      SELECT 1 FROM public.workspace_notifications n
       WHERE n.metadata ->> 'incident_key' = 'query_denied:' || v_regra
         AND n.created_at > now() - v_janela
    ) THEN
      CONTINUE;
    END IF;
    INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
    SELECT ur.user_id,
           'Consulta negada em volume',
           format('%s foi recusada %s vez(es) nos ultimos 15 minutos (%s). A tela mostra erro e o log do navegador nao chega aqui: provavel hook apontando para tabela fora do escopo ou policy quebrada.',
                  v_regra, v_total,
                  CASE WHEN v_codigo = 'true' THEN 'row-level security' ELSE 'permissao de tabela' END),
           'error',
           'security',
           '/admin/seguranca',
           jsonb_build_object(
             'incident_key', 'query_denied:' || v_regra,
             'regra', v_regra,
             'negadas', v_total,
             'origem', 'pg_stat_statements'
           )
      FROM public.user_roles ur
     WHERE ur.role::text = 'admin';
  END LOOP;
  RETURN jsonb_build_object('janela', v_janela, 'regras_negadas', v_abertos);
END;
$$;
COMMENT ON FUNCTION public.check_query_denials() IS 'PLC-35: alerta admin quando o PostgREST recusa a mesma tabela 10+ vezes em 15 min por RLS/permissao e a RPC log_rls_denial nao registrou nada.';

