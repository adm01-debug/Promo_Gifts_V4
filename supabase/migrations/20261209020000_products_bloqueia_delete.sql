-- Migration: 20261209020000_products_bloqueia_delete
-- Produto não se apaga. Desativar só por pedido aprovado (/admin/descontinuados).
--
-- Rollback: supabase/rollbacks/20261209020000_rollback.sql
-- (remove os gatilhos e a função, devolve o GRANT DELETE a authenticated e
--  recria a policy products_delete como estava; nenhum dado é tocado.)
--
-- Causa (G-20, auditoria 08/12/2026):
--   * o botão "Excluir" de Cadastros > Produtos fazia DELETE real
--     (src/components/admin/products/useProductsManager.ts:380 → dbInvokeDelete);
--   * a policy products_delete deixava owner/admin da organização apagar e o
--     papel authenticated tinha GRANT DELETE;
--   * o DELETE leva em cascata 51 tabelas filhas (variantes, imagens, histórico
--     de estoque e os próprios pedidos de desativação).
--   Ordem do dono (08/12/2026): "nunca apagar os dados dos produtos".
--
-- O que muda:
--   1. sai a policy products_delete (owner/admin via user_organizations);
--   2. REVOKE DELETE e TRUNCATE de authenticated e anon em public.products;
--   3. gatilho BEFORE DELETE (por linha) e BEFORE TRUNCATE (por comando) que
--      recusam o apagamento para QUALQUER papel, inclusive service_role,
--      postgres e as rotinas da esteira. Também barra a cascata vinda de
--      organizations (FK ON DELETE CASCADE).
--
-- Rotinas que apagavam produto (conferido na cópia de 02/12 e em produção, só leitura):
--   * public.fn_asia_site_promote_to_gold(int, bool): passo "zombies" apaga produtos
--     Asia inativos, sem referência, sem imagem/vídeo e com gêmeo ativo de mesmo nome.
--     Sem cron e sem chamada em outra função/edge (só execução manual, EXECUTE só
--     service_role). Com 0 zumbis o DELETE não toca linha e o gatilho não dispara;
--     com zumbi, a função passa a falhar com a mensagem abaixo. Pendência listada na PR.
--   * front: só o "Excluir" de Cadastros > Produtos (trocado por pedido de desativação
--     na mesma PR). Nenhuma edge function apaga products.

DROP POLICY IF EXISTS products_delete ON public.products;

REVOKE DELETE, TRUNCATE ON TABLE public.products FROM authenticated;
REVOKE DELETE, TRUNCATE ON TABLE public.products FROM anon;

CREATE OR REPLACE FUNCTION public.fn_block_products_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION 'produto não se apaga: use pedido de desativação'
    USING ERRCODE = '42501',
          DETAIL = CASE WHEN TG_OP = 'DELETE'
                        THEN format('products.id=%s sku=%s', OLD.id, OLD.sku)
                        ELSE 'TRUNCATE em public.products' END,
          HINT = 'Peça a desativação em /admin/descontinuados (fn_request_product_deactivation); um humano aprova.';
END;
$function$;

COMMENT ON FUNCTION public.fn_block_products_delete() IS
  'Recusa DELETE/TRUNCATE em public.products para qualquer papel. Produto só é desativado por pedido aprovado (product_deactivation_requests). Ordem do dono 08/12/2026.';

REVOKE ALL ON FUNCTION public.fn_block_products_delete() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_products_block_delete ON public.products;
CREATE TRIGGER trg_products_block_delete
  BEFORE DELETE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.fn_block_products_delete();

DROP TRIGGER IF EXISTS trg_products_block_truncate ON public.products;
CREATE TRIGGER trg_products_block_truncate
  BEFORE TRUNCATE ON public.products
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_block_products_delete();
