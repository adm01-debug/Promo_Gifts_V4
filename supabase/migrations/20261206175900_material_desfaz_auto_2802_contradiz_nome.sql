-- Migration: 20261206175900_material_desfaz_auto_2802_contradiz_nome
-- Rollback: supabase/rollbacks/20261206175900_rollback.sql
--
-- Desfaz o preenchimento "Auto" de 28/02/2026 nos produtos em que o NOME contradiz o material
-- que ele deixou ligado. Naquele dia um preenchimento automático desligou os materiais de 175
-- produtos ativos e ligou um material só, com nota "Auto", a 100%. Em vários o material escolhido
-- é o errado, por exemplo (cópia de 02/12):
--   GA4500 "Garrafa plástica"            -> Metal Genérico   (desligou Plástico Genérico)
--   CA0150 "Caneca plástica PP"          -> Aço Inox         (desligou Plástico/PP)
--   GA7600 "Garrafa em alumínio"         -> Aço Inox         (desligou Alumínio)
--   CB12948P "Caneta bambu"              -> Metal Genérico   (desligou Bambu)
--   BTN001 "Sacola TNT"                  -> Poliéster        (desligou TNT)
--   MV600 "Mala de bordo em plástico ABS"-> Metal Genérico   (desligou ABS)
-- A técnica de gravação é escolhida pelo material; com o material errado o produto recebe a
-- técnica de outro material.
--
-- Regra (só os casos claros; o resto fica para decisão, ver 13-O-QUE-FOI-DEFINIDO.md):
--   o nome cita um material desligado em 28/02, não cita nenhum material ligado, e nenhum
--   material ligado é do mesmo grupo do citado (assim "Caneta metálica" que ficou Alumínio no
--   lugar de Metal Genérico NÃO volta: ali o Auto só refinou).
--   Fora: kits (regra dos kits), produtos que citam borossilicato (20261206175000) e
--   "porta cartão" (cartão ali não é material).
-- Ação: desliga o(s) material(is) "Auto" e religa os desligados em 28/02, com os percentuais
-- que tinham. Cópia em public._bkp_material_auto2802_20261206 para o rollback.

CREATE TEMP TABLE _kw (slug text PRIMARY KEY, rx text NOT NULL) ON COMMIT DROP;
INSERT INTO _kw VALUES
 ('abs-acrilonitrila-butadieno-estireno', '\mabs\M'), ('aco-inox', '\m(aco|inox)'), ('algodao', 'algodao'),
 ('aluminio', 'alumin'), ('bambu', 'bambu'), ('cartao', '(\mcartao\M|\mpapel\M|papelao)'), ('cortica', 'cortica'),
 ('couro|sintetico|ecologico', '(couro|\mpu\M|sintetico)'), ('eva-acetato-de-vinila', '\meva\M'), ('kraft', 'kraft'),
 ('madeira', 'madeira'), ('metal|generico', 'metal'), ('nylon', 'nylon'), ('plastico-pet', '(\mpet\M|plastic)'),
 ('plastico-rpet', '\mrpet\M'), ('plastico|generico', 'plastic'), ('policarbonato', 'policarbonato'),
 ('poliester', 'poliester'), ('polipropileno-pp', '(\mpp\M|polipropileno)'), ('pvc-flexivel', '\mpvc\M'),
 ('pvc-policloreto-de-vinila', '\mpvc\M'), ('pvc-rigido', '\mpvc\M'), ('pvc|flocado|veludo', '(\mpvc\M|veludo)'),
 ('tnt-nowen', '\mtnt\M'), ('vidro', 'vidro'), ('vidro-borossilicado', '(vidro|borossilic|borosilic)');

CREATE TEMP TABLE _mat ON COMMIT DROP AS
SELECT pm.id, pm.product_id, pm.is_active, pm.notes, pm.updated_at, mt.slug, mg.slug AS grp,
       lower(extensions.unaccent(p.name)) AS t, k.rx
  FROM public.product_materials pm
  JOIN public.products p ON p.id = pm.product_id AND p.is_active
  JOIN public.material_types mt ON mt.id = pm.material_id
  LEFT JOIN public.material_groups mg ON mg.id = mt.group_id
  LEFT JOIN _kw k ON k.slug = mt.slug;

CREATE TEMP TABLE _alvo_auto ON COMMIT DROP AS
SELECT d.product_id
  FROM _mat d
 WHERE NOT d.is_active AND d.updated_at::date = DATE '2026-02-28'
   AND d.rx IS NOT NULL AND d.t ~ d.rx
   AND d.t !~ '^\s*kit\M' AND d.t !~ '(borossilic|borosilic)' AND d.t !~ 'porta[ -]?cart'
   AND EXISTS (SELECT 1 FROM _mat a WHERE a.product_id = d.product_id AND a.is_active AND a.notes ILIKE 'auto%')
   AND NOT EXISTS (SELECT 1 FROM _mat a WHERE a.product_id = d.product_id AND a.is_active
                      AND ((a.rx IS NOT NULL AND a.t ~ a.rx) OR a.grp IS NOT DISTINCT FROM d.grp))
 GROUP BY d.product_id;

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_material_auto2802_20261206 AS
SELECT pm.id, pm.product_id, pm.material_id, pm.part, pm.percentage, pm.sort_order, pm.is_active,
       pm.notes, now() AS saved_at
  FROM public.product_materials pm
  JOIN _alvo_auto a ON a.product_id = pm.product_id;

ALTER TABLE public._bkp_material_auto2802_20261206 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_material_auto2802_20261206 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_material_auto2802_20261206 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_material_auto2802_20261206 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_material_auto2802_20261206 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_material_auto2802_20261206 IS
  'Copia dos materiais dos produtos em que o "Auto" de 28/02/2026 contradiz o nome, antes da 20261206175900 (rollback). Sem acesso pelo app.';

-- 1. Desliga o material "Auto" (primeiro, para o gatilho de percentuais não somar os dois)
UPDATE public.product_materials pm
   SET is_active = false, updated_at = now(),
       notes = concat_ws(' · ', NULLIF(pm.notes, ''), 'desligado: nome do produto contradiz (20261206175900)')
  FROM _alvo_auto a
 WHERE pm.product_id = a.product_id AND pm.is_active AND pm.notes ILIKE 'auto%';

-- 2. Religa os materiais desligados em 28/02
UPDATE public.product_materials pm
   SET is_active = true, updated_at = now(),
       notes = concat_ws(' · ', NULLIF(pm.notes, ''), 'religado: desfaz o Auto de 28/02 (20261206175900)')
  FROM _alvo_auto a
 WHERE pm.product_id = a.product_id AND NOT pm.is_active
   AND pm.updated_at::date = DATE '2026-02-28';

DO $$
DECLARE v_alvo integer; v_off integer; v_on integer; v_sem integer;
BEGIN
  SELECT count(*) INTO v_alvo FROM _alvo_auto;
  SELECT count(*) INTO v_off FROM public.product_materials WHERE notes LIKE '%desligado: nome do produto contradiz (20261206175900)%';
  SELECT count(*) INTO v_on FROM public.product_materials WHERE notes LIKE '%religado: desfaz o Auto de 28/02 (20261206175900)%';
  SELECT count(*) INTO v_sem FROM _alvo_auto a
   WHERE NOT EXISTS (SELECT 1 FROM public.product_materials pm WHERE pm.product_id = a.product_id AND pm.is_active);
  IF v_sem > 0 THEN
    RAISE EXCEPTION 'Auto 28/02: % produto(s) ficariam sem material ligado', v_sem;
  END IF;
  RAISE NOTICE 'Auto 28/02 desfeito: % produtos; % materiais Auto desligados; % materiais religados',
    v_alvo, v_off, v_on;
END $$;
