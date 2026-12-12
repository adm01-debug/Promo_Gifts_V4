-- Migration: 20261209140001_fn_bulk_request_deactivation_guarda_admin
--
-- Rollback: supabase/rollbacks/20261209140001_rollback.sql
--
-- Por que: fn_bulk_request_deactivation (pedido de desativação em massa, status 'pending')
-- ficou sem uso depois da faxina 20260716000005, que revogou EXECUTE de authenticated. A tela
-- /admin/descontinuados passa a chamá-la (barra "Solicitar desativação de N produtos").
-- Antes de devolver o EXECUTE a authenticated, a função ganha as guardas que faltavam:
--   * exige usuário logado (auth.uid()): o pedido grava requested_by e precisa ser de uma pessoa;
--   * exige papel admin ou acima (public.is_admin_or_above), o mesmo de fn_approve_product_deactivation;
--   * p_product_ids nulo, vazio ou acima de 500 ids devolve {ok:false,...} (antes: erro de
--     FOREACH em NULL / array_length NULL);
--   * motivo obrigatório; ids repetidos contam uma vez.
-- O efeito continua sendo só criar pedido PENDENTE: nenhum produto é desativado aqui, a aprovação
-- humana segue em fn_approve_product_deactivation. A RLS de product_deactivation_requests não muda.
-- Contrato de retorno preservado: ok, criados, pulados, total, request_ids (+ error/hint em recusa).
-- Corpo anterior: baseline 20261208120000 linhas 18759-18819.
--
-- GRANT: REVOKE ALL de PUBLIC e anon; EXECUTE para authenticated e service_role.
-- (service_role é recusado pela guarda de usuário logado: não há robô autorizado a criar pedidos em massa.)

CREATE OR REPLACE FUNCTION public.fn_bulk_request_deactivation(
  p_product_ids uuid[],
  p_reason      text DEFAULT 'Produto sem estoque — fornecedor retirou do catálogo',
  p_reason_code text DEFAULT 'discontinued',
  p_notes       text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid      uuid := auth.uid();
  v_name     text;
  v_ids      uuid[];
  v_created  int := 0;
  v_skipped  int := 0;
  v_pid      uuid;
  v_p        products%ROWTYPE;
  v_req_ids  uuid[] := '{}';
  v_req_id   uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'nao_autenticado');
  END IF;

  IF NOT public.is_admin_or_above(v_uid) THEN
    RETURN jsonb_build_object('ok', false, 'error',
      'Acesso negado: requer credencial de administrador ou superior');
  END IF;

  IF p_product_ids IS NULL OR COALESCE(array_length(p_product_ids, 1), 0) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'lista_vazia',
      'hint', 'Selecione ao menos um produto.');
  END IF;

  IF array_length(p_product_ids, 1) > 500 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'limite_excedido',
      'hint', 'Máximo de 500 produtos por chamada.');
  END IF;

  IF p_reason IS NULL OR btrim(p_reason) = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'motivo_obrigatorio');
  END IF;

  SELECT COALESCE(raw_user_meta_data->>'full_name', email)
    INTO v_name FROM auth.users WHERE id = v_uid;

  SELECT COALESCE(array_agg(DISTINCT x), '{}')
    INTO v_ids FROM unnest(p_product_ids) AS x WHERE x IS NOT NULL;

  FOREACH v_pid IN ARRAY v_ids
  LOOP
    SELECT * INTO v_p FROM products WHERE id = v_pid;
    IF NOT FOUND OR NOT v_p.is_active THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM product_deactivation_requests
       WHERE product_id = v_pid AND status = 'pending'
    ) THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    INSERT INTO product_deactivation_requests (
      product_id, supplier_id, supplier_reference, product_name,
      reason, reason_code, notes,
      requested_by, requested_by_name, status
    )
    VALUES (
      v_pid, v_p.supplier_id, v_p.supplier_reference, v_p.name,
      btrim(p_reason), COALESCE(NULLIF(btrim(p_reason_code), ''), 'discontinued'), p_notes,
      v_uid, COALESCE(v_name, 'sistema'), 'pending'
    )
    RETURNING id INTO v_req_id;

    v_req_ids := array_append(v_req_ids, v_req_id);
    v_created := v_created + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'ok',          true,
    'criados',     v_created,
    'pulados',     v_skipped,
    'total',       COALESCE(array_length(v_ids, 1), 0),
    'request_ids', to_jsonb(v_req_ids)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_bulk_request_deactivation(uuid[], text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_bulk_request_deactivation(uuid[], text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_bulk_request_deactivation(uuid[], text, text, text)
  TO authenticated, service_role;

COMMENT ON FUNCTION public.fn_bulk_request_deactivation(uuid[], text, text, text) IS
  'Cria pedidos PENDENTES de desativação para uma lista de produtos ativos (admin logado; máx. 500). Pula inativos e quem já tem pedido pendente. Não desativa nada: aprovação em fn_approve_product_deactivation. Tela: /admin/descontinuados.';
