-- Migration: 20261226030000_cores_mesmo_nome_mesmo_tom
-- Rollback: supabase/rollbacks/20261226030000_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026; unificacao aprovada pelo dono no chat de 16/12):
--   O mesmo nome de cor do fornecedor virava tons diferentes conforme o fornecedor ("Vermelho": Vermelho na So Marcas,
--   Vermelho Ferrari na ASIA e na XBZ, Vermelho Bordo na SPOT). No filtro pelo tom, produtos iguais ficavam separados.
--   Lista em _docs/Promo_Gifts_V4/CORES-MESMO-NOME-PADROES-DIFERENTES-2026-12-16.md.
--
-- O QUE MUDA
--   17 nomes passam a ter um tom unico: 33 cores de fornecedor no de-para (supplier_colors), e por consequencia
--   1.318 variacoes ativas (755 produtos), a Prata das variacoes e a cor das fotos ligadas a elas.
--   So muda a variacao cujo nome de cor e o do de-para e cujo tom ainda e o antigo. Medido: nenhum produto fica com
--   duas variacoes no mesmo tom. Valores antigos em archive.cores_unificadas_20261216. Nada e apagado.

CREATE TEMP TABLE _alvo (k text, nome text) ON COMMIT DROP;
INSERT INTO _alvo VALUES ('amarelo','Amarelo'),('azul','Azul'),('azul-claro','Azul Céu'),('chumbo','Cinza Chumbo'),
  ('cinza','Cinza'),('creme','Natural'),('cromado','Prata Cromado'),('fume','Fumê'),('inox','Prata Inox'),('marrom','Marrom'),
  ('rosa','Rosa'),('rosa-claro','Rosa Bebê'),('roxo','Roxo'),('verde','Verde'),('verde-escuro','Verde Floresta'),
  ('vermelho','Vermelho'),('vinho','Vinho');

DO $chk$
BEGIN
  IF (SELECT count(*) FROM _alvo a WHERE (SELECT count(*) FROM public.color_variations v WHERE v.name = a.nome AND v.is_active) <> 1) > 0 THEN
    RAISE EXCEPTION 'tom de destino ausente ou repetido em color_variations';
  END IF;
END
$chk$;

CREATE TEMP TABLE _sc ON COMMIT DROP AS
SELECT c.id, c.supplier_id, public.fn_slugify(c.name) AS k, c.color_variation_id AS antigo, v.id AS novo
  FROM public.supplier_colors c
  JOIN _alvo a ON a.k = public.fn_slugify(c.name)
  JOIN public.color_variations v ON v.name = a.nome AND v.is_active
 WHERE c.is_active AND v.id IS DISTINCT FROM c.color_variation_id;

CREATE TEMP TABLE _pv ON COMMIT DROP AS
SELECT pv.id, pv.product_id, s.antigo, s.novo
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  JOIN _sc s ON s.supplier_id = p.supplier_id AND s.antigo = pv.color_id AND s.k = public.fn_slugify(COALESCE(pv.color_name, ''));

CREATE TEMP TABLE _ppv ON COMMIT DROP AS
SELECT n.id, s.antigo, s.novo
  FROM public.produtos_padronizacao_variantes n
  JOIN _sc s ON s.supplier_id = n.supplier_id AND s.antigo = n.color_id AND s.k = public.fn_slugify(COALESCE(n.color_name, ''));

-- soft-delete-exempt: copia unica dos valores antigos, so para o desfazer; nunca recebe nem perde linha depois
CREATE TABLE IF NOT EXISTS archive.cores_unificadas_20261216 AS
SELECT 'supplier_colors'::text AS tabela, id, antigo AS color_id_antes, novo AS color_id_depois, now() AS guardado_em FROM _sc
UNION ALL SELECT 'product_variants', id, antigo, novo, now() FROM _pv
UNION ALL SELECT 'produtos_padronizacao_variantes', id, antigo, novo, now() FROM _ppv
UNION ALL SELECT 'product_images', i.id, i.color_id, v.novo, now()
  FROM public.product_images i JOIN _pv v ON v.id = i.variant_id WHERE i.color_id IS DISTINCT FROM v.novo;
REVOKE ALL ON archive.cores_unificadas_20261216 FROM PUBLIC, anon, authenticated;

SELECT set_config('app.write_source', 'migration', true);
SELECT set_config('app.bulk_import_mode', 'true', true);

UPDATE public.supplier_colors c SET color_variation_id = s.novo, updated_at = now() FROM _sc s WHERE s.id = c.id;
UPDATE public.product_variants pv SET color_id = v.novo FROM _pv v WHERE v.id = pv.id;
UPDATE public.produtos_padronizacao_variantes n SET color_id = v.novo FROM _ppv v WHERE v.id = n.id;
UPDATE public.product_images i SET color_id = v.novo, updated_at = now()
  FROM _pv v WHERE v.id = i.variant_id AND i.color_id IS DISTINCT FROM v.novo;

-- O modo lote desliga a reconstrucao automatica das bolinhas de cor; refaz so os produtos atingidos.
UPDATE public.products p SET color_swatches = public.fn_rebuild_color_swatches(p.id)
 WHERE p.id IN (SELECT DISTINCT product_id FROM _pv)
   AND p.color_swatches IS DISTINCT FROM public.fn_rebuild_color_swatches(p.id);
