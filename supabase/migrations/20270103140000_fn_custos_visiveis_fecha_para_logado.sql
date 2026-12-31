-- Migration: 20270103140000_fn_custos_visiveis_fecha_para_logado
-- Rollback: supabase/rollbacks/20270103140000_rollback.sql
--
-- Corrige a porta de fuga de custo que a 20270102120000 deixou em public.fn_custos_visiveis().
--
-- O predicado original era `session_user <> 'authenticator'`, pensado para reconhecer a conexao direta
-- (cron, psql) e liberar tudo. So que o papel de conexao da API tambem deixa de ser `authenticator`
-- quando a requisicao tem usuario: com token de login, ou com service_role, o session_user e
-- `authenticated` -- e o predicado virava verdadeiro para qualquer um. Na pratica o filtro nao filtrava:
-- as 13 views INVOKER com custo devolviam o custo para todo mundo.
--
-- Agora a conexao direta e reconhecida por quem NAO e papel da API (nem authenticator, nem anon, nem
-- authenticated); quem chega pela API cai em auth.role()/is_supervisor_or_above(auth.uid()).
--
-- Nao muda dado nem privilegio: mesmo REVOKE/GRANT da 20270102120000. Reaplicavel.

CREATE OR REPLACE FUNCTION public.fn_custos_visiveis()
 RETURNS TABLE(product_id uuid, cost_price numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER ROWS 10000
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT p.id, p.cost_price
  FROM public.products p
  WHERE (SELECT session_user NOT IN ('authenticator', 'anon', 'authenticated')
             OR auth.role() = 'service_role'
             OR public.is_supervisor_or_above((SELECT auth.uid())));
$function$;

REVOKE ALL ON FUNCTION public.fn_custos_visiveis() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_custos_visiveis() TO authenticated, service_role;

COMMENT ON FUNCTION public.fn_custos_visiveis() IS
  'Custo por produto para as views INVOKER. Exige supervisor+ ou service_role; vendedor logado recebe zero linha.';

DO $mig$
BEGIN
  IF has_function_privilege('anon', 'public.fn_custos_visiveis()', 'EXECUTE') THEN
    RAISE EXCEPTION 'pos-check: anon ainda executa fn_custos_visiveis';
  END IF;
END
$mig$;
