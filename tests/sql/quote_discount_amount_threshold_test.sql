-- L95: alcada de desconto por valor.
-- Aplica a migration real (nao uma copia) num schema minimo e prova que o trigger
-- so bloqueia quando o admin configurou um teto em reais para aquele vendedor.
\set ON_ERROR_STOP on

CREATE SCHEMA IF NOT EXISTS public;
CREATE SCHEMA IF NOT EXISTS auth;

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.is_supervisor_or_above(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT _user_id = '10000000-0000-4000-8000-000000000010'::uuid;
$$;

CREATE OR REPLACE FUNCTION public.compute_quote_snapshot_hash(_quote_id uuid) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT 'hash-' || _quote_id::text;
$$;

CREATE TABLE public.seller_discount_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  max_discount_percent numeric NOT NULL DEFAULT 5.0,
  approval_required_above numeric DEFAULT 10.0
);

CREATE TABLE public.quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'draft',
  discount_amount numeric DEFAULT 0,
  seller_id uuid,
  created_by uuid
);

CREATE TABLE public.discount_approval_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  valid_until timestamptz,
  quote_snapshot_hash text
);

\i /workspace/supabase/migrations/20261205210000_alcada_desconto_por_valor.sql

-- Prova que a coluna existe e que o trigger esta armado.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'seller_discount_limits'
      AND column_name = 'approval_required_above_amount'
  ) THEN
    RAISE EXCEPTION 'coluna approval_required_above_amount nao foi criada';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_quotes_validate_discount_amount' AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'trigger trg_quotes_validate_discount_amount nao foi criado';
  END IF;
END $$;

INSERT INTO public.seller_discount_limits (user_id) VALUES
  ('10000000-0000-4000-8000-000000000001');                       -- sem teto em reais
INSERT INTO public.seller_discount_limits (user_id, approval_required_above_amount) VALUES
  ('10000000-0000-4000-8000-000000000002', 100);                  -- teto de R$ 100

-- (a) sem teto configurado: desconto alto continua passando como sempre passou.
SET request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
INSERT INTO public.quotes (id, status, discount_amount, seller_id)
VALUES ('50000000-0000-4000-8000-0000000000a1', 'draft', 5000, '10000000-0000-4000-8000-000000000001');

-- (b) teto de R$ 100 e desconto de R$ 50: passa.
SET request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
INSERT INTO public.quotes (id, status, discount_amount, seller_id)
VALUES ('50000000-0000-4000-8000-0000000000b1', 'draft', 50, '10000000-0000-4000-8000-000000000002');

-- (c) teto de R$ 100 e desconto de R$ 150 em draft: bloqueia.
DO $$
BEGIN
  INSERT INTO public.quotes (id, status, discount_amount, seller_id)
  VALUES ('50000000-0000-4000-8000-0000000000c1', 'draft', 150, '10000000-0000-4000-8000-000000000002');
  RAISE EXCEPTION 'FALHOU: desconto acima do teto deveria ter sido bloqueado';
EXCEPTION WHEN SQLSTATE '23514' THEN
  IF position('alcada por valor' in SQLERRM) = 0 THEN
    RAISE EXCEPTION 'mensagem inesperada: %', SQLERRM;
  END IF;
END $$;

-- (d) mesmo desconto em pending_approval: passa (o botao de solicitacao ja cria assim).
INSERT INTO public.quotes (id, status, discount_amount, seller_id)
VALUES ('50000000-0000-4000-8000-0000000000d1', 'pending_approval', 150, '10000000-0000-4000-8000-000000000002');

-- (e) aprovacao valida e vigente para o snapshot atual: passa mesmo fora de pending_approval.
INSERT INTO public.quotes (id, status, discount_amount, seller_id)
VALUES ('50000000-0000-4000-8000-0000000000e1', 'pending_approval', 150, '10000000-0000-4000-8000-000000000002');
INSERT INTO public.discount_approval_requests (quote_id, status, valid_until, quote_snapshot_hash)
VALUES ('50000000-0000-4000-8000-0000000000e1', 'approved', now() + interval '1 day',
        'hash-50000000-0000-4000-8000-0000000000e1');
UPDATE public.quotes SET status = 'draft'
WHERE id = '50000000-0000-4000-8000-0000000000e1';

-- (f) aprovacao expirada: bloqueia.
INSERT INTO public.discount_approval_requests (quote_id, status, valid_until, quote_snapshot_hash)
VALUES ('50000000-0000-4000-8000-0000000000d1', 'approved', now() - interval '1 day',
        'hash-50000000-0000-4000-8000-0000000000d1');
DO $$
BEGIN
  UPDATE public.quotes SET status = 'draft'
  WHERE id = '50000000-0000-4000-8000-0000000000d1';
  RAISE EXCEPTION 'FALHOU: aprovacao expirada deveria ter bloqueado';
EXCEPTION WHEN SQLSTATE '23514' THEN NULL;
END $$;

-- (g) supervisor e service_role nao sao afetados.
-- mesmo criterio de fn_quotes_validate_discount: a isencao olha o dono do orcamento.
SET request.jwt.claim.sub = '10000000-0000-4000-8000-000000000010';
INSERT INTO public.quotes (id, status, discount_amount, seller_id)
VALUES ('50000000-0000-4000-8000-0000000000f1', 'draft', 9000, '10000000-0000-4000-8000-000000000010');

SET request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
SET request.jwt.claim.role = 'service_role';
INSERT INTO public.quotes (id, status, discount_amount, seller_id)
VALUES ('50000000-0000-4000-8000-0000000000f2', 'draft', 9000, '10000000-0000-4000-8000-000000000002');

RESET request.jwt.claim.role;
RESET request.jwt.claim.sub;

SELECT 'quote_discount_amount_threshold_test: PASS' AS resultado;
