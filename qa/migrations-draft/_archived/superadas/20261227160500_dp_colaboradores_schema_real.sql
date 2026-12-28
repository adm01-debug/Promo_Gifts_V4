-- Migration: 20261227160000_dp_colaboradores_schema_real
--
-- Corrige promo_colaboradores_publicos contra o schema REAL do banco do DP
-- (frjbfeamybqsejlvmqbl). A versao de 20261206140000 usava colunas que nao
-- existem la: `nome` (o certo e nome_completo/nome_social), `gestor_id` (e
-- supervisor_id), `data_demissao` (e data_desligamento), e o JOIN do gestor
-- lia `g.nome` em vez de `g.nome_completo`. Tambem fazia COALESCE em `status`
-- quando o campo e o enum status_colaborador NOT NULL.
--
-- Resultado da versao antiga: a funcao falhava em toda chamada, e a edge
-- dp-colaboradores-bridge nao devolvia nada.
--
-- COMO APLICAR: no projeto do DP, nao por db-apply-migration.yml - aquele
-- workflow aponta para o banco do Gifts (ref: main, secrets PG*) e aqui
-- public.colaboradores nao existe.
--
-- Decisoes:
--  * SECURITY DEFINER porque colaboradores tem RLS e o chamador e o service
--    role da edge function.
--  * SET search_path TO public, pg_temp - nomear pg_temp e exigencia da
--    guarda E066 (ver 20261119051500); ausencia vira vetor de shadowing.
--  * Colunas escolhidas a dedo: CPF, salario, dados bancarios, endereco e
--    telefone NAO saem daqui.
--  * Filtra colaboradores sem data_desligamento (os que estao na casa).
--
-- CREATE OR REPLACE: idempotente. Se a 20261206140000 ja tiver sido aplicada
-- em algum ambiente, esta sobrescreve o corpo sem dropar nem regrantar.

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
