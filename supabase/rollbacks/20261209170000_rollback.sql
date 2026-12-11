-- Rollback de 20261209170000_product_edit_audit_trilha_de_edicao_humana
-- Devolve fn_products_capture_manual_edits à versão da 20261209160000 (SECURITY INVOKER, origem por fn_write_source_efetiva,
-- trava com ou sem pessoa quando a origem não é automática, sem trilha). Trilha: se já existe edição registrada (classe 'humana' ou
-- 'origem_desconhecida'), a tabela é RENOMEADA para public._bkp_product_edit_audit_20261209170000 e fica (nada se
-- apaga; o gatilho de só-inserção vai junto). Se só existe a linha de base (cópia das travas daquele momento,
-- reconstruível de products.locked_fields), a tabela e a função de guarda saem.

CREATE OR REPLACE FUNCTION public.fn_products_capture_manual_edits()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_src text;
  -- GUARD (fix_version=2026-12-09_write_source_origens): origens automáticas conhecidas. Qualquer outro valor,
  -- inclusive ausente e 'ui', conta como edição humana. ANTI-REGRESSÃO: NÃO REMOVER.
  v_automaticas CONSTANT text[] := ARRAY[
    'pipeline','pipeline_stock','pipeline_cleanup','reconcile','migration',
    'sync_estoque','sync_imagem','derivado','enriquecimento'
  ];
  v_campos text[] := ARRAY[
    'name','description','short_description','sku','cost_price','sale_price','suggested_price',
    'primary_image_url','images','ncm_code','weight_g','height_cm','width_cm','length_cm',
    'dimensions_display','box_length_cm','box_width_cm','box_height_cm','box_weight_kg','box_volume_cm3',
    'box_quantity','box_inner_quantity','brand','packing_type','repacking_type','capacities','capacity_ml',
    'min_quantity','stock_quantity','is_active','warranty_months','ipi_rate','engraving_type','colors',
    'category_id','main_category_id'
  ];
  v_campo text;
  v_old jsonb := to_jsonb(OLD);
  v_new jsonb := to_jsonb(NEW);
BEGIN
  IF TG_OP = 'UPDATE' THEN
    -- GUARD (fix_version=2026-12-10_write_source_pela_pilha): origem = app.write_source ou, se vazio, a função
    -- automática mapeada na pilha de chamadas (fn_write_source_efetiva, da 20261209160000). ANTI-REGRESSÃO: NÃO REMOVER.
    v_src := public.fn_write_source_efetiva();
    IF NOT (COALESCE(v_src, 'ui') = ANY (v_automaticas)) THEN
      FOREACH v_campo IN ARRAY v_campos LOOP
        IF (v_old -> v_campo) IS DISTINCT FROM (v_new -> v_campo) THEN
          IF NOT (v_campo = ANY(NEW.locked_fields)) THEN
            NEW.locked_fields := array_append(NEW.locked_fields, v_campo);
          END IF;
        END IF;
      END LOOP;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- Devolve o EXECUTE que o REVOKE da migration tirou de authenticated (ACL anterior: postgres, authenticated, service_role).
DO $acl$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_products_capture_manual_edits() TO authenticated;
  END IF;
END
$acl$;

DO $trilha$
BEGIN
  IF to_regclass('public.product_edit_audit') IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.product_edit_audit WHERE classe <> 'baseline') THEN
    ALTER TABLE public.product_edit_audit RENAME TO _bkp_product_edit_audit_20261209170000;
    RAISE NOTICE 'trilha com edições registradas: tabela renomeada para _bkp_product_edit_audit_20261209170000 (nada apagado)';
  ELSE
    DROP TABLE public.product_edit_audit;
    DROP FUNCTION IF EXISTS public.fn_product_edit_audit_somente_insercao();
  END IF;
END
$trilha$;
