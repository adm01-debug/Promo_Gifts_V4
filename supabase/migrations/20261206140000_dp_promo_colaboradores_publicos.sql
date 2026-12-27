-- Função que o Promo Brindes usa para saber nome/cargo/departamento/situação de
-- seus colaboradores. Vive no banco do Departamento Pessoal (frjbfeamybqsejlvmqbl),
-- não neste. Este arquivo é o registro versionado dela.
--
-- COMO APLICAR: no projeto do DP, não por `db-apply-migration.yml` — aquele
-- workflow aponta para o banco do Gifts (`ref: main`, secrets PG*) e aqui
-- `public.colaboradores` não existe. O script citado antes
-- (`scripts/apply-dp-promo-colaboradores.mjs`) nunca foi para o repositório.
--
-- Decisões:
--  * SECURITY DEFINER porque `colaboradores` tem RLS e o chamador é o service role
--    da edge function; definer permite o SELECT sem depender de policy de anon.
--  * `SET search_path TO 'public', 'pg_temp'` — nomear pg_temp é exigência da
--    guarda E066 (ver 20261119051500); ausência vira vetor de shadowing.
--  * Colunas escolhidas a dedo: CPF, salário, dados bancários, endereço e telefone
--    NÃO saem daqui. O Promo só precisa de quem é, o que faz e se está ativo.
--  * Filtra `public.colaboradores`; empresa/tenant fica a cargo do schema do DP.

CREATE OR REPLACE FUNCTION public.promo_colaboradores_publicos()
RETURNS TABLE (
  nome text,
  email text,
  cargo text,
  departamento text,
  status text,
  data_admissao date,
  gestor_nome text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    -- Quem tem nome social é chamado por ele; `nome_completo` é NOT NULL.
    COALESCE(c.nome_social, c.nome_completo) AS nome,
    c.email,
    c.cargo,
    c.departamento,
    -- `status` é o enum `status_colaborador` (ativo, ferias, afastado,
    -- desligado, pendente) e NOT NULL: só precisa de cast, não de COALESCE.
    c.status::text AS status,
    c.data_admissao,
    g.nome_completo AS gestor_nome
  FROM public.colaboradores c
  LEFT JOIN public.colaboradores g ON g.id = c.supervisor_id
  WHERE c.data_desligamento IS NULL;
$function$;

REVOKE ALL ON FUNCTION public.promo_colaboradores_publicos() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.promo_colaboradores_publicos() FROM anon;
REVOKE ALL ON FUNCTION public.promo_colaboradores_publicos() FROM authenticated;
-- Só o service role da edge function (que também é o role do PostgREST com a
-- chave de serviço) executa. Nada é exposto a visitante.
GRANT EXECUTE ON FUNCTION public.promo_colaboradores_publicos() TO service_role;

COMMENT ON FUNCTION public.promo_colaboradores_publicos() IS
  'Lista reduzida de colaboradores ativos para consumo do Promo Brindes via edge function dp-colaboradores-bridge. Sem CPF, salário, dados bancários, endereço ou telefone.';
