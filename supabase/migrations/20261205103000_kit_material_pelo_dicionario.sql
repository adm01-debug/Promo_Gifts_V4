-- Migration: 20261205103000_kit_material_pelo_dicionario
-- Rollback: supabase/rollbacks/20261205103000_rollback.sql
--
-- Causa (medida na copia local de 02/12/2026):
--   O material das pecas de kit (product_kit_components.material_type_id) vem do
--   PADRAO DO TIPO de peca (kit_component_types.default_material_type_id), via
--   fn_pkc_auto_inherit_material / fn_kit_material_quick_propagate. O texto que o
--   fornecedor manda (product_kit_components.material) nunca passa pelo dicionario
--   (supplier_materials -> material_equivalences). Resultado: 3.176 de 3.218 pecas
--   com material = padrao do tipo; 1.083 delas o dicionario traduz para OUTRO
--   material (ex.: colher de bambu como "Aco Inox", copo de vidro como "Plastico
--   Generico"). A tecnica de gravacao depende do material (R9.7b).
--
-- Correcao (termina e liga a arquitetura que ja existe, sem tabela nova):
--   1. fn_kit_material_resolve(texto, fornecedor): separa o texto com
--      fn_split_materials; cada parte vai ao dicionario (fornecedor do kit primeiro)
--      e, se nao achar, a fn_find_material_type_id. Devolve principal + secundario.
--   2. fn_pkc_auto_inherit_material passa a usar o dicionario ANTES do padrao do
--      tipo; o gatilho tambem dispara quando o texto `material` muda.
--   3. fn_kit_material_reconcile(p_apply, p_excluir_textos): lista (p_apply=false) ou aplica
--      (p_apply=true) a correcao nas pecas cujo material ainda e o padrao do tipo
--      (nao mexe em material escolhido a mao). Aplica no ouro e na prata.
--      Peca de dois materiais: se o material atual e uma das partes, ele continua
--      principal e a outra parte vira secundaria (faca "Madeira/Inox" segue Aco Inox).
--      Esta migration NAO aplica nada: a aplicacao e outra etapa, com aprovacao.

CREATE OR REPLACE FUNCTION public.fn_kit_material_resolve(p_text text, p_supplier_id uuid)
RETURNS TABLE(material_type_id uuid, secondary_material_type_id uuid)
LANGUAGE sql STABLE
SET search_path TO 'public'
AS $$
  WITH partes AS (
    SELECT sp.sort_order,
           COALESCE(
             (SELECT e.promo_type_id
                FROM supplier_materials sm
                JOIN material_equivalences e ON e.supplier_material_id = sm.id
               WHERE lower(trim(sm.api_material_name)) = lower(trim(sp.material_part))
                 AND e.promo_type_id IS NOT NULL
               ORDER BY (sm.supplier_id = p_supplier_id) DESC NULLS LAST, e.confidence_score DESC NULLS LAST
               LIMIT 1),
             fn_find_material_type_id(sp.material_part)) AS tipo
      FROM fn_split_materials(p_text) sp
  ), uteis AS (
    SELECT tipo, row_number() OVER (ORDER BY min(sort_order)) AS n
      FROM partes WHERE tipo IS NOT NULL GROUP BY tipo
  )
  SELECT (SELECT tipo FROM uteis WHERE n = 1), (SELECT tipo FROM uteis WHERE n = 2)
   WHERE EXISTS (SELECT 1 FROM uteis);
$$;

CREATE OR REPLACE FUNCTION public.fn_pkc_auto_inherit_material()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_new_material UUID;
  v_new_secondary UUID;
  v_old_default_material UUID;
  v_dic_material UUID;
  v_dic_secondary UUID;
  v_supplier UUID;
BEGIN
  -- 1) Texto do fornecedor pelo dicionario (novo). Vale no INSERT e quando o
  --    texto muda, mas so se ninguem escolheu o material a mao nesta operacao.
  IF COALESCE(trim(NEW.material), '') <> ''
     AND (TG_OP = 'INSERT' OR NEW.material IS DISTINCT FROM OLD.material)
     AND (TG_OP = 'INSERT' OR NEW.material_type_id IS NOT DISTINCT FROM OLD.material_type_id)
  THEN
    SELECT p.supplier_id INTO v_supplier FROM products p WHERE p.id = NEW.kit_product_id;
    SELECT r.material_type_id, r.secondary_material_type_id
      INTO v_dic_material, v_dic_secondary
      FROM fn_kit_material_resolve(NEW.material, v_supplier) r;
    IF v_dic_material IS NOT NULL THEN
      IF TG_OP = 'INSERT' AND NEW.material_type_id IS NOT NULL THEN
        NULL; -- material informado explicitamente no INSERT: respeita
      ELSE
        -- Peca de dois materiais: se o material atual (ou o padrao do tipo) e uma
        -- das partes, ele continua principal (ex.: faca "Madeira/Inox" = Aco Inox
        -- + Madeira), e a outra parte vira secundaria.
        SELECT COALESCE(NEW.material_type_id, k.default_material_type_id) INTO v_new_material
          FROM (SELECT 1) x LEFT JOIN kit_component_types k ON k.code = NEW.component_type_code;
        IF v_dic_secondary IS NOT NULL AND v_dic_secondary = v_new_material THEN
          v_dic_secondary := v_dic_material;
          v_dic_material := v_new_material;
        END IF;
        NEW.material_type_id := v_dic_material;
        NEW.secondary_material_type_id := COALESCE(v_dic_secondary, NEW.secondary_material_type_id);
        RETURN NEW;
      END IF;
    END IF;
  END IF;

  -- 2) Comportamento anterior: padrao do tipo de peca.
  IF NEW.component_type_code IS NOT NULL THEN
    SELECT default_material_type_id, secondary_material_type_id
      INTO v_new_material, v_new_secondary
      FROM kit_component_types
     WHERE code = NEW.component_type_code;

    IF NEW.material_type_id IS NULL THEN
      NEW.material_type_id := v_new_material;
      IF NEW.secondary_material_type_id IS NULL THEN
        NEW.secondary_material_type_id := v_new_secondary;
      END IF;
    ELSIF TG_OP = 'UPDATE'
      AND OLD.component_type_code IS DISTINCT FROM NEW.component_type_code
    THEN
      SELECT default_material_type_id INTO v_old_default_material
        FROM kit_component_types WHERE code = OLD.component_type_code;
      IF NEW.material_type_id = v_old_default_material THEN
        NEW.material_type_id := v_new_material;
        IF NEW.secondary_material_type_id IS NULL OR NEW.secondary_material_type_id = v_old_default_material THEN
          NEW.secondary_material_type_id := v_new_secondary;
        END IF;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_pkc_auto_inherit_material ON public.product_kit_components;
CREATE TRIGGER trg_pkc_auto_inherit_material
  BEFORE INSERT OR UPDATE OF component_type_code, material ON public.product_kit_components
  FOR EACH ROW EXECUTE FUNCTION public.fn_pkc_auto_inherit_material();

CREATE OR REPLACE FUNCTION public.fn_kit_material_reconcile(p_apply boolean DEFAULT false,
                                                            p_excluir_textos text[] DEFAULT NULL)
RETURNS TABLE(kit_component_id uuid, tipo text, texto text,
              antes text, depois text, antes_secundario text, depois_secundario text)
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS _kit_mat_rec ON COMMIT DROP AS
  SELECT c.id, c.component_type_code::text AS tipo, c.material::text AS texto,
         c.material_type_id AS antes_id,
         CASE WHEN r.secondary_material_type_id = c.material_type_id THEN c.material_type_id
              ELSE r.material_type_id END AS depois_id,
         c.secondary_material_type_id AS antes2_id,
         CASE WHEN r.secondary_material_type_id = c.material_type_id THEN r.material_type_id
              ELSE COALESCE(r.secondary_material_type_id, c.secondary_material_type_id) END AS depois2_id
    FROM product_kit_components c
    JOIN products p ON p.id = c.kit_product_id
    LEFT JOIN kit_component_types k ON k.code = c.component_type_code
    CROSS JOIN LATERAL fn_kit_material_resolve(c.material, p.supplier_id) r
   WHERE NOT c.is_packaging
     AND COALESCE(trim(c.material), '') <> ''
     -- textos cuja traducao ainda depende de entrada nova no dicionario
     AND NOT (lower(trim(c.material)) = ANY (SELECT lower(trim(t)) FROM unnest(COALESCE(p_excluir_textos, '{}'::text[])) t))
     AND r.material_type_id IS NOT NULL
     -- so pecas que ainda estao com o padrao do tipo (ou sem material)
     AND (c.material_type_id IS NULL OR c.material_type_id = k.default_material_type_id)
     AND ((CASE WHEN r.secondary_material_type_id = c.material_type_id THEN c.material_type_id
                ELSE r.material_type_id END) IS DISTINCT FROM c.material_type_id
          OR (CASE WHEN r.secondary_material_type_id = c.material_type_id THEN r.material_type_id
                ELSE COALESCE(r.secondary_material_type_id, c.secondary_material_type_id) END)
             IS DISTINCT FROM c.secondary_material_type_id)
     -- dicionario generico nao rebaixa material especifico do mesmo grupo
     AND NOT EXISTS (
       SELECT 1 FROM material_types novo JOIN material_types atual ON atual.id = c.material_type_id
        WHERE novo.id = r.material_type_id AND novo.slug LIKE '%generico%'
          AND novo.group_id = atual.group_id AND r.secondary_material_type_id IS NULL);

  IF p_apply THEN
    UPDATE product_kit_components c
       SET material_type_id = x.depois_id, secondary_material_type_id = x.depois2_id,
           updated_at = now()
      FROM _kit_mat_rec x WHERE c.id = x.id;
    UPDATE kit_component_padronizacao s
       SET material_type_id = x.depois_id, secondary_material_type_id = x.depois2_id, updated_at = now()
      FROM _kit_mat_rec x WHERE s.kit_component_id = x.id;
  END IF;

  RETURN QUERY
  SELECT x.id, x.tipo, x.texto, a.name::text, d.name::text, a2.name::text, d2.name::text
    FROM _kit_mat_rec x
    LEFT JOIN material_types a ON a.id = x.antes_id
    LEFT JOIN material_types d ON d.id = x.depois_id
    LEFT JOIN material_types a2 ON a2.id = x.antes2_id
    LEFT JOIN material_types d2 ON d2.id = x.depois2_id
   ORDER BY x.tipo, x.texto;
  DROP TABLE IF EXISTS _kit_mat_rec;
END;
$function$;

-- Funcoes internas: nao expor para o frontend.
REVOKE ALL ON FUNCTION public.fn_kit_material_resolve(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_kit_material_reconcile(boolean, text[]) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_kit_material_resolve(text, uuid) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_kit_material_reconcile(boolean, text[]) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_kit_material_resolve(text, uuid) FROM authenticated;
    REVOKE ALL ON FUNCTION public.fn_kit_material_reconcile(boolean, text[]) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_kit_material_resolve(text, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_kit_material_reconcile(boolean, text[]) TO service_role;
  END IF;
END $$;
