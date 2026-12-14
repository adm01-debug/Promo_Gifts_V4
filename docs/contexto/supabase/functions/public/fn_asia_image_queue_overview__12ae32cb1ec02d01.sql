CREATE OR REPLACE FUNCTION public.fn_asia_image_queue_overview()
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_out json;
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;

  SELECT json_build_object(
    'generated_at', now(),
    'totais', (
      SELECT json_build_object(
        'itens',            count(*),
        'concluidos',       count(*) FILTER (WHERE status = 'done'),
        'pendentes',        count(*) FILTER (WHERE status = 'pending'),
        'enviando',         count(*) FILTER (WHERE status = 'uploading'),
        'com_erro',         count(*) FILTER (WHERE status = 'error'),
        'tentativas_total', COALESCE(sum(attempts), 0),
        'ultimo_concluido', max(updated_at) FILTER (WHERE status = 'done')
      )
      FROM asia_image_import_queue
    ),
    'envios_registrados', (SELECT count(*) FROM asia_upload_mapping),
    'travados', (
      SELECT COALESCE(json_agg(t ORDER BY t.tentativas DESC), '[]'::json)
      FROM (
        SELECT
          q.id                                                   AS queue_id,
          p.sku                                                  AS sku,
          p.name                                                 AS produto,
          q.status                                               AS status,
          q.attempts                                             AS tentativas,
          q.last_error                                           AS erro,
          q.image_type                                           AS tipo_imagem,
          q.created_at                                           AS criada_em,
          q.updated_at                                           AS atualizada_em,
          EXTRACT(DAY FROM now() - q.created_at)::int            AS dias_na_fila,
          p.primary_image_url LIKE '%imagedelivery%'             AS usa_cdn_proprio
        FROM asia_image_import_queue q
        LEFT JOIN products p ON p.id = q.product_id
        WHERE q.status <> 'done'
        ORDER BY q.attempts DESC
        LIMIT 200
      ) t
    )
  ) INTO v_out;

  RETURN v_out;
END;
$function$
