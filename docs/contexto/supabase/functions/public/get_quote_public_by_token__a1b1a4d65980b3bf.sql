CREATE OR REPLACE FUNCTION public.get_quote_public_by_token(_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _t public.quote_approval_tokens;
  _q public.quotes;
BEGIN
  SELECT * INTO _t
  FROM public.quote_approval_tokens qat
  WHERE qat.token = _token
    AND (qat.expires_at IS NULL OR qat.expires_at > pg_catalog.now())
  LIMIT 1;

  -- Token inexistente/expirado devolve NULL (o front trata como link inválido).
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO _q FROM public.quotes WHERE quotes.id::text = _t.quote_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'token', jsonb_build_object(
      'status',       _t.status,
      'expires_at',   _t.expires_at,
      'client_name',  _t.client_name,
      'viewed_at',    _t.viewed_at,
      'responded_at', _t.responded_at,
      'response',     _t.response,
      'response_notes', _t.response_notes,
      'signer_name',  _t.signer_name,
      'signed_at',    _t.signed_at
    ),
    'quote', jsonb_build_object(
      'id',            _q.id,
      'quote_number',  _q.quote_number,
      'client_name',   _q.client_name,
      'status',        _q.status,
      'subtotal',      _q.subtotal,
      'discount_percentage', _q.discount_percentage,
      'discount_amount', _q.discount_amount,
      'shipping_cost', _q.shipping_cost,
      'tax_amount',    _q.tax_amount,
      'total',         _q.total,
      'valid_until',   _q.valid_until,
      'estimated_delivery_days', _q.estimated_delivery_days,
      -- internal_notes é deliberadamente omitido: nota interna não é do cliente.
      'notes',         _q.notes,
      'payment_terms', _q.payment_terms,
      'delivery_terms', _q.delivery_terms,
      'items', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id',           qi.id,
          'product_sku',  qi.product_sku,
          'product_name', qi.product_name,
          'product_image_url', qi.product_image_url,
          'quantity',     qi.quantity,
          'unit_price',   qi.unit_price,
          'discount_amount', qi.discount_amount,
          'subtotal',     qi.subtotal,
          'notes',        qi.notes,
          'has_personalization', qi.has_personalization,
          'mockup_urls',  qi.mockup_urls
        ) ORDER BY qi.display_order, qi.created_at)
        FROM public.quote_items qi WHERE qi.quote_id = _q.id
      ), '[]'::jsonb)
    )
  );
END;
$function$
