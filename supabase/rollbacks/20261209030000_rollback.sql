-- Rollback: 20261209030000_desativacao_so_com_aprovacao_humana
-- Volta ao estado anterior: cron com UPDATE direto, fn_approve_product_deactivation antiga, sem o
-- gatilho em product_deactivation_requests, notas dos pedidos sem pessoa como estavam e os produtos
-- reativados pela migration de novo inativos (com as variantes e campos derivados como estavam).
-- Fica (nada se apaga): o alerta de QA aberto pela reativacao (marcado resolvido) e o vinculo da tag
-- ECO que o gatilho de products tenha criado; updated_at dos produtos fica com a hora do rollback
-- (o gatilho set_updated_at sobrescreve).

-- ── 4. Cron: comando anterior ───────────────────────────────────────────────────────────────────
DO $do$
DECLARE
  v_jobid bigint;
BEGIN
  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'fantasmas-deactivate-guard';
  IF v_jobid IS NULL THEN
    RETURN;
  END IF;
  PERFORM cron.alter_job(v_jobid, command := $cron$
  SELECT public.fn_cron_safe_run(166::bigint, $sql$
    UPDATE products SET is_active = false, updated_at = now()
    WHERE is_active = true AND supplier_reference IS NULL AND sku IS NULL AND supplier_id IS NOT NULL;
    UPDATE products SET is_active = false, updated_at = now()
    WHERE 'active' = ANY(COALESCE(locked_fields, '{}')) AND is_active = true;
    UPDATE products SET is_active = true, updated_at = now()
    WHERE sku LIKE 'XBZ-MANUAL-%' AND is_active = false AND is_deleted = false;
  $sql$, 44000, 'fantasmas-guard');
  $cron$);
END
$do$;

-- ── 3. Gatilho em product_deactivation_requests ─────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_pdr_exige_aprovador_humano ON public.product_deactivation_requests;
DROP FUNCTION IF EXISTS public.fn_pdr_exige_aprovador_humano();

-- ── 2. fn_approve_product_deactivation anterior ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_approve_product_deactivation(p_request_id uuid, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_req   product_deactivation_requests%ROWTYPE;
  v_uid   uuid := auth.uid();
  v_name  text;
  v_prod  products%ROWTYPE;
  v_auth_id uuid;
BEGIN
  IF v_uid IS NOT NULL AND NOT public.is_admin_or_above(v_uid) THEN
    RETURN jsonb_build_object('ok',false,'error','Acesso negado: requer credencial de administrador ou superior');
  END IF;

  SELECT * INTO v_req FROM product_deactivation_requests
  WHERE id=p_request_id AND status='pending';
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok',false,'error','solicitacao_nao_encontrada_ou_nao_pendente');
  END IF;

  SELECT * INTO v_prod FROM products WHERE id=v_req.product_id;
  IF NOT FOUND THEN
    UPDATE product_deactivation_requests SET status='cancelled',notes='produto_deletado' WHERE id=p_request_id;
    RETURN jsonb_build_object('ok',false,'error','produto_nao_existe_mais');
  END IF;

  IF NOT v_prod.is_active THEN
    UPDATE product_deactivation_requests SET status='executed',executed_at=now() WHERE id=p_request_id;
    RETURN jsonb_build_object('ok',true,'note','produto_ja_estava_inativo','product_id',v_req.product_id);
  END IF;

  SELECT COALESCE(raw_user_meta_data->>'full_name',email) INTO v_name FROM auth.users WHERE id=v_uid;

  UPDATE product_deactivation_requests SET
    status='approved', approved_by=v_uid, approved_by_name=COALESCE(v_name,'admin'),
    approved_at=now(), notes=COALESCE(p_notes,notes)
  WHERE id=p_request_id;

  -- MECANISMO SEGURO: inserir token de autorização one-shot na tabela
  INSERT INTO product_deactivation_tokens(product_id,request_id,authorized_by)
  VALUES(v_req.product_id,p_request_id,v_uid)
  RETURNING id INTO v_auth_id;

  -- Executar a desativação (trigger vai verificar o token)
  UPDATE products SET is_active=false, updated_at=now() WHERE id=v_req.product_id;

  -- Limpar token (já foi usado, mas por segurança)
  DELETE FROM product_deactivation_tokens WHERE id=v_auth_id;

  UPDATE product_deactivation_requests SET status='executed',executed_at=now() WHERE id=p_request_id;

  RETURN jsonb_build_object(
    'ok',true,'product_id',v_req.product_id,
    'supplier_reference',v_req.supplier_reference,'product_name',v_req.product_name,
    'deactivated_at',now(),'approved_by',COALESCE(v_name,'admin'),'reason',v_req.reason
  );
END;
$function$;

-- ── 1. Produtos reativados voltam a ficar inativos; notas como estavam ─────────────────────────
-- Os produtos estavam inativos antes da migration; voltar ao estado anterior passa pelo guardiao
-- com a GUC que ele ja aceita, um produto por vez (o guardiao a desliga apos cada uso). So roda no
-- rollback, decidido por pessoa. write_source=pipeline evita que a volta trave campos (locked_fields);
-- a cascata de desativacao desliga as variantes, que voltam ao estado guardado.
DO $$
DECLARE
  v_pid uuid;
  v_n   int := 0;
BEGIN
  PERFORM set_config('app.write_source', 'pipeline', true);
  FOR v_pid IN
    SELECT DISTINCT b.product_id
      FROM public._bkp_desativacao_sem_pessoa_20261209 b
      JOIN public.products p ON p.id = b.product_id
     WHERE b.reativar AND p.is_active IS TRUE
  LOOP
    PERFORM set_config('app.deactivation_approved', 'true', true);
    UPDATE public.products SET is_active = false WHERE id = v_pid;
    UPDATE public.product_variants v SET is_active = true
     WHERE v.is_active IS FALSE
       AND v.id IN (SELECT unnest(b.variantes_ativas_antes) FROM public._bkp_desativacao_sem_pessoa_20261209 b
                     WHERE b.product_id = v_pid AND b.reativar);
    -- campos derivados que os gatilhos recalculam na volta: repoe o valor guardado
    UPDATE public.products p
       SET sync_status          = a.sync_status,
           color_swatches       = a.color_swatches,
           colors               = a.colors,
           has_colors           = a.has_colors,
           is_stockout          = a.is_stockout,
           stock_quantity       = a.stock_quantity,
           last_stock_update_at = a.last_stock_update_at,
           locked_fields        = a.locked_fields
      FROM (SELECT (jsonb_populate_record(NULL::public.products, b.produto_antes)).*
              FROM public._bkp_desativacao_sem_pessoa_20261209 b
             WHERE b.product_id = v_pid AND b.reativar
             LIMIT 1) a
     WHERE p.id = v_pid;
    v_n := v_n + 1;
  END LOOP;
  PERFORM set_config('app.deactivation_approved', 'false', true);
  PERFORM set_config('app.write_source', '', true);
  RAISE NOTICE '[rollback 20261209030000] produtos de volta a inativo: %', v_n;
END $$;

-- Alertas de QA abertos pela reativacao: ficam como historico, marcados como resolvidos.
UPDATE public.product_qa_image_alerts a
   SET is_resolved = true, resolved_at = now(),
       resolution_notes = 'rollback 20261209030000: produto voltou a inativo'
 WHERE a.is_resolved IS FALSE
   AND a.id IN (SELECT unnest(b.alertas_qa_criados) FROM public._bkp_desativacao_sem_pessoa_20261209 b
                 WHERE b.reativar);

UPDATE public.product_deactivation_requests r
   SET notes = b.notes_antes, updated_at = b.pedido_updated_at_antes
  FROM public._bkp_desativacao_sem_pessoa_20261209 b
 WHERE b.request_id = r.id;

DROP TABLE IF EXISTS public._bkp_desativacao_sem_pessoa_20261209;
