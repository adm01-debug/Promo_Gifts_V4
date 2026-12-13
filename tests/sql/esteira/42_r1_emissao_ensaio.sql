-- Cenário 42: R1 (código Promo), PR 3 = emissão em MODO ENSAIO (funções fn_r1_*, visões v_r1_*, relatório). Não emite código.
-- Roda em BEGIN ... ROLLBACK, contra a CÓPIA do banco. Precisa da PR 1 aplicada (na cópia: já está), da carga da PR 2
-- (siglas/regras/cores; sem ela tudo resolve "sem regra") e da migration da PR 3, injetadas dentro da transação:
--   APLICAR="<pr2>/supabase/migrations/20261219110000_r1_carga_siglas_e_cores.sql <pr3>/supabase/migrations/20261219120000_r1_emissao_ensaio.sql" \
--     tests/sql/esteira/run.sh <banco> 42_r1_emissao_ensaio.sql
-- Mede: resolução de família (categoria final; mãe/Outros/reservada = NULL), próximo número em ensaio (não grava; 4 a 6
-- dígitos), a única escrita possível (sigla aprovada, só em fixture desfeita), relatório sem escrita (pg_stat_xact),
-- totais coerentes com consultas independentes, colisão de sufixo reportada, ACL (nada para anon) e rollback exato.
BEGIN;
\ir _lib.sql
-- Contadores de escrita da transação (pg_stat_xact) nas tabelas que o ensaio NÃO pode tocar.
CREATE FUNCTION pg_temp.escritas() RETURNS bigint LANGUAGE sql AS $$
  SELECT COALESCE(sum(n_tup_ins + n_tup_upd + n_tup_del), 0)::bigint
    FROM pg_stat_xact_user_tables
   WHERE schemaname = 'public' AND relname IN ('products', 'product_variants', 'product_code_counters', 'product_code_registry',
     'product_code_aliases', 'product_code_correction_log', 'product_families', 'product_family_rules', 'color_variations', 'categories',
     'product_materials', 'product_kit_components');
$$;
CREATE TEMP TABLE _r1t (k text PRIMARY KEY, v text);
GRANT ALL ON _r1t TO PUBLIC;

DO $teste$
DECLARE
  v_p uuid; v_t text; v_n bigint; v_m bigint; v_ok boolean; v_msg text; v_w0 bigint; v_w1 bigint; v_j jsonb;
  v_cat uuid; v_cats int; v_outros constant uuid := 'c0000000-0000-0000-0000-000000000000';
BEGIN
  -- 42.1 categoria final com 1 regra: a função devolve a sigla da regra (produto real de cada uma de 3 famílias)
  BEGIN
    v_ok := true; v_t := '';
    FOR v_p, v_msg IN
      SELECT (SELECT p.id FROM public.products p WHERE p.category_id = r.category_id AND NOT p.is_deleted ORDER BY p.id LIMIT 1), r.family_code
        FROM public.product_family_rules r
       WHERE r.family_code IN ('CTP', 'KCH', 'MCX') AND r.material_group_id IS NULL
    LOOP
      IF v_p IS NOT NULL THEN
        v_ok := v_ok AND public.fn_r1_resolve_family(v_p) = v_msg AND public.fn_r1_resolve_family_motivo(v_p) = 'ok';
        v_t := v_t || v_msg || '=' || COALESCE(public.fn_r1_resolve_family(v_p), 'NULL') || ' ';
      END IF;
    END LOOP;
    PERFORM pg_temp.rpt('global', '42.1 produto em categoria final resolve para a sigla da regra (CTP, KCH, MCX)', v_ok AND v_t <> '', v_t);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.1 resolve família', SQLERRM); END;

  -- 42.2 categoria-mãe (sem regra) = NULL, motivo categoria_sem_regra
  BEGIN
    SELECT p.id INTO v_p FROM public.products p JOIN public.categories c ON c.id = p.category_id
     WHERE NOT p.is_deleted AND p.is_active AND c.name = 'Chaveiros' AND c.parent_id IS NULL ORDER BY p.id LIMIT 1;
    PERFORM pg_temp.rpt('global', '42.2 produto em categoria-mãe: família NULL, motivo categoria_sem_regra',
      v_p IS NOT NULL AND public.fn_r1_resolve_family(v_p) IS NULL AND public.fn_r1_resolve_family_motivo(v_p) = 'categoria_sem_regra',
      COALESCE(public.fn_r1_resolve_family_motivo(v_p), 'sem produto de teste'));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.2 categoria-mãe', SQLERRM); END;

  -- 42.3 caso 1: Squeeze pelo material principal do corpo; resolução bate com uma conta independente (maior percentual)
  BEGIN
    SELECT count(*) INTO v_n FROM public.v_r1_produto_familia pf JOIN public.categories c ON c.id = pf.category_id
     WHERE c.name = 'Squeeze | Garrafas' AND pf.family_code IN ('SQM', 'SQP', 'SQV', 'SQX');
    SELECT count(*) INTO v_m FROM public.v_r1_produto_familia pf JOIN public.categories c ON c.id = pf.category_id
      LEFT JOIN LATERAL (SELECT mg.name FROM public.product_materials pm JOIN public.material_types mt ON mt.id = pm.material_id
                           JOIN public.material_groups mg ON mg.id = mt.group_id
                          WHERE pm.product_id = pf.product_id AND pm.part = 'corpo' AND pm.is_active IS NOT FALSE
                          ORDER BY pm.percentage DESC NULLS LAST, pm.sort_order, pm.created_at, pm.id LIMIT 1) m ON true
     WHERE c.name = 'Squeeze | Garrafas'
       AND pf.family_code = CASE m.name WHEN 'Metais' THEN 'SQM' WHEN 'Plásticos Rígidos' THEN 'SQP' WHEN 'Plásticos Flexíveis' THEN 'SQP'
                                        WHEN 'Vidros' THEN 'SQV' ELSE 'SQX' END;
    SELECT string_agg(family_code || '=' || q, ' ' ORDER BY family_code) INTO v_t
      FROM (SELECT pf.family_code, count(*) q FROM public.v_r1_produto_familia pf JOIN public.categories c ON c.id = pf.category_id
             WHERE c.name = 'Squeeze | Garrafas' GROUP BY 1) x;
    PERFORM pg_temp.rpt('global', '42.3 Squeeze: SQM/SQP/SQV/SQX pelo material do corpo (confere com conta independente)', v_n > 0 AND v_n = v_m, format('%s; conferem %s de %s', v_t, v_m, v_n));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.3 Squeeze por material', SQLERRM); END;

  -- 42.4 caso 2/D2: produto na categoria provisória "Outros" não ganha família (motivo categoria_provisoria_outros)
  --      e caso 3: produto numa vitrine de cliente (VCL, reservada) também não (motivo sigla_reservada). Fixture desfeita.
  BEGIN
    SELECT p.id INTO v_p FROM public.products p WHERE NOT p.is_deleted AND p.is_active ORDER BY p.id LIMIT 1;
    SELECT category_id INTO v_cat FROM public.product_family_rules WHERE family_code = 'VCL' ORDER BY category_id LIMIT 1;
    v_t := '';
    BEGIN
      SET LOCAL session_replication_role = replica;
      UPDATE public.products SET category_id = v_outros WHERE id = v_p;
      v_t := public.fn_r1_resolve_family_motivo(v_p) || '/' || COALESCE(public.fn_r1_resolve_family(v_p), 'NULL');
      UPDATE public.products SET category_id = v_cat WHERE id = v_p;
      v_t := v_t || ' ; ' || public.fn_r1_resolve_family_motivo(v_p) || '/' || COALESCE(public.fn_r1_resolve_family(v_p), 'NULL');
      RAISE EXCEPTION 'desfaz_fixture';
    EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'desfaz_fixture' THEN v_t := 'erro: ' || SQLERRM; END IF; END;
    PERFORM pg_temp.rpt('global', '42.4 categoria "Outros" e vitrine VCL: sem família (categoria_provisoria_outros / sigla_reservada)',
      v_t = 'categoria_provisoria_outros/NULL ; sigla_reservada/NULL', v_t);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.4 Outros e VCL', SQLERRM); END;

  -- 42.5 D8: kit recebe família como qualquer produto, pela categoria final. Kit em categoria "Kit ..." resolve para sigla K**;
  --      kit cadastrado em categoria de outro tipo (ex.: Petisqueira) leva a sigla dessa categoria (reportado). Peças de kit
  --      vivem em product_kit_components, não em products: ficam fora por construção.
  BEGIN
    SELECT count(*) FILTER (WHERE pf.family_code IS NOT NULL), count(*) FILTER (WHERE c.name LIKE 'Kit%' AND pf.family_code IS NOT NULL AND pf.family_code NOT LIKE 'K%'),
           count(*) FILTER (WHERE c.name LIKE 'Kit%' AND pf.family_code LIKE 'K%'), count(*) FILTER (WHERE pf.family_code IS NOT NULL AND pf.family_code NOT LIKE 'K%'),
           count(*)
      INTO v_n, v_m, v_cats, v_w0, v_w1
      FROM public.v_r1_produto_familia pf LEFT JOIN public.categories c ON c.id = pf.category_id WHERE pf.is_kit AND pf.is_active;
    PERFORM pg_temp.rpt('global', '42.5 D8: kits ativos resolvem pela categoria (categoria "Kit ..." -> sigla K**)',
      v_n > 0 AND v_m = 0 AND v_cats > 0, format('kits ativos=%s, com família=%s (em categoria Kit com sigla K**=%s; em categoria de outro tipo=%s)', v_w1, v_n, v_cats, v_w0));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.5 kits', SQLERRM); END;

  -- 42.6 próximo número em ensaio: não grava, determinístico, 4 dígitos
  BEGIN
    v_w0 := pg_temp.escritas();
    v_t := public.fn_r1_proximo_numero('CTP') || ' ' || public.fn_r1_proximo_numero('CTP', true) || ' ' || public.fn_r1_proximo_numero('SQM');
    v_w1 := pg_temp.escritas();
    PERFORM pg_temp.rpt('global', '42.6 próximo número em ensaio (p_dry_run=true): CTP-0001, repetível, sem gravar',
      v_t = 'CTP-0001 CTP-0001 SQM-0001' AND v_w0 = v_w1 AND (SELECT count(*) FROM public.product_code_counters) = 0,
      format('%s; escritas %s -> %s; contadores=%s', v_t, v_w0, v_w1, (SELECT count(*) FROM public.product_code_counters)));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.6 ensaio do próximo número', SQLERRM); END;

  -- 42.7 D7: 9999 -> CTP-10000 (5 dígitos) e 99999 -> 6 dígitos; 999999 esgota. Contador ajustado em fixture desfeita.
  BEGIN
    v_t := '';
    BEGIN
      INSERT INTO public.product_code_counters (family_code, last_seq) VALUES ('CTP', 9998);
      v_t := public.fn_r1_proximo_numero('CTP');
      UPDATE public.product_code_counters SET last_seq = 9999 WHERE family_code = 'CTP';
      v_t := v_t || ' ' || public.fn_r1_proximo_numero('CTP');
      UPDATE public.product_code_counters SET last_seq = 99999 WHERE family_code = 'CTP';
      v_t := v_t || ' ' || public.fn_r1_proximo_numero('CTP');
      UPDATE public.product_code_counters SET last_seq = 999999 WHERE family_code = 'CTP';
      BEGIN PERFORM public.fn_r1_proximo_numero('CTP'); v_t := v_t || ' sem erro'; EXCEPTION WHEN OTHERS THEN v_t := v_t || ' esgotada'; END;
      RAISE EXCEPTION 'desfaz_fixture';
    EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'desfaz_fixture' THEN v_t := 'erro: ' || SQLERRM; END IF; END;
    PERFORM pg_temp.rpt('global', '42.7 D7: aceita 4, 5 e 6 dígitos e recusa passar de 999999', v_t = 'CTP-9999 CTP-10000 CTP-100000 esgotada', v_t);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.7 D7 dígitos', SQLERRM); END;

  -- 42.8 sigla inexistente recusa; p_dry_run=false em sigla NÃO aprovada recusa e não mexe no contador
  BEGIN
    v_t := '';
    BEGIN PERFORM public.fn_r1_proximo_numero('ZZZ'); v_t := 'inexistente aceita'; EXCEPTION WHEN OTHERS THEN v_t := 'inexistente recusa'; END;
    BEGIN PERFORM public.fn_r1_proximo_numero('CTP', false); v_t := v_t || '; proposta aceita'; EXCEPTION WHEN OTHERS THEN v_t := v_t || '; proposta recusa: ' || SQLERRM; END;
    BEGIN PERFORM public.fn_r1_proximo_numero('OUT', false); v_t := v_t || '; reservada aceita'; EXCEPTION WHEN OTHERS THEN v_t := v_t || '; reservada recusa'; END;
    PERFORM pg_temp.rpt('global', '42.8 sigla inexistente/proposta/reservada: sem reserva de número (p_dry_run=false recusa)',
      v_t LIKE 'inexistente recusa; proposta recusa: sigla CTP nao esta aprovada%; reservada recusa' AND (SELECT count(*) FROM public.product_code_counters) = 0, v_t);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.8 não aprovada', SQLERRM); END;

  -- 42.9 única escrita possível: sigla APROVADA (fixture desfeita) reserva no contador, 1, 2, 3... sem tocar produto nem livro
  BEGIN
    v_t := '';
    BEGIN
      UPDATE public.product_families SET status = 'aprovada', approved_at = now(), approved_by = gen_random_uuid() WHERE code = 'CTP';
      v_t := public.fn_r1_proximo_numero('CTP', false) || ' ' || public.fn_r1_proximo_numero('CTP', false) || ' ' || public.fn_r1_proximo_numero('CTP');
      v_n := (SELECT last_seq FROM public.product_code_counters WHERE family_code = 'CTP');
      v_m := (SELECT count(*) FROM public.product_code_registry) + (SELECT count(*) FROM public.products WHERE promo_code IS NOT NULL);
      v_t := v_t || format(' | contador=%s livro+produtos=%s', v_n, v_m);
      RAISE EXCEPTION 'desfaz_fixture';
    EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'desfaz_fixture' THEN v_t := 'erro: ' || SQLERRM; END IF; END;
    PERFORM pg_temp.rpt('global', '42.9 sigla aprovada (fixture): p_dry_run=false reserva 1, 2; ensaio mostra o 3; não grava livro nem produto',
      v_t = 'CTP-0001 CTP-0002 CTP-0003 | contador=2 livro+produtos=0', v_t);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.9 reserva em sigla aprovada', SQLERRM); END;

  -- 42.10 relatório não escreve (pg_stat_xact antes/depois) e devolve as chaves esperadas
  BEGIN
    v_w0 := pg_temp.escritas();
    v_j := public.fn_r1_relatorio_ensaio(5);
    v_w1 := pg_temp.escritas();
    INSERT INTO _r1t VALUES ('relatorio', v_j::text);
    PERFORM pg_temp.rpt('global', '42.10 fn_r1_relatorio_ensaio não grava nada e traz totais, por_familia, sem_familia e colisões',
      v_w0 = v_w1 AND v_j ?& ARRAY['totais', 'por_familia', 'sem_familia_por_motivo', 'amostras_sem_familia', 'colisoes_de_sufixo_de_cor'],
      format('escritas %s -> %s', v_w0, v_w1));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.10 relatório sem escrita', SQLERRM); END;

  -- 42.11 totais do relatório batem com consultas independentes
  BEGIN
    SELECT v::jsonb INTO v_j FROM _r1t WHERE k = 'relatorio';
    PERFORM pg_temp.rpt('global', '42.11 produtos e variantes do relatório = contagens independentes; com + sem família = total',
      (v_j #>> '{totais,produtos}')::bigint = (SELECT count(*) FROM public.products WHERE NOT is_deleted)
      AND (v_j #>> '{totais,produtos_ativos}')::bigint = (SELECT count(*) FROM public.products WHERE NOT is_deleted AND is_active)
      AND (v_j #>> '{totais,variantes}')::bigint = (SELECT count(*) FROM public.product_variants v JOIN public.products p ON p.id = v.product_id WHERE NOT p.is_deleted)
      AND (v_j #>> '{totais,com_familia}')::bigint + (v_j #>> '{totais,sem_familia}')::bigint = (v_j #>> '{totais,produtos}')::bigint
      AND (v_j #>> '{totais,variantes_com_sufixo_de_cor}')::bigint + (v_j #>> '{totais,variantes_sem_cor_promo}')::bigint
          + (v_j #>> '{totais,variantes_cor_sem_abreviacao}')::bigint = (v_j #>> '{totais,variantes}')::bigint
      AND (SELECT sum((x ->> 'produtos')::bigint) FROM jsonb_array_elements(v_j -> 'por_familia') x) = (v_j #>> '{totais,com_familia}')::bigint,
      format('produtos=%s ativos=%s com_familia=%s sem_familia=%s variantes=%s', v_j #>> '{totais,produtos}', v_j #>> '{totais,produtos_ativos}',
             v_j #>> '{totais,com_familia}', v_j #>> '{totais,sem_familia}', v_j #>> '{totais,variantes}'));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.11 totais', SQLERRM); END;

  -- 42.12 fila "produto sem código" = ativos sem família; bate com conta independente (categoria sem regra) e com o doc 21 (75)
  BEGIN
    SELECT count(*) INTO v_n FROM public.v_r1_produtos_sem_codigo;
    SELECT count(*) INTO v_m FROM public.products p
     WHERE NOT p.is_deleted AND p.is_active AND p.promo_code IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.product_family_rules r JOIN public.product_families f ON f.code = r.family_code
                        WHERE r.category_id = p.category_id AND r.active AND f.status <> 'desativada');
    PERFORM pg_temp.rpt('global', '42.12 fila de produtos ativos sem família = conta independente (doc 21 fala em 75)', v_n = v_m AND v_n > 0,
      format('fila=%s, independente=%s, relatório=%s', v_n, v_m, v_j #>> '{totais,sem_familia_ativos}'));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.12 fila sem código', SQLERRM); END;

  -- 42.13 colisões de sufixo (D3) reportadas e iguais a uma conta independente; nada resolvido
  BEGIN
    SELECT count(*), COALESCE(sum(n), 0) INTO v_n, v_m
      FROM (SELECT count(*) n FROM public.product_variants v JOIN public.products p ON p.id = v.product_id AND NOT p.is_deleted
              JOIN public.color_variations cv ON cv.id = v.color_id AND cv.promo_abbr IS NOT NULL
             GROUP BY v.product_id, cv.promo_abbr HAVING count(*) > 1) x;
    PERFORM pg_temp.rpt('global', '42.13 colisões de sufixo de cor: grupos e variantes = conta independente (D3: reportado, não resolvido)',
      (v_j #>> '{colisoes_de_sufixo_de_cor,grupos}')::bigint = v_n AND (v_j #>> '{colisoes_de_sufixo_de_cor,variantes_envolvidas}')::bigint = v_m
      AND (SELECT count(*) FROM public.product_variants WHERE promo_code IS NOT NULL) = 0,
      format('grupos=%s variantes=%s produtos=%s', v_n, v_m, v_j #>> '{colisoes_de_sufixo_de_cor,produtos_afetados}'));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.13 colisões', SQLERRM); END;

  -- 42.14 variante sem cor Promo entra na fila de variantes (nunca recebe código provisório)
  BEGIN
    SELECT count(*) INTO v_n FROM public.v_r1_variantes_sem_codigo;
    SELECT count(*) INTO v_m FROM public.product_variants v JOIN public.products p ON p.id = v.product_id AND NOT p.is_deleted
     WHERE v.is_active AND (v.color_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.color_variations cv WHERE cv.id = v.color_id AND cv.promo_abbr IS NOT NULL));
    PERFORM pg_temp.rpt('global', '42.14 fila de variantes ativas sem sufixo de cor = conta independente', v_n = v_m, format('fila=%s independente=%s', v_n, v_m));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.14 fila de variantes', SQLERRM); END;

  -- 42.15 ACL: nada para anon/PUBLIC (funções e visões); authenticated só nas funções com checagem e nas visões
  BEGIN
    SELECT count(*) INTO v_n FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'fn\_r1\_%'
       AND (has_function_privilege('anon', p.oid, 'EXECUTE')
            OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0));
    SELECT count(*) INTO v_m FROM (VALUES ('v_r1_produto_familia'), ('v_r1_variante_sufixo'), ('v_r1_produtos_sem_codigo'), ('v_r1_variantes_sem_codigo')) t(n)
     WHERE has_table_privilege('anon', 'public.' || t.n, 'SELECT');
    PERFORM pg_temp.rpt('global', '42.15 anon/PUBLIC sem EXECUTE nas fn_r1_* e sem SELECT nas v_r1_*',
      v_n = 0 AND v_m = 0 AND (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'fn\_r1\_%') >= 6
      AND NOT has_function_privilege('authenticated', 'public.fn_r1_exige_acesso(boolean)', 'EXECUTE'),
      format('funções abertas a anon/PUBLIC=%s, visões abertas a anon=%s', v_n, v_m));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.15 ACL', SQLERRM); END;

  -- 42.16 só funções novas: cada fn_r1_* tem uma única assinatura e o prefixo não existia antes (nada redefinido)
  BEGIN
    SELECT count(*) INTO v_n FROM (SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'fn\_r1\_%'
                                     GROUP BY 1 HAVING count(*) > 1) x;
    SELECT string_agg(proname, ', ' ORDER BY proname) INTO v_t FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'fn\_r1\_%';
    PERFORM pg_temp.rpt('global', '42.16 funções novas fn_r1_* (uma assinatura cada); security definer com search_path fixo',
      v_n = 0 AND NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'fn\_r1\_%'
                               AND p.proname IN ('fn_r1_resolve_family', 'fn_r1_resolve_family_motivo', 'fn_r1_proximo_numero', 'fn_r1_relatorio_ensaio')
                               AND (NOT p.prosecdef OR p.proconfig IS NULL OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'))), v_t);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '42.16 só funções novas', SQLERRM); END;
END
$teste$;

-- 42.17 a 42.20: papéis (SET ROLE). Resultado guardado em tabela temporária liberada (a temp _res é do dono do teste).
DO $prep$
BEGIN
  PERFORM set_config('r1t.admin', (SELECT user_id::text FROM public.user_roles WHERE role = 'admin' ORDER BY user_id LIMIT 1), true);
  PERFORM set_config('r1t.vend',  (SELECT user_id::text FROM public.user_roles WHERE role = 'vendedor'
                                    AND user_id NOT IN (SELECT user_id FROM public.user_roles WHERE role IN ('dev', 'supervisor', 'admin', 'manager'))
                                    ORDER BY user_id LIMIT 1), true);
END
$prep$;

-- vendedor autenticado (não admin): leitura e escrita recusadas (42501)
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('r1t.vend'), 'role', 'authenticated')::text, true);
DO $role1$
DECLARE v_r text := '';
BEGIN
  BEGIN PERFORM public.fn_r1_relatorio_ensaio(); v_r := 'relatorio liberado'; EXCEPTION WHEN insufficient_privilege THEN v_r := 'relatorio negado'; WHEN OTHERS THEN v_r := 'relatorio erro ' || SQLERRM; END;
  BEGIN PERFORM public.fn_r1_proximo_numero('CTP'); v_r := v_r || ', numero liberado'; EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || ', numero negado'; WHEN OTHERS THEN v_r := v_r || ', numero erro ' || SQLERRM; END;
  BEGIN PERFORM public.fn_r1_resolve_family(gen_random_uuid()); v_r := v_r || ', resolve liberado'; EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || ', resolve negado'; WHEN OTHERS THEN v_r := v_r || ', resolve erro ' || SQLERRM; END;
  INSERT INTO _r1t VALUES ('vendedor', v_r);
END
$role1$;
RESET ROLE;

-- admin autenticado: lê (ensaio) mas NÃO escreve (p_dry_run=false recusa por acesso)
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('r1t.admin'), 'role', 'authenticated')::text, true);
DO $role2$
DECLARE v_r text := '';
BEGIN
  BEGIN PERFORM public.fn_r1_relatorio_ensaio(); v_r := 'relatorio liberado'; EXCEPTION WHEN OTHERS THEN v_r := 'relatorio erro ' || SQLERRM; END;
  BEGIN v_r := v_r || ', ensaio ' || public.fn_r1_proximo_numero('CTP'); EXCEPTION WHEN OTHERS THEN v_r := v_r || ', ensaio erro ' || SQLERRM; END;
  BEGIN PERFORM public.fn_r1_proximo_numero('CTP', false); v_r := v_r || ', escrita liberada'; EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || ', escrita negada'; WHEN OTHERS THEN v_r := v_r || ', escrita erro ' || SQLERRM; END;
  INSERT INTO _r1t VALUES ('admin', v_r);
END
$role2$;
RESET ROLE;

-- service_role: lê
SET LOCAL ROLE service_role;
DO $role3$
DECLARE v_r text := '';
BEGIN
  BEGIN PERFORM public.fn_r1_relatorio_ensaio(); v_r := 'relatorio liberado'; EXCEPTION WHEN OTHERS THEN v_r := 'relatorio erro ' || SQLERRM; END;
  INSERT INTO _r1t VALUES ('service', v_r);
END
$role3$;
RESET ROLE;

DO $teste2$
DECLARE v_t text;
BEGIN
  SELECT v INTO v_t FROM _r1t WHERE k = 'vendedor';
  PERFORM pg_temp.rpt('global', '42.17 usuário autenticado sem papel admin: relatório, número e resolve negados (42501)',
    v_t = 'relatorio negado, numero negado, resolve negado', COALESCE(v_t, 'sem resultado (nenhum vendedor na cópia?)'));
  SELECT v INTO v_t FROM _r1t WHERE k = 'admin';
  PERFORM pg_temp.rpt('global', '42.18 admin autenticado: lê (relatório e ensaio de número), mas a reserva (p_dry_run=false) é negada',
    v_t = 'relatorio liberado, ensaio CTP-0001, escrita negada', COALESCE(v_t, 'sem resultado (nenhum admin na cópia?)'));
  SELECT v INTO v_t FROM _r1t WHERE k = 'service';
  PERFORM pg_temp.rpt('global', '42.19 service_role lê o relatório', v_t = 'relatorio liberado', COALESCE(v_t, 'sem resultado'));
END
$teste2$;

-- Rollback exato: remove as visões e funções; nada mais.
\ir ../../../supabase/rollbacks/20261219120000_rollback.sql
DO $teste3$
BEGIN
  PERFORM pg_temp.rpt('global', '42.20 rollback remove 4 visões e 6 funções e nada mais',
    (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'fn\_r1\_%') = 0
    AND (SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relname LIKE 'v\_r1\_%') = 0
    AND to_regclass('public.product_families') IS NOT NULL AND to_regclass('public.product_code_registry') IS NOT NULL, '');
END
$teste3$;
\ir _fim.sql
ROLLBACK;
