-- Migration: 20261201050005_quotes_block_delete_approved_converted
-- Orçamento aprovado ou convertido não pode mais ser apagado por usuário do
-- app: trigger BEFORE DELETE em public.quotes levanta 23514.
--
-- Causa: P0 #59 da auditoria de 2026-11-28 (ACH-098, Etapa 038 de
-- docs/qa/04-PLANO.md). public.quotes só tem triggers de INSERT/UPDATE
-- (fn_quotes_enforce_immutability é BEFORE UPDATE) e o AFTER de auditoria;
-- nenhum BEFORE DELETE. A policy org_admins_delete_quotes
-- (is_org_owner_or_admin) deixa o admin apagar QUALQUER orçamento, e o
-- CASCADE leva junto quote_items, quote_versions, quote_history,
-- discount_approval_requests e quote_comments. A proteção hoje é só
-- indireta (o cascade em quote_items esbarra em
-- fn_quote_children_enforce_parent_immutability) e falha quando o orçamento
-- não tem itens. O front já supõe o trigger:
-- src/pages/quotes/components/QuotesBulkDeleteDialog.tsx:23 e
-- src/pages/quotes/useQuotesListPage.ts:229-236 pulam approved/converted;
-- a exclusão individual (src/pages/quotes/QuoteViewPage.tsx:568-578) não.
--
-- Verificado ao vivo em 2026-12-01 (doufsxqlfjyuvxuezpln, PG 17.6):
--   - pg_trigger em public.quotes: 12 triggers, nenhum BEFORE DELETE;
--     função fn_quotes_block_delete_protected não existe.
--   - quotes por status: draft 2, expired 5, pending 1 (nenhum
--     approved/converted hoje -- nada muda para os dados atuais).
--   - Quem apaga quotes: front (quoteService.ts:511, usuário autenticado);
--     edges e2e-cleanup e rls-audit (service_role); RPC
--     cleanup_discount_test_data (SECURITY DEFINER, EXECUTE só
--     service_role/postgres); scripts/stress-quote-number-concurrent.mjs
--     (só draft). Nenhum cron.job apaga quotes.
--   - auth.role() lê request.jwt.claim.role OU request.jwt.claims->>'role'
--     e tem EXECUTE para anon/authenticated.
--
-- Decisão de bypass: só service_role (edges de limpeza de teste/E2E e
-- rls-audit, que cria orçamento approved e apaga depois). Sem bypass para
-- auth.uid() IS NULL: DELETE direto por postgres também é barrado.
-- Efeito colateral aceito: apagar uma organização (FK ON DELETE CASCADE)
-- com orçamento approved/converted falha para usuário autenticado.
--
-- Rollback: supabase/rollbacks/20261201050005_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pós-apply:
--   SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.quotes'::regclass
--     AND tgname = 'trg_quotes_block_delete_protected';  -- 1 linha
--   SELECT prosecdef, proconfig FROM pg_proc
--     WHERE proname = 'fn_quotes_block_delete_protected';  -- false, {search_path=public, pg_temp}
--   Em transação revertida, como authenticated: DELETE de quote approved -> 23514;
--   DELETE de quote draft -> ok.

CREATE OR REPLACE FUNCTION public.fn_quotes_block_delete_protected()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Limpeza de dados de teste/E2E e rls-audit rodam como service_role.
  IF auth.role() = 'service_role' THEN
    RETURN OLD;
  END IF;

  IF OLD.status IN ('approved', 'converted') THEN
    RAISE EXCEPTION 'Orçamento % está com status % e não pode ser excluído.',
      COALESCE(OLD.quote_number, OLD.id::text), OLD.status
      USING ERRCODE = '23514',
            HINT = 'Orçamentos aprovados ou convertidos são histórico. Use outro status ou crie um novo orçamento.';
  END IF;

  RETURN OLD;
END;
$function$;

DROP TRIGGER IF EXISTS trg_quotes_block_delete_protected ON public.quotes;
CREATE TRIGGER trg_quotes_block_delete_protected
  BEFORE DELETE ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.fn_quotes_block_delete_protected();
