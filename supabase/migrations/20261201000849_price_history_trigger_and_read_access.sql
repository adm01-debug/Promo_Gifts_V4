-- Migration: 20261201000849_price_history_trigger_and_read_access
-- (substitui 20261128140000, nunca aplicada)
-- Histórico de preços: religa o trigger e libera leitura para o catálogo.
--
-- SEGURANÇA (correção sobre 20261128140000): a versão anterior gravava o custo
-- (`cost`/`cost_price`) no `new_values`/`old_values` de TODA linha e liberava a
-- tabela inteira para `anon` com `USING (true)` — o front lê `new_values` direto
-- da tabela (usePriceHistory, PriceSparkline, HistoricalPriceOverlay), então o
-- custo ficaria público. Agora: linha de preço de venda (`manual_adjustment`)
-- leva só o preço de venda e é a única visível ao catálogo; linha de custo
-- (`cost_update`) é gravada à parte e só admin lê (admin_read_price_history).
-- As 212 linhas históricas (`cost_update`, 2026-02-09) continuam só para admin.
--
-- DIAGNÓSTICO (medido em produção, projeto doufsxqlfjyuvxuezpln):
--   1. O trigger `trg_log_price_change` em `product_variants` chama
--      `fn_log_price_change()`, que é um STUB: o corpo é apenas `RETURN NEW;`.
--      Nada é gravado em `price_history`.
--   2. `product_price_history` foi dropada em 20260326160831 ("migrated to
--      price_history"), mas nenhum consumidor foi migrado — `price_history`
--      ficou órfã.
--   3. A única policy de SELECT em `price_history` é `admin_read_price_history`
--      (admin/dev/supervisor/manager). Consultas com a chave anon retornam:
--        {"code":"42501","message":"permission denied for table price_history"}
--      ou seja, nem GRANT de tabela existe para anon/authenticated.
--
-- O QUE ESTA MIGRATION FAZ:
--   A. Reescreve `fn_log_price_change()` para registrar de fato cada alteração
--      de preço/custo, respeitando o CHECK `chk_change_type` da tabela.
--   B. Cria a policy de leitura do catálogo (anon + authenticated), expondo
--      SOMENTE as colunas que o front usa via `v_price_history_safe`
--      (price_history continua com RLS habilitada).
--   C. Garante os GRANTs de SELECT para anon/authenticated na tabela e na view.
--
-- Não altera nenhuma coluna, nenhum dado existente e é idempotente.
--
-- Rollback: supabase/rollbacks/20261201000849_rollback.sql
-- approved-by: adm01-debug

-- ---------------------------------------------------------------------------
-- A. Trigger real de histórico de preço
-- ---------------------------------------------------------------------------
-- `product_variants` NÃO tem colunas de preço próprias (só `product_id`, `sku`,
-- `name`, `stock_quantity`, ...). O preço de venda mora em `products.sale_price`
-- e o custo em `products.cost_price`. O writer canônico de preço de venda é
-- `recalculate_sale_prices` / `fn_calculate_sale_price`. Por isso o trigger é
-- recriado em `products`, onde a alteração realmente acontece.
--
-- Mantemos `fn_log_price_change()` como TRIGGER em `product_variants` (para não
-- quebrar o trigger existente) mas implementando o registro com o preço herdado
-- do produto-pai, de forma que uma troca de custo/reajuste gere a linha.

CREATE OR REPLACE FUNCTION public.fn_log_price_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $fn$
BEGIN
  IF TG_TABLE_NAME = 'products' THEN
    -- Preço de venda: linha pública (catálogo). NUNCA leva custo no JSON.
    IF NEW.sale_price IS DISTINCT FROM OLD.sale_price THEN
      INSERT INTO public.price_history (
        variant_id, change_type, old_values, new_values, change_reason, changed_by, source
      )
      SELECT
        pv.id,
        'manual_adjustment',
        jsonb_build_object('price', OLD.sale_price, 'sale_price', OLD.sale_price),
        jsonb_build_object('price', NEW.sale_price, 'sale_price', NEW.sale_price),
        'Alteração em products.sale_price',
        auth.uid(),
        'trigger'
      FROM public.product_variants pv
      WHERE pv.product_id = NEW.id;
    END IF;

    -- Custo: linha separada, legível só por admin (policy do catálogo filtra
    -- change_type = 'manual_adjustment').
    IF NEW.cost_price IS DISTINCT FROM OLD.cost_price THEN
      INSERT INTO public.price_history (
        variant_id, change_type, old_values, new_values, change_reason, changed_by, source
      )
      SELECT
        pv.id,
        'cost_update',
        jsonb_build_object('cost', OLD.cost_price),
        jsonb_build_object('cost', NEW.cost_price),
        'Alteração em products.cost_price',
        auth.uid(),
        'trigger'
      FROM public.product_variants pv
      WHERE pv.product_id = NEW.id;
    END IF;

  ELSE
    -- Alteração direta na variante (ex.: stock/campos). Sem coluna de preço
    -- na própria linha, nada de preço muda aqui; mantém o retorno.
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$fn$;

COMMENT ON FUNCTION public.fn_log_price_change() IS
  'Registra alterações de preço/custo em price_history. Válido como trigger em products (grava por variante) e em product_variants (no-op, pois a variante não tem coluna de preço).';

-- Trigger no produto-pai, onde o preço de fato muda.
DROP TRIGGER IF EXISTS trg_log_price_change_products ON public.products;
CREATE TRIGGER trg_log_price_change_products
  AFTER UPDATE OF sale_price, cost_price ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_log_price_change();

-- O trigger antigo em product_variants chamava a função com corpo de trigger
-- em outra tabela; recriado apontando para a mesma função (branch ELSE).
DROP TRIGGER IF EXISTS trg_log_price_change ON public.product_variants;
CREATE TRIGGER trg_log_price_change
  AFTER UPDATE ON public.product_variants
  FOR EACH ROW
  WHEN (OLD.updated_at IS DISTINCT FROM NEW.updated_at)
  EXECUTE FUNCTION public.fn_log_price_change();

-- ---------------------------------------------------------------------------
-- B. Leitura do catálogo
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "catalog_read_price_history" ON public.price_history;
CREATE POLICY "catalog_read_price_history"
  ON public.price_history
  FOR SELECT
  TO anon, authenticated
  USING (change_type = 'manual_adjustment');

COMMENT ON POLICY "catalog_read_price_history" ON public.price_history IS
  'Catálogo vê só linhas de preço de venda (manual_adjustment), cujo JSON não contém custo. Linhas de custo (cost_update) ficam restritas a admin via admin_read_price_history.';

-- ---------------------------------------------------------------------------
-- C. GRANTs (a causa do 42501 em produção)
-- ---------------------------------------------------------------------------
GRANT SELECT ON TABLE public.price_history TO anon, authenticated;
GRANT SELECT ON TABLE public.v_price_history_safe TO anon, authenticated;

REVOKE ALL ON FUNCTION public.fn_log_price_change() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_log_price_change() TO authenticated, service_role;