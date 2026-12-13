-- Rollback: supabase/rollbacks/20261214120000_rollback.sql
--
-- PENDENTE-CODIGO P1 (catalogo de revalidacao 2026-12-05, item "Tabela consent_logs
-- (LGPD)"): docs/LGPD.md declara `consent_logs` como a fonte dos consentimentos
-- ("consentimentos | consent_logs | Consentimento | Conforme termo") e diz que
-- `anonymize-user` a expurga, mas a tabela nunca existiu.
-- Medido em 2026-12-14: SELECT to_regclass('public.consent_logs') -> null;
-- grep -r "consent_logs" supabase/functions -> 0 ocorrencias.
--
-- Modelo: append-only (revogacao de consentimento vira linha nova com granted=false,
-- nunca UPDATE). Escrita SO pela RPC `record_consent` (SECURITY DEFINER), que tira o
-- `user_id` de `auth.uid()` -- o cliente nao escolhe de quem e o consentimento.
-- DELETE e permitido apenas para `service_role`/`postgres` (expurgo do
-- `anonymize-user` no direito de eliminacao); UPDATE e bloqueado para todos.

CREATE TABLE IF NOT EXISTS public.consent_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('terms', 'privacy', 'marketing', 'cookies')),
  version text NOT NULL CHECK (length(btrim(version)) > 0),
  granted boolean NOT NULL,
  source text NOT NULL DEFAULT 'web' CHECK (length(btrim(source)) > 0),
  ip inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.consent_logs IS
  'Registro de consentimento LGPD (append-only). Escrita somente via public.record_consent().';
COMMENT ON COLUMN public.consent_logs.version IS
  'Versao do documento aceito/revogado (ex.: TERMS_VERSION do app).';
COMMENT ON COLUMN public.consent_logs.granted IS
  'true = consentimento dado; false = revogado (linha nova, nunca UPDATE).';

CREATE INDEX IF NOT EXISTS idx_consent_logs_user_kind_created
  ON public.consent_logs (user_id, kind, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consent_logs_created_at
  ON public.consent_logs (created_at DESC);

GRANT SELECT ON public.consent_logs TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.consent_logs TO service_role;

ALTER TABLE public.consent_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS consent_logs_select_own ON public.consent_logs;
CREATE POLICY consent_logs_select_own ON public.consent_logs
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS consent_logs_select_admin ON public.consent_logs;
CREATE POLICY consent_logs_select_admin ON public.consent_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.fn_consent_logs_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'consent_logs e append-only: revogacao deve ser uma linha nova com granted=false'
      USING ERRCODE = '23514';
  END IF;

  -- DELETE: expurgo LGPD do anonymize-user (service_role) e manutencao do dono.
  IF current_user NOT IN ('postgres', 'service_role', 'supabase_admin') THEN
    RAISE EXCEPTION 'consent_logs e append-only: DELETE restrito ao expurgo LGPD'
      USING ERRCODE = '42501';
  END IF;

  RETURN OLD;
END;
$function$;

DROP TRIGGER IF EXISTS trg_consent_logs_append_only ON public.consent_logs;
CREATE TRIGGER trg_consent_logs_append_only
  BEFORE UPDATE OR DELETE ON public.consent_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_consent_logs_append_only();

CREATE OR REPLACE FUNCTION public.record_consent(
  p_kind text,
  p_version text,
  p_granted boolean,
  p_source text DEFAULT 'web'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_id uuid;
  v_ip inet;
  v_ua text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'record_consent exige usuario autenticado' USING ERRCODE = '42501';
  END IF;

  IF p_kind IS NULL OR p_kind NOT IN ('terms', 'privacy', 'marketing', 'cookies') THEN
    RAISE EXCEPTION 'tipo de consentimento invalido: %', p_kind USING ERRCODE = '22023';
  END IF;

  IF p_version IS NULL OR length(btrim(p_version)) = 0 THEN
    RAISE EXCEPTION 'versao do documento de consentimento obrigatoria' USING ERRCODE = '22023';
  END IF;

  -- Cabeçalho do PostgREST; fora dele (psql, cron) nao existe e fica NULL.
  BEGIN
    v_ip := NULLIF(
      split_part(
        COALESCE(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ''),
        ',',
        1
      ),
      ''
    )::inet;
    v_ua := left(current_setting('request.headers', true)::jsonb ->> 'user-agent', 500);
  EXCEPTION
    WHEN others THEN
      v_ip := NULL;
      v_ua := NULL;
  END;

  INSERT INTO public.consent_logs (user_id, kind, version, granted, source, ip, user_agent)
  VALUES (
    v_user_id,
    p_kind,
    btrim(p_version),
    COALESCE(p_granted, true),
    COALESCE(NULLIF(btrim(p_source), ''), 'web'),
    v_ip,
    v_ua
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.record_consent(text, text, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_consent(text, text, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_consent(text, text, boolean, text) TO service_role;