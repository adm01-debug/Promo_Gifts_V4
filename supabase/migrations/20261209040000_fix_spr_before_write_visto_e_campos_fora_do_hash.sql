-- Migration: 20261209040000_fix_spr_before_write_visto_e_campos_fora_do_hash
-- Dois defeitos do gatilho BEFORE de supplier_products_raw
-- (trg_spr_before_write -> fn_spr_before_write), ambos no bloco
-- "Short-circuit UPDATE sem mudança real", que faz RETURN NULL (descarta o
-- UPDATE inteiro, sem erro) quando o content_hash e uma lista de colunas não
-- mudam.
--
-- (B1) Reenvio sem mudança não registra lote nem "visto em".
--   import_batch_id e imported_at não estão na lista. insert_supplier_product_raw
--   grava o lote novo e imported_at = now(), mas o gatilho descarta e a função
--   devolve NULL. fn_bronze_mark_absent marca 'skipped' toda linha com
--   import_batch_id <> lote da execução: na cópia de 02/12, depois de reenviar
--   produtos XBZ iguais com lote novo, ela marcaria 14.156 linhas XBZ (o XBZ
--   'processed' inteiro).
-- (C1) Mudança só em campo fora do content_hash é descartada.
--   supplier_settings.hash_excluded_fields da XBZ tira do hash Disponivel,
--   QuantidadeDisponivel, QuantidadeDisponivelEstoquePrincipal,
--   ReposicaoDataPrevista e StatusConfiabilidade. raw_data não está na lista,
--   então UPDATE que muda só o estoque é descartado: o estoque no Bronze fica
--   congelado na foto da última mudança de preço/texto, e
--   fn_xbz_stock_fast_sync_v3 (cron xbz-stock-sync) lê esse estoque velho.
--
-- Fix (mesma função, mesmo trigger, mesmo SET search_path, SECURITY INVOKER;
-- resto idêntico, blocos ANTI-REGRESSÃO inclusos):
--   1. raw_data e supplier_sku entram na comparação: mudança só de estoque (ou
--      de outro campo excluído do hash) grava raw_data na linha. content_hash
--      continua igual, então trg_spr_history (WHEN content_hash distinto) NÃO
--      cria versão nova, e o status fica como está (insert_supplier_product_raw
--      e fn_ingest_supplier_raw só voltam para 'pending' quando o hash muda).
--   2. Se todo o resto é igual mas import_batch_id ou imported_at mudaram, o
--      UPDATE passa como "visto agora": grava lote e imported_at (visto em),
--      mantém updated_at e reaproveita o raw_data antigo. Sem nenhuma dessas
--      mudanças, continua descartado (no-op de verdade).
--   3. updated_at passa a significar "mudou dado" e só avança com dado novo;
--      o "visto em" é imported_at, e o lote/execução é import_batch_id.
--
-- Fora do banco (não dá para corrigir aqui): o lote que a carga externa (n8n)
-- da XBZ e da Só Marcas manda é fixo (d9ae12d6… de 23/02, 19cca3ad… de 26/02)
-- ou NULL. fn_bronze_mark_absent só é segura quando a carga abre um lote novo
-- por execução e o manda em todos os itens. fn_ingest_supplier_raw não recebe
-- lote nem grava imported_at, e fn_ingest_asia_api_batch pula o produto igual
-- antes de escrever: nesses caminhos o reenvio igual continua sem "visto em".
-- Esta migration NÃO liga nem roda fn_bronze_mark_absent.
--
-- Rollback: supabase/rollbacks/20261209040000_rollback.sql
--
-- Verificação pós-apply:
--   SELECT prosrc LIKE '%2026-12-09_spr_seen_and_excluded_fields%' FROM pg_proc WHERE oid = 'public.fn_spr_before_write'::regproc;  -- true
--   -- depois da próxima carga XBZ (≈ 08h): imported_at de hoje em ~todo o XBZ
--   SELECT count(*) FILTER (WHERE spr.imported_at::date = current_date), count(*)
--     FROM supplier_products_raw spr JOIN suppliers s ON s.id = spr.supplier_id WHERE s.code = 'XBZ';

CREATE OR REPLACE FUNCTION public.fn_spr_before_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_clean    jsonb;
  v_hashbase jsonb;
  v_excl     text[];
  v_k        text;
  v_cached   text;
  v_cfg_key  text;
  v_seen_only boolean := false;
BEGIN
  -- ── Normalizar source_channel e imported_at ────────────────────────────
  IF NEW.raw_data ? '_source' AND COALESCE(NEW.source_channel,'') IN ('','n8n','legacy') THEN
    NEW.source_channel := NEW.raw_data->>'_source';
  END IF;
  IF NEW.raw_data ? '_imported_at' AND NEW.imported_at IS NULL THEN
    BEGIN NEW.imported_at := (NEW.raw_data->>'_imported_at')::timestamptz;
    EXCEPTION WHEN others THEN NULL; END;
  END IF;

  -- ── Limpar chaves internas (_*) do raw_data ───────────────────────────
  v_clean := NEW.raw_data;
  FOR v_k IN SELECT k FROM jsonb_object_keys(NEW.raw_data) k WHERE left(k,1) = '_' LOOP
    v_clean := v_clean - v_k;
  END LOOP;
  NEW.raw_data := v_clean;

  -- ── Session-level cache para supplier_settings ────────────────────────
  IF NEW.supplier_id IS NOT NULL THEN
    v_cfg_key := 'app.spr_excl_' || replace(NEW.supplier_id::text, '-', '_');
    BEGIN
      v_cached := current_setting(v_cfg_key);
    EXCEPTION WHEN undefined_object THEN
      v_cached := NULL;
    END;

    IF v_cached IS NULL THEN
      SELECT COALESCE(array_to_string(ss.hash_excluded_fields, ','), '')
      INTO v_cached
      FROM public.supplier_settings ss
      WHERE ss.supplier_id = NEW.supplier_id;
      PERFORM set_config(v_cfg_key, COALESCE(v_cached, ''), false);
    END IF;

    IF v_cached IS NOT NULL AND v_cached <> '' THEN
      v_excl := string_to_array(v_cached, ',');
    ELSE
      v_excl := NULL;
    END IF;
  END IF;

  -- ── Calcular content_hash ─────────────────────────────────────────────
  v_hashbase := CASE WHEN v_excl IS NOT NULL AND array_length(v_excl,1) > 0
                     THEN v_clean - v_excl ELSE v_clean END;
  NEW.content_hash := encode(extensions.digest(v_hashbase::text, 'sha256'), 'hex');

  -- ── Short-circuit UPDATE sem mudança real ─────────────────────────────
  IF TG_OP = 'UPDATE'
     AND NEW.content_hash         IS NOT DISTINCT FROM OLD.content_hash
     AND NEW.source_channel       IS NOT DISTINCT FROM OLD.source_channel
     AND NEW.process_errors       IS NOT DISTINCT FROM OLD.process_errors
     AND NEW.status               IS NOT DISTINCT FROM OLD.status
     AND NEW.product_id           IS NOT DISTINCT FROM OLD.product_id
     AND NEW.supplier_id          IS NOT DISTINCT FROM OLD.supplier_id
     -- GUARD (fix_version=2026-12-01_spr_stock_site_changes): UPDATE só de estoque/site
     -- (fora do content_hash) NÃO pode ser descartado. ANTI-REGRESSÃO: NÃO REMOVER.
     AND NEW.stock_data           IS NOT DISTINCT FROM OLD.stock_data
     AND NEW.stock_hash           IS NOT DISTINCT FROM OLD.stock_hash
     AND NEW.stock_status         IS NOT DISTINCT FROM OLD.stock_status
     AND NEW.stock_synced_at      IS NOT DISTINCT FROM OLD.stock_synced_at
     AND NEW.stock_processed_at   IS NOT DISTINCT FROM OLD.stock_processed_at
     AND NEW.site_data            IS NOT DISTINCT FROM OLD.site_data
     AND NEW.site_hash            IS NOT DISTINCT FROM OLD.site_hash
     AND NEW.site_status          IS NOT DISTINCT FROM OLD.site_status
     AND NEW.site_source_url      IS NOT DISTINCT FROM OLD.site_source_url
     AND NEW.site_scraped_at      IS NOT DISTINCT FROM OLD.site_scraped_at
     AND NEW.site_processed_at    IS NOT DISTINCT FROM OLD.site_processed_at
     AND NEW.site_fetch_req_id    IS NOT DISTINCT FROM OLD.site_fetch_req_id
     AND NEW.site_attempts        IS NOT DISTINCT FROM OLD.site_attempts
     AND NEW.site_last_error      IS NOT DISTINCT FROM OLD.site_last_error
     AND NEW.site_enqueued_at     IS NOT DISTINCT FROM OLD.site_enqueued_at
     AND NEW.site_promoted_at     IS NOT DISTINCT FROM OLD.site_promoted_at
     -- GUARD (fix_version=2026-12-09_spr_seen_and_excluded_fields): campo fora do
     -- content_hash (hash_excluded_fields, ex.: estoque XBZ em raw_data) e
     -- supplier_sku também são dado. ANTI-REGRESSÃO: NÃO REMOVER.
     AND NEW.raw_data             IS NOT DISTINCT FROM OLD.raw_data
     AND btrim(NEW.supplier_sku)  IS NOT DISTINCT FROM OLD.supplier_sku
     AND NOT (NEW.product_id IS NOT NULL AND NEW.status = 'pending'::supplier_raw_status)
  THEN
    -- GUARD (fix_version=2026-12-09_spr_seen_and_excluded_fields): reenvio sem
    -- mudança grava o "visto agora" (import_batch_id = lote/execução,
    -- imported_at = visto em), que fn_bronze_mark_absent usa. Não é dado novo:
    -- updated_at fica como estava e não há versão no histórico (content_hash
    -- igual). Só descarta se nem o lote nem o visto-em mudaram.
    -- ANTI-REGRESSÃO: NÃO REMOVER.
    IF NEW.import_batch_id IS NOT DISTINCT FROM OLD.import_batch_id
       AND NEW.imported_at IS NOT DISTINCT FROM OLD.imported_at THEN
      RETURN NULL;
    END IF;
    v_seen_only := true;
    NEW.raw_data := OLD.raw_data;  -- mesmo valor; reaproveita o TOAST antigo
  END IF;

  -- ── Lógica de INSERT ──────────────────────────────────────────────────
  IF TG_OP = 'INSERT' THEN
    NEW.imported_at := COALESCE(NEW.imported_at, now());
    IF NEW.process_errors IS NOT NULL AND NEW.last_error IS NULL THEN
      NEW.last_error := NEW.process_errors;
    END IF;
  ELSE
    -- ── Lógica de UPDATE ──────────────────────────────────────────────
    -- updated_at = "mudou dado"; o "visto em" é imported_at (ver GUARD acima).
    NEW.updated_at := CASE WHEN v_seen_only THEN OLD.updated_at ELSE now() END;

    IF NEW.process_errors IS DISTINCT FROM OLD.process_errors
       AND NEW.process_errors IS NOT NULL THEN
      NEW.last_error := NEW.process_errors;
      NEW.attempts   := COALESCE(OLD.attempts, 0) + 1;
      IF NEW.status <> 'processed'::supplier_raw_status THEN
        NEW.status := CASE WHEN NEW.attempts >= 5
                           THEN 'quarantined'::supplier_raw_status
                           ELSE 'failed'::supplier_raw_status END;
      END IF;
    END IF;

    -- INVARIANTE 1ª VINCULAÇÃO (fix_version=2026-06-26_status_on_link) — ANTI-REGRESSÃO: NÃO REMOVER.
    IF NEW.product_id IS NOT NULL AND OLD.product_id IS NULL
       AND NEW.status IN ('pending'::supplier_raw_status,'processing'::supplier_raw_status)
       AND NEW.process_errors IS NULL THEN
      NEW.status := 'processed'::supplier_raw_status;
    END IF;

    -- RE-LAND GUARD (fix_version=2026-06-26_status_reland_guard) — ANTI-REGRESSÃO: NÃO REMOVER.
    IF NEW.product_id IS NOT NULL
       AND NEW.status = 'pending'::supplier_raw_status
       AND NEW.content_hash IS NOT DISTINCT FROM OLD.content_hash
       AND NEW.process_errors IS NULL THEN
      NEW.status := 'processed'::supplier_raw_status;
    END IF;

    IF NEW.status = 'processed'::supplier_raw_status
       AND NEW.status IS DISTINCT FROM OLD.status THEN
      NEW.processed_at := COALESCE(NEW.processed_at, now());
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
