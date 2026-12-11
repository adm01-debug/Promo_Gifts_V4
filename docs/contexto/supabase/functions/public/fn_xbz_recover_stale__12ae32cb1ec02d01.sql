CREATE OR REPLACE FUNCTION public.fn_xbz_recover_stale()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c_max_attempts CONSTANT integer := 5;
  v_quarantined integer; v_recovered integer; v_retried integer; v_mapping_stale integer;
BEGIN
  UPDATE public.xbz_gallery_staging g
     SET status = 'quarantine', retry_count = COALESCE(g.retry_count, 0) + 1,
         error_message = left(format('quarentena: %s tentativas sem resposta do uploader (limite %s); pg_net: %s',
                         COALESCE(g.retry_count, 0) + 1, c_max_attempts,
                         COALESCE((SELECT left(COALESCE(r.error_msg, 'http ' || r.status_code::text), 120)
                                     FROM public.xbz_upload_mapping m
                                     JOIN net._http_response r ON r.id = m.request_id
                                    WHERE m.staging_id = g.id
                                    ORDER BY m.created_at DESC LIMIT 1), 'sem resposta registrada')), 500),
         updated_at = now()
   WHERE g.status = 'uploading' AND g.updated_at < now() - INTERVAL '5 minutes'
     AND COALESCE(g.retry_count, 0) + 1 >= c_max_attempts;
  GET DIAGNOSTICS v_quarantined = ROW_COUNT;

  UPDATE public.xbz_gallery_staging
     SET status = 'pending', retry_count = COALESCE(retry_count, 0) + 1,
         error_message = left(format('sem resposta do uploader em 5 min (tentativa %s de %s)', COALESCE(retry_count, 0) + 1, c_max_attempts), 500),
         updated_at = now()
   WHERE status = 'uploading' AND updated_at < now() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_recovered = ROW_COUNT;

  UPDATE public.xbz_gallery_staging
     SET status = 'pending', error_message = NULL, updated_at = now()
   WHERE status = 'error'
     AND COALESCE(retry_count, 0) < 3
     AND error_message NOT ILIKE '%404%'
     AND error_message NOT ILIKE '%not found%'
     AND error_message NOT ILIKE '%permanent%';
  GET DIAGNOSTICS v_retried = ROW_COUNT;

  UPDATE public.xbz_upload_mapping SET status = 'stale'
   WHERE status = 'pending' AND created_at < now() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_mapping_stale = ROW_COUNT;

  RETURN jsonb_build_object('staging_recovered', v_recovered, 'errors_retried', v_retried,
                            'quarantined', v_quarantined, 'mapping_stale', v_mapping_stale);
END $function$
