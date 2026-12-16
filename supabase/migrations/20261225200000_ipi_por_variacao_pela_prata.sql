-- Migration: 20261225200000_ipi_por_variacao_pela_prata
-- Rollback: supabase/rollbacks/20261225200000_rollback.sql
-- Depende de: 20261225190000 (mesma funcao fn_standardize_variant).
--
-- O IPI informado pelo fornecedor chega certo ao produto (products.ipi_rate), mas nao a variacao
-- (variant_supplier_sources.supplier_ipi_rate): a Prata de variantes nao tinha a coluna e o unico caminho que
-- gravava o campo (fn_enrich_commercial_xbz) nao tem chamador e pula a Prata. Medido em 16/12/2026:
--   XBZ: 1.220 variacoes vazias com IPI maior que zero na origem e 184 com valor diferente.
--   So Marcas: 798 das 1.439 variacoes com IPI na origem e zero ou vazio no Ouro.
--
-- 1. Coluna supplier_ipi_rate na Prata de variantes.
-- 2. fn_standardize_variant preenche (de-para ativo do fornecedor; senao XBZ IpiTaxa e So Marcas ipi).
-- 3. fn_promote_variants_of_parent leva ao Ouro; origem sem o dado nunca apaga o valor existente.
-- 4. Acerto do que ja esta na base, na ordem Bronze -> Prata -> Ouro, so onde o valor muda.
--
-- Zero e valor valido (produto isento). Nao muda assinatura, grants, cron, preco nem estoque. Nao desativa produto.

SELECT set_config('app.write_source', 'pipeline', true);

ALTER TABLE public.produtos_padronizacao_variantes ADD COLUMN IF NOT EXISTS supplier_ipi_rate numeric(5,2);
COMMENT ON COLUMN public.produtos_padronizacao_variantes.supplier_ipi_rate IS
  'IPI (%) informado pelo fornecedor para a variacao. Vai para variant_supplier_sources.supplier_ipi_rate.';

DO $mig$
DECLARE
  v_oid regprocedure;
  v_def text;
  v_md5 text;
  v_par text[];
  -- pares (trecho atual, trecho novo); cada trecho atual precisa existir exatamente uma vez
  v_std constant text[] := ARRAY[
    ARRAY[$a$  v_mult        int;
$a$, $b$  v_mult        int;
  v_ipi         numeric;
$b$],
    ARRAY[$a$  v_stock := GREATEST(0, v_stock);
$a$, $b$  v_stock := GREATEST(0, v_stock);
  -- IPI (%) da variacao: de-para ativo do fornecedor; senao a chave do feed. Fora de [0, 100] nao entra na Prata.
  v_ipi := public.fn_safe_num(COALESCE(NULLIF(TRIM(v_vss_assigns->>'supplier_ipi_rate'),''),
             CASE r.supplier_id WHEN v_XBZ THEN r.raw_data->>'IpiTaxa' WHEN v_SM THEN r.raw_data->>'ipi' END));
  IF v_ipi IS NOT NULL AND (v_ipi < 0 OR v_ipi > 100) THEN v_ipi := NULL; END IF;
$b$],
    ARRAY[$a$    size_code,size_length_cm,size_width_cm
  ) VALUES ($a$, $b$    size_code,size_length_cm,size_width_cm,supplier_ipi_rate
  ) VALUES ($b$],
    ARRAY[$a$    v_size_code,v_slen,v_swid
  )$a$, $b$    v_size_code,v_slen,v_swid,v_ipi
  )$b$],
    ARRAY[$a$    size_width_cm=COALESCE(EXCLUDED.size_width_cm, pv.size_width_cm),
$a$, $b$    size_width_cm=COALESCE(EXCLUDED.size_width_cm, pv.size_width_cm),
    supplier_ipi_rate=COALESCE(EXCLUDED.supplier_ipi_rate, pv.supplier_ipi_rate),
$b$]
  ];
  v_prom constant text[] := ARRAY[
    ARRAY[$a$supplier_videos, sale_multiplier, cost_price_2,
$a$, $b$supplier_videos, sale_multiplier, cost_price_2, supplier_ipi_rate,
$b$],
    ARRAY[$a$COALESCE(v_mult, 1), v_cp2,
$a$, $b$COALESCE(v_mult, 1), v_cp2, pv.supplier_ipi_rate,
$b$],
    ARRAY[$a$        cost_price_2        = COALESCE(v_cp2, variant_supplier_sources.cost_price_2),
$a$, $b$        cost_price_2        = COALESCE(v_cp2, variant_supplier_sources.cost_price_2),
        supplier_ipi_rate   = COALESCE(pv.supplier_ipi_rate, variant_supplier_sources.supplier_ipi_rate),
$b$]
  ];
BEGIN
  v_oid := 'public.fn_standardize_variant(uuid)'::regprocedure;
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = v_oid;
  IF v_md5 <> '899de907fc250bdbbd6a5af07d5bcd21' THEN
    RAISE EXCEPTION 'deriva: fn_standardize_variant(uuid) vivo tem md5(prosrc) % (esperado o texto da 20261225190000)', v_md5;
  END IF;
  v_def := pg_get_functiondef(v_oid);
  FOREACH v_par SLICE 1 IN ARRAY v_std LOOP
    IF (length(v_def) - length(replace(v_def, v_par[1], ''))) <> length(v_par[1]) THEN
      RAISE EXCEPTION 'fn_standardize_variant: trecho nao encontrado ou repetido: %', left(v_par[1], 60);
    END IF;
    v_def := replace(v_def, v_par[1], v_par[2]);
  END LOOP;
  EXECUTE v_def;

  v_oid := 'public.fn_promote_variants_of_parent(uuid,text)'::regprocedure;
  SELECT md5(prosrc) INTO v_md5 FROM pg_proc WHERE oid = v_oid;
  IF v_md5 <> '7644d2a4cbeecd3faf19660fc80fb92c' THEN
    RAISE EXCEPTION 'deriva: fn_promote_variants_of_parent vivo tem md5(prosrc) % (esperado 7644d2a4cbeecd3faf19660fc80fb92c)', v_md5;
  END IF;
  v_def := pg_get_functiondef(v_oid);
  FOREACH v_par SLICE 1 IN ARRAY v_prom LOOP
    IF (length(v_def) - length(replace(v_def, v_par[1], ''))) <> length(v_par[1]) THEN
      RAISE EXCEPTION 'fn_promote_variants_of_parent: trecho nao encontrado ou repetido: %', left(v_par[1], 60);
    END IF;
    v_def := replace(v_def, v_par[1], v_par[2]);
  END LOOP;
  EXECUTE v_def;
END
$mig$;

-- Bronze -> Prata
UPDATE public.produtos_padronizacao_variantes pv
   SET supplier_ipi_rate = o.ipi
  FROM (SELECT r.id, public.fn_safe_num(CASE r.supplier_id
                 WHEN 'd6718a29-e954-4c1b-bd84-03ea24884900' THEN r.raw_data->>'IpiTaxa'
                 ELSE r.raw_data->>'ipi' END) AS ipi
          FROM public.supplier_products_raw r
         WHERE r.supplier_id IN ('d6718a29-e954-4c1b-bd84-03ea24884900', '841cd690-210a-422a-908c-7676828db272')) o
 WHERE pv.raw_id = o.id AND o.ipi BETWEEN 0 AND 100
   AND pv.supplier_ipi_rate IS DISTINCT FROM round(o.ipi, 2);

-- Prata -> Ouro
UPDATE public.variant_supplier_sources v
   SET supplier_ipi_rate = pv.supplier_ipi_rate
  FROM public.produtos_padronizacao_variantes pv
 WHERE pv.variant_id = v.variant_id AND pv.supplier_id = v.supplier_id
   AND pv.supplier_ipi_rate IS NOT NULL
   AND v.supplier_ipi_rate IS DISTINCT FROM pv.supplier_ipi_rate;
