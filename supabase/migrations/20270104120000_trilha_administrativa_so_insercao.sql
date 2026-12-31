-- admin_audit_log passa a ser só de inserção, como product_edit_audit (achado GUA-04).
-- Rollback: supabase/rollbacks/20270104120000_rollback.sql
-- Idempotente; não apaga nem altera linha.

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.fn_admin_audit_log_somente_insercao()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_log é só de inserção: % recusado', TG_OP USING ERRCODE = '42501';
END;
$$;
REVOKE ALL ON FUNCTION public.fn_admin_audit_log_somente_insercao() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_aal_so_insercao
  BEFORE UPDATE OR DELETE ON public.admin_audit_log
  FOR EACH ROW EXECUTE FUNCTION public.fn_admin_audit_log_somente_insercao();
CREATE OR REPLACE TRIGGER trg_aal_sem_truncate
  BEFORE TRUNCATE ON public.admin_audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_admin_audit_log_somente_insercao();

REVOKE UPDATE, DELETE, TRUNCATE ON public.admin_audit_log FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clean_old_audit_logs(integer) FROM PUBLIC, anon, authenticated;

-- Rotinas que alcançavam a trilha: troca só esse trecho, preservando o resto da definição em vigor.
DO $rotinas$
DECLARE
  r record;
  alvo regprocedure;
  def text;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('public.fn_cleanup_log_tables()',
       'delete\s+?from\s+?(?:public\.)?admin_audit_log\M.*?;',
       'PERFORM 1 WHERE false;',
       'delete\s+from\s+(public\.)?admin_audit_log\M'),
      -- Registro de acesso e de auditoria sai da lista de exclusão automática: vira revisão manual.
      ('public.repair_ownership_orphans(uuid,boolean,text)',
       'v_safe_delete text\[\] := ARRAY\[.*?\];',
       'v_safe_delete text[] := ARRAY[''workspace_notifications''];',
       '''(rls_denial_log|login_attempts|mcp_audit_log|mcp_keys_audit_log|role_migration_audit)'''),
      -- admin_audit_log tem coluna status; sem isto o reparo tentaria marcá-la como inativa.
      ('public.repair_ownership_orphans(uuid,boolean,text)',
       'AND table_name=v_table AND column_name=''status''\)',
       'AND table_name=v_table AND table_name<>''admin_audit_log'' AND column_name=''status'')',
       'table_name=v_table AND column_name=''status''')
    ) AS t(assinatura, comando, troca, conferencia)
  LOOP
    alvo := to_regprocedure(r.assinatura);
    CONTINUE WHEN alvo IS NULL;
    def := pg_get_functiondef(alvo);
    IF def ~* r.comando THEN
      EXECUTE regexp_replace(def, r.comando, r.troca, 'gi');
    END IF;
    IF pg_get_functiondef(alvo) ~* r.conferencia THEN
      RAISE EXCEPTION 'trilha ainda alcançada por %', r.assinatura;
    END IF;
  END LOOP;
END
$rotinas$;

DO $confere$
BEGIN
  IF has_function_privilege('authenticated', 'public.clean_old_audit_logs(integer)', 'EXECUTE')
     OR has_table_privilege('authenticated', 'public.admin_audit_log', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.admin_audit_log', 'DELETE')
     OR NOT has_table_privilege('authenticated', 'public.admin_audit_log', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'public.admin_audit_log', 'INSERT') THEN
    RAISE EXCEPTION 'permissões de admin_audit_log fora do esperado';
  END IF;
END
$confere$;
