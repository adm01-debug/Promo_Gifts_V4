-- Migration: 20261206092000_fila_imagens_asia_destrava_e_expoe
-- Rollback: supabase/rollbacks/20261206092000_rollback.sql
--
-- Causa (medida em producao, 2026-12-06):
--   A fila `public.asia_image_import_queue` tem 9 itens presos em
--   status = 'uploading' com 14.801 tentativas somadas (6.745 / 4.800 / 2.641 /
--   221 / 146 / 146 / 34 / 34 / 34), todos com `last_error IS NULL`,
--   `cloudflare_image_id IS NULL` e `updated_at` de hoje. O mais antigo esta na
--   fila desde 2026-07-30 (129 dias). Nenhum item concluiu desde 2026-06-27.
--
--   A cada ciclo do cron `asia-image-uploader` (jobid 278, `9 1-8 * * *`,
--   `fn_asia_run_image_cycle`) a mesma imagem e despachada de novo:
--   `asia_upload_mapping` tem exatamente uma linha por tentativa (6.745 linhas
--   para o item de 6.745 tentativas).
--
--   O ciclo atual executa, nesta ordem:
--     1. fn_asia_recover_stale_queue()  -> marca mapping 'pending' -> 'stale'
--                                          quando created_at > 5 min
--     2. fn_asia_harvest_queue_batch()  -> le SO mapping com status = 'pending'
--     3. fn_asia_dispatch_queue_batch() -> net.http_post + attempts + 1
--     4. pg_sleep(60) + harvest de novo
--
--   Dois defeitos somados fecham o laco:
--
--   (a) ORDEM INVERTIDA. O passo 1 marca como 'stale' justamente os mappings
--       do ciclo anterior, que sao os unicos que ja tem resposta. Quando o
--       passo 2 roda, nao sobrou nada com status 'pending' para colher. O
--       harvest do passo 4 tambem nao resolve: `net.http_post` so enfileira em
--       `net.http_request_queue`; o worker do pg_net dispara a requisicao
--       depois do COMMIT da transacao, e o ciclo inteiro roda numa unica
--       transacao, logo o `pg_sleep(60)` espera dentro da propria transacao que
--       ainda nao enviou nada.
--
--   (b) RETRY SEM TETO. `fn_asia_recover_stale_queue` devolve todo
--       'uploading' parado > 5 min para 'pending' sem olhar `attempts`.
--       Resultado: reupload infinito, sem erro registrado e sem fim.
--
--   Evidencia de que o upload JA FUNCIONA (as 6 respostas que o pg_net ainda
--   guarda em `net._http_response`, todas de hoje 08:09, status_code 200):
--     {"already_existed": true, "id": "asia-cj4025p-01"}
--     {"already_existed": true, "id": "asia-pl09pp-01"}
--     {"already_existed": true, "id": "asia-bjt004pp-01"}   (+ ne085p, cx50pp, cx01pp, bn10p, bn15p)
--   Ou seja: as imagens estao no Cloudflare desde a primeira tentativa. O que
--   nunca aconteceu foi a colheita — por isso `product_images` tem 0 linhas para
--   os 9 produtos (CJ4025P, PL09PP, BJT004PP, NE085P, CX50PP, CX01PP, BN10P,
--   BN15P, BN20P, todos ativos) e `products.primary_image_url` dos 9 ainda
--   aponta para `media.asiaimport.com.br`, servidor do fornecedor, e nao para
--   o CDN proprio.
--
-- Correcao (3 funcoes existentes + 2 RPC novas, nenhum dado apagado):
--   1. fn_asia_run_image_cycle: colhe ANTES de reciclar.
--   2. fn_asia_recover_stale_queue: teto de 5 tentativas; acima disso o item
--      vira 'error' com motivo, em vez de voltar para a fila para sempre.
--   3. fn_asia_harvest_queue_batch: aceita mapping 'stale' alem de 'pending',
--      para que uma resposta que chegou depois do recover ainda seja colhida.
--   4. fn_asia_image_queue_overview(): leitura agregada para a tela de admin.
--      A tabela tem RLS com a policy `rls_infra_deny_public` (`USING (false)`
--      para anon e authenticated), que fica como esta — a leitura passa por
--      esta funcao SECURITY DEFINER com checagem de admin dentro.
--   5. fn_asia_image_queue_requeue(uuid): botao "tentar de novo" da tela,
--      tambem so para admin (zera attempts e limpa last_error).

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Harvest aceita mapping 'stale' (resposta que chegou depois do recover)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_asia_harvest_queue_batch()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'net'
AS $function$
DECLARE
  v_succeeded  integer := 0;
  v_dup        integer := 0;
  v_failed     integer := 0;
  v_rec        RECORD;
  v_inner_json jsonb;
  v_outcome    text;
  v_cf_url     text;
  c_org CONSTANT uuid := '5db5aee1-064b-4ef4-9193-345dcd8274ea';
  c_tid_main    CONSTANT uuid := '7ea182ff-edcc-4c4c-b7a1-443b07500f6c';
BEGIN
  FOR v_rec IN
    SELECT
      m.request_id,
      m.queue_id,
      m.cf_custom_id,
      q.product_id,
      q.image_type,
      q.display_order,
      q.url_original,
      r.status_code,
      (r.content::jsonb)->'result'->'content'->0->>'text' AS inner_text
    FROM asia_upload_mapping m
    JOIN net._http_response r         ON r.id  = m.request_id
    JOIN asia_image_import_queue q    ON q.id  = m.queue_id
    WHERE m.status IN ('pending', 'stale')
      AND r.status_code IS NOT NULL
  LOOP
    v_inner_json := NULL;
    BEGIN
      IF v_rec.inner_text LIKE '{%}' THEN
        v_inner_json := v_rec.inner_text::jsonb;
      END IF;
    EXCEPTION WHEN OTHERS THEN v_inner_json := NULL; END;

    v_outcome := CASE
      WHEN v_inner_json IS NOT NULL AND v_inner_json->>'id' IS NOT NULL THEN 'uploaded'
      WHEN v_rec.inner_text LIKE '%already exists%' OR v_rec.inner_text LIKE '%5414%' THEN 'duplicate'
      WHEN v_rec.status_code != 200 OR v_rec.inner_text ILIKE '%error%' OR v_rec.inner_text IS NULL THEN 'error'
      ELSE 'unknown'
    END;

    v_cf_url := 'https://imagedelivery.net/vKMs9Ow8bA_enuhLXZ2HAw/' || v_rec.cf_custom_id || '/public';

    IF v_outcome IN ('uploaded', 'duplicate') THEN
      -- Inserir em product_images
      INSERT INTO product_images (
        product_id, cloudflare_image_id, url_cdn, url_original, filename,
        image_type, image_type_id, is_primary, display_order,
        source_supplier, supplier_code, is_active, organization_id
      )
      VALUES (
        v_rec.product_id, v_rec.cf_custom_id, v_cf_url, v_rec.url_original,
        v_rec.cf_custom_id || '.jpg',
        v_rec.image_type,
        CASE v_rec.image_type WHEN 'main' THEN c_tid_main
                              ELSE '1590e144-e3f8-41e6-98f9-f4a25bae496d'::uuid END,
        v_rec.image_type = 'main',
        v_rec.display_order,
        'ASIA', 'ASIA', true, c_org
      )
      ON CONFLICT (cloudflare_image_id) DO UPDATE SET
        url_cdn    = EXCLUDED.url_cdn,
        updated_at = NOW();

      -- Atualizar primary_image_url (inclui URLs externas)
      IF v_rec.image_type = 'main' THEN
        UPDATE products
        SET primary_image_url = v_cf_url, updated_at = NOW()
        WHERE id = v_rec.product_id
          AND (primary_image_url IS NULL OR primary_image_url NOT LIKE '%imagedelivery%');
      END IF;

      -- Fechar fila
      UPDATE asia_image_import_queue
      SET status = 'done', cloudflare_image_id = v_rec.cf_custom_id,
          cf_url_cdn = v_cf_url, updated_at = NOW()
      WHERE id = v_rec.queue_id;

      IF v_outcome = 'duplicate' THEN v_dup := v_dup + 1;
      ELSE v_succeeded := v_succeeded + 1; END IF;

    ELSE
      UPDATE asia_image_import_queue
      SET status = 'error', last_error = LEFT(COALESCE(v_rec.inner_text,'no_response'), 200),
          updated_at = NOW()
      WHERE id = v_rec.queue_id;
      v_failed := v_failed + 1;
    END IF;

    UPDATE asia_upload_mapping
    SET status = v_outcome, harvested_at = NOW()
    WHERE request_id = v_rec.request_id;

  END LOOP;

  RETURN jsonb_build_object(
    'succeeded', v_succeeded, 'duplicates', v_dup, 'failed', v_failed,
    'still_pending_mapping', (SELECT COUNT(*) FROM asia_upload_mapping WHERE status='pending')
  );
END;
$function$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Recover com teto de tentativas (fim do reupload infinito)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_asia_recover_stale_queue()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_recovered     integer;
  v_retried       integer;
  v_mapping_stale integer;
  v_exhausted     integer;
BEGIN
  -- Teto: acima de 5 tentativas o item para de ser reenviado e registra o motivo
  UPDATE asia_image_import_queue
  SET status     = 'error',
      last_error = COALESCE(
        last_error,
        'sem resposta colhida apos ' || attempts || ' tentativas (teto de 5)'
      ),
      updated_at = NOW()
  WHERE status = 'uploading'
    AND updated_at < NOW() - INTERVAL '5 minutes'
    AND attempts >= 5;
  GET DIAGNOSTICS v_exhausted = ROW_COUNT;

  -- Reset uploading → pending (stuck > 5 min), dentro do teto
  UPDATE asia_image_import_queue
  SET status = 'pending', updated_at = NOW()
  WHERE status = 'uploading'
    AND updated_at < NOW() - INTERVAL '5 minutes'
    AND attempts < 5;
  GET DIAGNOSTICS v_recovered = ROW_COUNT;

  -- Retry errors transientes (≤ 2 tentativas)
  UPDATE asia_image_import_queue
  SET status = 'pending', updated_at = NOW()
  WHERE status = 'error' AND attempts <= 2;
  GET DIAGNOSTICS v_retried = ROW_COUNT;

  -- Stale mappings
  UPDATE asia_upload_mapping SET status = 'stale'
  WHERE status = 'pending' AND created_at < NOW() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_mapping_stale = ROW_COUNT;

  RETURN jsonb_build_object(
    'queue_recovered', v_recovered, 'errors_retried', v_retried,
    'mapping_stale', v_mapping_stale, 'attempts_exhausted', v_exhausted
  );
END;
$function$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Ciclo: colher antes de reciclar
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_asia_run_image_cycle(p_limit integer DEFAULT 20, p_wait_seconds integer DEFAULT 60)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'net'
AS $function$
DECLARE
  v_lock    boolean;
  v_dispatch jsonb;
  v_harvest  jsonb;
  v_stale    jsonb;
  v_first    jsonb;
BEGIN
  v_lock := pg_try_advisory_lock(74108913);
  IF NOT v_lock THEN
    RETURN jsonb_build_object(
      'status', 'skipped_already_running',
      'pending_queue', (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending')
    );
  END IF;

  BEGIN
    -- Colher PRIMEIRO: as respostas do ciclo anterior sao as unicas que existem.
    -- O recover marca mapping 'pending' -> 'stale', por isso nao pode vir antes.
    v_first := fn_asia_harvest_queue_batch();
    v_stale := fn_asia_recover_stale_queue();

    IF (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending') = 0 THEN
      PERFORM pg_advisory_unlock(74108913);
      RETURN jsonb_build_object('status', 'no_pending', 'first_harvest', v_first, 'stale', v_stale);
    END IF;

    v_dispatch := fn_asia_dispatch_queue_batch(p_limit);

    IF (v_dispatch->>'dispatched')::int = 0 THEN
      PERFORM pg_advisory_unlock(74108913);
      RETURN jsonb_build_object('status', 'dispatch_empty', 'first_harvest', v_first, 'stale', v_stale);
    END IF;

    PERFORM pg_sleep(p_wait_seconds);
    v_harvest := fn_asia_harvest_queue_batch();

    PERFORM pg_advisory_unlock(74108913);

    RETURN jsonb_build_object(
      'status',        'ok',
      'first_harvest', v_first,
      'dispatched',    v_dispatch->>'dispatched',
      'harvest',       v_harvest,
      'stale',         v_stale,
      'pending_queue', (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending')
    );
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_advisory_unlock(74108913);
    RAISE;
  END;
END;
$function$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Leitura agregada para a tela de admin
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_asia_image_queue_overview()
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_out json;
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;

  SELECT json_build_object(
    'generated_at', now(),
    'totais', (
      SELECT json_build_object(
        'itens',            count(*),
        'concluidos',       count(*) FILTER (WHERE status = 'done'),
        'pendentes',        count(*) FILTER (WHERE status = 'pending'),
        'enviando',         count(*) FILTER (WHERE status = 'uploading'),
        'com_erro',         count(*) FILTER (WHERE status = 'error'),
        'tentativas_total', COALESCE(sum(attempts), 0),
        'ultimo_concluido', max(updated_at) FILTER (WHERE status = 'done')
      )
      FROM asia_image_import_queue
    ),
    'envios_registrados', (SELECT count(*) FROM asia_upload_mapping),
    'travados', (
      SELECT COALESCE(json_agg(t ORDER BY t.tentativas DESC), '[]'::json)
      FROM (
        SELECT
          q.id                                                   AS queue_id,
          p.sku                                                  AS sku,
          p.name                                                 AS produto,
          q.status                                               AS status,
          q.attempts                                             AS tentativas,
          q.last_error                                           AS erro,
          q.image_type                                           AS tipo_imagem,
          q.created_at                                           AS criada_em,
          q.updated_at                                           AS atualizada_em,
          EXTRACT(DAY FROM now() - q.created_at)::int            AS dias_na_fila,
          p.primary_image_url LIKE '%imagedelivery%'             AS usa_cdn_proprio
        FROM asia_image_import_queue q
        LEFT JOIN products p ON p.id = q.product_id
        WHERE q.status <> 'done'
        ORDER BY q.attempts DESC
        LIMIT 200
      ) t
    )
  ) INTO v_out;

  RETURN v_out;
END;
$function$;

COMMENT ON FUNCTION public.fn_asia_image_queue_overview() IS
  'Resumo da fila de imagens do fornecedor Asia para /admin/fila-imagens-asia. SECURITY DEFINER porque asia_image_import_queue tem RLS deny-all para authenticated (rls_infra_deny_public); a checagem de admin fica dentro da funcao.';

REVOKE ALL ON FUNCTION public.fn_asia_image_queue_overview() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_asia_image_queue_overview() TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Reenfileirar um item (botao "tentar de novo" da tela)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_asia_image_queue_requeue(p_queue_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_sku text;
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;

  UPDATE asia_image_import_queue
  SET status     = 'pending',
      attempts   = 0,
      last_error = NULL,
      updated_at = NOW()
  WHERE id = p_queue_id
    AND status <> 'done';

  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'motivo', 'item_nao_encontrado_ou_concluido');
  END IF;

  SELECT p.sku INTO v_sku
  FROM asia_image_import_queue q
  LEFT JOIN products p ON p.id = q.product_id
  WHERE q.id = p_queue_id;

  RETURN json_build_object('ok', true, 'queue_id', p_queue_id, 'sku', v_sku);
END;
$function$;

COMMENT ON FUNCTION public.fn_asia_image_queue_requeue(uuid) IS
  'Devolve um item da fila Asia para pending e zera attempts, para o admin reprocessar da tela. Nao apaga nada.';

REVOKE ALL ON FUNCTION public.fn_asia_image_queue_requeue(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_asia_image_queue_requeue(uuid) TO authenticated;
