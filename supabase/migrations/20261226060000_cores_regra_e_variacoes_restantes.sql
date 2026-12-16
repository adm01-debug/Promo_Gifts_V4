-- Migration: 20261226060000_cores_regra_e_variacoes_restantes
-- Rollback: supabase/rollbacks/20261226060000_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026, depois da 20261226030000):
--   A 20261226030000 unificou o de-para (supplier_colors.color_variation_id) dos 17 nomes, mas a regra que a carga
--   diaria usa para dar o tom (fn_match_canonical_color, passo P3) le outra tabela, color_equivalences, que ficou com
--   o tom antigo em tres nomes: INOX -> Prata Acetinado (Fosco), CREME -> Branco Off White, ROSA CLARO -> Rosa Flamingo.
--   Efeito: 140 variacoes ativas fora do tom aprovado (67 INOX So Marcas, 65 CREME XBZ, 3 ROSA CLARO ASIA, 1 INOX
--   ASIA, 1 CREME ASIA, 3 AZUL CLARO SPOT parados num tom antigo) e a proxima carga devolveria o tom antigo tambem
--   as 169 variacoes INOX da XBZ ja corrigidas.
--
-- O QUE MUDA
--   1. Regra: nas cores de fornecedor dos 17 nomes em que a regra responde diferente do de-para, a equivalencia
--      discordante e desativada (nao apagada) e passa a valer uma equivalencia igual ao de-para (principal, 100).
--   2. Variacoes (Ouro e Prata) desses nomes que estao fora do tom do de-para do proprio fornecedor vao para ele;
--      a cor das fotos ligadas a elas acompanha; bolinhas de cor refeitas nos produtos atingidos.
--   Campo color_id travado pelo humano no produto nao e tocado. Valores antigos em archive.cores_regra_20261216.
--   Em banco sem dados (replay do E40) nada acontece e nenhuma conferencia aborta.

CREATE TEMP TABLE _alvo (k text, nome text) ON COMMIT DROP;
INSERT INTO _alvo VALUES ('amarelo','Amarelo'),('azul','Azul'),('azul-claro','Azul Céu'),('chumbo','Cinza Chumbo'),
  ('cinza','Cinza'),('creme','Natural'),('cromado','Prata Cromado'),('fume','Fumê'),('inox','Prata Inox'),('marrom','Marrom'),
  ('rosa','Rosa'),('rosa-claro','Rosa Bebê'),('roxo','Roxo'),('verde','Verde'),('verde-escuro','Verde Floresta'),
  ('vermelho','Vermelho'),('vinho','Vinho');

-- De-para de cada fornecedor para os 17 nomes (ja unificado pela 20261226030000).
CREATE TEMP TABLE _dp ON COMMIT DROP AS
SELECT c.id AS supplier_color_id, c.organization_id, c.supplier_id, public.fn_slugify(c.name) AS k, c.name,
       c.color_variation_id AS dp
  FROM public.supplier_colors c
  JOIN _alvo a ON a.k = public.fn_slugify(c.name)
  JOIN public.color_variations v ON v.id = c.color_variation_id AND v.name = a.nome AND v.is_active
 WHERE c.is_active;

-- Cores em que a regra (medida ANTES de mexer) responde diferente do de-para.
CREATE TEMP TABLE _regra ON COMMIT DROP AS
SELECT d.* FROM _dp d WHERE public.fn_match_canonical_color(d.name, NULL) IS DISTINCT FROM d.dp;

-- Equivalencias ativas discordantes dessas cores (serao desativadas).
CREATE TEMP TABLE _eq_off ON COMMIT DROP AS
SELECT e.id, e.promo_variation_id, e.is_primary
  FROM public.color_equivalences e JOIN _regra r ON r.supplier_color_id = e.supplier_color_id
 WHERE e.is_active AND e.promo_variation_id IS DISTINCT FROM r.dp;

-- Equivalencia igual ao de-para que ja existia (inativa ou nao principal): guarda o estado para o desfazer.
CREATE TEMP TABLE _eq_on ON COMMIT DROP AS
SELECT e.id, e.is_active, e.is_primary, e.confidence_score
  FROM public.color_equivalences e JOIN _regra r ON r.supplier_color_id = e.supplier_color_id AND e.promo_variation_id = r.dp;

-- Variacoes fora do tom do de-para do proprio fornecedor (Ouro), sem trava humana de cor no produto.
CREATE TEMP TABLE _pv ON COMMIT DROP AS
SELECT pv.id, pv.product_id, pv.color_id AS antigo, d.dp AS novo
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  JOIN _dp d ON d.supplier_id = p.supplier_id AND d.k = public.fn_slugify(COALESCE(pv.color_name, ''))
 WHERE pv.is_active AND pv.color_id IS DISTINCT FROM d.dp
   AND NOT ('color_id' = ANY (COALESCE(p.locked_fields, '{}')));

CREATE TEMP TABLE _ppv ON COMMIT DROP AS
SELECT n.id, n.color_id AS antigo, d.dp AS novo
  FROM public.produtos_padronizacao_variantes n
  JOIN _dp d ON d.supplier_id = n.supplier_id AND d.k = public.fn_slugify(COALESCE(n.color_name, ''))
 WHERE n.color_id IS DISTINCT FROM d.dp AND COALESCE(n.color_origem, '') <> 'humano';

-- soft-delete-exempt: copia unica dos valores antigos, so para o desfazer, nunca recebe nem perde linha depois
CREATE TABLE IF NOT EXISTS archive.cores_regra_20261216 AS
SELECT 'eq_off'::text AS tabela, id, promo_variation_id AS color_id_antes, NULL::uuid AS color_id_depois,
       true AS ativo_antes, is_primary AS principal_antes, NULL::integer AS confianca_antes, now() AS guardado_em FROM _eq_off
UNION ALL SELECT 'eq_on', id, NULL, NULL, is_active, is_primary, confidence_score, now() FROM _eq_on
UNION ALL SELECT 'product_variants', id, antigo, novo, NULL, NULL, NULL, now() FROM _pv
UNION ALL SELECT 'produtos_padronizacao_variantes', id, antigo, novo, NULL, NULL, NULL, now() FROM _ppv
UNION ALL SELECT 'product_images', i.id, i.color_id, v.novo, NULL, NULL, NULL, now()
  FROM public.product_images i JOIN _pv v ON v.id = i.variant_id WHERE i.color_id IS DISTINCT FROM v.novo;
REVOKE ALL ON archive.cores_regra_20261216 FROM PUBLIC, anon, authenticated;

SELECT set_config('app.write_source', 'migration', true);
SELECT set_config('app.bulk_import_mode', 'true', true);

-- 1. Regra
UPDATE public.color_equivalences e SET is_active = false, is_primary = false, updated_at = now()
  FROM _eq_off o WHERE o.id = e.id;
UPDATE public.color_equivalences e SET is_active = true, is_primary = true, confidence_score = 100, updated_at = now()
  FROM _eq_on o WHERE o.id = e.id;
INSERT INTO public.color_equivalences (organization_id, promo_variation_id, supplier_color_id, match_quality,
                                       confidence_score, is_active, is_primary, source, notes)
SELECT r.organization_id, r.dp, r.supplier_color_id, 'exact', 100, true, true, 'migration',
       'mesmo nome, mesmo tom (20261226060000)'
  FROM _regra r
 WHERE NOT EXISTS (SELECT 1 FROM public.color_equivalences e
                    WHERE e.supplier_color_id = r.supplier_color_id AND e.promo_variation_id = r.dp);

-- 2. Variacoes, Prata e fotos
UPDATE public.product_variants pv SET color_id = v.novo FROM _pv v WHERE v.id = pv.id;
UPDATE public.produtos_padronizacao_variantes n SET color_id = v.novo FROM _ppv v WHERE v.id = n.id;
UPDATE public.product_images i SET color_id = v.novo, updated_at = now()
  FROM _pv v WHERE v.id = i.variant_id AND i.color_id IS DISTINCT FROM v.novo;

-- O modo lote desliga a reconstrucao automatica das bolinhas de cor; refaz so os produtos atingidos.
UPDATE public.products p SET color_swatches = public.fn_rebuild_color_swatches(p.id)
 WHERE p.id IN (SELECT DISTINCT product_id FROM _pv)
   AND p.color_swatches IS DISTINCT FROM public.fn_rebuild_color_swatches(p.id);

-- Conferencia: a regra agora responde o de-para para todas as cores dos 17 nomes.
DO $chk$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM _dp d WHERE public.fn_match_canonical_color(d.name, NULL) IS DISTINCT FROM d.dp;
  IF v_n > 0 THEN
    RAISE EXCEPTION 'regra de cor ainda discorda do de-para em % cor(es) de fornecedor', v_n;
  END IF;
END
$chk$;
