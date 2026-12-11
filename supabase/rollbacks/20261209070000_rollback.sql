-- Rollback: 20261209070000_portao_publicacao_produto_novo
-- Desliga o portão de publicação de produto novo e devolve o guardião de desativação
-- ao texto anterior (md5 d8509a37964b05549e4451f6c290ac28, produção em 08/12/2026).
--
-- Dados: nenhum produto é ativado nem desativado. Produto que estiver em espera
-- continua inativo (publicar sem imagem/preço contraria a decisão do dono); a lista
-- de esperas é preservada: se a tabela tiver linhas, ela é RENOMEADA para
-- _bkp_product_publication_holds_20261209070000 (nada se apaga). Só é removida se
-- estiver vazia.

DROP TRIGGER IF EXISTS trg_a0_product_publication_hold ON public.products;
DROP TRIGGER IF EXISTS trg_zz_product_publication_release ON public.products;

CREATE OR REPLACE FUNCTION public.fn_block_unauthorized_product_deactivation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_approved   text := COALESCE(current_setting('app.deactivation_approved', true), 'false');
  v_src        text := COALESCE(current_setting('app.write_source', true), 'ui');
  v_auth_row   product_deactivation_tokens%ROWTYPE;
BEGIN
  -- ── Proteção para INSERT: produto não pode nascer inativo
  IF TG_OP = 'INSERT' AND NEW.is_active = false THEN
    IF v_approved <> 'true' THEN
      NEW.is_active := true;
      RAISE NOTICE '[DEACTIVATION BLOCKED INSERT] Produto % criado como ativo.',
        COALESCE(NEW.supplier_reference, NEW.sku, 'sem-ref');
    END IF;
    RETURN NEW;
  END IF;

  -- ── Proteção para UPDATE: ativo → inativo via is_active
  IF TG_OP = 'UPDATE' AND (OLD.is_active = true AND NEW.is_active = false) THEN
    -- Verificar via GUC
    IF v_approved = 'true' THEN
      PERFORM set_config('app.deactivation_approved', 'false', false);
      RAISE NOTICE '[DEACTIVATION ALLOWED] Produto % desativado (src=%)',
        COALESCE(NEW.supplier_reference, NEW.sku), v_src;
      RETURN NEW;
    END IF;

    -- Verificar via tabela product_deactivation_tokens
    SELECT * INTO v_auth_row
    FROM product_deactivation_tokens
    WHERE product_id = OLD.id
      AND used = false
      AND expires_at > now()
    LIMIT 1;

    IF v_auth_row.id IS NOT NULL THEN
      UPDATE product_deactivation_tokens SET used=true WHERE id=v_auth_row.id;
      RAISE NOTICE '[DEACTIVATION ALLOWED via AUTH TABLE] Produto % (request=%)',
        COALESCE(NEW.supplier_reference, NEW.sku), v_auth_row.request_id;
      RETURN NEW;
    END IF;

    -- BLOQUEAR — reverter is_active
    NEW.is_active := OLD.is_active;
    RAISE NOTICE '[DEACTIVATION BLOCKED] Produto % requer aprovação via is_active',
      COALESCE(NEW.supplier_reference, 'sem-ref');
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.fn_block_unauthorized_product_deactivation() FROM PUBLIC, anon;

DROP FUNCTION IF EXISTS public.fn_admin_list_publication_holds(boolean, integer);
DROP FUNCTION IF EXISTS public.fn_product_publication_release();
DROP FUNCTION IF EXISTS public.fn_product_publication_hold_on_insert();
DROP FUNCTION IF EXISTS public.fn_product_publication_missing(uuid, text, jsonb, numeric, numeric);

DO $$
BEGIN
  IF to_regclass('public.product_publication_holds') IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.product_publication_holds) THEN
    DROP POLICY IF EXISTS product_publication_holds_admin_read ON public.product_publication_holds;
    ALTER INDEX IF EXISTS public.product_publication_holds_open_idx
      RENAME TO _bkp_product_publication_holds_20261209070000_open_idx;
    ALTER TABLE public.product_publication_holds
      RENAME TO _bkp_product_publication_holds_20261209070000;
    REVOKE ALL ON public._bkp_product_publication_holds_20261209070000 FROM PUBLIC, anon, authenticated;
  ELSE
    DROP TABLE public.product_publication_holds;
  END IF;
END;
$$;
-- Rollback: 20261209070000_fornecedores_pipeline_3_fecha_leituras
-- Devolve o estado anterior: EXECUTE de fn_video_queue_stats para anon e a policy de leitura
-- aberta a qualquer usuário logado em xbz_upload_mapping. Nenhum dado é tocado.
BEGIN;
GRANT EXECUTE ON FUNCTION public.fn_video_queue_stats(text) TO anon;
DROP POLICY IF EXISTS admin_read_xbz_upload_mapping ON public.xbz_upload_mapping;
DROP POLICY IF EXISTS xbz_upload_mapping_auth_read ON public.xbz_upload_mapping;
CREATE POLICY xbz_upload_mapping_auth_read ON public.xbz_upload_mapping
  FOR SELECT TO authenticated USING (true);
COMMIT;
