-- Rollback: supabase/rollbacks/20261209050003_rollback.sql
-- Permite ao admin cadastrar/editar o de-para "texto bruto do fornecedor -> propriedade" pela tela
-- (aba Fornecedores > Mapeamento de propriedades) via fn_add_supplier_mapping.
--
-- Medido em 2026-12-09: supplier_property_mappings (89 linhas: 88brindes 13, asia 73, somarcas 3) tinha só
-- a policy auth_read_supplier_property_mappings (SELECT); com RLS ligado, o INSERT/UPDATE de
-- fn_add_supplier_mapping (SECURITY INVOKER) falhava para qualquer authenticated, e a função tinha EXECUTE
-- para anon. Sem policy de DELETE: desativar é UPDATE active = false, nunca apagar.
--   1) policies INSERT e UPDATE restritas a is_admin_or_above;
--   2) REVOKE EXECUTE de PUBLIC/anon em fn_add_supplier_mapping (authenticated e service_role mantêm);
--   3) fn_add_supplier_mapping passa a reativar (active = TRUE) um padrão desativado pela tela quando o
--      mesmo (supplier_code, raw_pattern) é cadastrado de novo; antes o upsert deixava active como estava
--      e o padrão desativado continuava invisível para fn_get_supplier_mappings e para a extração.
--      Resto do corpo idêntico ao de produção (SECURITY INVOKER, search_path public).

CREATE OR REPLACE FUNCTION public.fn_add_supplier_mapping(
  p_supplier_code text,
  p_raw_pattern text,
  p_property_code text,
  p_priority integer DEFAULT 80,
  p_notes text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
    v_id UUID;
BEGIN
    INSERT INTO supplier_property_mappings (
        supplier_code,
        raw_pattern,
        property_code,
        priority,
        notes
    ) VALUES (
        p_supplier_code,
        p_raw_pattern,
        p_property_code,
        p_priority,
        p_notes
    )
    ON CONFLICT (supplier_code, raw_pattern)
    DO UPDATE SET
        property_code = EXCLUDED.property_code,
        priority = EXCLUDED.priority,
        notes = EXCLUDED.notes,
        active = TRUE,
        updated_at = NOW()
    RETURNING id INTO v_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'id', v_id,
        'supplier_code', p_supplier_code,
        'pattern', p_raw_pattern,
        'property_code', p_property_code
    );
END;
$function$;

DROP POLICY IF EXISTS admin_insert_supplier_property_mappings ON public.supplier_property_mappings;
CREATE POLICY admin_insert_supplier_property_mappings ON public.supplier_property_mappings
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS admin_update_supplier_property_mappings ON public.supplier_property_mappings;
CREATE POLICY admin_update_supplier_property_mappings ON public.supplier_property_mappings
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));

REVOKE ALL ON FUNCTION public.fn_add_supplier_mapping(text, text, text, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_add_supplier_mapping(text, text, text, integer, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_add_supplier_mapping(text, text, text, integer, text) TO authenticated, service_role;
