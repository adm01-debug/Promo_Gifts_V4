CREATE OR REPLACE FUNCTION public.fn_process_webhook_outbox_batch(_batch_size integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'net', 'vault'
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
$function$
