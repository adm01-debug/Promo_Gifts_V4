-- Migration: 20261209110000_orfaos_outbox_webhook_e_status_spot_customizacao
-- Rollback: supabase/rollbacks/20261209110000_rollback.sql
--
-- Por que (meta do dono: nenhuma tabela/funcao orfa descartada, cada uma ganha UI e regra):
--
-- 1. webhook_outbox (0 linhas, policy webhook_outbox_service_only bloqueia SELECT direto).
--    O worker fn_process_webhook_outbox_batch chamava a edge webhook-dispatcher com o
--    header x-webhook-secret e o corpo cru do payload. A edge exige x-dispatcher-secret
--    (_shared/dispatcher-auth.ts + webhook-dispatcher/index.ts) e corpo {event,payload}
--    (contrato V1), entao mesmo religado o cron 202 receberia 401/400. Corrigido aqui:
--    segredo lido do vault (WEBHOOK_DISPATCHER_SECRET, mesmo padrao de
--    fn_notify_champions_on_quote_status), header e corpo certos. Sem segredo o lote
--    nao toca nas linhas (nao gasta tentativa). O cron 202 CONTINUA DESLIGADO e nenhum
--    gatilho novo e criado: religar e escolher os eventos e decisao do dono.
--    Tambem corrige a contagem de tentativas no ramo de erro (rec.attempts era o valor
--    antes do incremento, o dead_letter vinha uma tentativa tarde).
--    Duas RPCs de admin para a aba "Fila de saida" de /admin/conexoes:
--    fn_admin_webhook_outbox_overview (contagem por status + itens, sem payload) e
--    fn_admin_webhook_outbox_requeue (dead_letter/failed volta para pending).
--
-- 2. supplier_customization_raw / supplier_customization_options_raw /
--    product_customization_prices: bronze/gold do preco de gravacao da Spot, parado desde
--    23/06/2026. supplier_customization_raw nao tem GRANT para authenticated, entao o
--    painel le por RPC: fn_admin_spot_customization_status devolve so agregados
--    (contagem por status, ultima atualizacao, idade em dias).
--
-- Todas SECURITY DEFINER com guarda is_admin_or_above(auth.uid()) dentro da funcao;
-- EXECUTE revogado de PUBLIC/anon e concedido so a authenticated.

CREATE OR REPLACE FUNCTION public.fn_process_webhook_outbox_batch(_batch_size integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'vault', 'net'
AS $function$
-- FIX 2026-12-09 v3: x-dispatcher-secret + corpo {event,payload} (contrato da edge
-- webhook-dispatcher), segredo do vault, e contagem de tentativas correta no erro.
DECLARE
  _processed integer := 0;
  _skipped   integer := 0;
  _endpoint  text := 'https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/webhook-dispatcher';
  _secret    text;
  _req_id    bigint;
  rec        RECORD;
BEGIN
  SELECT ds.decrypted_secret INTO _secret
    FROM vault.decrypted_secrets ds
   WHERE ds.name = 'WEBHOOK_DISPATCHER_SECRET'
   LIMIT 1;

  IF _secret IS NULL OR _secret = '' THEN
    RETURN jsonb_build_object(
      'error', 'WEBHOOK_DISPATCHER_SECRET ausente no vault',
      'processed', 0,
      'fix_version', 'v3_20261209'
    );
  END IF;

  FOR rec IN
    SELECT id, event, payload, attempts, max_attempts
    FROM public.webhook_outbox
    WHERE status = 'pending'
      AND next_attempt_at <= NOW()
    ORDER BY created_at
    LIMIT _batch_size
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.webhook_outbox
    SET status     = 'processing',
        attempts   = attempts + 1,
        updated_at = NOW()
    WHERE id = rec.id;

    BEGIN
      SELECT net.http_post(
        url     := _endpoint,
        headers := jsonb_build_object(
          'Content-Type',       'application/json',
          'x-dispatcher-secret', _secret,
          'x-event-type',       rec.event
        ),
        body := jsonb_build_object('event', rec.event, 'payload', rec.payload)
      ) INTO _req_id;

      UPDATE public.webhook_outbox
      SET status     = 'sent',
          sent_at    = NOW(),
          updated_at = NOW()
      WHERE id = rec.id;

      _processed := _processed + 1;

    EXCEPTION WHEN OTHERS THEN
      UPDATE public.webhook_outbox
      SET status          = CASE
                              WHEN rec.attempts + 1 >= rec.max_attempts THEN 'dead_letter'
                              ELSE 'pending'
                            END,
          error_message   = SQLERRM,
          next_attempt_at = NOW() + (POWER(2, LEAST(rec.attempts + 1, 5)) * INTERVAL '1 minute'),
          updated_at      = NOW()
      WHERE id = rec.id;

      _skipped := _skipped + 1;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'processed', _processed,
    'skipped',   _skipped,
    'endpoint',  _endpoint,
    'fix_version', 'v3_20261209'
  );

EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'error',     SQLERRM,
    'processed', _processed
  );
END;
$function$;

-- Visao da fila para o painel (sem payload: pode ter dado de cliente).
CREATE OR REPLACE FUNCTION public.fn_admin_webhook_outbox_overview(
  _status text DEFAULT NULL,
  _limit integer DEFAULT 50
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _counts jsonb;
  _items  jsonb;
  _oldest timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'insufficient_privilege: requer admin' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_object_agg(status, n), '{}'::jsonb)
    INTO _counts
    FROM (SELECT status, count(*) AS n FROM public.webhook_outbox GROUP BY status) s;

  SELECT min(created_at) INTO _oldest
    FROM public.webhook_outbox WHERE status = 'pending';

  SELECT COALESCE(jsonb_agg(to_jsonb(i) ORDER BY i.created_at DESC), '[]'::jsonb)
    INTO _items
    FROM (
      SELECT id, event, status, attempts, max_attempts, error_message,
             next_attempt_at, sent_at, created_at
        FROM public.webhook_outbox
       WHERE (_status IS NULL OR status = _status)
       ORDER BY created_at DESC
       LIMIT GREATEST(1, LEAST(COALESCE(_limit, 50), 200))
    ) i;

  RETURN jsonb_build_object('counts', _counts, 'oldest_pending_at', _oldest, 'items', _items);
END;
$function$;

-- Reenfileira um evento morto/falho (volta para pending com tentativas zeradas).
CREATE OR REPLACE FUNCTION public.fn_admin_webhook_outbox_requeue(_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _n integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'insufficient_privilege: requer admin' USING ERRCODE = '42501';
  END IF;

  UPDATE public.webhook_outbox
     SET status = 'pending',
         attempts = 0,
         next_attempt_at = now(),
         error_message = NULL,
         updated_at = now()
   WHERE id = _id
     AND status IN ('dead_letter', 'failed');
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n > 0;
END;
$function$;

-- Estado do pipeline de preco de gravacao da Spot (agregados; sem raw_data).
CREATE OR REPLACE FUNCTION public.fn_admin_spot_customization_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _by_status   jsonb;
  _raw_last    timestamptz;
  _opt_n       bigint;
  _opt_last    timestamptz;
  _price_n     bigint;
  _price_last  timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'insufficient_privilege: requer admin' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_object_agg(status, n), '{}'::jsonb), max(last_upd)
    INTO _by_status, _raw_last
    FROM (
      SELECT status::text AS status, count(*) AS n, max(updated_at) AS last_upd
        FROM public.supplier_customization_raw GROUP BY status
    ) s;

  SELECT count(*), max(imported_at) INTO _opt_n, _opt_last
    FROM public.supplier_customization_options_raw;

  SELECT count(*), max(updated_at) INTO _price_n, _price_last
    FROM public.product_customization_prices;

  RETURN jsonb_build_object(
    'raw_by_status', _by_status,
    'raw_last_updated_at', _raw_last,
    'raw_age_days', CASE WHEN _raw_last IS NULL THEN NULL
                         ELSE floor(extract(epoch FROM (now() - _raw_last)) / 86400) END,
    'options_raw_count', _opt_n,
    'options_raw_last_imported_at', _opt_last,
    'prices_count', _price_n,
    'prices_last_updated_at', _price_last
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_admin_webhook_outbox_overview(text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fn_admin_webhook_outbox_requeue(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fn_admin_spot_customization_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_webhook_outbox_overview(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_admin_webhook_outbox_requeue(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_admin_spot_customization_status() TO authenticated;

COMMENT ON FUNCTION public.fn_admin_webhook_outbox_overview(text, integer) IS
  'Painel /admin/conexoes (Fila de saida): contagem por status e itens de webhook_outbox sem payload. Guarda is_admin_or_above.';
COMMENT ON FUNCTION public.fn_admin_webhook_outbox_requeue(uuid) IS
  'Painel /admin/conexoes: devolve evento dead_letter/failed da webhook_outbox para pending. Guarda is_admin_or_above.';
COMMENT ON FUNCTION public.fn_admin_spot_customization_status() IS
  'Painel /admin/conexoes: agregados do pipeline de preco de gravacao Spot (bronze/gold) e idade do ultimo lote. Guarda is_admin_or_above.';

DO $$
BEGIN
  IF to_regprocedure('public.fn_admin_webhook_outbox_overview(text,integer)') IS NULL
     OR to_regprocedure('public.fn_admin_webhook_outbox_requeue(uuid)') IS NULL
     OR to_regprocedure('public.fn_admin_spot_customization_status()') IS NULL THEN
    RAISE EXCEPTION 'RPCs admin de outbox/Spot nao foram criadas';
  END IF;
END $$;
