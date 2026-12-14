CREATE OR REPLACE FUNCTION public.fn_r1_relatorio_ensaio(p_amostras integer DEFAULT 10)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_n       integer := greatest(COALESCE(p_amostras, 10), 0);
  v_result  jsonb;
BEGIN
  PERFORM public.fn_r1_exige_acesso(false);

  WITH pf AS (SELECT * FROM public.v_r1_produto_familia),
  vs AS (SELECT * FROM public.v_r1_variante_sufixo),
  -- grupos de colisao: mesmo produto + mesmo sufixo de cor, 2 ou mais variantes
  col AS (
    SELECT product_id, sufixo_cor, count(*) AS n, count(*) FILTER (WHERE is_active) AS n_ativas,
           count(DISTINCT chave_tamanho) AS tamanhos, array_agg(sku ORDER BY sku) AS skus
      FROM vs WHERE sufixo_cor IS NOT NULL GROUP BY product_id, sufixo_cor HAVING count(*) > 1
  ),
  vprod AS (
    SELECT product_id, count(*) AS v_tot, count(*) FILTER (WHERE is_active) AS v_ativas,
           count(*) FILTER (WHERE motivo = 'ok') AS v_ok, count(*) FILTER (WHERE motivo <> 'ok') AS v_sem_cor,
           count(*) FILTER (WHERE grupo_total > 1) AS v_colisao
      FROM vs GROUP BY product_id
  ),
  base AS (  -- contador (ou livro) por sigla: os primeiros numeros que sairiam
    SELECT f.code, greatest(COALESCE(c.last_seq, 0), COALESCE(r.mx, 0)) AS ult
      FROM public.product_families f
      LEFT JOIN public.product_code_counters c ON c.family_code = f.code
      LEFT JOIN (SELECT family_code, max(seq) AS mx FROM public.product_code_registry WHERE kind = 'produto' GROUP BY 1) r ON r.family_code = f.code
  ),
  fam AS (
    SELECT f.code, f.name, f.status, b.ult,
           count(pf.product_id)                                   AS produtos,
           count(pf.product_id) FILTER (WHERE pf.is_active)       AS produtos_ativos,
           COALESCE(sum(vp.v_tot), 0)::bigint                     AS variantes,
           COALESCE(sum(vp.v_ok), 0)::bigint                      AS variantes_com_cor,
           COALESCE(sum(vp.v_sem_cor), 0)::bigint                 AS variantes_sem_cor,
           COALESCE(sum(vp.v_colisao), 0)::bigint                 AS variantes_em_colisao
      FROM public.product_families f
      JOIN base b ON b.code = f.code
      LEFT JOIN pf ON pf.family_code = f.code
      LEFT JOIN vprod vp ON vp.product_id = pf.product_id
     GROUP BY f.code, f.name, f.status, b.ult
  ),
  sem AS (
    SELECT pf.motivo, count(*) AS produtos, count(*) FILTER (WHERE pf.is_active) AS ativos
      FROM pf WHERE pf.family_code IS NULL GROUP BY pf.motivo
  ),
  sem_cat AS (
    SELECT COALESCE(c.name, '(sem categoria)') AS categoria, pf.motivo, count(*) AS ativos
      FROM pf LEFT JOIN public.categories c ON c.id = pf.category_id
     WHERE pf.family_code IS NULL AND pf.is_active
     GROUP BY 1, 2 ORDER BY count(*) DESC, 1 LIMIT 20
  ),
  amostras AS (
    SELECT s.product_id, s.sku, s.name, s.categoria, s.motivo
      FROM public.v_r1_produtos_sem_codigo s ORDER BY s.motivo, s.categoria, s.sku LIMIT v_n
  ),
  col_am AS (
    SELECT c.product_id, p.sku AS sku_produto, c.sufixo_cor, c.n, c.n_ativas, (c.tamanhos = c.n) AS resolvivel_por_tamanho,
           c.skus[1:6] AS skus
      FROM col c JOIN public.products p ON p.id = c.product_id ORDER BY c.n DESC, p.sku LIMIT v_n
  )
  SELECT jsonb_build_object(
    'gerado_em', now(),
    'modo', 'ensaio: so leitura, nenhum codigo emitido',
    'escopo', 'produtos nao apagados (is_deleted = false); ativo = is_active',
    'totais', jsonb_build_object(
      'produtos',                      (SELECT count(*) FROM pf),
      'produtos_ativos',               (SELECT count(*) FROM pf WHERE is_active),
      'com_familia',                   (SELECT count(*) FROM pf WHERE family_code IS NOT NULL),
      'com_familia_ativos',            (SELECT count(*) FROM pf WHERE family_code IS NOT NULL AND is_active),
      'sem_familia',                   (SELECT count(*) FROM pf WHERE family_code IS NULL),
      'sem_familia_ativos',            (SELECT count(*) FROM pf WHERE family_code IS NULL AND is_active),
      'ja_com_codigo',                 (SELECT count(*) FROM pf WHERE promo_code IS NOT NULL),
      'emitiriam_hoje_familia_aprovada', (SELECT count(*) FROM pf WHERE family_status = 'aprovada' AND promo_code IS NULL),
      'familias_aprovadas',            (SELECT count(*) FROM public.product_families WHERE status = 'aprovada'),
      'familias_proposta',             (SELECT count(*) FROM public.product_families WHERE status = 'proposta'),
      'familias_reservadas',           (SELECT count(*) FROM public.product_families WHERE status = 'desativada'),
      'variantes',                     (SELECT count(*) FROM vs),
      'variantes_ativas',              (SELECT count(*) FROM vs WHERE is_active),
      'variantes_com_sufixo_de_cor',   (SELECT count(*) FROM vs WHERE motivo = 'ok'),
      'variantes_sem_cor_promo',       (SELECT count(*) FROM vs WHERE motivo = 'sem_cor_promo'),
      'variantes_cor_sem_abreviacao',  (SELECT count(*) FROM vs WHERE motivo = 'cor_sem_abreviacao'),
      'variantes_receberiam_codigo',   (SELECT count(*) FROM vs JOIN pf ON pf.product_id = vs.product_id WHERE vs.motivo = 'ok' AND pf.family_code IS NOT NULL),
      'variantes_de_produto_sem_familia', (SELECT count(*) FROM vs JOIN pf ON pf.product_id = vs.product_id WHERE pf.family_code IS NULL)
    ),
    'colisoes_de_sufixo_de_cor', jsonb_build_object(
      'grupos',                        (SELECT count(*) FROM col),
      'grupos_so_com_ativas',          (SELECT count(*) FROM col WHERE n_ativas > 1),
      'variantes_envolvidas',          (SELECT COALESCE(sum(n), 0) FROM col),
      'produtos_afetados',             (SELECT count(DISTINCT product_id) FROM col),
      'grupos_que_o_tamanho_resolveria', (SELECT count(*) FROM col WHERE tamanhos = n),
      'grupos_sem_tamanho_que_resolva', (SELECT count(*) FROM col WHERE tamanhos < n),
      'amostras',                      COALESCE((SELECT jsonb_agg(to_jsonb(a)) FROM col_am a), '[]'::jsonb)
    ),
    'por_familia', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'sigla', fam.code, 'nome', fam.name, 'status', fam.status,
        'produtos', fam.produtos, 'produtos_ativos', fam.produtos_ativos,
        'variantes', fam.variantes, 'variantes_com_sufixo', fam.variantes_com_cor,
        'variantes_sem_cor', fam.variantes_sem_cor, 'variantes_em_colisao', fam.variantes_em_colisao,
        'primeiro_codigo', CASE WHEN fam.produtos > 0 THEN public.fn_r1_formata_codigo(fam.code, fam.ult + 1) END,
        'ultimo_codigo',   CASE WHEN fam.produtos > 0 THEN public.fn_r1_formata_codigo(fam.code, fam.ult + fam.produtos::integer) END)
        ORDER BY fam.produtos DESC, fam.code) FROM fam), '[]'::jsonb),
    'sem_familia_por_motivo', COALESCE((SELECT jsonb_agg(jsonb_build_object('motivo', motivo, 'produtos', produtos, 'ativos', ativos)
        ORDER BY produtos DESC, motivo) FROM sem), '[]'::jsonb),
    'sem_familia_ativos_por_categoria', COALESCE((SELECT jsonb_agg(jsonb_build_object('categoria', categoria, 'motivo', motivo, 'ativos', ativos)) FROM sem_cat), '[]'::jsonb),
    'amostras_sem_familia', COALESCE((SELECT jsonb_agg(to_jsonb(a)) FROM amostras a), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$function$
