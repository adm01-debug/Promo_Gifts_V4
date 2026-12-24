-- Migration: 20261219100000_r1_codigo_promo_fundacao
-- [DDL] R1 - Código Promo, PR 1 (fundação): modelo vazio, sem emitir nem ligar nada.
--
-- Rollback: supabase/rollbacks/20261219100000_rollback.sql
-- (DROP das 6 tabelas, 2 colunas de código e 1 de cor, funções e gatilhos novos; tudo nasce vazio.)
--
-- Decisão do dono (R1, fechada em 10/12/2026): plano em
-- _docs/Promo_Gifts_V4/analise-padronizacao-2026-12-03/22-R1-PLANO-IMPLANTACAO.md, §8 e §11 (PR 1).
-- Esta PR só ACRESCENTA: nenhuma coluna existente muda de sentido, `sku`, `sku_promo` e
-- `supplier_reference` ficam como estão, nenhuma linha é escrita, nada é apagado.
--
-- O que cria (todas as tabelas em `public`, com GRANT + RLS + policy aqui mesmo):
--   product_families        sigla (2-4 letras) por família; só emite com status 'aprovada'
--   product_family_rules    (categoria final + grupo de material) -> sigla (carga na PR 2)
--   product_code_counters   último número por sigla (uma linha por sigla)
--   product_code_registry   "livro" dos códigos emitidos: só inclui, nunca apaga nem reaproveita
--   product_code_aliases    códigos antigos que viram apelido de busca; nunca se apaga
--   product_code_correction_log  trilha da única exceção à imutabilidade (R1a)
--   products.promo_code, product_variants.promo_code   anuláveis, formato checado, chave estrangeira
--                           composta para o livro (não grava código não emitido); variante com único parcial
--   color_variations.promo_abbr   abreviação de cor de 3 letras, única por organização (carga na PR 2)
--
-- Trava R1a (decisão do dono): código Promo gravado não muda. Gatilho BEFORE UPDATE OF promo_code
-- com WHEN: só dispara quando a coluna entra no UPDATE e o valor muda, então os caminhos de escrita
-- da esteira que não citam promo_code não pagam custo. Única porta: fn_correct_promo_code (admin),
-- que liga a GUC `app.promo_code_correction` só dentro da transação. Limite conhecido: quem usa
-- service_role direto no banco pode ligar a GUC de propósito; o livro e o log deixam a marca.
--
-- Escolha de projeto: o livro e os apelidos NÃO têm chave estrangeira para products/product_variants.
-- Número queimado e apelido de busca têm de sobreviver à remoção da variante e nunca podem travar a
-- esteira. (correction_log e aliases referenciam products, que a regra do dono manda nunca apagar.)
--
-- Desvio consciente do plano (§8.4): fn_correct_promo_code recebe a FAMÍLIA nova (p_new_family),
-- não o código novo. O número sai do contador, nunca digitado à mão; é isso que impede reaproveitar.

SET LOCAL lock_timeout = '10s';

-- ───────────────────────────────────────────────────────────────────────────
-- 1. Tabelas
-- ───────────────────────────────────────────────────────────────────────────

-- soft-delete-exempt: livro de siglas, sigla nunca se reaproveita (PK) e o gatilho recusa DELETE de sigla aprovada/emitida
CREATE TABLE public.product_families (
  code              text PRIMARY KEY,
  name              text NOT NULL,
  product_type      text,
  material_group_id uuid REFERENCES public.material_groups (id),
  status            text NOT NULL DEFAULT 'proposta',
  approved_at       timestamptz,
  approved_by       uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_families_code_formato CHECK (code ~ '^[A-Z]{2,4}$'),
  CONSTRAINT product_families_name_nao_vazio CHECK (btrim(name) <> ''),
  CONSTRAINT product_families_status_valido CHECK (status IN ('proposta', 'aprovada', 'desativada')),
  CONSTRAINT product_families_aprovada_tem_aprovador
    CHECK (status <> 'aprovada' OR (approved_at IS NOT NULL AND approved_by IS NOT NULL))
);

-- soft-delete-exempt: tabela de configuração da carga da PR 2, linha só sai no rollback da carga, antes de qualquer emissão
CREATE TABLE public.product_family_rules (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_code       text NOT NULL REFERENCES public.product_families (code),
  category_id       uuid NOT NULL REFERENCES public.categories (id),
  material_group_id uuid REFERENCES public.material_groups (id),
  priority          integer NOT NULL DEFAULT 100,
  active            boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_family_rules_categoria_material_key
    UNIQUE NULLS NOT DISTINCT (category_id, material_group_id)
);
CREATE INDEX product_family_rules_family_code_idx ON public.product_family_rules (family_code);

-- soft-delete-exempt: contador por sigla, gatilho recusa DELETE, TRUNCATE e retrocesso
CREATE TABLE public.product_code_counters (
  family_code text PRIMARY KEY REFERENCES public.product_families (code),
  last_seq    integer NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_code_counters_last_seq_faixa CHECK (last_seq BETWEEN 0 AND 999999)
);

-- soft-delete-exempt: livro dos números queimados, só inclui (gatilho recusa DELETE, TRUNCATE e UPDATE fora de voided_*)
CREATE TABLE public.product_code_registry (
  code        text PRIMARY KEY,
  kind        text NOT NULL,
  product_id  uuid NOT NULL,
  variant_id  uuid,
  family_code text NOT NULL REFERENCES public.product_families (code),
  seq         integer NOT NULL,
  issued_at   timestamptz NOT NULL DEFAULT now(),
  issued_by   uuid,
  batch_id    uuid,
  voided_at   timestamptz,
  void_reason text,
  CONSTRAINT product_code_registry_code_product_key UNIQUE (code, product_id),
  CONSTRAINT product_code_registry_code_variant_key UNIQUE (code, variant_id),
  CONSTRAINT product_code_registry_kind_valido CHECK (kind IN ('produto', 'variante')),
  CONSTRAINT product_code_registry_kind_variante
    CHECK ((kind = 'produto' AND variant_id IS NULL) OR (kind = 'variante' AND variant_id IS NOT NULL)),
  CONSTRAINT product_code_registry_formato CHECK (
    (kind = 'produto'  AND code ~ '^[A-Z]{2,4}-[0-9]{4,6}$')
    OR (kind = 'variante' AND code ~ '^[A-Z]{2,4}-[0-9]{4,6}-[A-Z]{3}(-[A-Z0-9]{1,5})?$')
  ),
  CONSTRAINT product_code_registry_prefixo_da_familia CHECK (left(code, length(family_code) + 1) = family_code || '-'),
  CONSTRAINT product_code_registry_seq_positivo CHECK (seq BETWEEN 1 AND 999999),
  CONSTRAINT product_code_registry_seq_bate_com_codigo CHECK (
    CASE WHEN split_part(code, '-', 2) ~ '^[0-9]{1,6}$' THEN split_part(code, '-', 2)::integer = seq ELSE false END
  ),
  CONSTRAINT product_code_registry_void_junto CHECK ((voided_at IS NULL) = (void_reason IS NULL))
);
-- Um número por sigla para produto (a variante repete o seq do produto-pai).
CREATE UNIQUE INDEX product_code_registry_familia_seq_produto_key
  ON public.product_code_registry (family_code, seq) WHERE kind = 'produto';
CREATE INDEX product_code_registry_product_id_idx ON public.product_code_registry (product_id);

-- soft-delete-exempt: apelidos de busca nunca se apagam (gatilho recusa UPDATE, DELETE e TRUNCATE)
CREATE TABLE public.product_code_aliases (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products (id),
  variant_id uuid,
  alias_code text NOT NULL,
  alias_kind text NOT NULL,
  supplier_id uuid REFERENCES public.suppliers (id),
  source     text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_code_aliases_code_nao_vazio CHECK (btrim(alias_code) <> ''),
  CONSTRAINT product_code_aliases_kind_valido
    CHECK (alias_kind IN ('promo_anterior', 'promo_fundido', 'legado_ct_p', 'manual')),
  CONSTRAINT product_code_aliases_unico
    UNIQUE NULLS NOT DISTINCT (alias_code, alias_kind, product_id, variant_id)
);
CREATE INDEX product_code_aliases_code_lower_idx ON public.product_code_aliases (lower(alias_code));
CREATE INDEX product_code_aliases_code_trgm_idx
  ON public.product_code_aliases USING gin (lower(alias_code) extensions.gin_trgm_ops);
CREATE INDEX product_code_aliases_product_id_idx ON public.product_code_aliases (product_id);

-- soft-delete-exempt: trilha da exceção R1a, só inclui (gatilho recusa UPDATE, DELETE e TRUNCATE)
CREATE TABLE public.product_code_correction_log (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products (id),
  code_old   text NOT NULL,
  code_new   text NOT NULL,
  reason     text NOT NULL,
  done_by    uuid,
  done_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_code_correction_log_reason_nao_vazio CHECK (btrim(reason) <> '')
);
CREATE INDEX product_code_correction_log_product_id_idx ON public.product_code_correction_log (product_id);

-- ───────────────────────────────────────────────────────────────────────────
-- 2. Colunas novas (anuláveis, sem default: só catálogo, sem reescrita da tabela)
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.products ADD COLUMN promo_code text;
ALTER TABLE public.products
  ADD CONSTRAINT products_promo_code_formato
    CHECK (promo_code IS NULL OR promo_code ~ '^[A-Z]{2,4}-[0-9]{4,6}$'),
  ADD CONSTRAINT products_promo_code_livro_fkey
    FOREIGN KEY (promo_code, id) REFERENCES public.product_code_registry (code, product_id);
-- Sem índice único próprio em products.promo_code: a unicidade já vem do livro (code é PK e a FK composta
-- (promo_code, id) -> (code, product_id) amarra o código a um único produto). `products` está na lista de
-- tabelas grandes do preflight (E061): índice sem CONCURRENTLY é bloqueado. O índice de BUSCA por
-- products.promo_code nasce na PR de busca (PR 6), com CREATE INDEX CONCURRENTLY.

ALTER TABLE public.product_variants ADD COLUMN promo_code text;
ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_promo_code_formato
    CHECK (promo_code IS NULL OR promo_code ~ '^[A-Z]{2,4}-[0-9]{4,6}-[A-Z]{3}(-[A-Z0-9]{1,5})?$'),
  ADD CONSTRAINT product_variants_promo_code_livro_fkey
    FOREIGN KEY (promo_code, id) REFERENCES public.product_code_registry (code, variant_id);
CREATE UNIQUE INDEX product_variants_promo_code_key ON public.product_variants (promo_code) WHERE promo_code IS NOT NULL;

ALTER TABLE public.color_variations ADD COLUMN promo_abbr char(3);
ALTER TABLE public.color_variations
  ADD CONSTRAINT color_variations_promo_abbr_formato CHECK (promo_abbr IS NULL OR promo_abbr ~ '^[A-Z]{3}$');
CREATE UNIQUE INDEX color_variations_promo_abbr_key
  ON public.color_variations (organization_id, promo_abbr) WHERE promo_abbr IS NOT NULL;

-- ───────────────────────────────────────────────────────────────────────────
-- 3. Gatilhos (funções INVOKER: não leem nada que o chamador não possa ler)
-- ───────────────────────────────────────────────────────────────────────────

-- R1a: código Promo gravado não muda (exceto dentro de fn_correct_promo_code).
CREATE FUNCTION public.fn_block_promo_code_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF current_setting('app.promo_code_correction', true) = 'on' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'código Promo de % já emitido (%): não pode ser alterado; correção só por fn_correct_promo_code',
    TG_TABLE_NAME, OLD.promo_code
    USING ERRCODE = 'P0001';
END;
$$;

CREATE TRIGGER trg_products_promo_code_imutavel
  BEFORE UPDATE OF promo_code ON public.products
  FOR EACH ROW
  WHEN (OLD.promo_code IS NOT NULL AND NEW.promo_code IS DISTINCT FROM OLD.promo_code)
  EXECUTE FUNCTION public.fn_block_promo_code_change();

CREATE TRIGGER trg_product_variants_promo_code_imutavel
  BEFORE UPDATE OF promo_code ON public.product_variants
  FOR EACH ROW
  WHEN (OLD.promo_code IS NOT NULL AND NEW.promo_code IS DISTINCT FROM OLD.promo_code)
  EXECUTE FUNCTION public.fn_block_promo_code_change();

-- Tabelas só-inclusão: recusa UPDATE, DELETE e TRUNCATE (apelidos e trilha de correção).
CREATE FUNCTION public.fn_promo_code_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  RAISE EXCEPTION '% é só-inclusão: % recusado', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'P0001';
END;
$$;

CREATE TRIGGER trg_product_code_aliases_so_inclusao
  BEFORE UPDATE OR DELETE ON public.product_code_aliases
  FOR EACH ROW EXECUTE FUNCTION public.fn_promo_code_append_only();
CREATE TRIGGER trg_product_code_aliases_sem_truncate
  BEFORE TRUNCATE ON public.product_code_aliases
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_promo_code_append_only();
CREATE TRIGGER trg_product_code_correction_log_so_inclusao
  BEFORE UPDATE OR DELETE ON public.product_code_correction_log
  FOR EACH ROW EXECUTE FUNCTION public.fn_promo_code_append_only();
CREATE TRIGGER trg_product_code_correction_log_sem_truncate
  BEFORE TRUNCATE ON public.product_code_correction_log
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_promo_code_append_only();

-- Livro: recusa DELETE/TRUNCATE; UPDATE só para anular (voided_at/void_reason, uma vez).
CREATE FUNCTION public.fn_product_code_registry_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_status text;
  v_last   integer;
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'livro de códigos é só-inclusão: % recusado', TG_OP USING ERRCODE = 'P0001';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) - 'voided_at' - 'void_reason') IS DISTINCT FROM (to_jsonb(OLD) - 'voided_at' - 'void_reason') THEN
      RAISE EXCEPTION 'livro de códigos: só voided_at/void_reason podem mudar' USING ERRCODE = 'P0001';
    END IF;
    IF OLD.voided_at IS NOT NULL THEN
      RAISE EXCEPTION 'livro de códigos: código % já anulado, não muda mais', OLD.code USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  -- INSERT: só emite sigla aprovada e com número já reservado no contador.
  SELECT status INTO v_status FROM public.product_families WHERE code = NEW.family_code;
  IF v_status IS DISTINCT FROM 'aprovada' THEN
    RAISE EXCEPTION 'sigla % não está aprovada (status %): não emite', NEW.family_code, COALESCE(v_status, 'inexistente')
      USING ERRCODE = 'P0001';
  END IF;
  IF NEW.kind = 'produto' THEN
    SELECT last_seq INTO v_last FROM public.product_code_counters WHERE family_code = NEW.family_code;
    IF v_last IS NULL OR NEW.seq > v_last THEN
      RAISE EXCEPTION 'número % da sigla % não foi reservado no contador (último: %)', NEW.seq, NEW.family_code, COALESCE(v_last, 0)
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_product_code_registry_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.product_code_registry
  FOR EACH ROW EXECUTE FUNCTION public.fn_product_code_registry_guard();
CREATE TRIGGER trg_product_code_registry_sem_truncate
  BEFORE TRUNCATE ON public.product_code_registry
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_product_code_registry_guard();

-- Contador: nunca anda para trás nem fica atrás do livro; não se apaga.
CREATE FUNCTION public.fn_product_code_counter_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_max integer;
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'contador de códigos não se apaga: % recusado', TG_OP USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.family_code IS DISTINCT FROM OLD.family_code THEN
      RAISE EXCEPTION 'contador de códigos: a sigla não muda' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.last_seq < OLD.last_seq THEN
      RAISE EXCEPTION 'contador da sigla % não anda para trás (% -> %)', OLD.family_code, OLD.last_seq, NEW.last_seq
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  -- Depois da gravação (AFTER): o contador não pode ficar abaixo do maior número já no livro.
  IF TG_WHEN = 'AFTER' THEN
    SELECT COALESCE(max(seq), 0) INTO v_max
      FROM public.product_code_registry WHERE family_code = NEW.family_code AND kind = 'produto';
    IF NEW.last_seq < v_max THEN
      RAISE EXCEPTION 'contador da sigla % (%) está atrás do livro (%): recusado', NEW.family_code, NEW.last_seq, v_max
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_product_code_counters_antes
  BEFORE UPDATE OR DELETE ON public.product_code_counters
  FOR EACH ROW EXECUTE FUNCTION public.fn_product_code_counter_guard();
CREATE TRIGGER trg_product_code_counters_sem_truncate
  BEFORE TRUNCATE ON public.product_code_counters
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_product_code_counter_guard();
CREATE TRIGGER trg_product_code_counters_depois
  AFTER INSERT OR UPDATE ON public.product_code_counters
  FOR EACH ROW EXECUTE FUNCTION public.fn_product_code_counter_guard();

-- Sigla: o código (PK) não muda; só sai sigla ainda 'proposta' e sem uso (rollback da carga da PR 2).
CREATE FUNCTION public.fn_product_families_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.code IS DISTINCT FROM OLD.code THEN
      RAISE EXCEPTION 'sigla % não pode ser renomeada: sigla nunca se reaproveita', OLD.code USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'product_families: TRUNCATE recusado' USING ERRCODE = 'P0001';
  END IF;

  IF OLD.status <> 'proposta' THEN
    RAISE EXCEPTION 'sigla % já foi % : só se desativa, nunca se apaga', OLD.code, OLD.status USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.product_code_registry WHERE family_code = OLD.code)
     OR EXISTS (SELECT 1 FROM public.product_code_counters WHERE family_code = OLD.code AND last_seq > 0) THEN
    RAISE EXCEPTION 'sigla % já tem código no livro: só se desativa, nunca se apaga', OLD.code USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_product_families_guard
  BEFORE UPDATE OR DELETE ON public.product_families
  FOR EACH ROW EXECUTE FUNCTION public.fn_product_families_guard();
CREATE TRIGGER trg_product_families_sem_truncate
  BEFORE TRUNCATE ON public.product_families
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_product_families_guard();

REVOKE ALL ON FUNCTION public.fn_block_promo_code_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_promo_code_append_only() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_product_code_registry_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_product_code_counter_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_product_families_guard() FROM PUBLIC, anon, authenticated;

-- ───────────────────────────────────────────────────────────────────────────
-- 4. Única porta de correção (R1a): fn_correct_promo_code
--    Sem uso ainda: nenhuma rotina a chama e nenhum produto tem código.
-- ───────────────────────────────────────────────────────────────────────────

CREATE FUNCTION public.fn_correct_promo_code(p_product_id uuid, p_new_family text, p_reason text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_old    text;
  v_status text;
  v_seq    integer;
  v_new    text;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden: só administrador corrige código Promo' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR btrim(p_reason) = '' THEN
    RAISE EXCEPTION 'informe o motivo da correção' USING ERRCODE = '22023';
  END IF;

  SELECT promo_code INTO v_old FROM public.products WHERE id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'produto % não encontrado', p_product_id USING ERRCODE = '22023';
  END IF;
  IF v_old IS NULL THEN
    RAISE EXCEPTION 'produto % ainda não tem código Promo: não há o que corrigir (emissão é outra função)', p_product_id
      USING ERRCODE = '22023';
  END IF;

  -- D5 (aprovada): "apareceu em orçamento" = orçamento, pedido ou revista publicada.
  IF EXISTS (SELECT 1 FROM public.quote_items WHERE product_id = p_product_id)
     OR EXISTS (SELECT 1 FROM public.order_items WHERE product_id = p_product_id)
     OR EXISTS (SELECT 1 FROM public.magazine_items mi
                  JOIN public.magazines m ON m.id = mi.magazine_id
                 WHERE mi.product_id = p_product_id AND m.status = 'published') THEN
    RAISE EXCEPTION 'produto % já apareceu em orçamento, pedido ou revista publicada: código não se corrige', p_product_id
      USING ERRCODE = 'P0001';
  END IF;
  -- O código da variante carrega o do produto; corrigir o produto com variante já codificada exige corrigir as variantes.
  IF EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = p_product_id AND promo_code IS NOT NULL) THEN
    RAISE EXCEPTION 'produto % tem variantes com código Promo: corrija pela rotina de variantes', p_product_id
      USING ERRCODE = 'P0001';
  END IF;

  SELECT status INTO v_status FROM public.product_families WHERE code = p_new_family FOR SHARE;
  IF v_status IS DISTINCT FROM 'aprovada' THEN
    RAISE EXCEPTION 'sigla % não está aprovada', p_new_family USING ERRCODE = '22023';
  END IF;
  IF left(v_old, length(p_new_family) + 1) = p_new_family || '-' THEN
    RAISE EXCEPTION 'produto % já pertence à sigla %', p_product_id, p_new_family USING ERRCODE = '22023';
  END IF;

  -- Número novo pelo contador (trava a linha até o fim da transação) e conferido contra o livro.
  INSERT INTO public.product_code_counters AS c (family_code, last_seq)
  VALUES (p_new_family, 1)
  ON CONFLICT (family_code) DO UPDATE SET last_seq = c.last_seq + 1, updated_at = now()
  RETURNING last_seq INTO v_seq;
  IF v_seq <= COALESCE((SELECT max(seq) FROM public.product_code_registry
                         WHERE family_code = p_new_family AND kind = 'produto'), 0) THEN
    RAISE EXCEPTION 'contador atrás do livro (%): recusado', p_new_family USING ERRCODE = 'P0001';
  END IF;
  v_new := p_new_family || '-' || repeat('0', greatest(4 - length(v_seq::text), 0)) || v_seq::text;

  INSERT INTO public.product_code_registry (code, kind, product_id, family_code, seq, issued_by)
  VALUES (v_new, 'produto', p_product_id, p_new_family, v_seq, v_uid);

  PERFORM set_config('app.promo_code_correction', 'on', true);
  UPDATE public.products SET promo_code = v_new WHERE id = p_product_id;
  PERFORM set_config('app.promo_code_correction', 'off', true);

  UPDATE public.product_code_registry
     SET voided_at = now(), void_reason = 'corrigido por fn_correct_promo_code: ' || btrim(p_reason)
   WHERE code = v_old;
  INSERT INTO public.product_code_aliases (product_id, alias_code, alias_kind, source)
  VALUES (p_product_id, v_old, 'promo_anterior', 'fn_correct_promo_code');
  INSERT INTO public.product_code_correction_log (product_id, code_old, code_new, reason, done_by)
  VALUES (p_product_id, v_old, v_new, btrim(p_reason), v_uid);

  RETURN v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_correct_promo_code(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_correct_promo_code(uuid, text, text) TO authenticated, service_role;

-- ───────────────────────────────────────────────────────────────────────────
-- 5. GRANT + RLS + policy (nada para anon; escrita só por função SECURITY DEFINER ou service_role)
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.product_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_family_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_code_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_code_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_code_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_code_correction_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.product_families, public.product_family_rules, public.product_code_counters,
  public.product_code_registry, public.product_code_aliases, public.product_code_correction_log
  FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.product_families, public.product_family_rules, public.product_code_counters,
  public.product_code_registry, public.product_code_aliases, public.product_code_correction_log
  TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_families, public.product_family_rules TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.product_code_counters, public.product_code_registry,
  public.product_code_aliases, public.product_code_correction_log TO service_role;

CREATE POLICY product_families_select_auth ON public.product_families
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
CREATE POLICY product_family_rules_select_auth ON public.product_family_rules
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
CREATE POLICY product_code_counters_select_auth ON public.product_code_counters
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
CREATE POLICY product_code_registry_select_auth ON public.product_code_registry
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
CREATE POLICY product_code_aliases_select_auth ON public.product_code_aliases
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
CREATE POLICY product_code_correction_log_select_auth ON public.product_code_correction_log
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY product_families_all_service ON public.product_families
  TO service_role USING (true) WITH CHECK (true);
CREATE POLICY product_family_rules_all_service ON public.product_family_rules
  TO service_role USING (true) WITH CHECK (true);
CREATE POLICY product_code_counters_all_service ON public.product_code_counters
  TO service_role USING (true) WITH CHECK (true);
CREATE POLICY product_code_registry_all_service ON public.product_code_registry
  TO service_role USING (true) WITH CHECK (true);
CREATE POLICY product_code_aliases_all_service ON public.product_code_aliases
  TO service_role USING (true) WITH CHECK (true);
CREATE POLICY product_code_correction_log_all_service ON public.product_code_correction_log
  TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE public.product_families IS 'R1: siglas de família do código Promo. Só emite com status aprovada. Sigla nunca se reaproveita nem se apaga depois de aprovada.';
COMMENT ON TABLE public.product_family_rules IS 'R1: (categoria final + grupo de material) -> sigla. Carga na PR 2.';
COMMENT ON TABLE public.product_code_counters IS 'R1: último número emitido por sigla. Não anda para trás nem fica atrás do livro.';
COMMENT ON TABLE public.product_code_registry IS 'R1: livro dos códigos Promo emitidos. Só inclui; anular = voided_at/void_reason. Número queimado nunca volta.';
COMMENT ON TABLE public.product_code_aliases IS 'R1: códigos antigos que continuam achando o produto na busca. Nunca se apaga.';
COMMENT ON TABLE public.product_code_correction_log IS 'R1: trilha de fn_correct_promo_code (única exceção à imutabilidade do código Promo).';
COMMENT ON COLUMN public.products.promo_code IS 'R1: código Promo (SIGLA-0000). Imutável depois de gravado; só nasce do livro (FK composta).';
COMMENT ON COLUMN public.product_variants.promo_code IS 'R1: código Promo da variante (SIGLA-0000-COR[-TAM]). Imutável depois de gravado; só nasce do livro (FK composta).';
COMMENT ON COLUMN public.color_variations.promo_abbr IS 'R1: abreviação de 3 letras da cor Promo, única por organização. Carga na PR 2.';
