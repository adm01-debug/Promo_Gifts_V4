-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103211000_segundo_fator_nas_acoes_sensiveis.sql
-- As excecoes semeadas ficam: sao registro de quem ainda nao tinha o fator.
do $$
declare
  r record;
begin
  for r in select tgrelid::regclass as tabela from pg_catalog.pg_trigger where tgname = 'trg_segundo_fator' and not tgisinternal loop
    execute format('drop trigger trg_segundo_fator on %s', r.tabela);
  end loop;
end $$;
drop function if exists public.fn_exige_segundo_fator();
CREATE OR REPLACE FUNCTION public.require_mfa_for_role()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT
    -- sessão já elevada: passa
    public.current_aal() = 'aal2'
    OR
    -- quem não é supervisor+ não tem obrigação de MFA
    NOT EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid()
        AND role IN ('supervisor','admin','manager')
    )
    OR
    -- exceção registrada: continua operando até cadastrar o fator
    EXISTS (
      SELECT 1 FROM public.mfa_exemptions
      WHERE user_id = auth.uid()
    );
$function$;
comment on function public.require_mfa_for_role() is 'TRUE quando a sessão pode chamar dado sensível de supervisor+. AAL2, ou papel não-supervisor, ou exceção em public.mfa_exemptions. P0 auth-rbac linha 2.';
commit;
