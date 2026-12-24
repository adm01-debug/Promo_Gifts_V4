-- Migration: 20261201060004_generated_mockups_approval_guard
-- Quem gerou o mockup não consegue mais aprová-lo sozinho: trigger BEFORE
-- INSERT/UPDATE em public.generated_mockups levanta 42501 quando um usuário
-- sem papel de supervisor (ou acima) grava aprovação. Também cria a coluna
-- deleted_at e o índice (client_id, created_at DESC).
--
-- Rollback: supabase/rollbacks/20261201060004_rollback.sql
-- approved-by: adm01-debug
--
-- Causa: P0 #3 da auditoria de 2026-11-28 (propostas 6 e 7 de
-- docs/PLANO_MOCKUP_50_ETAPAS_2026-10-08.md). A policy
-- gm_update_own_or_admin (UPDATE, auth.uid() = user_id OR
-- is_admin_or_above) e gm_insert_self (INSERT, auth.uid() = user_id) deixam
-- o dono gravar approval_status = 'approved_internal'/'approved_client',
-- approved_by_user_id e approved_at no próprio mockup; nenhum trigger
-- confere quem aprova. A lista do cliente (src/hooks/mockup/useClientMockups.ts:115-119:
-- .eq('client_id').order('created_at', desc)) não tem índice que a sirva.
--
-- Verificado ao vivo em 2026-12-01 (doufsxqlfjyuvxuezpln, PG 17.6):
--   - triggers em generated_mockups: só trg_gm_update_job_progress (AFTER
--     INSERT) e trg_gm_updated_at (BEFORE UPDATE); nenhum guarda de aprovação;
--     função fn_generated_mockups_guard_approval não existe.
--   - sem coluna deleted_at; índices: pkey, user_created (user_id,
--     created_at DESC), approved_by_user_id, job_id, technique_id,
--     product_id -- nenhum em client_id.
--   - CHECK valid_approval_status: pending, approved_internal,
--     approved_client, rejected.
--   - 1 linha, approval_status = 'pending', approved_by_user_id nulo (nada
--     muda para os dados atuais).
--   - Quem grava: front insere sem campos de aprovação
--     (src/hooks/mockup/mockupGenerationService.ts:225-266) e só atualiza
--     layout_url (src/components/mockup/approval/OffscreenLayoutCapture.tsx:138);
--     nenhuma função do banco nem edge grava aprovação; e2e-cleanup só apaga.
--   - is_supervisor_or_above(uuid): SECURITY INVOKER, lê user_roles
--     (dev, supervisor, admin, manager).
--
-- Regra: bloqueia (42501) quando o usuário logado não é supervisor ou acima
-- e, no INSERT, traz status aprovado, approved_by_user_id ou approved_at; no
-- UPDATE, MUDA o status para aprovado ou muda approved_by_user_id/approved_at
-- para valor não nulo. Editar outras colunas de um mockup já aprovado
-- (ex.: layout_url) continua livre. Sem usuário logado (service_role,
-- postgres) passa: anon não tem grant de INSERT/UPDATE na tabela.
-- deleted_at fica só como coluna (nullable, sem default): o front ainda não
-- grava nem filtra por ela.
--
-- Verificação pós-apply:
--   SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.generated_mockups'::regclass
--     AND tgname = 'trg_gm_guard_approval';  -- 1 linha
--   SELECT prosecdef, proconfig FROM pg_proc
--     WHERE proname = 'fn_generated_mockups_guard_approval';  -- true, {search_path=public, pg_temp}
--   SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
--     AND table_name = 'generated_mockups' AND column_name = 'deleted_at';  -- 1 linha
--   SELECT indexdef FROM pg_indexes WHERE indexname = 'idx_generated_mockups_client_created';
--     -- (client_id, created_at DESC)
--   Em transação revertida, como authenticated dono sem papel: UPDATE
--   approval_status = 'approved_internal' -> 42501; UPDATE layout_url -> ok.

ALTER TABLE public.generated_mockups
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_generated_mockups_client_created
  ON public.generated_mockups (client_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.fn_generated_mockups_guard_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_grants_approval boolean;
BEGIN
  -- service_role / postgres (sem usuário logado) não passam pela regra.
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_grants_approval :=
         NEW.approval_status IN ('approved_internal', 'approved_client')
      OR NEW.approved_by_user_id IS NOT NULL
      OR NEW.approved_at IS NOT NULL;
  ELSE
    v_grants_approval :=
         (NEW.approval_status IS DISTINCT FROM OLD.approval_status
          AND NEW.approval_status IN ('approved_internal', 'approved_client'))
      OR (NEW.approved_by_user_id IS DISTINCT FROM OLD.approved_by_user_id
          AND NEW.approved_by_user_id IS NOT NULL)
      OR (NEW.approved_at IS DISTINCT FROM OLD.approved_at
          AND NEW.approved_at IS NOT NULL);
  END IF;

  IF v_grants_approval AND NOT public.is_supervisor_or_above(v_uid) THEN
    RAISE EXCEPTION 'Só supervisor ou acima pode aprovar o mockup %.', NEW.id
      USING ERRCODE = '42501',
            HINT = 'Peça a aprovação a um supervisor.';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_generated_mockups_guard_approval() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_gm_guard_approval ON public.generated_mockups;
CREATE TRIGGER trg_gm_guard_approval
  BEFORE INSERT OR UPDATE ON public.generated_mockups
  FOR EACH ROW EXECUTE FUNCTION public.fn_generated_mockups_guard_approval();
