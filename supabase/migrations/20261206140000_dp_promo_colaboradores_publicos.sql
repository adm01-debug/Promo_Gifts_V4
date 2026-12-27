-- Função que o Promo Brindes usa para saber nome/cargo/departamento/situação de
-- seus colaboradores. Vive no banco do Departamento Pessoal (frjbfeamybqsejlvmqbl),
-- não neste. Este arquivo é o registro versionado dela.
--
-- COMO APLICAR: no projeto do DP, não por `db-apply-migration.yml` — aquele
-- workflow aponta para o banco do Gifts (`ref: main`, secrets PG*) e aqui
-- `public.colaboradores` não existe. O script citado antes
-- (`scripts/apply-dp-promo-colaboradores.mjs`) nunca foi para o repositório.
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- Esta migration pertence ao banco do DP (frjbfeamybqsejlvmqbl), nao ao Promo. No projeto Promo
-- public.colaboradores nao existe (medido) e nao ha funcao com nome 'colaborador' em pg_proc.
-- Aplicar aqui criaria uma SECURITY DEFINER apontando para tabela inexistente. Fica registrada
-- e precisa ser aplicada no projeto do DP, onde a tabela existe.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20261206140000_dp_promo_colaboradores_publicos.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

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
