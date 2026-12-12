-- Migration: 20261209070000_portao_publicacao_produto_novo
-- Portão de qualidade para PRODUTO NOVO criado pela esteira (achado G-10 da auditoria
-- Bronze/Silver/Gold de 08/12/2026; decisão do dono delegada ao engenheiro).
--
-- Rollback: supabase/rollbacks/20261209070000_rollback.sql
--
-- Regra de negócio
--   * Produto NOVO criado pela esteira (fn_promote_padronizacao, que marca
--     app.write_source = 'pipeline') que não tem imagem OU não tem preço NÃO aparece
--     no site: nasce is_active = false, com o motivo em product_publication_holds.
--   * Assim que tiver imagem e preço, é publicado sozinho (is_active = true e
--     released_at preenchido), sem clique de ninguém.
--   * Categoria NÃO segura a publicação (produto sem subcategoria final vai para a
--     fila "Categoria a revisar", fora deste portão).
--   * Estoque NÃO é critério (regra R5b: sem estoque continua no site).
--   * O portão NUNCA esconde produto que já está ativo: só age no INSERT da esteira
--     e na passagem inativo -> ativo de quem está em espera. Não desativa nada e
--     não apaga nada.
--
-- Critérios (mesma definição de "tem imagem" do alerta de QA já existente,
-- fn_qa_alert_on_activate_without_image, e do front, que mostra product_images e cai
-- para products.primary_image_url / images):
--   'sem_imagem' : nenhuma product_images ativa E primary_image_url vazio E images vazio.
--   'sem_preco'  : sale_price <= 0/nulo E cost_price <= 0/nulo
--                  (sale_price é derivado do custo por trg_calculate_sale_price).
--
-- Como funciona (sem tocar em fn_promote_padronizacao, que 4 PRs abertas alteram):
--   1. trg_a0_product_publication_hold (BEFORE INSERT em products, roda ANTES do
--      guardião trg_aa_block_product_deactivation): se a origem é 'pipeline' e falta
--      imagem ou preço, grava a espera e faz NEW.is_active := false. No INSERT da
--      esteira ainda não há imagem nem preço (chegam no UPDATE logo em seguida),
--      então todo produto novo da esteira nasce em espera.
--   2. Guardião fn_block_unauthorized_product_deactivation: o ramo de INSERT forçava
--      is_active = true. Ajuste ÚNICO: deixa nascer inativo quando a origem é
--      'pipeline' E existe espera aberta para o produto. O ramo de UPDATE (ativo ->
--      inativo) não muda: o portão nunca desativa produto publicado.
--   3. trg_zz_product_publication_release (BEFORE UPDATE em products, último BEFORE,
--      depois do cálculo de sale_price e da captura de edição manual, para não criar
--      trava em is_active): para produto inativo com espera aberta, recalcula os
--      motivos; se não falta nada, publica (NEW.is_active := true) e fecha a espera.
--      Se alguém tentar ativar antes da hora, o produto continua fora do site
--      (NOTICE, no mesmo estilo do guardião) e a espera mostra o motivo.
--      Imagem nova em product_images já dispara UPDATE em products
--      (trg_sync_product_images -> fn_sync_product_images_to_products), então a
--      liberação também acontece quando a imagem chega por lá.
--   4. fn_admin_list_publication_holds: leitura para admin (lista "aguardando dados
--      para publicar", com o motivo).
--
-- Escopo de 60 dias em produção (leitura de 08/12/2026, produtos com linhagem na
-- Silver): 287 novos; 76 teriam ficado em espera hoje (XBZ 69 sem imagem, Asia 6 sem
-- preço, Só Marcas 1 sem imagem).

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Tabela de espera
-- ─────────────────────────────────────────────────────────────────────────────
-- Sem FK para products de propósito: products ainda sofre DELETE físico em uma rotina
-- de enriquecimento (G-24); uma FK bloquearia a rotina e um CASCADE apagaria o
-- histórico da espera. A linha da espera nunca é apagada.
CREATE TABLE IF NOT EXISTS public.product_publication_holds (
  -- soft-delete-exempt: a linha nunca é apagada; a liberação grava released_at e o histórico fica.
  product_id  uuid PRIMARY KEY,
  reasons     text[] NOT NULL DEFAULT '{}'::text[],
  created_at  timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz
);

CREATE INDEX IF NOT EXISTS product_publication_holds_open_idx
  ON public.product_publication_holds (created_at)
  WHERE released_at IS NULL;

COMMENT ON TABLE public.product_publication_holds IS
  'Portão de qualidade (20261209070000): produto novo da esteira sem imagem ou sem preço fica fora do site até ter os dois. released_at preenchido = publicado automaticamente. Nunca apagar linhas.';
COMMENT ON COLUMN public.product_publication_holds.reasons IS
  'Motivos atuais da espera: sem_imagem, sem_preco. Vazio depois da liberação.';

ALTER TABLE public.product_publication_holds ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.product_publication_holds FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.product_publication_holds TO authenticated;
GRANT ALL ON public.product_publication_holds TO service_role;

DROP POLICY IF EXISTS product_publication_holds_admin_read ON public.product_publication_holds;
CREATE POLICY product_publication_holds_admin_read
  ON public.product_publication_holds
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_above(auth.uid()));

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Motivos que faltam para publicar
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_product_publication_missing(
  p_product_id        uuid,
  p_primary_image_url text,
  p_images            jsonb,
  p_sale_price        numeric,
  p_cost_price        numeric
)
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT array_remove(ARRAY[
    CASE WHEN NOT (
           COALESCE(p_primary_image_url, '') <> ''
        OR (jsonb_typeof(p_images) = 'array' AND jsonb_array_length(p_images) > 0)
        OR EXISTS (SELECT 1 FROM public.product_images pi
                   WHERE pi.product_id = p_product_id AND pi.is_active = true)
    ) THEN 'sem_imagem' END,
    CASE WHEN NOT (COALESCE(p_sale_price, 0) > 0 OR COALESCE(p_cost_price, 0) > 0)
         THEN 'sem_preco' END
  ], NULL)::text[];
$$;

COMMENT ON FUNCTION public.fn_product_publication_missing(uuid, text, jsonb, numeric, numeric) IS
  'Portão de publicação (20261209070000): devolve o que falta para o produto ir ao site (sem_imagem, sem_preco). Vazio = pode publicar. Estoque e categoria não entram.';

REVOKE ALL ON FUNCTION public.fn_product_publication_missing(uuid, text, jsonb, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_product_publication_missing(uuid, text, jsonb, numeric, numeric) TO service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Nasce em espera (BEFORE INSERT, antes do guardião)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_product_publication_hold_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_missing text[];
BEGIN
  -- Autorização: só roda como gatilho de products e só para a esteira.
  IF TG_OP <> 'INSERT' OR TG_TABLE_NAME <> 'products' THEN
    RETURN NEW;
  END IF;
  IF COALESCE(current_setting('app.write_source', true), '') <> 'pipeline'
     OR NEW.is_active IS DISTINCT FROM true THEN
    RETURN NEW;
  END IF;

  v_missing := public.fn_product_publication_missing(
    NEW.id, NEW.primary_image_url, NEW.images, NEW.sale_price, NEW.cost_price);

  IF cardinality(v_missing) > 0 THEN
    INSERT INTO public.product_publication_holds (product_id, reasons)
    VALUES (NEW.id, v_missing)
    ON CONFLICT (product_id) DO NOTHING;
    NEW.is_active := false;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.fn_product_publication_hold_on_insert() IS
  'Portão de publicação (20261209070000): produto novo da esteira (app.write_source=pipeline) sem imagem ou preço nasce inativo, com a espera registrada.';

REVOKE ALL ON FUNCTION public.fn_product_publication_hold_on_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_a0_product_publication_hold ON public.products;
CREATE TRIGGER trg_a0_product_publication_hold
  BEFORE INSERT ON public.products
  FOR EACH ROW
  WHEN (NEW.is_active IS TRUE)
  EXECUTE FUNCTION public.fn_product_publication_hold_on_insert();

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Liberação automática (BEFORE UPDATE, último BEFORE da tabela)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_product_publication_release()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_reasons text[];
  v_missing text[];
BEGIN
  -- Autorização: só roda como gatilho de UPDATE em products, e só para produto
  -- que estava fora do site com espera aberta. Produto ativo nunca é tocado.
  IF TG_OP <> 'UPDATE' OR TG_TABLE_NAME <> 'products' OR OLD.is_active IS TRUE THEN
    RETURN NEW;
  END IF;

  SELECT h.reasons INTO v_reasons
  FROM public.product_publication_holds h
  WHERE h.product_id = NEW.id AND h.released_at IS NULL;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  -- Produto apagado não volta ao site por este caminho.
  IF COALESCE(NEW.is_deleted, false) THEN
    RETURN NEW;
  END IF;

  v_missing := public.fn_product_publication_missing(
    NEW.id, NEW.primary_image_url, NEW.images, NEW.sale_price, NEW.cost_price);

  IF cardinality(v_missing) = 0 THEN
    NEW.is_active := true;
    UPDATE public.product_publication_holds
       SET released_at = now(), reasons = '{}'::text[]
     WHERE product_id = NEW.id AND released_at IS NULL;
    RETURN NEW;
  END IF;

  IF NEW.is_active IS TRUE THEN
    NEW.is_active := false;
    -- A tentativa de ativar foi desfeita: não deixa trava de "edição manual" em
    -- is_active criada por trg_aa_capture_manual_edits nesta mesma escrita.
    IF NOT (COALESCE(OLD.locked_fields, '{}'::text[]) @> ARRAY['is_active']::text[]) THEN
      NEW.locked_fields := array_remove(NEW.locked_fields, 'is_active');
    END IF;
    RAISE NOTICE '[PUBLICATION HOLD] Produto % continua fora do site: falta %',
      COALESCE(NEW.supplier_reference, NEW.sku, NEW.id::text), array_to_string(v_missing, ', ');
  END IF;

  IF v_missing IS DISTINCT FROM v_reasons THEN
    UPDATE public.product_publication_holds
       SET reasons = v_missing
     WHERE product_id = NEW.id AND released_at IS NULL;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.fn_product_publication_release() IS
  'Portão de publicação (20261209070000): produto em espera é publicado sozinho quando tem imagem e preço; antes disso não entra no site. Nunca desativa produto ativo.';

REVOKE ALL ON FUNCTION public.fn_product_publication_release() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_zz_product_publication_release ON public.products;
CREATE TRIGGER trg_zz_product_publication_release
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  WHEN (OLD.is_active IS NOT TRUE)
  EXECUTE FUNCTION public.fn_product_publication_release();

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Guardião de desativação: deixa nascer inativo SÓ o produto em espera
--    (texto idêntico ao de produção, md5 d8509a37964b05549e4451f6c290ac28 em
--    08/12/2026, exceto o bloco marcado no ramo de INSERT)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_block_unauthorized_product_deactivation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_approved   text := COALESCE(current_setting('app.deactivation_approved', true), 'false');
  v_src        text := COALESCE(current_setting('app.write_source', true), 'ui');
  v_auth_row   product_deactivation_tokens%ROWTYPE;
BEGIN
  -- ── Proteção para INSERT: produto não pode nascer inativo
  IF TG_OP = 'INSERT' AND NEW.is_active = false THEN
    -- Exceção única (20261209070000): produto novo da esteira em espera de
    -- publicação (falta imagem ou preço). A espera foi gravada por
    -- trg_a0_product_publication_hold, que roda antes deste gatilho.
    IF v_src = 'pipeline' THEN
      IF EXISTS (SELECT 1 FROM product_publication_holds h
                 WHERE h.product_id = NEW.id AND h.released_at IS NULL) THEN
        RETURN NEW;
      END IF;
    END IF;
    IF v_approved <> 'true' THEN
      NEW.is_active := true;
      RAISE NOTICE '[DEACTIVATION BLOCKED INSERT] Produto % criado como ativo.',
        COALESCE(NEW.supplier_reference, NEW.sku, 'sem-ref');
    END IF;
    RETURN NEW;
  END IF;

  -- ── Proteção para UPDATE: ativo → inativo via is_active
  IF TG_OP = 'UPDATE' AND (OLD.is_active = true AND NEW.is_active = false) THEN
    -- Verificar via GUC
    IF v_approved = 'true' THEN
      PERFORM set_config('app.deactivation_approved', 'false', false);
      RAISE NOTICE '[DEACTIVATION ALLOWED] Produto % desativado (src=%)',
        COALESCE(NEW.supplier_reference, NEW.sku), v_src;
      RETURN NEW;
    END IF;

    -- Verificar via tabela product_deactivation_tokens
    SELECT * INTO v_auth_row
    FROM product_deactivation_tokens
    WHERE product_id = OLD.id
      AND used = false
      AND expires_at > now()
    LIMIT 1;

    IF v_auth_row.id IS NOT NULL THEN
      UPDATE product_deactivation_tokens SET used=true WHERE id=v_auth_row.id;
      RAISE NOTICE '[DEACTIVATION ALLOWED via AUTH TABLE] Produto % (request=%)',
        COALESCE(NEW.supplier_reference, NEW.sku), v_auth_row.request_id;
      RETURN NEW;
    END IF;

    -- BLOQUEAR — reverter is_active
    NEW.is_active := OLD.is_active;
    RAISE NOTICE '[DEACTIVATION BLOCKED] Produto % requer aprovação via is_active',
      COALESCE(NEW.supplier_reference, 'sem-ref');
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.fn_block_unauthorized_product_deactivation() FROM PUBLIC, anon;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Leitura para o admin: "aguardando dados para publicar"
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_admin_list_publication_holds(
  p_only_open boolean DEFAULT true,
  p_limit     integer DEFAULT 200
)
RETURNS TABLE (
  product_id         uuid,
  product_name       text,
  sku                text,
  supplier_reference text,
  supplier_name      text,
  reasons            text[],
  created_at         timestamptz,
  released_at        timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticacao obrigatoria.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso restrito a administradores.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT h.product_id,
         p.name::text,
         p.sku::text,
         p.supplier_reference::text,
         s.name::text,
         h.reasons,
         h.created_at,
         h.released_at
  FROM public.product_publication_holds h
  LEFT JOIN public.products  p ON p.id = h.product_id
  LEFT JOIN public.suppliers s ON s.id = p.supplier_id
  WHERE (NOT COALESCE(p_only_open, true) OR h.released_at IS NULL)
  ORDER BY h.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 200), 1), 1000);
END;
$$;

COMMENT ON FUNCTION public.fn_admin_list_publication_holds(boolean, integer) IS
  'Portão de publicação (20261209070000): lista para admin dos produtos novos aguardando imagem e/ou preço para ir ao site, com o motivo. SECURITY DEFINER com guarda is_admin_or_above.';

REVOKE ALL ON FUNCTION public.fn_admin_list_publication_holds(boolean, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_list_publication_holds(boolean, integer) TO authenticated, service_role;
