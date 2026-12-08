-- Rollback: 20261209200000_dd133_empresa_emissora_proposta
-- Remove a empresa escolhida no orcamento e o cadastro das emissoras. Orcamentos
-- voltam a sair sem CNPJ no rodape. So apaga dado se alguma emissora ja tiver
-- sido cadastrada: confira antes de rodar.
DROP INDEX IF EXISTS public.idx_quotes_issuer_company_id;
ALTER TABLE public.quotes DROP COLUMN IF EXISTS issuer_company_id;
DROP TABLE IF EXISTS public.issuer_companies;
