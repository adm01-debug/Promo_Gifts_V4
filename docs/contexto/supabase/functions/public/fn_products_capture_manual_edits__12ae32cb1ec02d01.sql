CREATE OR REPLACE FUNCTION public.fn_products_capture_manual_edits()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  -- GUARD (fix_version=2026-12-10_write_source_pela_pilha): origem = app.write_source ou, se vazio, a função automática
  -- mapeada na pilha de chamadas (public.fn_write_source_efetiva, da 20261209160000). Sem isso as rotinas automáticas
  -- (estoque, imagem, derivados), que não chamam set_config, voltariam a travar campo. ANTI-REGRESSÃO: NÃO REMOVER.
  v_src text := public.fn_write_source_efetiva();
  v_uid uuid := auth.uid();
  -- GUARD (fix_version=2026-12-09_write_source_origens): origens automáticas conhecidas. Mesma lista da 20261209160000.
  -- ANTI-REGRESSÃO: NÃO REMOVER.
  v_automaticas CONSTANT text[] := ARRAY[
    'pipeline','pipeline_stock','pipeline_cleanup','reconcile','migration',
    'sync_estoque','sync_imagem','derivado','enriquecimento'
  ];
  -- MEDALLION-1.3 (20261220190000): diameter_cm e circumference_cm entram na lista; antes a edicao humana desses
  -- dois campos nao travava e a proxima promocao da Prata sobrescrevia. ANTI-REGRESSAO: NAO REMOVER.
  v_campos text[] := ARRAY[
    'name','description','short_description','sku','cost_price','sale_price','suggested_price',
    'primary_image_url','images','ncm_code','weight_g','height_cm','width_cm','length_cm',
    'diameter_cm','circumference_cm',
    'dimensions_display','box_length_cm','box_width_cm','box_height_cm','box_weight_kg','box_volume_cm3',
    'box_quantity','box_inner_quantity','brand','packing_type','repacking_type','capacities','capacity_ml',
    'min_quantity','stock_quantity','is_active','warranty_months','ipi_rate','engraving_type','colors',
    'category_id','main_category_id'
  ];
  v_campo text;
  v_old jsonb := to_jsonb(OLD);
  v_new jsonb := to_jsonb(NEW);
  v_criou boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND NOT (COALESCE(v_src, 'ui') = ANY (v_automaticas)) THEN
    FOREACH v_campo IN ARRAY v_campos LOOP
      IF (v_old -> v_campo) IS DISTINCT FROM (v_new -> v_campo) THEN
        v_criou := false;
        -- GUARD (fix_version=2026-12-09_trava_so_com_pessoa): só trava com pessoa logada (auth.uid()). Escrita sem
        -- pessoa e sem origem conhecida não trava; fica na trilha como 'origem_desconhecida'. ANTI-REGRESSÃO: NÃO REMOVER.
        IF v_uid IS NOT NULL AND NOT (v_campo = ANY(NEW.locked_fields)) THEN
          NEW.locked_fields := array_append(NEW.locked_fields, v_campo);
          v_criou := true;
        END IF;
        INSERT INTO public.product_edit_audit (product_id, campo, valor_antigo, valor_novo, user_id, write_source, classe, criou_trava)
        VALUES (OLD.id, v_campo, v_old -> v_campo, v_new -> v_campo, v_uid, v_src,
                CASE WHEN v_uid IS NOT NULL THEN 'humana' ELSE 'origem_desconhecida' END, v_criou);
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$function$
