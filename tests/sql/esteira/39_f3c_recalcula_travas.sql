-- Cenário 39: recálculo das travas (F3c, migration 20261211060000): fn_f3c_recalcula_travas / fn_f3c_desfaz_recalculo.
-- (a) janela da trilha não cumprida: nada muda, nem com p_dry_run = false; execução real com janela < 30 é recusada.
-- (b) janela cumprida (baseline envelhecido DENTRO da transação de teste): o dry-run conta certo e não grava.
-- (c) execução real destrava só o candidato (baseline sem humana, Ouro igual à Prata); não toca campo com edição
--     humana, sem baseline, divergente ou sem par; só locked_fields muda; sem linha nova na trilha; origem restaurada.
-- (d) desfaz restaura locked_fields idêntico (md5), preserva trava criada depois e é idempotente.
-- (e) ACL: anon/authenticated sem EXECUTE; backup só de inserção, RLS (admin lê, vendedor não).
-- Dados = colunas de products menos locked_fields e updated_at; packing_classification fica de fora porque o gatilho
-- set_product_defaults_from_supplier (BEFORE UPDATE, preexistente) a PREENCHE quando está NULL em qualquer UPDATE (3 de 2.000 na cópia).
-- Sem a migration o teste marca SKIP. Nada fica gravado: tudo em BEGIN ... ROLLBACK.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  v_p1 uuid; v_p2 uuid; v_p3 uuid; v_admin uuid; v_vend uuid;
  s0 text; s1 text; s2 text; s3 text;            -- md5 de locked_fields (todos os produtos)
  d0 text; d1 text;                              -- md5 dos dados (tudo menos locked_fields/updated_at)
  v_aud0 bigint; v_aud1 bigint; v_bkp0 bigint; v_bkp1 bigint;
  v_r jsonb; v_r2 jsonb; v_rc1 jsonb; v_rc2 jsonb; v_ex1 timestamptz; v_ex2 timestamptz;
  v_n int; v_n2 int; v_n3 int; v_t text[]; v_msg text; v_ok boolean; v_det text; v_prev text;
  v_cand bigint; v_div bigint; v_sp bigint; v_svp bigint; v_ind record;
BEGIN
  IF to_regprocedure('public.fn_f3c_recalcula_travas(boolean,integer,integer)') IS NULL THEN
    PERFORM pg_temp.skip('todos', '39 recálculo das travas', 'depende da migration 20261211060000 (função fn_f3c_recalcula_travas não existe)');
    RETURN;
  END IF;
  IF to_regclass('public.product_edit_audit') IS NULL THEN
    PERFORM pg_temp.skip('todos', '39 recálculo das travas', 'depende da trilha product_edit_audit (20261209170000)');
    RETURN;
  END IF;

  SELECT user_id INTO v_admin FROM public.user_roles WHERE role = 'admin' ORDER BY user_id LIMIT 1;
  SELECT user_id INTO v_vend FROM public.user_roles ur WHERE role = 'vendedor'
     AND NOT EXISTS (SELECT 1 FROM public.user_roles x WHERE x.user_id = ur.user_id AND x.role IN ('admin', 'dev')) ORDER BY user_id LIMIT 1;

  -- ── preparo: 3 produtos limpos, com Prata que tem descrição e marca ──
  PERFORM pg_temp.nova_transacao();
  PERFORM set_config('app.write_source', 'pipeline', true);   -- fixture: origem automática, sem trilha nem trava
  SELECT array_agg(id) INTO v_t FROM (
    SELECT p.id FROM public.products p JOIN public.produtos_padronizacao s ON s.id = p.padronizacao_id
     WHERE COALESCE(cardinality(p.locked_fields), 0) = 0 AND s.description IS NOT NULL AND s.brand IS NOT NULL
       AND NOT p.is_deleted AND NOT EXISTS (SELECT 1 FROM public.product_edit_audit a WHERE a.product_id = p.id)
     ORDER BY p.id DESC LIMIT 3) x;
  IF v_t IS NULL OR cardinality(v_t) < 3 THEN
    PERFORM pg_temp.erro('todos', '39 preparo', 'menos de 3 produtos limpos com Prata (descrição e marca)');
    RETURN;
  END IF;
  v_p1 := v_t[1]; v_p2 := v_t[2]; v_p3 := v_t[3];
  -- P1: description igual à Prata (candidato), brand diferente (divergente), sale_price (sem par)
  UPDATE public.products p SET description = s.description, brand = 'ZZ-' || left(s.brand, 50),
         locked_fields = ARRAY['description', 'brand', 'sale_price']
    FROM public.produtos_padronizacao s WHERE s.id = p.padronizacao_id AND p.id = v_p1;
  -- P2: description igual à Prata, MAS com edição humana registrada na trilha
  UPDATE public.products p SET description = s.description, locked_fields = ARRAY['description']
    FROM public.produtos_padronizacao s WHERE s.id = p.padronizacao_id AND p.id = v_p2;
  -- P3: description igual à Prata, trava SEM linha de baseline (criada depois do corte)
  UPDATE public.products p SET description = s.description, locked_fields = ARRAY['description']
    FROM public.produtos_padronizacao s WHERE s.id = p.padronizacao_id AND p.id = v_p3;
  INSERT INTO public.product_edit_audit (product_id, campo, user_id, write_source, classe)
  VALUES (v_p1, 'description', NULL, 'baseline_teste', 'baseline'), (v_p1, 'brand', NULL, 'baseline_teste', 'baseline'),
         (v_p1, 'sale_price', NULL, 'baseline_teste', 'baseline'), (v_p2, 'description', NULL, 'baseline_teste', 'baseline');
  INSERT INTO public.product_edit_audit (product_id, campo, user_id, write_source, classe, criou_trava)
  VALUES (v_p2, 'description', v_admin, 'ui', 'humana', true);
  PERFORM pg_temp.nova_transacao();

  -- ── 39.a janela da trilha NÃO cumprida: baseline com 5 dias ──
  BEGIN
    SET LOCAL session_replication_role = replica;    -- só o preparo: a trilha é só de inserção
    UPDATE public.product_edit_audit SET created_at = now() - interval '5 days' WHERE classe = 'baseline';
    SET LOCAL session_replication_role = origin;
    SELECT md5(string_agg(id::text || ':' || locked_fields::text, ',' ORDER BY id)) INTO s0 FROM public.products;
    SELECT count(*) INTO v_bkp0 FROM public._bkp_f3c_locked_fields;
    v_r  := public.fn_f3c_recalcula_travas(true, 30, 1000);
    v_r2 := public.fn_f3c_recalcula_travas(false, 30, 1000);
    SELECT md5(string_agg(id::text || ':' || locked_fields::text, ',' ORDER BY id)) INTO s1 FROM public.products;
    SELECT count(*) INTO v_bkp1 FROM public._bkp_f3c_locked_fields;
    PERFORM pg_temp.rpt('todos', '39.a janela não cumprida: nada muda (dry-run e execução real)',
      v_r ->> 'status' = 'janela_nao_cumprida' AND v_r2 ->> 'status' = 'janela_nao_cumprida'
      AND (v_r2 ->> 'alterou')::boolean = false AND s0 = s1 AND v_bkp0 = v_bkp1 AND (v_r2 ->> 'dias_decorridos')::numeric BETWEEN 4.9 AND 5.1,
      format('status %s / %s; dias %s; travas iguais %s; backup %s -> %s', v_r ->> 'status', v_r2 ->> 'status', v_r2 ->> 'dias_decorridos', s0 = s1, v_bkp0, v_bkp1));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('todos', '39.a janela não cumprida', SQLERRM); END;

  -- 39.a2 execução real com janela < 30 dias é recusada; parâmetros inválidos também
  BEGIN
    v_msg := '';
    BEGIN PERFORM public.fn_f3c_recalcula_travas(false, 0, 1000); v_msg := v_msg || 'janela 0 aceita; ';
    EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
    BEGIN PERFORM public.fn_f3c_recalcula_travas(true, -1, 1000); v_msg := v_msg || 'janela negativa aceita; ';
    EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
    BEGIN PERFORM public.fn_f3c_recalcula_travas(true, 30, 0); v_msg := v_msg || 'limite 0 aceito; ';
    EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
    SELECT md5(string_agg(id::text || ':' || locked_fields::text, ',' ORDER BY id)) INTO s1 FROM public.products;
    PERFORM pg_temp.rpt('todos', '39.a2 execução real exige janela >= 30; parâmetros inválidos recusados', v_msg = '' AND s0 = s1,
      COALESCE(NULLIF(v_msg, ''), 'recusados (22023); travas intactas'));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('todos', '39.a2 parâmetros', SQLERRM); END;

  -- ── 39.b janela cumprida (baseline com 40 dias): dry-run conta certo e não grava ──
  BEGIN
    SET LOCAL session_replication_role = replica;
    UPDATE public.product_edit_audit SET created_at = now() - interval '40 days' WHERE classe = 'baseline';
    SET LOCAL session_replication_role = origin;
    SELECT md5(string_agg(id::text || ':' || locked_fields::text, ',' ORDER BY id)) INTO s0 FROM public.products;
    SELECT md5(string_agg(id::text || ':' || (to_jsonb(p) - 'locked_fields' - 'updated_at' - 'packing_classification')::text, ',' ORDER BY id)) INTO d0 FROM public.products p;
    SELECT count(*) INTO v_aud0 FROM public.product_edit_audit;
    SELECT count(*) INTO v_bkp0 FROM public._bkp_f3c_locked_fields;
    v_r := public.fn_f3c_recalcula_travas(true, 30, 1000);
    SELECT md5(string_agg(id::text || ':' || locked_fields::text, ',' ORDER BY id)) INTO s1 FROM public.products;
    SELECT count(*) INTO v_aud1 FROM public.product_edit_audit;
    SELECT count(*) INTO v_bkp1 FROM public._bkp_f3c_locked_fields;
    PERFORM pg_temp.rpt('todos', '39.b dry-run com janela cumprida não grava nada',
      v_r ->> 'status' = 'ok' AND (v_r ->> 'dry_run')::boolean AND NOT (v_r ->> 'alterou')::boolean
      AND s0 = s1 AND v_aud0 = v_aud1 AND v_bkp0 = v_bkp1 AND jsonb_array_length(v_r -> 'amostra_ids') BETWEEN 1 AND 20,
      format('status %s; produtos candidatos %s; campos candidatos %s; amostra %s ids; travas iguais %s; trilha %s -> %s; backup %s -> %s',
        v_r ->> 'status', v_r #>> '{totais,produtos_candidatos}', v_r #>> '{totais,campos_candidatos}', jsonb_array_length(v_r -> 'amostra_ids'),
        s0 = s1, v_aud0, v_aud1, v_bkp0, v_bkp1));

    -- 39.b2 contagens do dry-run batem com uma conta independente (description, category_id, engraving_type, sale_price)
    v_ok := true; v_det := '';
    FOR v_ind IN
      WITH par AS (
        SELECT p.id, f.campo, p.description, p.category_id, p.engraving_type, s.id AS sid, s.description AS s_desc,
               public.fn_depara_categoria(s.supplier_id, (SELECT r.raw_data FROM public.supplier_products_raw r WHERE r.id = s.raw_id), to_jsonb(s)) AS s_cat,
               COALESCE((SELECT tg.codigo FROM public.supplier_value_mappings m JOIN public.tecnicas_gravacao tg ON tg.codigo = m.target_value
                          WHERE m.supplier_id = s.supplier_id AND m.field_type = 'technique' AND m.is_active
                            AND lower(btrim(m.source_value)) = lower(btrim(s.engraving_type)) ORDER BY m.sort_order NULLS LAST, m.id LIMIT 1),
                        (SELECT tg2.codigo FROM public.tecnicas_gravacao tg2 WHERE tg2.codigo = s.engraving_type), s.engraving_type) AS s_eng
          FROM public.products p
          CROSS JOIN LATERAL (SELECT DISTINCT x AS campo FROM unnest(p.locked_fields) x) f
          LEFT JOIN public.produtos_padronizacao s ON s.id = p.padronizacao_id
         WHERE f.campo IN ('description', 'category_id', 'engraving_type', 'sale_price')
           AND EXISTS (SELECT 1 FROM public.product_edit_audit b WHERE b.product_id = p.id AND b.campo = f.campo AND b.classe = 'baseline')
           AND NOT EXISTS (SELECT 1 FROM public.product_edit_audit h WHERE h.product_id = p.id AND h.campo = f.campo AND h.classe = 'humana'))
      SELECT campo,
             count(*) FILTER (WHERE r = 'candidato') AS c, count(*) FILTER (WHERE r = 'divergente') AS d,
             count(*) FILTER (WHERE r = 'sem_par') AS sp, count(*) FILTER (WHERE r = 'sem_valor_prata') AS sv
        FROM (SELECT campo,
                CASE campo
                  WHEN 'sale_price' THEN 'sem_par'
                  WHEN 'description' THEN CASE WHEN sid IS NULL THEN 'sem_par' WHEN s_desc IS NULL AND description IS NULL THEN 'candidato'
                                               WHEN s_desc IS NULL THEN 'sem_valor_prata' WHEN description = s_desc THEN 'candidato' ELSE 'divergente' END
                  WHEN 'category_id' THEN CASE WHEN sid IS NULL THEN 'sem_par' WHEN s_cat IS NULL THEN 'sem_valor_prata'
                                               WHEN category_id = s_cat THEN 'candidato' ELSE 'divergente' END
                  WHEN 'engraving_type' THEN CASE WHEN sid IS NULL THEN 'sem_par' WHEN s_eng IS NULL AND engraving_type IS NULL THEN 'candidato'
                                                  WHEN s_eng IS NULL THEN 'sem_valor_prata' WHEN engraving_type = s_eng THEN 'candidato' ELSE 'divergente' END
                END AS r FROM par) z
       GROUP BY campo
    LOOP
      v_cand := COALESCE((v_r #>> ARRAY['por_campo', v_ind.campo, 'candidatos'])::bigint, 0);
      v_div  := COALESCE((v_r #>> ARRAY['por_campo', v_ind.campo, 'divergentes'])::bigint, 0);
      v_sp   := COALESCE((v_r #>> ARRAY['por_campo', v_ind.campo, 'sem_par'])::bigint, 0);
      v_svp  := COALESCE((v_r #>> ARRAY['por_campo', v_ind.campo, 'sem_valor_prata'])::bigint, 0);
      IF (v_cand, v_div, v_sp, v_svp) IS DISTINCT FROM (v_ind.c, v_ind.d, v_ind.sp, v_ind.sv) THEN
        v_ok := false; v_det := v_det || format('%s: função %s/%s/%s/%s, conta %s/%s/%s/%s; ', v_ind.campo, v_cand, v_div, v_sp, v_svp, v_ind.c, v_ind.d, v_ind.sp, v_ind.sv);
      ELSE
        v_det := v_det || format('%s ok %s/%s/%s/%s; ', v_ind.campo, v_cand, v_div, v_sp, v_svp);
      END IF;
    END LOOP;
    PERFORM pg_temp.rpt('todos', '39.b2 contagens por campo batem com a conta independente (cand/div/sem_par/sem_valor)', v_ok AND v_det <> '', v_det);

    -- 39.b3 as fixtures caem na classe certa
    SELECT string_agg(product_id::text || ':' || campo || '=' || resultado, ' ' ORDER BY product_id, campo) INTO v_msg
      FROM public.fn_f3c_avaliar_travas(ARRAY[v_p1, v_p2, v_p3]);
    PERFORM pg_temp.rpt('todos', '39.b3 fixtures: description=candidato, brand=divergente, sale_price=sem_par; humana e sem baseline fora',
      v_msg = format('%s:brand=divergente %s:description=candidato %s:sale_price=sem_par', v_p1, v_p1, v_p1), v_msg);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('todos', '39.b dry-run', SQLERRM); END;

  -- ── 39.c execução real, como service_role (o papel que vai rodar de verdade) ──
  BEGIN
    CREATE TEMP TABLE _pre AS SELECT * FROM public.fn_f3c_avaliar_travas(NULL);
    CREATE TEMP TABLE _locked0 AS SELECT id AS product_id, locked_fields FROM public.products;
    PERFORM pg_temp.nova_transacao();
    v_prev := current_setting('app.write_source', true);
    SET LOCAL ROLE service_role;
    v_rc1 := public.fn_f3c_recalcula_travas(false, 30, 3);          -- 1ª execução: limite de 3 produtos
    v_rc2 := public.fn_f3c_recalcula_travas(false, 30, 100000);     -- 2ª: todos os candidatos que restam
    RESET ROLE;
    v_ex1 := (v_rc1 ->> 'executado_em')::timestamptz; v_ex2 := (v_rc2 ->> 'executado_em')::timestamptz;
    SELECT md5(string_agg(id::text || ':' || locked_fields::text, ',' ORDER BY id)) INTO s2 FROM public.products;
    SELECT md5(string_agg(id::text || ':' || (to_jsonb(p) - 'locked_fields' - 'updated_at' - 'packing_classification')::text, ',' ORDER BY id)) INTO d1 FROM public.products p;
    SELECT count(*) INTO v_aud1 FROM public.product_edit_audit;

    PERFORM pg_temp.rpt('todos', '39.c1 limite: a 1ª execução altera no máximo p_limite produtos, com backup',
      (v_rc1 ->> 'produtos_alterados')::int = 3 AND (SELECT count(*) FROM public._bkp_f3c_locked_fields WHERE acao = 'recalculo' AND executado_em = v_ex1) = 3,
      format('alterados %s; linhas de backup %s', v_rc1 ->> 'produtos_alterados', (SELECT count(*) FROM public._bkp_f3c_locked_fields WHERE acao = 'recalculo' AND executado_em = v_ex1)));

    -- só candidatos saíram, e todos os candidatos saíram (limite grande na 2ª execução)
    SELECT count(*) INTO v_n FROM (
      SELECT l.product_id, c FROM _locked0 l, unnest(l.locked_fields) c
      EXCEPT SELECT p.id, c FROM public.products p, unnest(p.locked_fields) c) removidos
     WHERE NOT EXISTS (SELECT 1 FROM _pre r WHERE r.product_id = removidos.product_id AND r.campo = removidos.c AND r.resultado = 'candidato');
    SELECT count(*) INTO v_n2 FROM _pre r
     WHERE r.resultado = 'candidato' AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = r.product_id AND r.campo = ANY (p.locked_fields));
    SELECT count(*) INTO v_n3 FROM (
      SELECT p.id, c FROM public.products p, unnest(p.locked_fields) c
      EXCEPT SELECT l.product_id, c FROM _locked0 l, unnest(l.locked_fields) c) novos;
    PERFORM pg_temp.rpt('todos', '39.c2 destrava só candidato: nenhum não-candidato removido, nenhum candidato esquecido, nenhuma trava nova',
      v_n = 0 AND v_n2 = 0 AND v_n3 = 0,
      format('removidos que não eram candidatos %s; candidatos que continuam travados %s; travas novas %s; campos destravados %s + %s',
        v_n, v_n2, v_n3, v_rc1 ->> 'campos_destravados', v_rc2 ->> 'campos_destravados'));

    SELECT locked_fields INTO v_t FROM public.products WHERE id = v_p1;
    SELECT count(*) INTO v_n FROM public.products WHERE id IN (v_p2, v_p3) AND locked_fields = ARRAY['description'];
    PERFORM pg_temp.rpt('todos', '39.c3 fixtures: P1 perde só description; humana (P2) e sem baseline (P3) mantêm a trava',
      v_t = ARRAY['brand', 'sale_price'] AND v_n = 2,
      format('P1 travas %s (esperado brand,sale_price); P2/P3 intactos %s de 2', array_to_string(v_t, ','), v_n));

    PERFORM pg_temp.rpt('todos', '39.c4 só locked_fields muda: dados, trilha e origem de escrita intactos',
      d0 = d1 AND v_aud0 = v_aud1 AND COALESCE(current_setting('app.write_source', true), '') = COALESCE(v_prev, ''),
      format('dados iguais %s; trilha %s -> %s; app.write_source "%s" -> "%s"', d0 = d1, v_aud0, v_aud1, COALESCE(v_prev, ''), COALESCE(current_setting('app.write_source', true), '')));

    SELECT count(*) INTO v_n FROM public._bkp_f3c_locked_fields b JOIN _locked0 l ON l.product_id = b.product_id
     WHERE b.acao = 'recalculo' AND b.executado_em IN (v_ex1, v_ex2) AND b.locked_fields_antes IS DISTINCT FROM l.locked_fields;
    SELECT count(*) INTO v_n2 FROM public._bkp_f3c_locked_fields b JOIN public.products p ON p.id = b.product_id
     WHERE b.acao = 'recalculo' AND b.executado_em IN (v_ex1, v_ex2) AND b.locked_fields_depois IS DISTINCT FROM p.locked_fields;
    PERFORM pg_temp.rpt('todos', '39.c5 backup: antes = estado original, depois = estado atual',
      v_n = 0 AND v_n2 = 0 AND (SELECT count(*) FROM public._bkp_f3c_locked_fields WHERE acao = 'recalculo' AND executado_em IN (v_ex1, v_ex2)) = (v_rc1 ->> 'produtos_alterados')::int + (v_rc2 ->> 'produtos_alterados')::int,
      format('linhas com "antes" diferente do original %s; com "depois" diferente do atual %s; linhas %s', v_n, v_n2,
        (SELECT count(*) FROM public._bkp_f3c_locked_fields WHERE acao = 'recalculo' AND executado_em IN (v_ex1, v_ex2))));
  EXCEPTION WHEN OTHERS THEN RESET ROLE; PERFORM pg_temp.erro('todos', '39.c execução real', SQLERRM); END;

  -- ── 39.d desfaz ──
  BEGIN
    -- uma pessoa cria uma trava em P1 DEPOIS do recálculo: o desfazer não pode perdê-la
    PERFORM set_config('app.write_source', 'pipeline', true);
    UPDATE public.products SET locked_fields = array_append(locked_fields, 'weight_g') WHERE id = v_p1;
    PERFORM pg_temp.nova_transacao();
    SET LOCAL ROLE service_role;
    v_r  := public.fn_f3c_desfaz_recalculo(v_ex2);
    v_r2 := public.fn_f3c_desfaz_recalculo(v_ex2);                  -- idempotente
    RESET ROLE;
    SELECT locked_fields INTO v_t FROM public.products WHERE id = v_p1;
    PERFORM pg_temp.rpt('todos', '39.d1 desfazer preserva trava criada depois e é idempotente',
      v_r ->> 'status' = 'ok' AND (v_r ->> 'produtos_restaurados')::int = (v_rc2 ->> 'produtos_alterados')::int
      AND v_r2 ->> 'status' = 'ok' AND NOT (v_r2 ->> 'alterou')::boolean
      AND v_t = ARRAY['description', 'brand', 'sale_price', 'weight_g'],
      format('restaurados %s de %s; 2ª chamada alterou=%s; P1 travas %s', v_r ->> 'produtos_restaurados', v_rc2 ->> 'produtos_alterados', v_r2 ->> 'alterou', array_to_string(v_t, ',')));
    PERFORM set_config('app.write_source', 'pipeline', true);
    UPDATE public.products SET locked_fields = array_remove(locked_fields, 'weight_g') WHERE id = v_p1;   -- tira a trava do teste
    PERFORM pg_temp.nova_transacao();
    SELECT md5(string_agg(id::text || ':' || locked_fields::text, ',' ORDER BY id)) INTO s3 FROM public.products;
    PERFORM pg_temp.rpt('todos', '39.d2 desfazer a 2ª execução volta ao estado da 1ª (md5 de locked_fields)', s3 IS NOT DISTINCT FROM (
      SELECT md5(string_agg(id::text || ':' || (CASE WHEN b.product_id IS NULL THEN l.locked_fields ELSE b.locked_fields_depois END)::text, ',' ORDER BY id))
        FROM (SELECT l0.product_id AS id, l0.locked_fields FROM _locked0 l0) l
        LEFT JOIN (SELECT product_id, locked_fields_depois FROM public._bkp_f3c_locked_fields WHERE acao = 'recalculo' AND executado_em = v_ex1) b ON b.product_id = l.id),
      format('md5 após desfazer a 2ª: %s', s3));
    SET LOCAL ROLE service_role;
    v_r := public.fn_f3c_desfaz_recalculo(v_ex1);
    v_r2 := public.fn_f3c_desfaz_recalculo(now() - interval '1 year');   -- carimbo que não existe
    RESET ROLE;
    SELECT md5(string_agg(id::text || ':' || locked_fields::text, ',' ORDER BY id)) INTO s3 FROM public.products;
    SELECT md5(string_agg(product_id::text || ':' || locked_fields::text, ',' ORDER BY product_id)) INTO s1 FROM _locked0;
    SELECT md5(string_agg(id::text || ':' || (to_jsonb(p) - 'locked_fields' - 'updated_at' - 'packing_classification')::text, ',' ORDER BY id)) INTO d1 FROM public.products p;
    PERFORM pg_temp.rpt('todos', '39.d3 desfazer as duas execuções restaura locked_fields idêntico ao original (md5) e não toca dados',
      s3 = s1 AND d0 = d1 AND v_r2 ->> 'status' = 'nada_a_desfazer',
      format('md5 travas iguais ao original %s; dados iguais %s; carimbo inexistente: %s', s3 = s1, d0 = d1, v_r2 ->> 'status'));
  EXCEPTION WHEN OTHERS THEN RESET ROLE; PERFORM pg_temp.erro('todos', '39.d desfaz', SQLERRM); END;

  -- ── 39.e ACL e RLS ──
  BEGIN
    SELECT count(*) INTO v_n FROM (VALUES
      ('public.fn_f3c_recalcula_travas(boolean,integer,integer)'), ('public.fn_f3c_desfaz_recalculo(timestamptz)'), ('public.fn_f3c_avaliar_travas(uuid[])')) f(fn)
     WHERE has_function_privilege('anon', f.fn, 'EXECUTE') OR has_function_privilege('authenticated', f.fn, 'EXECUTE')
        OR has_function_privilege('service_role', f.fn, 'EXECUTE') IS NOT TRUE
        OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                    WHERE p.oid = f.fn::regprocedure AND a.grantee = 0);
    v_msg := '';
    SET LOCAL ROLE authenticated;
    BEGIN PERFORM public.fn_f3c_recalcula_travas(true, 30, 10); v_msg := v_msg || 'authenticated executou; ';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    SET LOCAL ROLE anon;
    BEGIN PERFORM public.fn_f3c_desfaz_recalculo(now()); v_msg := v_msg || 'anon executou; ';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    RESET ROLE;
    PERFORM pg_temp.rpt('todos', '39.e1 ACL: só service_role executa (anon/authenticated/PUBLIC sem EXECUTE)', v_n = 0 AND v_msg = '',
      format('funções com ACL errada %s; %s', v_n, COALESCE(NULLIF(v_msg, ''), 'chamadas por anon e authenticated recusadas')));
  EXCEPTION WHEN OTHERS THEN RESET ROLE; PERFORM pg_temp.erro('todos', '39.e1 ACL', SQLERRM); END;

  BEGIN
    v_msg := '';
    -- só inserção: nem o dono atualiza ou apaga
    BEGIN UPDATE public._bkp_f3c_locked_fields SET acao = 'recalculo'; v_msg := v_msg || 'UPDATE passou; ';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN DELETE FROM public._bkp_f3c_locked_fields; v_msg := v_msg || 'DELETE passou; ';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN TRUNCATE public._bkp_f3c_locked_fields; v_msg := v_msg || 'TRUNCATE passou; ';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    SELECT count(*) INTO v_n FROM public._bkp_f3c_locked_fields;
    -- RLS: admin lê, vendedor não vê linha, anon não lê, authenticated não escreve
    v_n2 := NULL; v_n3 := NULL;
    SET LOCAL ROLE authenticated;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    SELECT count(*) INTO v_n2 FROM public._bkp_f3c_locked_fields;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_vend, 'role', 'authenticated')::text, true);
    SELECT count(*) INTO v_n3 FROM public._bkp_f3c_locked_fields;
    BEGIN INSERT INTO public._bkp_f3c_locked_fields (product_id, locked_fields_antes, locked_fields_depois, executado_em) VALUES (v_p1, '{}', '{}', now());
      v_msg := v_msg || 'authenticated inseriu; '; EXCEPTION WHEN OTHERS THEN NULL; END;
    SET LOCAL ROLE anon;
    BEGIN PERFORM 1 FROM public._bkp_f3c_locked_fields LIMIT 1; v_msg := v_msg || 'anon leu; ';
    EXCEPTION WHEN OTHERS THEN NULL; END;
    RESET ROLE;
    PERFORM pg_temp.rpt('todos', '39.e2 backup: só inserção, RLS ligado (admin lê, vendedor não, anon/authenticated não escrevem)',
      v_msg = '' AND v_n > 0 AND v_n2 = v_n AND v_n3 = 0
      AND (SELECT relrowsecurity FROM pg_class WHERE oid = 'public._bkp_f3c_locked_fields'::regclass)
      AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = '_bkp_f3c_locked_fields'),
      format('%s; linhas %s, admin vê %s, vendedor vê %s', COALESCE(NULLIF(v_msg, ''), 'UPDATE/DELETE/TRUNCATE e escrita direta recusados'), v_n, v_n2, v_n3));
  EXCEPTION WHEN OTHERS THEN RESET ROLE; PERFORM pg_temp.erro('todos', '39.e2 backup', SQLERRM); END;
END
$teste$;
\ir _fim.sql
ROLLBACK;
