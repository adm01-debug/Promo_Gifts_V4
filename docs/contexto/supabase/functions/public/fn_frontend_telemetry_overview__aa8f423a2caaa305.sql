CREATE OR REPLACE FUNCTION public.fn_frontend_telemetry_overview(p_days integer DEFAULT 7)
 RETURNS json
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    WITH janela AS (
        SELECT *
          FROM public.frontend_telemetry
         WHERE created_at >= now() - make_interval(days => GREATEST(1, LEAST(90, p_days)))
    )
    SELECT json_build_object(
        'window_days', GREATEST(1, LEAST(90, p_days)),
        'generated_at', now(),
        'total_eventos', (SELECT count(*) FROM janela),
        'por_tipo', (
            SELECT COALESCE(jsonb_agg(jsonb_build_object(
                       'event_type', t.event_type,
                       'total', t.total,
                       'sessoes', t.sessoes,
                       'last_seen', t.last_seen
                   ) ORDER BY t.total DESC), '[]'::jsonb)
              FROM (
                SELECT event_type,
                       count(*) AS total,
                       count(DISTINCT session_id) AS sessoes,
                       max(created_at) AS last_seen
                  FROM janela
                 GROUP BY event_type
              ) t
        ),
        'erros_top', (
            SELECT COALESCE(jsonb_agg(x), '[]'::jsonb) FROM (
                SELECT name,
                       count(*) AS total,
                       count(DISTINCT session_id) AS sessoes,
                       max(created_at) AS last_seen
                  FROM janela
                 WHERE event_type = 'error'
                 GROUP BY name
                 ORDER BY count(*) DESC
                 LIMIT 10
            ) x
        ),
        'lentas_top', (
            SELECT COALESCE(jsonb_agg(x), '[]'::jsonb) FROM (
                SELECT name,
                       count(*) AS amostras,
                       round(percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms)::numeric) AS p95_ms,
                       round(avg(duration_ms)::numeric) AS media_ms
                  FROM janela
                 WHERE event_type = 'performance'
                   AND duration_ms IS NOT NULL
                 GROUP BY name
                HAVING count(*) >= 5
                 ORDER BY percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms) DESC NULLS LAST
                 LIMIT 10
            ) x
        ),
        'handoffs', (
            SELECT COALESCE(jsonb_agg(x), '[]'::jsonb) FROM (
                SELECT replace(name, 'quote_builder_handoff:', '') AS fonte,
                       count(*) AS total,
                       max(created_at) AS last_seen
                  FROM janela
                 WHERE event_type = 'interaction'
                   AND name LIKE 'quote_builder_handoff:%'
                 GROUP BY 1
                 ORDER BY 2 DESC
            ) x
        )
    );
$function$
