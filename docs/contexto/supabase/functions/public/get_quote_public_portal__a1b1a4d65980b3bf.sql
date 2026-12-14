CREATE OR REPLACE FUNCTION public.get_quote_public_portal(_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'token', jsonb_build_object(
      'status',         qat.status,
      'expires_at',     qat.expires_at,
      'client_name',    qat.client_name,
      'responded_at',   qat.responded_at,
      'response',       qat.response,
      'response_notes', qat.response_notes,
      'signer_name',    qat.signer_name,
      'signed_at',      qat.signed_at
    ),
    'quote', jsonb_build_object(
      'quote_number',   q.quote_number,
      'client_name',    q.client_name,
      'status',         q.status,
      'subtotal',       q.subtotal,
      'discount_amount', q.discount_amount,
      'shipping_cost',  q.shipping_cost,
      'total',          q.total,
      'valid_until',    q.valid_until,
      'payment_terms',  q.payment_terms,
      'notes',          q.notes
    ),
    'items', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'product_name', qi.product_name,
          'product_sku',  qi.product_sku,
          'color_name',   qi.color_name,
          'size_code',    qi.size_code,
          'quantity',     qi.quantity,
          'unit_price',   qi.unit_price,
          'subtotal',     qi.subtotal,
          'has_personalization', qi.has_personalization
        )
        ORDER BY qi.sort_order NULLS LAST, qi.created_at
      )
      FROM public.quote_items qi
      WHERE qi.quote_id = q.id
    ), '[]'::jsonb)
  )
  FROM public.quote_approval_tokens qat
  JOIN public.quotes q ON q.id::text = qat.quote_id
  WHERE qat.token = _token
    -- GUARD: link expirado nao devolve dado (espelha get_quote_token_public e
    -- submit_quote_response). Token ja respondido continua legivel para o cliente
    -- conferir o comprovante.
    AND qat.status IN ('active', 'responded')
    AND (qat.expires_at IS NULL OR qat.expires_at > pg_catalog.now())
  LIMIT 1;
$function$
