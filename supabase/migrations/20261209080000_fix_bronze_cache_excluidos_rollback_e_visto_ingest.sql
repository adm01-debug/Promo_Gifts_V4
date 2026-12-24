-- Migration: 20261209080000_fix_bronze_cache_excluidos_rollback_e_visto_ingest
-- Pacote F1.1 (Bronze). Nasce da branch da PR #4667 (mesmo gatilho) e depende da
-- migration 20261209040000 dela (aplicar antes).
--
-- (1) fn_spr_before_write: a lista de campos fora do hash (hash_excluded_fields)
--   fica em cache na sessão (set_config app.spr_excl_<supplier>, is_local=false).
--   Depois de ROLLBACK (ou ROLLBACK TO SAVEPOINT) na mesma sessão o PostgreSQL
--   desfaz o set_config da transação e deixa a variável definida e VAZIA ('').
--   O código lia '' como "sem campos excluídos": o hash da XBZ passava a incluir
--   Disponivel/QuantidadeDisponivel*, e mudança só de estoque virava versão nova
--   no histórico e status 'pending'. Agora vazio/branco = cache perdido: relê
--   supplier_settings. Lista realmente vazia grava o marcador '-' (cache válido).
--   Resto da função idêntico ao da 20261209040000.
--
-- (2) fn_ingest_supplier_raw (n8n, 5 argumentos, assinatura mantida): gravava
--   raw_data/sku/source, mas não o "visto em" nem o lote. Agora grava
--   imported_at = now() e import_batch_id (lote lido da chave interna
--   '_import_batch_id' do p_raw, mesma convenção de '_source' e '_imported_at',
--   removida do raw_data pelo gatilho e fora do hash; sem a chave, ou com valor
--   que não é uuid / lote inexistente em supplier_import_batches, mantém o lote
--   que a linha já tinha). Reenvio igual passa no gatilho da 20261209040000 como
--   "visto agora": updated_at fica, status fica, sem versão no histórico.
--
-- (3) fn_ingest_asia_api_batch: no ramo "produto idêntico" só contava e seguia.
--   Agora faz UPDATE de import_batch_id (lote da chamada) e imported_at = now(),
--   que o gatilho aceita como "visto agora". Retorno e contadores iguais.
--
-- Nada é apagado: só UPDATE de lote/visto-em; sem DELETE/DROP de dado de produto.
-- Esta migration NÃO liga nem roda fn_bronze_mark_absent.
--
-- Rollback: supabase/rollbacks/20261209080000_rollback.sql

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


CREATE OR REPLACE FUNCTION public.fn_ingest_supplier_raw(p_supplier_id uuid, p_reference text, p_raw jsonb, p_sku text DEFAULT NULL::text, p_source text DEFAULT 'n8n'::text)
 RETURNS TABLE(acao text, raw_id uuid, content_hash text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_ref     text := btrim(p_reference);
  v_existed boolean;
  v_id      uuid;
  v_hash    text;
  v_batch   uuid;
begin
  if p_supplier_id is null or v_ref is null or v_ref = '' then
    raise exception 'fn_ingest_supplier_raw: supplier_id e reference sao obrigatorios';
  end if;
  if p_raw is null or jsonb_typeof(p_raw) <> 'object' then
    raise exception 'fn_ingest_supplier_raw: raw deve ser um objeto jsonb';
  end if;

  -- GUARD (fix_version=2026-12-09_ingest_visto): lote da execução vem na chave
  -- interna '_import_batch_id' (o gatilho a remove do raw_data e do hash).
  -- Valor que não é uuid, ou lote que não existe em supplier_import_batches (FK),
  -- é ignorado em vez de derrubar a carga. ANTI-REGRESSÃO: NÃO REMOVER.
  begin
    v_batch := nullif(btrim(p_raw->>'_import_batch_id'), '')::uuid;
  exception when others then
    v_batch := null;
  end;
  if v_batch is not null
     and not exists (select 1 from public.supplier_import_batches b where b.id = v_batch) then
    v_batch := null;
  end if;

  v_existed := exists (
    select 1 from public.supplier_products_raw
     where supplier_id = p_supplier_id and supplier_reference = v_ref
  );

  insert into public.supplier_products_raw
    (supplier_id, supplier_reference, supplier_sku, raw_data, source_channel, import_batch_id, imported_at)
  values
    (p_supplier_id, v_ref, coalesce(nullif(btrim(p_sku), ''), v_ref), p_raw, coalesce(p_source, 'n8n'), v_batch, now())
  on conflict (supplier_id, supplier_reference) do update
     set raw_data        = excluded.raw_data,
         supplier_sku    = excluded.supplier_sku,
         source_channel  = excluded.source_channel,
         import_batch_id = coalesce(excluded.import_batch_id, supplier_products_raw.import_batch_id),
         imported_at     = now(),
         status          = case
                             when supplier_products_raw.content_hash is distinct from excluded.content_hash
                             then 'pending'::supplier_raw_status
                             else supplier_products_raw.status
                           end,
         updated_at      = now()
  returning id, supplier_products_raw.content_hash into v_id, v_hash;

  return query select case when v_existed then 'updated' else 'inserted' end, v_id, v_hash;
end;
$function$;

CREATE OR REPLACE FUNCTION public.fn_ingest_asia_api_batch(p_produtos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_supplier_id  uuid    := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_batch_id     uuid    := gen_random_uuid();
  v_inseridos    int     := 0;
  v_atualizados  int     := 0;
  v_sem_mudanca  int     := 0;
  v_erros        int     := 0;
  v_produto      jsonb;
  v_referencia   text;
  v_hash         text;
  v_hash_atual   text;
BEGIN
  -- Cria batch de importação
  INSERT INTO supplier_import_batches (id, supplier_id, status, started_at, notes)
  VALUES (v_batch_id, v_supplier_id, 'running', now(), 'API oficial api.asiaimport.com.br — listarProdutos2');

  -- Itera sobre cada produto-pai
  FOR v_produto IN SELECT * FROM jsonb_array_elements(p_produtos)
  LOOP
    BEGIN
      v_referencia := v_produto->>'referencia';

      -- Valida referência
      IF v_referencia IS NULL OR v_referencia = '' THEN
        v_erros := v_erros + 1;
        CONTINUE;
      END IF;

      -- Calcula hash usando SHA-256 (igual à coluna GENERATED)
      v_hash := encode(extensions.digest(v_produto::text, 'sha256'), 'hex');

      -- Verifica se existe e qual o hash atual (gerado pela coluna GENERATED)
      SELECT content_hash INTO v_hash_atual
      FROM supplier_products_raw
      WHERE supplier_id = v_supplier_id
        AND supplier_sku = v_referencia;

      IF NOT FOUND THEN
        -- Novo produto — content_hash é GENERATED (não incluir na INSERT)
        INSERT INTO supplier_products_raw (
          supplier_id,
          supplier_sku,
          supplier_reference,
          raw_data,
          status,
          source_channel,
          import_batch_id,
          imported_at,
          updated_at
        ) VALUES (
          v_supplier_id,
          v_referencia,
          v_referencia,
          v_produto,
          'pending',
          'api_oficial',
          v_batch_id,
          now(),
          now()
        );
        v_inseridos := v_inseridos + 1;

      ELSIF v_hash_atual IS DISTINCT FROM v_hash THEN
        -- Produto mudou — content_hash é GENERATED (não incluir no UPDATE)
        UPDATE supplier_products_raw SET
          raw_data        = v_produto,
          status          = 'pending',
          source_channel  = 'api_oficial',
          import_batch_id = v_batch_id,
          updated_at      = now()
        WHERE supplier_id = v_supplier_id
          AND supplier_sku = v_referencia;
        v_atualizados := v_atualizados + 1;

      ELSE
        -- Produto idêntico — sem alteração de dado. GUARD (fix_version=2026-12-09_ingest_visto):
        -- registra o "visto agora" (lote da chamada + imported_at); o gatilho aceita
        -- como visto-só (sem updated_at novo, sem versão no histórico).
        -- ANTI-REGRESSÃO: NÃO REMOVER.
        UPDATE supplier_products_raw SET
          import_batch_id = v_batch_id,
          imported_at     = now()
        WHERE supplier_id = v_supplier_id
          AND supplier_sku = v_referencia;
        v_sem_mudanca := v_sem_mudanca + 1;
      END IF;

    EXCEPTION WHEN OTHERS THEN
      v_erros := v_erros + 1;
      -- Continua processando os demais
    END;
  END LOOP;

  -- Finaliza batch
  UPDATE supplier_import_batches SET
    status            = CASE WHEN v_erros = 0 THEN 'ok' ELSE 'ok_com_erros' END,
    finished_at       = now(),
    products_imported = v_inseridos,
    products_updated  = v_atualizados,
    notes             = notes || format(' | inseridos=%s atualizados=%s sem_mudanca=%s erros=%s',
                          v_inseridos, v_atualizados, v_sem_mudanca, v_erros)
  WHERE id = v_batch_id;

  RETURN jsonb_build_object(
    'batch_id',     v_batch_id,
    'inseridos',    v_inseridos,
    'atualizados',  v_atualizados,
    'sem_mudanca',  v_sem_mudanca,
    'erros',        v_erros,
    'total',        v_inseridos + v_atualizados + v_sem_mudanca + v_erros
  );
END;
$function$;
