-- Resolução de categoria por chave externa, sem depender de categories.bitrix_id.
--
-- Contexto: product-webhook recebia `category_id` numérico do Bitrix e só sabia
-- resolver o UUID da categoria via `categories.bitrix_id`. Ao receber um emissor que
-- mande nome/alias (n8n próprio, ERP interno), não havia caminho. Esta tabela dá o
-- mapeamento explícito e auditável por origem.
--
-- Aditiva e idempotente: não altera nem remove nada existente.
-- Renumerada de 20261227140000, que colidia com 20261227140000_fecha_backups_e_view_do_aviso_supabase.sql.
--
-- Rollback: supabase/rollbacks/20270103121000_rollback.sql

CREATE TABLE IF NOT EXISTS public.category_external_aliases ( -- soft-delete-exempt: mapeamento chave-externa -> categories.id; remover o alias e a operacao correta quando a origem muda de nome, e category_id ja tem ON DELETE CASCADE.
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  external_key text NOT NULL,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz DEFAULT NULL,
  CONSTRAINT category_external_aliases_unique UNIQUE (source, external_key)
);

COMMENT ON TABLE public.category_external_aliases IS
  'Mapeia chave de categoria de sistema externo (ex.: nome vindo do n8n) para categories.id. Substitui o lookup por categories.bitrix_id no product-webhook.';
COMMENT ON COLUMN public.category_external_aliases.source IS
  'Origem da chave externa, ex.: bitrix_category, n8n, erp_interno.';
COMMENT ON COLUMN public.category_external_aliases.external_key IS
  'Chave como chega no payload (nome da categoria, código ou id numérico em texto).';

CREATE INDEX IF NOT EXISTS category_external_aliases_category_id_idx
  ON public.category_external_aliases (category_id);

ALTER TABLE public.category_external_aliases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS category_external_aliases_select_authenticated ON public.category_external_aliases;
CREATE POLICY category_external_aliases_select_authenticated
  ON public.category_external_aliases
  FOR SELECT
  TO authenticated
  USING (true);

-- Escrita é do service role (webhook/ETL), nunca de usuário logado.
DROP POLICY IF EXISTS category_external_aliases_write_service ON public.category_external_aliases;
CREATE POLICY category_external_aliases_write_service
  ON public.category_external_aliases
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS category_external_aliases_admin_write ON public.category_external_aliases;
CREATE POLICY category_external_aliases_admin_write
  ON public.category_external_aliases
  FOR ALL
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));

GRANT SELECT ON public.category_external_aliases TO authenticated;
GRANT ALL ON public.category_external_aliases TO service_role;

CREATE OR REPLACE FUNCTION public.set_category_external_aliases_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS category_external_aliases_set_updated_at ON public.category_external_aliases;
CREATE TRIGGER category_external_aliases_set_updated_at
  BEFORE UPDATE ON public.category_external_aliases
  FOR EACH ROW
  EXECUTE FUNCTION public.set_category_external_aliases_updated_at();
