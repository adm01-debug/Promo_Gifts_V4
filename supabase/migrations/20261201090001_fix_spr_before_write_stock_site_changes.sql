-- Migration: 20261201090001_fix_spr_before_write_stock_site_changes
-- O trigger BEFORE de supplier_products_raw (trg_spr_before_write ->
-- fn_spr_before_write) para de descartar UPDATE que muda só colunas de
-- estoque (stock_*) ou de scraping do site (site_*).
--
-- Causa: o bloco "Short-circuit UPDATE sem mudança real" faz RETURN NULL
-- quando content_hash (hash só de raw_data), source_channel, process_errors,
-- status, product_id e supplier_id não mudam. As 16 colunas stock_* e site_*
-- não entram na comparação, então todo UPDATE que grava só elas é
-- descartado em silêncio (0 linhas, sem erro):
--   - upsert_supplier_stock_raw (ON CONFLICT DO UPDATE de stock_data,
--     stock_hash, stock_synced_at, stock_status) e fn_import_stock_xbz
--     (passo 3: stock_status/stock_synced_at);
--   - fn_xbz_site_collect / fn_sm_site_collect (site_data, site_hash,
--     site_status, site_scraped_at...), fn_xbz_site_enqueue /
--     fn_sm_site_enqueue (watchdog e enfileiramento; só passam quando
--     source_channel ainda não é 'site_scraping') e fn_sm_site_promote
--     (site_promoted_at).
-- Evidência (produção, 2026-12-01): XBZ (14163 linhas) com updated_at de hoje,
-- mas max(stock_synced_at) = 2026-06-10 e max(site_scraped_at) = 2026-07-30,
-- 1236 linhas presas em site_status='processing'; Só Marcas com
-- max(stock_synced_at) = 2026-06-06 e max(site_scraped_at) = 2026-07-30;
-- crons xbz-site-scrape (269) e sm-site-scrape (276) 'succeeded' 32 vezes
-- nas últimas 48h sem mover nada.
--
-- Fix: mesma função, mesmo trigger, mesmo SET search_path (SECURITY INVOKER);
-- o short-circuit só descarta se, além das 6 colunas atuais, as 16 colunas
-- stock_*/site_* também forem iguais. Re-upsert idêntico de raw_data
-- (insert_supplier_product_raw, fn_ingest_supplier_raw) continua descartado:
-- eles não gravam stock_*/site_*. import_batch_id, imported_at e
-- supplier_sku ficam FORA de propósito (o re-upsert grava lote/hora novos a
-- cada import; incluí-los acabaria com a otimização). Resto da função
-- idêntico byte a byte (blocos ANTI-REGRESSÃO inclusos).
--
-- Rollback: supabase/rollbacks/20261201090001_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pós-apply:
--   SELECT prosrc LIKE '%2026-12-01_spr_stock_site_changes%' FROM pg_proc WHERE oid = 'public.fn_spr_before_write'::regproc;  -- true
--   -- depois do próximo xbz-site-scrape / sm-site-scrape (01h-08h):
--   SELECT s.code, max(spr.site_scraped_at) FROM supplier_products_raw spr JOIN suppliers s ON s.id = spr.supplier_id
--    WHERE s.code IN ('XBZ','SOMARCAS') GROUP BY 1;  -- data de hoje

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
     AND NOT (NEW.product_id IS NOT NULL AND NEW.status = 'pending'::supplier_raw_status)
  THEN
    RETURN NULL;
  END IF;

  -- ── Lógica de INSERT ──────────────────────────────────────────────────
  IF TG_OP = 'INSERT' THEN
    NEW.imported_at := COALESCE(NEW.imported_at, now());
    IF NEW.process_errors IS NOT NULL AND NEW.last_error IS NULL THEN
      NEW.last_error := NEW.process_errors;
    END IF;
  ELSE
    -- ── Lógica de UPDATE ──────────────────────────────────────────────
    NEW.updated_at := now();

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
