-- Migration: 20261206083000_frontend_telemetry_admin_read
-- Rollback: supabase/rollbacks/20261206083000_rollback.sql
--
-- Causa (medida em producao, 2026-12-06):
--   `public.frontend_telemetry` tem RLS habilitada e DUAS policies, ambas de
--   INSERT (`frontend_telemetry_insert_anon` e
--   `frontend_telemetry_insert_authenticated`, polcmd = 'a'). Nao existe
--   nenhuma policy de SELECT. O role `authenticated` TEM o grant de SELECT,
--   mas sem policy a RLS nega toda leitura: o grant nao serve de nada.
--
--   Resultado: a tabela e somente-escrita. 136.080 linhas acumuladas (75.493
--   `performance`, 45.815 `error`, 13.142 `ux_action`, 1.630 `interaction`)
--   que nenhuma tela, view ou funcao consegue ler.
--
--   Evidencia (mesma consulta, dois roles):
--
--     -- como postgres
--     SELECT count(*) FROM frontend_telemetry
--      WHERE event_type='interaction' AND name LIKE 'quote_builder_handoff:%';
--     -- 32 (janela de 7 dias)
--
--     SET LOCAL ROLE authenticated;
--     -- mesma consulta: 0
--
--   Por isso o cartao `QuoteBuilderHandoffCard` em /admin/telemetria mostra
--   "nenhum handoff" enquanto o banco guarda 32 handoffs reais na janela de 7
--   dias (24 `fromCart`, 8 `fromUrlParamsSingle`, ultimo em 2026-12-04).
--
-- Correcao (duas partes, menor privilegio):
--   1. Policy de SELECT `frontend_telemetry_admin_read`, apenas para admin
--      (`is_admin_or_above`), seguindo a convencao ja usada em
--      access_blocked_log, bot_detection_log, inbound_webhook_events e outras
--      tabelas de log deste banco. Telemetria carrega url, user_agent,
--      session_id e user_id: nao deve ser legivel por qualquer autenticado.
--   2. Funcao de leitura agregada `fn_frontend_telemetry_overview(p_days)`,
--      SECURITY INVOKER: 136 mil linhas nao devem viajar para o navegador.
--      Como e INVOKER, a propria policy acima continua valendo — a funcao nao
--      abre acesso a ninguem que a policy nao autorize.
--
-- Nada e apagado e nenhuma policy existente e alterada: as duas de INSERT
-- continuam como estao.

-- 1) Leitura por admin -------------------------------------------------------

DROP POLICY IF EXISTS frontend_telemetry_admin_read ON public.frontend_telemetry;

CREATE POLICY frontend_telemetry_admin_read
    ON public.frontend_telemetry
    FOR SELECT
    TO authenticated
    USING (public.is_admin_or_above((SELECT auth.uid())));

COMMENT ON POLICY frontend_telemetry_admin_read ON public.frontend_telemetry IS
    'Leitura de telemetria so para admin: a tabela guarda url, user_agent, '
    'session_id e user_id. Antes desta policy a tabela era somente-escrita '
    '(grant de SELECT sem policy => RLS negava tudo).';

-- 2) Leitura agregada --------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_frontend_telemetry_overview(p_days integer DEFAULT 7)
RETURNS json
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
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
$$;

COMMENT ON FUNCTION public.fn_frontend_telemetry_overview(integer) IS
    'Resumo de frontend_telemetry na janela de p_days (1..90): volume por tipo, '
    'top 10 erros, top 10 rotas lentas por p95 e handoffs do QuoteBuilder por '
    'fonte. SECURITY INVOKER: respeita a policy frontend_telemetry_admin_read.';

REVOKE ALL ON FUNCTION public.fn_frontend_telemetry_overview(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_frontend_telemetry_overview(integer) TO authenticated;
