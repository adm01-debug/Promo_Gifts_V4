-- Migration: 20261209200000_dd133_empresa_emissora_proposta
-- Rollback: supabase/rollbacks/20261209200000_rollback.sql
--
-- DD-133 (decisao do dono, 08/12/2026): a proposta mostra no rodape a empresa
-- (razao social + CNPJ) que vai faturar, escolhida no orcamento. A Promo tem 3
-- empresas emissoras. Enquanto nenhuma for escolhida, a proposta sai SEM CNPJ e
-- sem razao social. Nunca ha um CNPJ padrao fixo.
--
--   1. public.issuer_companies: cadastro das empresas emissoras. NASCE VAZIO:
--      os CNPJs e razoes sociais sao do dono e entram depois (nenhum valor e
--      inventado aqui).
--   2. public.quotes.issuer_company_id: empresa escolhida no orcamento (opcional;
--      NULL = proposta sem CNPJ no rodape).

-- 1. Cadastro das empresas emissoras
CREATE TABLE IF NOT EXISTS public.issuer_companies (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name  text        NOT NULL CHECK (btrim(legal_name) <> ''),
  trade_name  text,
  -- 14 caracteres A-Z/0-9, sem mascara (aceita o CNPJ alfanumerico).
  cnpj        text        NOT NULL CHECK (cnpj ~ '^[0-9A-Z]{14}$'),
  sort_order  integer     NOT NULL DEFAULT 0,
  -- Nunca se apaga uma empresa emissora (orcamentos antigos apontam para ela): arquiva.
  archived_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT issuer_companies_cnpj_key UNIQUE (cnpj)
);

COMMENT ON TABLE public.issuer_companies IS
  'DD-133: empresas emissoras/faturadoras da Promo (razao social + CNPJ do rodape da proposta). Cadastro preenchido pelo dono.';

DROP TRIGGER IF EXISTS trg_issuer_companies_updated_at ON public.issuer_companies;
CREATE TRIGGER trg_issuer_companies_updated_at
  BEFORE UPDATE ON public.issuer_companies
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.issuer_companies ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.issuer_companies FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.issuer_companies FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT, INSERT, UPDATE ON public.issuer_companies TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON public.issuer_companies TO service_role;
  END IF;
END $grants$;

-- Quem monta orcamento precisa listar as empresas para escolher.
DROP POLICY IF EXISTS issuer_companies_auth_read ON public.issuer_companies;
CREATE POLICY issuer_companies_auth_read
  ON public.issuer_companies
  FOR SELECT
  TO authenticated
  USING (true);

-- Cadastro e alteracao so por admin. Sem policy de DELETE de proposito.
DROP POLICY IF EXISTS issuer_companies_admin_insert ON public.issuer_companies;
CREATE POLICY issuer_companies_admin_insert
  ON public.issuer_companies
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));

DROP POLICY IF EXISTS issuer_companies_admin_update ON public.issuer_companies;
CREATE POLICY issuer_companies_admin_update
  ON public.issuer_companies
  FOR UPDATE
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));

-- 2. Empresa escolhida no orcamento (opcional)
ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS issuer_company_id uuid
  REFERENCES public.issuer_companies (id) ON DELETE RESTRICT;

COMMENT ON COLUMN public.quotes.issuer_company_id IS
  'DD-133: empresa que vai faturar; sai no rodape da proposta. NULL = proposta sem CNPJ/razao social.';

CREATE INDEX IF NOT EXISTS idx_quotes_issuer_company_id
  ON public.quotes (issuer_company_id)
  WHERE issuer_company_id IS NOT NULL;
