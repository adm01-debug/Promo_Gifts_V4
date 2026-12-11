CREATE OR REPLACE FUNCTION public.fn_asia_recover_stale_queue()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c_max_attempts CONSTANT integer := 5;
  v_quarantined integer; v_err_quar integer; v_recovered integer; v_retried integer; v_mapping_stale integer;
BEGIN
  -- Parado em uploading, já na tentativa limite -> quarentena, com o motivo.
  UPDATE public.asia_image_import_queue q
     SET status = 'quarantine',
         last_error = left(format('quarentena: %s tentativas sem resposta do uploader (limite %s); ultimo envio %s; pg_net: %s',
                      q.attempts, c_max_attempts, q.updated_at,
                      COALESCE((SELECT left(COALESCE(r.error_msg, 'http ' || r.status_code::text), 120)
                                  FROM public.asia_upload_mapping m
                                  JOIN net._http_response r ON r.id = m.request_id
                                 WHERE m.queue_id = q.id
                                 ORDER BY m.created_at DESC LIMIT 1), 'sem resposta registrada')), 500),
         updated_at = now()
   WHERE q.status = 'uploading' AND q.updated_at < now() - INTERVAL '5 minutes'
     AND q.attempts >= c_max_attempts;
  GET DIAGNOSTICS v_quarantined = ROW_COUNT;

  -- Parado em uploading, ainda com tentativas -> volta para pending, registrando por quê.
  UPDATE public.asia_image_import_queue
     SET status = 'pending',
         last_error = left(format('sem resposta do uploader em 5 min (tentativa %s de %s)', attempts, c_max_attempts), 500),
         updated_at = now()
   WHERE status = 'uploading' AND updated_at < now() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_recovered = ROW_COUNT;

  -- Erro com tentativas sobrando -> nova tentativa; sem sobrar -> quarentena (o erro já está gravado).
  UPDATE public.asia_image_import_queue
     SET status = 'pending', updated_at = now()
   WHERE status = 'error' AND attempts < c_max_attempts;
  GET DIAGNOSTICS v_retried = ROW_COUNT;

  UPDATE public.asia_image_import_queue
     SET status = 'quarantine', last_error = left('quarentena: ' || COALESCE(last_error, 'erro sem mensagem'), 500), updated_at = now()
   WHERE status = 'error' AND attempts >= c_max_attempts;
  GET DIAGNOSTICS v_err_quar = ROW_COUNT;
  v_quarantined := v_quarantined + v_err_quar;

  UPDATE public.asia_upload_mapping SET status = 'stale'
   WHERE status = 'pending' AND created_at < now() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_mapping_stale = ROW_COUNT;

  RETURN jsonb_build_object('queue_recovered', v_recovered, 'errors_retried', v_retried,
                            'quarantined', v_quarantined, 'mapping_stale', v_mapping_stale);
END;
$function$
