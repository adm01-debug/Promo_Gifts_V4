-- Migration: 20261209030000_desativacao_so_com_aprovacao_humana
-- Rollback: supabase/rollbacks/20261209030000_rollback.sql
--
-- Regra do dono: produto so e desativado com aprovacao HUMANA, por pedido em
-- product_deactivation_requests (tela /admin/descontinuados, fn_approve_product_deactivation).
--
-- Situacao em producao (08/12/2026):
-- - o cron fantasmas-deactivate-guard (a cada 30 min) faz UPDATE is_active=false direto; o guardiao
--   (fn_block_unauthorized_product_deactivation) bloqueia em silencio (so NOTICE);
-- - fn_approve_product_deactivation aceita chamada sem usuario (auth.uid() nulo = robo/service_role)
--   e nao grava quem aprovou nesse caso; 404 pedidos approved/executed estao sem aprovador;
-- - qualquer UPDATE direto (service_role) pode marcar pedido como aprovado sem pessoa.
--
-- Esta migration:
-- 1. Pedidos ja aprovados sem pessoa (decisao do coordenador, delegada pelo dono, 08/12/2026):
--    status nao muda; a nota registra o que foi feito. Produto inativo desses pedidos que o
--    fornecedor ainda vende (variant_supplier_sources ativo, sem removed_from_api, numa variante)
--    volta a ficar ativo (reativar nao exige pedido). Copia de seguranca em
--    public._bkp_desativacao_sem_pessoa_20261209 (rollback). Pedidos rejected sem rejected_by nao mudam.
-- 2. fn_approve_product_deactivation passa a recusar sem usuario autenticado, continua exigindo
--    admin e grava o aprovador em todos os caminhos. Nao apaga mais o token usado (regra: nada se apaga;
--    o guardiao ja marca o token como used=true).
-- 3. Gatilho em product_deactivation_requests: status so vira approved/executed com pessoa
--    autenticada, admin, gravada em approved_by (= auth.uid()). Excecao: a mesma que o guardiao
--    ja aceita hoje (GUC app.deactivation_approved='true'), e approved -> executed de pedido que ja
--    tem aprovador. Nada aqui liga essa GUC.
-- 4. O cron fantasmas-deactivate-guard deixa de desativar: cria pedido PENDENTE para os mesmos
--    produtos, sem duplicar pedido pendente do mesmo produto e sem repetir produto que uma pessoa ja
--    recusou desativar. A reativacao de XBZ-MANUAL-% continua, exceto de produto que uma pessoa
--    aprovou desativar.
-- O guardiao (fn_block_unauthorized_product_deactivation / trg_aa_block_product_deactivation) nao muda.

-- ── 1. Pedidos aprovados sem pessoa ─────────────────────────────────────────────────────────────

CREATE TEMP TABLE _sem_pessoa ON COMMIT DROP AS
SELECT r.id AS request_id, r.product_id, r.status, r.notes AS notes_antes,
       r.updated_at AS pedido_updated_at_antes,
       p.is_active AS produto_ativo_antes, p.updated_at AS produto_updated_at_antes,
       (p.is_deleted IS TRUE OR p.deleted_at IS NOT NULL) AS produto_excluido,
       EXISTS (SELECT 1
                 FROM public.product_variants v
                 JOIN public.variant_supplier_sources s ON s.variant_id = v.id
                WHERE v.product_id = p.id
                  AND s.is_active IS TRUE
                  AND s.removed_from_api IS NOT TRUE) AS fornecedor_vende
  FROM public.product_deactivation_requests r
  JOIN public.products p ON p.id = r.product_id
 WHERE r.status IN ('approved', 'executed')
   AND r.approved_by IS NULL;

ALTER TABLE _sem_pessoa ADD COLUMN reativar boolean;
UPDATE _sem_pessoa
   SET reativar = (produto_ativo_antes IS FALSE AND NOT produto_excluido AND fornecedor_vende);

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_desativacao_sem_pessoa_20261209 AS
SELECT request_id, product_id, status, notes_antes, pedido_updated_at_antes, produto_ativo_antes,
       produto_updated_at_antes, produto_excluido, fornecedor_vende, reativar,
       -- variantes ativas do produto reativado: o rollback as religa depois da cascata de desativacao
       CASE WHEN reativar THEN ARRAY(SELECT v.id FROM public.product_variants v
                                     WHERE v.product_id = _sem_pessoa.product_id AND v.is_active IS TRUE
                                     ORDER BY v.id) END AS variantes_ativas_antes,
       CASE WHEN reativar THEN (SELECT to_jsonb(p) FROM public.products p
                                 WHERE p.id = _sem_pessoa.product_id) END AS produto_antes,
       now() AS saved_at
  FROM _sem_pessoa;

ALTER TABLE public._bkp_desativacao_sem_pessoa_20261209 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_desativacao_sem_pessoa_20261209 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_desativacao_sem_pessoa_20261209 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_desativacao_sem_pessoa_20261209 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_desativacao_sem_pessoa_20261209 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_desativacao_sem_pessoa_20261209 IS
  'Notas e status dos pedidos de desativacao aprovados sem pessoa e produtos reativados pela 20261209030000 (rollback). Sem acesso pelo app.';

-- Reativar (false -> true nao passa pelo bloqueio do guardiao). Os gatilhos de products podem abrir
-- alerta de QA (produto ativo sem imagem); os alertas abertos agora ficam anotados na copia para o
-- rollback os marcar como resolvidos (nao se apagam).
CREATE TEMP TABLE _qa_antes ON COMMIT DROP AS
SELECT a.id FROM public.product_qa_image_alerts a
 WHERE a.product_id IN (SELECT product_id FROM _sem_pessoa WHERE reativar);

UPDATE public.products p
   SET is_active = true, updated_at = now()
 WHERE p.is_active IS FALSE
   AND p.id IN (SELECT product_id FROM _sem_pessoa WHERE reativar);

ALTER TABLE public._bkp_desativacao_sem_pessoa_20261209 ADD COLUMN alertas_qa_criados uuid[];
UPDATE public._bkp_desativacao_sem_pessoa_20261209 b
   SET alertas_qa_criados = ARRAY(SELECT a.id FROM public.product_qa_image_alerts a
                                   WHERE a.product_id = b.product_id
                                     AND a.id NOT IN (SELECT id FROM _qa_antes)
                                   ORDER BY a.id)
 WHERE b.reativar;

UPDATE public.product_deactivation_requests r
   SET notes = COALESCE(r.notes, '') || CASE
         WHEN s.reativar THEN
           ' | 08/12/2026: aprovado sem pessoa; produto REATIVADO porque o fornecedor ainda vende'
         WHEN s.produto_ativo_antes THEN
           ' | 08/12/2026: aprovado sem pessoa registrada; produto segue ativo (a desativacao nao foi executada)'
         WHEN s.fornecedor_vende THEN
           ' | 08/12/2026: aprovado sem pessoa registrada; mantido porque o produto esta excluido'
         ELSE
           ' | 08/12/2026: aprovado sem pessoa registrada; mantido porque o fornecedor nao vende mais'
       END,
       updated_at = now()
  FROM _sem_pessoa s
 WHERE s.request_id = r.id;

DO $$
DECLARE
  v_pedidos int; v_reativados int; v_mantidos int; v_ativos int; v_rejeitados int;
BEGIN
  SELECT count(*) INTO v_pedidos FROM _sem_pessoa;
  SELECT count(DISTINCT product_id) INTO v_reativados FROM _sem_pessoa WHERE reativar;
  SELECT count(DISTINCT product_id) INTO v_mantidos FROM _sem_pessoa
   WHERE NOT reativar AND produto_ativo_antes IS FALSE;
  SELECT count(DISTINCT product_id) INTO v_ativos FROM _sem_pessoa WHERE produto_ativo_antes;
  SELECT count(*) INTO v_rejeitados FROM public.product_deactivation_requests
   WHERE status = 'rejected' AND rejected_by IS NULL;
  RAISE NOTICE '[20261209030000] pedidos approved/executed sem pessoa: % (status mantido, nota acrescentada)', v_pedidos;
  RAISE NOTICE '[20261209030000] produtos REATIVADOS (fornecedor ainda vende): %', v_reativados;
  RAISE NOTICE '[20261209030000] produtos mantidos inativos: % | produtos que ja estavam ativos: %', v_mantidos, v_ativos;
  RAISE NOTICE '[20261209030000] pedidos rejected sem rejected_by (nao mudam): %', v_rejeitados;
END $$;

-- ── 2. Aprovacao so por pessoa autenticada e admin, com aprovador gravado ──────────────────────

CREATE OR REPLACE FUNCTION public.fn_approve_product_deactivation(p_request_id uuid, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_req   product_deactivation_requests%ROWTYPE;
  v_uid   uuid := auth.uid();
  v_name  text;
  v_prod  products%ROWTYPE;
BEGIN
  -- Aprovacao e humana: sem usuario autenticado (robo, cron, service_role) recusa.
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok',false,'error','Aprovacao exige uma pessoa autenticada (administrador ou superior)');
  END IF;
  IF NOT public.is_admin_or_above(v_uid) THEN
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

  SELECT COALESCE(raw_user_meta_data->>'full_name',email) INTO v_name FROM auth.users WHERE id=v_uid;

  IF NOT v_prod.is_active THEN
    UPDATE product_deactivation_requests SET
      status='executed', executed_at=now(),
      approved_by=v_uid, approved_by_name=COALESCE(v_name,'admin'), approved_at=now(),
      notes=COALESCE(p_notes,notes)
    WHERE id=p_request_id;
    RETURN jsonb_build_object('ok',true,'note','produto_ja_estava_inativo','product_id',v_req.product_id);
  END IF;

  UPDATE product_deactivation_requests SET
    status='approved', approved_by=v_uid, approved_by_name=COALESCE(v_name,'admin'),
    approved_at=now(), notes=COALESCE(p_notes,notes)
  WHERE id=p_request_id;

  -- Token de autorizacao one-shot; o guardiao marca como usado (used=true). Nao se apaga.
  INSERT INTO product_deactivation_tokens(product_id,request_id,authorized_by)
  VALUES(v_req.product_id,p_request_id,v_uid);

  -- Executar a desativacao (o gatilho verifica o token)
  UPDATE products SET is_active=false, updated_at=now() WHERE id=v_req.product_id;

  UPDATE product_deactivation_requests SET status='executed',executed_at=now() WHERE id=p_request_id;

  RETURN jsonb_build_object(
    'ok',true,'product_id',v_req.product_id,
    'supplier_reference',v_req.supplier_reference,'product_name',v_req.product_name,
    'deactivated_at',now(),'approved_by',COALESCE(v_name,'admin'),'reason',v_req.reason
  );
END;
$function$;

-- ── 3. Nenhum outro caminho marca pedido como aprovado sem pessoa ──────────────────────────────

CREATE OR REPLACE FUNCTION public.fn_pdr_exige_aprovador_humano()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NEW.status NOT IN ('approved', 'executed') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;  -- pedido que ja estava aprovado/executado: so muda nota etc.
  END IF;

  -- Mesma excecao que o guardiao de products ja aceita hoje (nada nesta migration a liga).
  IF COALESCE(current_setting('app.deactivation_approved', true), 'false') = 'true' THEN
    RETURN NEW;
  END IF;

  -- approved -> executed de pedido que ja tem aprovador gravado
  IF TG_OP = 'UPDATE' AND OLD.status = 'approved' AND NEW.status = 'executed'
     AND OLD.approved_by IS NOT NULL AND NEW.approved_by IS NOT DISTINCT FROM OLD.approved_by THEN
    RETURN NEW;
  END IF;

  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Pedido de desativacao % so pode ser aprovado por uma pessoa autenticada (use fn_approve_product_deactivation em /admin/descontinuados)', NEW.id
      USING ERRCODE = '42501';
  END IF;
  IF NEW.approved_by IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Pedido de desativacao %: approved_by deve ser a pessoa que aprova', NEW.id
      USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_admin_or_above(v_uid) THEN
    RAISE EXCEPTION 'Pedido de desativacao %: aprovar exige administrador ou superior', NEW.id
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_pdr_exige_aprovador_humano() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_pdr_exige_aprovador_humano() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_pdr_exige_aprovador_humano() FROM authenticated;
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_pdr_exige_aprovador_humano ON public.product_deactivation_requests;
CREATE TRIGGER trg_pdr_exige_aprovador_humano
  BEFORE INSERT OR UPDATE ON public.product_deactivation_requests
  FOR EACH ROW EXECUTE FUNCTION public.fn_pdr_exige_aprovador_humano();

-- ── 4. Cron fantasmas-deactivate-guard: pede desativacao em vez de desativar ───────────────────

DO $do$
DECLARE
  v_jobid bigint;
BEGIN
  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'fantasmas-deactivate-guard';
  IF v_jobid IS NULL THEN
    RAISE NOTICE '[20261209030000] cron fantasmas-deactivate-guard nao existe neste banco; nada a alterar';
    RETURN;
  END IF;
  PERFORM cron.alter_job(v_jobid, command := $cron$
  SELECT public.fn_cron_safe_run(166::bigint, $sql$
    INSERT INTO product_deactivation_requests
      (product_id, supplier_id, supplier_reference, product_name, reason, reason_code, notes, requested_by_name, status)
    SELECT p.id, p.supplier_id, p.supplier_reference, p.name,
           'Produto fantasma: sem SKU e sem referencia do fornecedor, nao casa com o catalogo do fornecedor',
           'catalog_cleanup',
           'Criado pelo cron fantasmas-deactivate-guard. O produto so e desativado se uma pessoa aprovar em /admin/descontinuados.',
           'cron fantasmas-deactivate-guard', 'pending'
      FROM products p
     WHERE p.is_active = true AND p.supplier_reference IS NULL AND p.sku IS NULL AND p.supplier_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM product_deactivation_requests r
                        WHERE r.product_id = p.id
                          AND (r.status = 'pending' OR (r.status = 'rejected' AND r.rejected_by IS NOT NULL)));
    INSERT INTO product_deactivation_requests
      (product_id, supplier_id, supplier_reference, product_name, reason, reason_code, notes, requested_by_name, status)
    SELECT p.id, p.supplier_id, p.supplier_reference, p.name,
           'Status travado: o campo active esta em locked_fields e o produto segue ativo',
           'catalog_cleanup',
           'Criado pelo cron fantasmas-deactivate-guard. O produto so e desativado se uma pessoa aprovar em /admin/descontinuados.',
           'cron fantasmas-deactivate-guard', 'pending'
      FROM products p
     WHERE 'active' = ANY(COALESCE(p.locked_fields, '{}')) AND p.is_active = true
       AND NOT EXISTS (SELECT 1 FROM product_deactivation_requests r
                        WHERE r.product_id = p.id
                          AND (r.status = 'pending' OR (r.status = 'rejected' AND r.rejected_by IS NOT NULL)));
    UPDATE products SET is_active = true, updated_at = now()
    WHERE sku LIKE 'XBZ-MANUAL-%' AND is_active = false AND is_deleted = false
      AND NOT EXISTS (SELECT 1 FROM product_deactivation_requests r
                       WHERE r.product_id = products.id
                         AND r.status IN ('approved', 'executed') AND r.approved_by IS NOT NULL);
  $sql$, 44000, 'fantasmas-guard');
  $cron$);
END
$do$;
