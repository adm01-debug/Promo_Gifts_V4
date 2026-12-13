-- Cenário 41: R1 (código Promo), PR 2 = carga da tabela de siglas e cores do doc 21 (proposta NÃO aprovada).
-- Roda em BEGIN ... ROLLBACK, contra a CÓPIA do banco; nada fica gravado. Precisa da PR 1 aplicada (na cópia: já está) e da
-- migration da carga injetada dentro da transação:
--   APLICAR="supabase/migrations/20261219110000_r1_carga_siglas_e_cores.sql" tests/sql/esteira/run.sh <banco> 41_r1_cargas.sql
-- Sem a migration injetada, 41.1 em diante dão FAIL (carga ausente = defeito, não "ok").
-- Mede: contagens iguais às do doc 21, zero colisão, 377 categorias com exatamente 1 família, nada emitido, trava de
-- imutabilidade ligada, família proposta não emite, e o rollback exato (idempotência e comentários restaurados).
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  v_n bigint; v_m bigint; v_t text; v_ok boolean; v_cats int; v_msg text;
  v_prod uuid; v_fam text;
BEGIN
  -- 41.1 contagens do doc 21
  BEGIN
    SELECT count(*) INTO v_n FROM public.product_families;
    SELECT count(*) INTO v_m FROM public.product_families WHERE code ~ '^[A-Z]{3}$';
    PERFORM pg_temp.rpt('global', '41.1 288 famílias, todas com sigla de 3 letras A-Z', v_n = 288 AND v_m = 288, format('famílias=%s, formato ok=%s', v_n, v_m));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.1 288 famílias', SQLERRM); END;

  -- 41.2 nada aprovado: 286 'proposta' + 2 reservadas 'desativada' (OUT, VCL); sem aprovador
  BEGIN
    SELECT string_agg(status || '=' || q, ', ' ORDER BY status) INTO v_t
      FROM (SELECT status, count(*) q FROM public.product_families GROUP BY 1) x;
    SELECT count(*) INTO v_n FROM public.product_families
     WHERE (status = 'proposta') AND approved_at IS NULL AND approved_by IS NULL;
    SELECT count(*) INTO v_m FROM public.product_families WHERE status = 'desativada' AND code IN ('OUT', 'VCL');
    PERFORM pg_temp.rpt('global', '41.2 proposta não aprovada: 286 proposta + OUT/VCL desativadas, 0 aprovada',
      v_n = 286 AND v_m = 2 AND NOT EXISTS (SELECT 1 FROM public.product_families WHERE status = 'aprovada' OR approved_at IS NOT NULL), v_t);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.2 status', SQLERRM); END;

  -- 41.3 zero colisão de sigla (PK) e de abreviação de cor
  BEGIN
    SELECT count(*) - count(DISTINCT code) INTO v_n FROM public.product_families;
    SELECT count(*) - count(DISTINCT promo_abbr) INTO v_m FROM public.color_variations WHERE promo_abbr IS NOT NULL;
    PERFORM pg_temp.rpt('global', '41.3 zero colisão (siglas e abreviações de cor)', v_n = 0 AND v_m = 0, format('siglas repetidas=%s, abreviações repetidas=%s', v_n, v_m));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.3 colisão', SQLERRM); END;

  -- 41.4 abreviação de cor nunca igual a sigla de família
  BEGIN
    SELECT count(*) INTO v_n FROM public.color_variations cv JOIN public.product_families f ON f.code = cv.promo_abbr::text;
    PERFORM pg_temp.rpt('global', '41.4 nenhuma abreviação de cor igual a sigla de família', v_n = 0, 'iguais=' || v_n);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.4 abreviação x sigla', SQLERRM); END;

  -- 41.5 87 cores, 18 grupos, todas com 3 letras; as 87 do banco, nenhuma sobrando
  BEGIN
    SELECT count(promo_abbr), count(*) INTO v_n, v_m FROM public.color_variations;
    SELECT count(DISTINCT color_group_id) INTO v_cats FROM public.color_variations WHERE promo_abbr ~ '^[A-Z]{3}$';
    PERFORM pg_temp.rpt('global', '41.5 87 abreviações de cor (18 grupos), todas as variações cobertas', v_n = 87 AND v_m = 87 AND v_cats = 18,
      format('com abreviação=%s de %s variações, grupos=%s', v_n, v_m, v_cats));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.5 cores', SQLERRM); END;

  -- 41.6 casos da seção 7 (cores): Natural 12.3 = NAT (recomendação do caso 7); cores inativas mantêm abreviação (caso 8)
  BEGIN
    SELECT promo_abbr INTO v_t FROM public.color_variations WHERE internal_code = '12.3';
    SELECT count(*) INTO v_n FROM public.color_variations WHERE NOT is_active AND promo_abbr IS NOT NULL;
    SELECT count(*) INTO v_m FROM public.color_variations WHERE NOT is_active;
    PERFORM pg_temp.rpt('global', '41.6 caso 7 (12.3 = NAT) e caso 8 (inativas mantêm abreviação)', v_t = 'NAT' AND v_n = v_m AND v_m > 0,
      format('12.3=%s, inativas com abreviação=%s de %s', v_t, v_n, v_m));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.6 casos 7 e 8', SQLERRM); END;

  -- 41.7 regras: 383 linhas em 377 categorias; toda família com ao menos uma regra
  BEGIN
    SELECT count(*), count(DISTINCT category_id) INTO v_n, v_m FROM public.product_family_rules;
    SELECT count(*) INTO v_cats FROM public.product_families f WHERE NOT EXISTS (SELECT 1 FROM public.product_family_rules r WHERE r.family_code = f.code);
    PERFORM pg_temp.rpt('global', '41.7 383 regras em 377 categorias; nenhuma família sem categoria', v_n = 383 AND v_m = 377 AND v_cats = 0,
      format('regras=%s, categorias=%s, famílias sem regra=%s', v_n, v_m, v_cats));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.7 regras', SQLERRM); END;

  -- 41.8 as 377 categorias existem, estão ativas e nenhuma regra aponta para categoria apagada/inativa
  BEGIN
    SELECT count(*) INTO v_n FROM public.product_family_rules r JOIN public.categories c ON c.id = r.category_id
     WHERE NOT c.is_active OR c.deleted_at IS NOT NULL;
    PERFORM pg_temp.rpt('global', '41.8 toda regra aponta para categoria ativa', v_n = 0, 'regras em categoria inativa/apagada=' || v_n);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.8 categorias ativas', SQLERRM); END;

  -- 41.9 377 categorias com EXATAMENTE 1 família: sem material, cada categoria resolve para 1 só sigla (regra de fallback)
  BEGIN
    SELECT count(*) INTO v_n FROM (
      SELECT category_id FROM public.product_family_rules WHERE material_group_id IS NULL GROUP BY 1 HAVING count(*) = 1) x;
    PERFORM pg_temp.rpt('global', '41.9 377 categorias com exatamente 1 família (resolução sem material)', v_n = 377, 'categorias com 1 fallback=' || v_n);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.9 uma família por categoria', SQLERRM); END;

  -- 41.10 caso 1: Squeeze (SQM/SQP/SQV/SQX) e Talheres (TLM/TLD/TLX) separados por material; o resto, 1 família por categoria
  BEGIN
    SELECT count(*) INTO v_n FROM (SELECT category_id FROM public.product_family_rules GROUP BY 1 HAVING count(DISTINCT family_code) > 1) x;
    SELECT string_agg(DISTINCT family_code, '/' ORDER BY family_code) INTO v_t FROM public.product_family_rules
     WHERE category_id IN (SELECT category_id FROM public.product_family_rules GROUP BY 1 HAVING count(DISTINCT family_code) > 1);
    -- cada material resolve para uma família: Metais->SQM, Plásticos Rígidos/Flexíveis->SQP, Vidros->SQV, demais->SQX
    SELECT count(*) INTO v_m
      FROM public.product_family_rules r JOIN public.material_groups g ON g.id = r.material_group_id
     WHERE (g.name, r.family_code) IN (('Metais','SQM'),('Plásticos Rígidos','SQP'),('Plásticos Flexíveis','SQP'),('Vidros','SQV'),
                                       ('Metais','TLM'),('Madeiras e Derivados','TLD'));
    PERFORM pg_temp.rpt('global', '41.10 caso 1: só 2 categorias com mais de uma família (Squeeze e Talheres), por material', v_n = 2 AND v_m = 6
      AND v_t = 'SQM/SQP/SQV/SQX/TLD/TLM/TLX', format('categorias com >1 família=%s; famílias=%s; regras de material conferidas=%s', v_n, v_t, v_m));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.10 caso 1', SQLERRM); END;

  -- 41.11 casos 2 e 3: OUT (categoria Outros) e VCL (4 vitrines de cliente) carregadas, mas reservadas (não emitem)
  BEGIN
    SELECT count(*) INTO v_n FROM public.product_family_rules WHERE family_code = 'VCL';
    SELECT count(*) INTO v_m FROM public.product_family_rules r JOIN public.categories c ON c.id = r.category_id WHERE r.family_code = 'OUT' AND c.name = 'Outros';
    PERFORM pg_temp.rpt('global', '41.11 casos 2 e 3: OUT (Outros) e VCL (4 vitrines) reservadas', v_n = 4 AND v_m = 1
      AND (SELECT count(*) FROM public.product_families WHERE code IN ('OUT','VCL') AND status = 'desativada') = 2,
      format('regras VCL=%s, regra OUT em Outros=%s', v_n, v_m));
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.11 casos 2 e 3', SQLERRM); END;

  -- 41.12 categoria-mãe não tem regra (produto em categoria-mãe fica sem família)
  BEGIN
    SELECT count(*) INTO v_n FROM public.product_family_rules r
     WHERE EXISTS (SELECT 1 FROM public.categories f WHERE f.parent_id = r.category_id AND f.is_active AND f.deleted_at IS NULL);
    PERFORM pg_temp.rpt('global', '41.12 nenhuma categoria-mãe (com filhas ativas) tem regra', v_n = 0, 'regras em categoria-mãe=' || v_n);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.12 categoria-mãe', SQLERRM); END;

  -- 41.13 nada emitido: livro, contadores, produtos e variantes intactos
  BEGIN
    SELECT (SELECT count(*) FROM public.product_code_registry) + (SELECT count(*) FROM public.product_code_counters)
         + (SELECT count(*) FROM public.product_code_aliases) + (SELECT count(*) FROM public.products WHERE promo_code IS NOT NULL)
         + (SELECT count(*) FROM public.product_variants WHERE promo_code IS NOT NULL) INTO v_n;
    PERFORM pg_temp.rpt('global', '41.13 nenhum código emitido (livro, contadores, apelidos, produtos, variantes = 0)', v_n = 0, 'linhas=' || v_n);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.13 nada emitido', SQLERRM); END;

  -- 41.14 a trava de imutabilidade da PR 1 continua ligada (a carga não desliga nada)
  BEGIN
    SELECT count(*) INTO v_n FROM pg_trigger t
     WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND t.tgname IN (
       'trg_products_promo_code_imutavel', 'trg_product_variants_promo_code_imutavel', 'trg_product_code_registry_guard',
       'trg_product_code_counters_antes', 'trg_product_families_guard', 'trg_product_code_aliases_so_inclusao');
    PERFORM pg_temp.rpt('global', '41.14 gatilhos da PR 1 ligados (imutabilidade, livro, contador, siglas, apelidos)', v_n >= 6, 'ligados=' || v_n);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.14 gatilhos', SQLERRM); END;

  -- 41.15 sigla 'proposta' NÃO emite: o livro recusa (trava da PR 1)
  BEGIN
    SELECT id INTO v_prod FROM public.products ORDER BY id LIMIT 1;
    v_ok := false; v_msg := '';
    BEGIN
      INSERT INTO public.product_code_registry (code, kind, product_id, family_code, seq) VALUES ('CTP-0001', 'produto', v_prod, 'CTP', 1);
    EXCEPTION WHEN OTHERS THEN v_ok := true; v_msg := SQLERRM; END;
    PERFORM pg_temp.rpt('global', '41.15 sigla proposta não emite (livro recusa)', v_ok AND v_msg LIKE '%não está aprovada%', v_msg);
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.15 proposta não emite', SQLERRM); END;

  -- 41.17 comentários marcam "proposta não aprovada"
  BEGIN
    PERFORM pg_temp.rpt('global', '41.16 COMMENT marca a carga como proposta não aprovada',
      obj_description('public.product_family_rules'::regclass, 'pg_class') LIKE '%NAO APROVADA%'
      AND col_description('public.color_variations'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'public.color_variations'::regclass AND attname = 'promo_abbr')) LIKE '%NAO APROVADA%', '');
  EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.16 comentários', SQLERRM); END;
END
$teste$;

-- Idempotência: reaplicar a carga na mesma sessão não muda nada (as temporárias ON COMMIT DROP vivem até o ROLLBACK).
DROP TABLE IF EXISTS _r1_familias, _r1_regras, _r1_regras_res, _r1_cores;
\ir ../../../supabase/migrations/20261219110000_r1_carga_siglas_e_cores.sql
DO $teste2$
BEGIN
  PERFORM pg_temp.rpt('global', '41.17 reaplicar a carga é idempotente (288 famílias, 383 regras, 87 cores)',
    (SELECT count(*) FROM public.product_families) = 288 AND (SELECT count(*) FROM public.product_family_rules) = 383
    AND (SELECT count(promo_abbr) FROM public.color_variations) = 87, '');
END
$teste2$;

-- Rollback exato: remove só o que a carga inseriu e devolve os comentários da PR 1.
DROP TABLE IF EXISTS _r1_familias, _r1_regras, _r1_regras_res, _r1_cores;
\ir ../../../supabase/rollbacks/20261219110000_rollback.sql
DO $teste3$
BEGIN
  PERFORM pg_temp.rpt('global', '41.18 rollback: zero famílias, regras e abreviações; comentários da PR 1 de volta',
    (SELECT count(*) FROM public.product_families) = 0 AND (SELECT count(*) FROM public.product_family_rules) = 0
    AND (SELECT count(promo_abbr) FROM public.color_variations) = 0
    AND obj_description('public.product_family_rules'::regclass, 'pg_class') = 'R1: (categoria final + grupo de material) -> sigla. Carga na PR 2.'
    AND col_description('public.color_variations'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'public.color_variations'::regclass AND attname = 'promo_abbr'))
        = 'R1: abreviacao de 3 letras da cor Promo, unica por organizacao. Carga na PR 2.',
    format('famílias=%s regras=%s cores=%s', (SELECT count(*) FROM public.product_families), (SELECT count(*) FROM public.product_family_rules),
           (SELECT count(promo_abbr) FROM public.color_variations)));
END
$teste3$;

-- Já sem a carga: família 'aprovada' sem emissão não se apaga (trava da PR 1 que o rollback respeita).
DO $teste4$
DECLARE v_ok boolean := false; v_msg text := '';
BEGIN
  INSERT INTO public.product_families (code, name, status, approved_at, approved_by) VALUES ('ZZZ', 'teste', 'aprovada', now(), gen_random_uuid());
  BEGIN
    DELETE FROM public.product_families WHERE code = 'ZZZ';
  EXCEPTION WHEN OTHERS THEN v_ok := true; v_msg := SQLERRM; END;
  PERFORM pg_temp.rpt('global', '41.19 sigla aprovada não se apaga (trava da PR 1 continua valendo)', v_ok, v_msg);
EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.erro('global', '41.19 aprovada não se apaga', SQLERRM);
END
$teste4$;
\ir _fim.sql
ROLLBACK;
