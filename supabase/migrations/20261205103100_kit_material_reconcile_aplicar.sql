-- Migration: 20261205103100_kit_material_reconcile_aplicar
-- Rollback: supabase/rollbacks/20261205103100_rollback.sql
--
-- Aplica a correcao de material das pecas de kit criada na 20261205103000
-- (aprovada pelo dono em 05/12/2026: lista 10-MATERIAL-KIT-ANTES-DEPOIS.md).
-- So mexe em pecas cujo material ainda e o padrao do tipo de peca.
--
-- Ficam de fora os 29 textos cuja traducao automatica foi corrigida na lista
-- 09-DICIONARIO-MATERIAL-A-COMPLETAR.md (ex.: "Fibra de Bambu", "PTFE", "Pedra"):
-- eles dependem de entradas novas no dicionario (PR seguinte) e, se aplicados
-- agora, ganhariam material errado.
--
-- Antes de aplicar, guarda o material de cada peca alterada em
-- public._bkp_kit_material_20261205 (usada pelo rollback).

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_kit_material_20261205 AS
WITH alvo AS (SELECT r.kit_component_id FROM public.fn_kit_material_reconcile(false, ARRAY[
    'ABS reciclável',
    'Alumínio Esmaltado',
    'Cera',
    'Corvim',
    'Couro Sintético/Fibra de Café',
    'Fibra bambu/PP',
    'Fibra de Bambu',
    'Fibra de Bambu/PP',
    'Madeira/Fibra de Carbono',
    'Metal Cromado',
    'Metal/Fibra café',
    'Natural',
    'PET reciclado',
    'PP/Fibra café',
    'PTFE',
    'PU/Fibra café',
    'Papel reciclado',
    'Papel reciclado/PLA',
    'Papelão Reciclado',
    'Papelão reciclado',
    'Pedra',
    'Pedra-sabão',
    'Plástico PS',
    'Plástico reciclado',
    'Plástico/Aço Carbono',
    'Plástico/Fibra café',
    'Plástico/Liga metálica',
    'Tecido/Metal/Madeira',
    'Variado'
  ]::text[]) r)
SELECT 'ouro'::text AS camada, c.id AS row_id, c.id AS kit_component_id,
       c.material_type_id, c.secondary_material_type_id, now() AS saved_at
  FROM public.product_kit_components c WHERE c.id IN (SELECT kit_component_id FROM alvo)
UNION ALL
SELECT 'prata', s.id, s.kit_component_id, s.material_type_id, s.secondary_material_type_id, now()
  FROM public.kit_component_padronizacao s WHERE s.kit_component_id IN (SELECT kit_component_id FROM alvo);

ALTER TABLE public._bkp_kit_material_20261205 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_kit_material_20261205 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_kit_material_20261205 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_kit_material_20261205 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_kit_material_20261205 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_kit_material_20261205 IS
  'Copia do material das pecas de kit antes da 20261205103100 (rollback). Sem acesso pelo app.';

DO $$
DECLARE v_n integer; v_bkp integer;
BEGIN
  SELECT count(*) INTO v_bkp FROM public._bkp_kit_material_20261205 WHERE camada = 'ouro';
  SELECT count(*) INTO v_n FROM public.fn_kit_material_reconcile(true, ARRAY[
    'ABS reciclável',
    'Alumínio Esmaltado',
    'Cera',
    'Corvim',
    'Couro Sintético/Fibra de Café',
    'Fibra bambu/PP',
    'Fibra de Bambu',
    'Fibra de Bambu/PP',
    'Madeira/Fibra de Carbono',
    'Metal Cromado',
    'Metal/Fibra café',
    'Natural',
    'PET reciclado',
    'PP/Fibra café',
    'PTFE',
    'PU/Fibra café',
    'Papel reciclado',
    'Papel reciclado/PLA',
    'Papelão Reciclado',
    'Papelão reciclado',
    'Pedra',
    'Pedra-sabão',
    'Plástico PS',
    'Plástico reciclado',
    'Plástico/Aço Carbono',
    'Plástico/Fibra café',
    'Plástico/Liga metálica',
    'Tecido/Metal/Madeira',
    'Variado'
  ]::text[]);
  IF v_n <> v_bkp THEN
    RAISE EXCEPTION 'Correcao aplicou % pecas, mas a copia tem %', v_n, v_bkp;
  END IF;
  RAISE NOTICE 'Material corrigido em % pecas de kit', v_n;
END $$;
