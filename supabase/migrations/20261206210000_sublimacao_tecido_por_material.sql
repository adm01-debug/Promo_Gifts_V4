-- Migration: 20261206210000_sublimacao_tecido_por_material
-- Rollback: supabase/rollbacks/20261206210000_rollback.sql
--
-- Item 13 do plano de padronização, regra R9.8 (aprovada em 04/12/2026): no TECIDO a sublimação
-- depende do material. Poliéster aceita; algodão, juta e TNT não seguram a tinta.
-- Hoje a sublimação (SUBL-*) chegou por cópia da categoria: na cópia de 02/12, 240 produtos ativos
-- têm sublimação, e 48 deles são de algodão, juta ou TNT sem nenhum poliéster (ex.: bolsas
-- térmicas de algodão, sacolas de TNT).
--
-- Esta migration desliga (não apaga) as técnicas de sublimação desses produtos:
--   tem material ligado algodão, juta, TNT ou TNT laminado
--   E não tem nenhum material ligado da família poliéster (poliéster, rPET, microfibra).
-- Fica para decisão do dono (não mexe): nylon, oxford, feltro, PVC e produtos sem material de tecido.
-- Cópia em public._bkp_sublimacao_tecido_20261206 para o rollback.

CREATE TEMP TABLE _alvo_subl ON COMMIT DROP AS
SELECT p.id AS product_id
  FROM public.products p
 WHERE p.is_active
   AND EXISTS (SELECT 1 FROM public.print_area_techniques pat
                 JOIN public.tabela_preco_gravacao_oficial t ON t.id = pat.tabela_preco_id
                WHERE pat.product_id = p.id AND pat.is_active AND t.codigo ~ '^SUBL')
   AND EXISTS (SELECT 1 FROM public.product_materials pm JOIN public.material_types mt ON mt.id = pm.material_id
                WHERE pm.product_id = p.id AND COALESCE(pm.is_active, true)
                  AND mt.slug IN ('algodao', 'juta', 'tnt-nowen', 'tnt-nowen-laminado'))
   AND NOT EXISTS (SELECT 1 FROM public.product_materials pm JOIN public.material_types mt ON mt.id = pm.material_id
                    WHERE pm.product_id = p.id AND COALESCE(pm.is_active, true)
                      AND mt.slug ~ '(poliester|rpet|microfibra)');

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_sublimacao_tecido_20261206 AS
SELECT pat.id, pat.product_id, pat.tabela_preco_id, pat.is_active, pat.notes, now() AS saved_at
  FROM public.print_area_techniques pat
  JOIN public.tabela_preco_gravacao_oficial t ON t.id = pat.tabela_preco_id
  JOIN _alvo_subl a ON a.product_id = pat.product_id
 WHERE pat.is_active AND t.codigo ~ '^SUBL';

ALTER TABLE public._bkp_sublimacao_tecido_20261206 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_sublimacao_tecido_20261206 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_sublimacao_tecido_20261206 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_sublimacao_tecido_20261206 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_sublimacao_tecido_20261206 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_sublimacao_tecido_20261206 IS
  'Copia das tecnicas de sublimacao desligadas pela 20261206210000 (tecido de algodao, juta ou TNT sem poliester). Rollback. Sem acesso pelo app.';

UPDATE public.print_area_techniques pat
   SET is_active = false, updated_at = now(),
       notes = concat_ws(' · ', NULLIF(pat.notes, ''), 'sublimacao desligada: tecido sem poliester (R9.8, 20261206210000)')
  FROM public._bkp_sublimacao_tecido_20261206 b
 WHERE pat.id = b.id;

DO $$
DECLARE v_prod integer; v_tec integer; v_resta integer;
BEGIN
  SELECT count(*) INTO v_prod FROM _alvo_subl;
  SELECT count(*) INTO v_tec FROM public._bkp_sublimacao_tecido_20261206;
  SELECT count(*) INTO v_resta
    FROM public.print_area_techniques pat JOIN public.tabela_preco_gravacao_oficial t ON t.id = pat.tabela_preco_id
    JOIN _alvo_subl a ON a.product_id = pat.product_id
   WHERE pat.is_active AND t.codigo ~ '^SUBL';
  IF v_resta > 0 THEN
    RAISE EXCEPTION 'Sublimacao em tecido: % tecnica(s) ainda ligadas nos produtos do alvo', v_resta;
  END IF;
  RAISE NOTICE 'Sublimacao em tecido sem poliester: % produtos; % tecnicas desligadas', v_prod, v_tec;
END $$;
