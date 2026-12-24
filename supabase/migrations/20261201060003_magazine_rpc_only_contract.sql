-- Migration: 20261201060003_magazine_rpc_only_contract
-- Revista (Magazine): toda escrita em magazines/magazine_items passa a ser
-- só pelas RPCs v2 (SECURITY DEFINER, com controle de versão edit_version).
-- Promove sem mudar o SQL o rascunho
-- qa/migrations-draft/2026-09-09_magazine_rpc_only_contract.sql.
--
-- Causa: o rollout v2 (20260909200000_magazine_hardening_v2) criou as RPCs
-- *_v2 com CAS, mas a fase "contract" nunca foi aplicada. Em produção
-- (2026-12-01): authenticated tem INSERT/UPDATE/DELETE em magazines e
-- magazine_items; a policy magazine_items_via_owner_or_org é FOR ALL e seu
-- USING aceita membro da organização -- como DELETE usa só o USING, membro
-- da org apaga itens de rascunho alheio sem passar pelo CAS (o trigger
-- magazine_items_guard_v2 só exige status='draft'). As 6 RPCs legadas
-- *_atomic (timestamp, sem edit_version) ainda têm EXECUTE para
-- authenticated e service_role.
--
-- Verificado ao vivo (2026-12-01, somente leitura):
--   - as 14 RPCs *_v2 existem, são SECURITY DEFINER e owner postgres;
--   - todas as funções que fazem INSERT/UPDATE/DELETE nessas tabelas são
--     SECURITY DEFINER owner postgres (inclusive cleanup/auto-archive/rollup
--     dos 4 cron.job de magazine) -- não dependem de grant de service_role;
--   - front (src/services/magazineService.ts) só faz SELECT direto e grava
--     só por rpc('magazine_*_v2'); a edge magazine-public-view só faz SELECT;
--     nenhum código chama *_atomic (fora de types.ts).
--
-- Efeito: revoga EXECUTE das 6 *_atomic; revoga INSERT/UPDATE/DELETE/
-- TRUNCATE das duas tabelas de anon/authenticated/service_role (SELECT
-- fica); troca as policies de escrita por uma de SELECT em magazine_items
-- (dono, membro da org ou admin). magazines_select não muda. O bloco DO
-- final aborta a migration se o contrato não ficar como esperado.
--
-- Rollback: supabase/rollbacks/20261201060003_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pós-apply:
--   SELECT has_table_privilege('authenticated','public.magazine_items','DELETE');  -- false
--   SELECT has_function_privilege('authenticated','public.magazine_publish_atomic(uuid)','EXECUTE');  -- false
--   SELECT policyname, cmd FROM pg_policies WHERE tablename='magazine_items';  -- só magazine_items_select_owner_or_org | SELECT

REVOKE ALL ON FUNCTION public.magazine_add_items_atomic(UUID,TIMESTAMPTZ,JSONB)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.magazine_remove_items_atomic(UUID,TIMESTAMPTZ,UUID[])
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.magazine_reorder_items_atomic(UUID,TIMESTAMPTZ,UUID[])
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.magazine_duplicate_atomic(UUID,TEXT)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.magazine_update_metadata_atomic(UUID,TIMESTAMPTZ,JSONB)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.magazine_publish_atomic(UUID)
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE
  ON TABLE public.magazines, public.magazine_items
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.magazines, public.magazine_items
  TO authenticated, service_role;

-- RPC-only means RLS must not retain a latent direct-write path. SECURITY
-- DEFINER RPCs enforce owner/admin + CAS themselves and do not need mutable
-- table policies. Keep collaborative reads only.
DROP POLICY IF EXISTS magazines_owner_all ON public.magazines;
DROP POLICY IF EXISTS magazines_all ON public.magazines;
DROP POLICY IF EXISTS magazines_admin_all ON public.magazines;
DROP POLICY IF EXISTS magazines_insert ON public.magazines;
DROP POLICY IF EXISTS magazines_update ON public.magazines;
DROP POLICY IF EXISTS magazines_delete ON public.magazines;
DROP POLICY IF EXISTS magazine_items_via_owner_or_org ON public.magazine_items;
DROP POLICY IF EXISTS magazine_items_select_owner_or_org ON public.magazine_items;
DROP POLICY IF EXISTS magazine_items_insert_owner_or_admin ON public.magazine_items;
DROP POLICY IF EXISTS magazine_items_update_owner_or_admin ON public.magazine_items;
DROP POLICY IF EXISTS magazine_items_delete_owner_or_admin ON public.magazine_items;

CREATE POLICY magazine_items_select_owner_or_org
ON public.magazine_items
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.magazines m
    WHERE m.id = magazine_items.magazine_id
      AND (
        m.owner_id = (SELECT auth.uid())
        OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
        OR (
          m.organization_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.organization_members om
            WHERE om.organization_id = m.organization_id
              AND om.user_id = (SELECT auth.uid())
          )
        )
      )
  )
);

DO $contract$
DECLARE
  signature TEXT;
  role_name TEXT;
BEGIN
  FOREACH signature IN ARRAY ARRAY[
    'public.magazine_create_v2(uuid,text,text)',
    'public.magazine_update_metadata_v2(uuid,bigint,jsonb)',
    'public.magazine_add_items_v2(uuid,bigint,jsonb)',
    'public.magazine_remove_items_v2(uuid,bigint,uuid[])',
    'public.magazine_reorder_items_v2(uuid,bigint,uuid[])',
    'public.magazine_update_item_v2(uuid,bigint,uuid,jsonb)',
    'public.magazine_publish_v2(uuid,bigint)',
    'public.magazine_unpublish_v2(uuid,bigint)',
    'public.magazine_archive_v2(uuid,bigint)',
    'public.magazine_reactivate_v2(uuid,bigint)',
    'public.magazine_soft_delete_v2(uuid,bigint)',
    'public.magazine_restore_v2(uuid,bigint)',
    'public.magazine_duplicate_v2(uuid,bigint,text,text)',
    'public.magazine_import_local_v2(text,jsonb)'
  ] LOOP
    IF to_regprocedure(signature) IS NULL
       OR NOT has_function_privilege('authenticated', signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'Magazine RPC-only precondition failed: %', signature;
    END IF;
  END LOOP;

  FOREACH signature IN ARRAY ARRAY[
    'public.magazine_add_items_atomic(uuid,timestamp with time zone,jsonb)',
    'public.magazine_remove_items_atomic(uuid,timestamp with time zone,uuid[])',
    'public.magazine_reorder_items_atomic(uuid,timestamp with time zone,uuid[])',
    'public.magazine_duplicate_atomic(uuid,text)',
    'public.magazine_update_metadata_atomic(uuid,timestamp with time zone,jsonb)',
    'public.magazine_publish_atomic(uuid)'
  ] LOOP
    FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF has_function_privilege(role_name, signature, 'EXECUTE') THEN
        RAISE EXCEPTION 'Magazine legacy RPC still executable by %: %', role_name, signature;
      END IF;
    END LOOP;
  END LOOP;

  FOREACH signature IN ARRAY ARRAY[
    'public.magazine_create_v2(uuid,text,text)',
    'public.magazine_update_metadata_v2(uuid,bigint,jsonb)',
    'public.magazine_add_items_v2(uuid,bigint,jsonb)',
    'public.magazine_remove_items_v2(uuid,bigint,uuid[])',
    'public.magazine_reorder_items_v2(uuid,bigint,uuid[])',
    'public.magazine_update_item_v2(uuid,bigint,uuid,jsonb)',
    'public.magazine_publish_v2(uuid,bigint)',
    'public.magazine_unpublish_v2(uuid,bigint)',
    'public.magazine_archive_v2(uuid,bigint)',
    'public.magazine_reactivate_v2(uuid,bigint)',
    'public.magazine_soft_delete_v2(uuid,bigint)',
    'public.magazine_restore_v2(uuid,bigint)',
    'public.magazine_duplicate_v2(uuid,bigint,text,text)',
    'public.magazine_import_local_v2(text,jsonb)'
  ] LOOP
    IF has_function_privilege('anon', signature, 'EXECUTE') THEN
      RAISE EXCEPTION 'Magazine v2 RPC unexpectedly executable by anon: %', signature;
    END IF;
  END LOOP;

  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF has_table_privilege(role_name, 'public.magazines', 'INSERT,UPDATE,DELETE,TRUNCATE')
       OR has_table_privilege(role_name, 'public.magazine_items', 'INSERT,UPDATE,DELETE,TRUNCATE') THEN
      RAISE EXCEPTION 'Magazine RPC-only contract still exposes DML to %', role_name;
    END IF;
  END LOOP;

  IF NOT has_table_privilege('authenticated', 'public.magazines', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'public.magazine_items', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.magazines', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.magazine_items', 'SELECT') THEN
    RAISE EXCEPTION 'Magazine RPC-only contract removed required SELECT privileges';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_policy p
    JOIN pg_class c ON c.oid = p.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN ('magazines', 'magazine_items')
      AND p.polcmd IN ('*', 'a', 'w', 'd')
      AND (
        p.polroles = ARRAY[0::oid]
        OR (SELECT oid FROM pg_roles WHERE rolname = 'authenticated') = ANY(p.polroles)
      )
  ) THEN
    RAISE EXCEPTION 'Magazine RPC-only contract retains mutable authenticated policy';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN ('magazines', 'magazine_items')
      AND NOT c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Magazine RPC-only contract requires RLS on both tables';
  END IF;
END
$contract$;
