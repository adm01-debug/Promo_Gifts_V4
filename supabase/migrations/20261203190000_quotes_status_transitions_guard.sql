-- ============================================================================
-- QUARENTENA (2026-12-07) — NAO APLICAR. NUNCA ESTEVE EM PRODUCAO.
--
-- Duplicata funcional de 20261130015420_fn_quotes_enforce_transition_matrix,
-- que e a implementacao VALIDADA e APLICADA: `supabase_migrations.
-- schema_migrations` tem a versao 20261130015420 e a funcao
-- fn_quotes_enforce_immutability em producao ja contem a matriz completa
-- (draft, pending_approval, pending, sent, viewed, rejected, expired,
-- approved, converted, cancelled).
--
-- Esta migration cria uma SEGUNDA implementacao do mesmo P0 #60
-- (fn_quotes_assert_status_transition + trg_quotes_assert_status_transition).
-- Aplicar as duas deixaria dois triggers validando a mesma matriz em
-- public.quotes — custo duplo por UPDATE e dois lugares para divergir.
--
-- Conteudo preservado integralmente (nada foi apagado). Se o dono preferir
-- esta implementacao a de 20261130015420, a troca precisa remover o trigger
-- daquela na mesma migration.
-- ============================================================================

-- Migration: 20261203190000_quotes_status_transitions_guard
-- Rollback: supabase/rollbacks/20261203190000_rollback.sql
--
-- Faz o banco cobrar a mesma matriz de transicoes que o app ja usa.
--
-- Causa (auditoria 2026-11-28, P0 #60): src/lib/quote-status-config.ts:120
-- define QUOTE_VALID_TRANSITIONS, mas nada no banco a respeita. O CHECK
-- valid_quote_status apenas garante que o valor pertence ao enum, entao
-- qualquer UPDATE aceita pares proibidos — 'cancelled' -> 'approved',
-- 'converted' -> 'draft', 'approved' -> 'cancelled', etc. Hoje sao 54 pares
-- proibidos aceitos ao vivo em producao. Isso permite ressuscitar orcamento
-- cancelado e reabrir historico convertido por qualquer caminho que nao seja
-- o app (script, service_role, RPC, SQL manual).
--
-- O que faz: trigger BEFORE UPDATE OF status em public.quotes que recusa a
-- transicao, espelhando exatamente a matriz do TypeScript. Mesma formula de
-- recusa ja usada em 20261201050005 (BEFORE DELETE protegido): ERRCODE 23514,
-- mensagem com origem/destino e HINT acionavel.
--
-- Por que e seguro aplicar hoje:
--   - Producao tem 8 orcamentos (expired 5, draft 2, pending 1); nenhum esta em
--     'approved'/'converted', entao nenhuma linha existente viola a matriz e o
--     trigger nao pode falhar na criacao.
--   - UPDATE que nao muda o status nao dispara o trigger (WHEN IS DISTINCT FROM).
--   - Transicao para o mesmo status e no-op e e aceita.
--   - service_role nao tem passe livre de proposito: a matriz e regra de
--     negocio, nao permissao. Quem precisa mover status fora da matriz (ex.:
--     reparo de dado) desativa o trigger explicitamente na sessao, o que fica
--     registrado no log do banco.
--
-- Matriz (identica a QUOTE_VALID_TRANSITIONS):
--   draft            -> pending, pending_approval, sent, cancelled
--   pending_approval -> draft, pending, cancelled
--   pending          -> draft, pending_approval, sent, expired, cancelled
--   sent             -> approved, rejected, viewed, pending, expired, cancelled
--   viewed           -> approved, rejected, pending, expired, cancelled
--   approved         -> converted
--   converted        -> (terminal)
--   rejected         -> draft, sent, cancelled
--   expired          -> draft, pending, sent, cancelled
--   cancelled        -> terminal
--

CREATE OR REPLACE FUNCTION public.fn_quotes_assert_status_transition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_allowed text[];
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  v_allowed := CASE OLD.status
    WHEN 'draft'            THEN ARRAY['pending', 'pending_approval', 'sent', 'cancelled']
    WHEN 'pending_approval' THEN ARRAY['draft', 'pending', 'cancelled']
    WHEN 'pending'          THEN ARRAY['draft', 'pending_approval', 'sent', 'expired', 'cancelled']
    WHEN 'sent'             THEN ARRAY['approved', 'rejected', 'viewed', 'pending', 'expired', 'cancelled']
    WHEN 'viewed'           THEN ARRAY['approved', 'rejected', 'pending', 'expired', 'cancelled']
    WHEN 'approved'         THEN ARRAY['converted']
    WHEN 'converted'        THEN ARRAY[]::text[]
    WHEN 'rejected'         THEN ARRAY['draft', 'sent', 'cancelled']
    WHEN 'expired'          THEN ARRAY['draft', 'pending', 'sent', 'cancelled']
    WHEN 'cancelled'        THEN ARRAY[]::text[]
    ELSE NULL
  END;

  -- Status fora da matriz conhecida (valor futuro de enum) nao e bloqueado por
  -- este trigger: evita travar a aplicacao antes de a matriz ser atualizada.
  IF v_allowed IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status = ANY (v_allowed) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Transicao de status de orcamento nao permitida: % -> % (orcamento %)',
    OLD.status, NEW.status, COALESCE(NEW.quote_number, NEW.id::text)
    USING ERRCODE = '23514',
          HINT = 'A matriz de transicoes esta em src/lib/quote-status-config.ts (QUOTE_VALID_TRANSITIONS). Crie um novo orcamento em vez de reabrir um encerrado.';
END;
$fn$;

COMMENT ON FUNCTION public.fn_quotes_assert_status_transition() IS
'P0 #60 (auditoria 2026-11-28): recusa transicao de quotes.status fora da matriz QUOTE_VALID_TRANSITIONS. ERRCODE 23514.';

REVOKE ALL ON FUNCTION public.fn_quotes_assert_status_transition() FROM PUBLIC;
DO $$
BEGIN
  -- Roles do Supabase podem nao existir num banco efemero (teste local, CI).
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_quotes_assert_status_transition() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_quotes_assert_status_transition() FROM authenticated;
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_quotes_assert_status_transition ON public.quotes;

CREATE TRIGGER trg_quotes_assert_status_transition
  BEFORE UPDATE OF status ON public.quotes
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.fn_quotes_assert_status_transition();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_quotes_assert_status_transition'
      AND tgrelid = 'public.quotes'::regclass
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'trg_quotes_assert_status_transition nao criado';
  END IF;
END $$;
