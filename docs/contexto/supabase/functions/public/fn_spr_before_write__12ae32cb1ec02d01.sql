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

    -- GUARD (fix_version=2026-12-09_spr_excl_cache_after_rollback): depois de
    -- ROLLBACK (ou de ROLLBACK TO SAVEPOINT) na mesma sessão, o PostgreSQL desfaz o
    -- set_config da transação e deixa a variável DEFINIDA mas VAZIA (''). Vazio
    -- não pode valer como "sem campos excluídos": o hash da XBZ passaria a incluir
    -- o estoque e mudança só de estoque viraria versão nova e status 'pending'.
    -- Por isso vazio/branco = cache perdido -> relê supplier_settings. Lista que de
    -- verdade é vazia grava o marcador '-'. ANTI-REGRESSÃO: NÃO REMOVER.
    IF v_cached IS NULL OR btrim(v_cached) = '' THEN
      SELECT COALESCE(NULLIF(array_to_string(ss.hash_excluded_fields, ','), ''), '-')
      INTO v_cached
      FROM public.supplier_settings ss
      WHERE ss.supplier_id = NEW.supplier_id;
      v_cached := COALESCE(v_cached, '-');
      PERFORM set_config(v_cfg_key, v_cached, false);
    END IF;

    IF v_cached <> '-' THEN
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
    -- GUARD (fix_version=2026-12-09_spr_reland_keeps_pending): só devolve para 'processed'
    -- quando o gravador ACABOU de pôr 'pending' (OLD.status era outro) com o mesmo hash. Se a
    -- linha já estava 'pending' (mudança de cadastro ainda não promovida) e chega só estoque
    -- (hash igual, status 'pending' repetido), a pendência fica. ANTI-REGRESSÃO: NÃO REMOVER.
    IF NEW.product_id IS NOT NULL
       AND NEW.status = 'pending'::supplier_raw_status
       AND OLD.status IS DISTINCT FROM 'pending'::supplier_raw_status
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
$function$
