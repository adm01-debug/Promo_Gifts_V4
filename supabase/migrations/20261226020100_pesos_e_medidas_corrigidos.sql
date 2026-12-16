-- Migration: 20261226020100_pesos_e_medidas_corrigidos
-- Rollback: supabase/rollbacks/20261226020100_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026, somente leitura; lista aprovada pelo dono no chat de 16/12):
--   1. Peso da So Marcas: o de-para lia "1.212 g" com o padrao ([0-9]+) e gravava 1 g. 118 produtos.
--   2. Medida da So Marcas: dim_to_cm pegava o primeiro trecho do texto; em "Capacidade: 270 ml / Medidas: 9,5x12x8,2 cm"
--      o volume virava altura (270 cm). 21 produtos.
--   3. XBZ: 137 produtos com peso ou medida trocados no cadastro antigo; a ficha do fornecedor tem o valor certo.
--   4. SPOT: 39 produtos com peso 1 g, valor de preenchimento do fornecedor.
--
-- O QUE MUDA
--   a. fn_parse_peso_g: le peso com ponto de milhar e kg. O de-para do peso da So Marcas passa a usa-la.
--   b. fn_apply_transform, dim_to_cm (usado so pela So Marcas): pula o trecho que so traz volume.
--   c. Valores corrigidos na Prata e na Ouro; os antigos ficam em archive.pesos_medidas_20261216.
--      XBZ e SPOT ficam travados (escolha humana), para o cadastro antigo nao voltar a sobrescrever.
--      A agenda 15117G estava travada com o proprio codigo como peso (15.117 g); passa a 402 g, travada.
--      O peso so e trocado se ainda for o valor medido (guarda contra mudanca no meio do caminho).

CREATE OR REPLACE FUNCTION public.fn_parse_peso_g(p_texto text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $fn$
  SELECT CASE
           WHEN v IS NULL THEN NULL
           WHEN p_texto ~* '\d\s*kg' THEN round(v * 1000)::integer
           ELSE round(v)::integer
         END
    FROM (SELECT NULLIF(replace(regexp_replace(substring(p_texto FROM '\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?'), '\.(?=\d{3})', '', 'g'), ',', '.'), '')::numeric AS v) x;
$fn$;
REVOKE ALL ON FUNCTION public.fn_parse_peso_g(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_parse_peso_g(text) TO authenticated, service_role;

DO $mig$
DECLARE
  c_fn  constant regprocedure := 'public.fn_apply_transform(text,character varying,jsonb,character varying,character varying,uuid)'::regprocedure;
  c_troca constant text[][] := ARRAY[
    [$a$                    WHEN v_fn = 'fn_parse_capacity_ml'           THEN$a$,
     $b$                    WHEN v_fn = 'fn_parse_peso_g'                THEN v_result := public.fn_parse_peso_g(p_value)::TEXT;
                    WHEN v_fn = 'fn_parse_capacity_ml'           THEN$b$],
    [$a$                    v_dim_str := split_part(v_dim_str, '/', 1);$a$,
     $b$                    -- trecho que so traz volume ("270 ml") nao e medida: vale o primeiro com dimensao
                    v_dim_str := COALESCE(
                      (SELECT regexp_replace(btrim(t.s), '^[^:0-9]*:\s*', '')
                         FROM unnest(string_to_array(v_dim_str, '/')) WITH ORDINALITY AS t(s, o)
                        WHERE NOT (t.s ~* '\d\s*(ml|l|litros?)\M' AND t.s !~* '\d\s*[xX]\s*\d')
                        ORDER BY t.o LIMIT 1),
                      '');$b$]
  ];
  v_def text;
  i integer;
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = c_fn) <> '6bde3e1591d4f4a7e019dd0903584d41' THEN
    RAISE EXCEPTION 'deriva: fn_apply_transform vivo difere do esperado';
  END IF;
  v_def := pg_get_functiondef(c_fn);
  FOR i IN 1 .. array_length(c_troca, 1) LOOP
    IF length(v_def) - length(replace(v_def, c_troca[i][1], '')) <> length(c_troca[i][1]) THEN
      RAISE EXCEPTION 'fn_apply_transform: trecho % fora do numero esperado de ocorrencias', i;
    END IF;
    v_def := replace(v_def, c_troca[i][1], c_troca[i][2]);
  END LOOP;
  EXECUTE v_def;
END
$mig$;

UPDATE public.supplier_field_mappings
   SET transform_type = 'custom', transform_config = '{"function": "fn_parse_peso_g"}'::jsonb, updated_at = now()
 WHERE id = '9a88fcec-49c5-4ad6-a915-0aed314b72c5' AND transform_type = 'regex_extract';

CREATE TEMP TABLE _corr (sup uuid, ref text, troca_peso boolean, peso int, peso_antes int,
                         troca_medida boolean, h numeric, l numeric, c numeric, travar text[]) ON COMMIT DROP;
INSERT INTO _corr VALUES
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90619', true, 1503::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MA-05122', true, 2540::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CO-03054', true, 1780::int, 1.0::int, true, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-21543', true, 1193::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-9040K', true, 1700::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'TA-39003', true, 1632::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CO-03096', true, 1310::int, 1.0::int, true, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'ME-46373', true, 4450::int, 4.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-00354', true, 1403::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90016', true, 1065::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KB-00473', true, 1370::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90556', true, 2816::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90602', true, 2877::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90605', true, 2069::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90607', true, 1251::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90567-BCO', true, 1359::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90576', true, 1752::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-10173', true, 1212::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90596', true, 1070::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90613-BCO', true, 1085::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90602-BCO', true, 2877::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90429', true, 1254::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-9043A', true, 1095::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90575', true, 1306::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-10063', true, 1114::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90584', true, 1417::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-37003', true, 1653::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90593', true, 1845::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90594', true, 1950::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CO-03086', true, 1392::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PD-00503', true, 1382::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PD-10123', true, 1035::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PD-10133', true, 1110::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'RE-00203', true, 1018::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'TA-46003', true, 3225::int, 3.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'TE-00873', true, 1084::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'TE-01073', true, 1425::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90555', true, 2849::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-00324', true, 1120::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90059', true, 1331::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90070', true, 1441::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-21533', true, 1055::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'ME-39093', true, 2128::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90603-BCO', true, 1882::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90606', true, 2128::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90615', true, 1138::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MA-00331', true, 2040::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MA-00342', true, 2050::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90582', true, 1000::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90597', true, 1225::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90603', true, 1882::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90616', true, 1773::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MA-05021', true, 2600::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MA-05142', true, 2550::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PD-00743', true, 1121::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PV-00913', true, 1300::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-00362', true, 1350::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-18362', true, 1500::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-21663', true, 1138::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90040', true, 1769::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-00514', true, 1300::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90271', true, 1080::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-04063', true, 1122::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-04553', true, 1205::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-04183', true, 1011::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'ME-19663', true, 1113::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'ME-21343', true, 1207::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'ME-39373', true, 2552::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-12093', true, 1056::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-33153', true, 1005::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-37063', true, 1792::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MB-A4103', true, 1335::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'ME-21013', true, 1360::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'ME-21263', true, 1149::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'ME-21273', true, 1116::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'ME-39363', true, 2600::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'ME-49363', true, 2600::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'MX-21356', true, 1078::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90015', true, 1164::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90164', true, 1714::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90161', true, 1680::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90162', true, 1485::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PU-00303', true, 1012::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'PD-10353', true, 1250::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-9030A', true, 2065::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CJ-71373', true, 1219::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'TE-00883', true, 1040::int, 1.0::int, true, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'TE-00893', true, 2040::int, 2.0::int, true, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'TA-49003', true, 1632::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-00226', true, 1452::int, 1.0::int, true, 5.8::numeric, 14.5::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-00304', true, 1017::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-18342', true, 1481::int, 1.0::int, true, 15.0::numeric, 13.0::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-18342-BCO', true, 1483::int, 1.0::int, true, 15.0::numeric, 13.0::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-00314', true, 1159::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-00504', true, 1096::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'VI-18622', true, 1079::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-9036V', true, 1370::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KE-00603', true, 1326::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KE-00643', true, 1303::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-9033P', true, 1907::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90600', true, 1221::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90540', true, 1110::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90567', true, 1359::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90583', true, 1259::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-9059L', true, 1325::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90558', true, 2752::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90570', true, 1199::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90592', true, 1533::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90595', true, 1402::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90599', true, 1327::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90601', true, 1419::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90604', true, 2005::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90624', true, 1300::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-9094Q', true, 1015::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90617', true, 1819::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90618', true, 1655::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90621-BCO', true, 1448::int, 1.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-9104L', true, 2289::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CO-01271', false, NULL::int, NULL::int, true, 9.5::numeric, 12.0::numeric, 8.2::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CO-21270', false, NULL::int, NULL::int, true, 9.5::numeric, 12.0::numeric, 8.2::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CO-01270', false, NULL::int, NULL::int, true, 9.5::numeric, 12.0::numeric, 8.2::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'IS-01500', false, NULL::int, NULL::int, true, 22.8::numeric, 7.2::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'IS-01521', false, NULL::int, NULL::int, true, 24.6::numeric, 6.7::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CO-03092', false, NULL::int, NULL::int, true, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90093', false, NULL::int, NULL::int, true, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CO-03094', false, NULL::int, NULL::int, true, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CO-21271', false, NULL::int, NULL::int, true, 9.5::numeric, 12.0::numeric, 8.2::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'CO-41270', false, NULL::int, NULL::int, true, 9.5::numeric, 12.0::numeric, 8.2::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'IS-01502', false, NULL::int, NULL::int, true, 22.8::numeric, 7.2::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'KT-90094', false, NULL::int, NULL::int, true, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'IS-01501', false, NULL::int, NULL::int, true, 22.8::numeric, 7.2::numeric, NULL::numeric, ARRAY[]::text[]),
  ('841cd690-210a-422a-908c-7676828db272'::uuid, 'IS-01522', false, NULL::int, NULL::int, true, 24.6::numeric, 6.7::numeric, NULL::numeric, ARRAY[]::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15486', false, NULL::int, NULL::int, true, 19.0::numeric, 26.0::numeric, 12.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'ER143B', true, 16::int, 1600.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '08264', true, 4039::int, 31.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '09381', true, 3::int, 262.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '09398', true, 616::int, 6163.0::int, true, 39.2::numeric, 26.0::numeric, 13.3::numeric, ARRAY['height_cm','length_cm','weight_g','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '01351', true, 646::int, 20.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '09448', false, NULL::int, NULL::int, true, 43.0::numeric, 28.5::numeric, 18.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '18505', true, 33::int, 432.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '09231', true, 1791::int, 31.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '19118', false, NULL::int, NULL::int, true, 5.0::numeric, 14.6::numeric, 17.4::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '00016', true, 5::int, 14.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '07352', true, 1::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '09824P', true, 12::int, 7.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '01895', true, 805::int, 182.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '09104', true, 112::int, 12.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@13204', true, 28::int, 184.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@18510', true, 156::int, 280.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@3011D', true, 450::int, 981.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@11426', true, 8::int, 4.0::int, true, 17.5::numeric, 0.7::numeric, 2.2::numeric, ARRAY['height_cm','length_cm','weight_g','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'E@07034', true, 667::int, 432.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'ER197B', true, 9::int, 16.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '07838', true, 701::int, 426.0::int, true, 7.8::numeric, 33.0::numeric, 20.0::numeric, ARRAY['height_cm','length_cm','weight_g','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '12638', true, 7::int, 3.0::int, true, 14.2::numeric, 1.4::numeric, 3.4::numeric, ARRAY['height_cm','length_cm','weight_g','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@13132', true, 116::int, 184.0::int, true, 23.0::numeric, 4.8::numeric, 7.2::numeric, ARRAY['height_cm','length_cm','weight_g','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '07836', true, 426::int, 701.0::int, true, 7.9::numeric, 33.0::numeric, 11.0::numeric, ARRAY['height_cm','length_cm','weight_g','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '10127', true, 327::int, 187.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15503', true, 90::int, 348.0::int, true, 5.1::numeric, 5.1::numeric, 4.5::numeric, ARRAY['height_cm','length_cm','weight_g','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '008-8GB', true, 1::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '008-4GB', true, 1::int, 2.0::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15117G', true, 402::int, 15117::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '00511', false, NULL::int, NULL::int, true, 14.1::numeric, 1.6::numeric, 3.6::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '00634', false, NULL::int, NULL::int, true, 13.2::numeric, 1.4::numeric, 3.7::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '01020', false, NULL::int, NULL::int, true, 14.1::numeric, 1.5::numeric, 3.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '039-4GB', false, NULL::int, NULL::int, true, 9.0::numeric, 5.4::numeric, 0.4::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '12622', false, NULL::int, NULL::int, true, 13.5::numeric, 1.5::numeric, 4.2::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '13804A', false, NULL::int, NULL::int, true, 41.0::numeric, 43.0::numeric, 9.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '00001', false, NULL::int, NULL::int, true, 14.0::numeric, 1.5::numeric, 3.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '19195', false, NULL::int, NULL::int, true, 94.5::numeric, 13.0::numeric, NULL::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '00002', false, NULL::int, NULL::int, true, 14.0::numeric, 1.5::numeric, 3.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '01010', false, NULL::int, NULL::int, true, 14.0::numeric, 1.6::numeric, 3.7::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '00518', false, NULL::int, NULL::int, true, 14.4::numeric, 1.5::numeric, 3.6::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '053-4GB', false, NULL::int, NULL::int, true, 3.3::numeric, 2.0::numeric, NULL::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '02082N', false, NULL::int, NULL::int, true, 33.8::numeric, 24.8::numeric, 9.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '04091B', false, NULL::int, NULL::int, true, 35.0::numeric, 52.0::numeric, 21.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '05045', false, NULL::int, NULL::int, true, 69.0::numeric, 4.7::numeric, 4.7::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '07028', false, NULL::int, NULL::int, true, 11.9::numeric, 15.1::numeric, 6.6::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '10038', false, NULL::int, NULL::int, true, 21.6::numeric, 7.6::numeric, 20.3::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '14950P', false, NULL::int, NULL::int, true, 16.3::numeric, NULL::numeric, 7.9::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@02356', false, NULL::int, NULL::int, true, 12.8::numeric, 2.4::numeric, 15.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@04088B', false, NULL::int, NULL::int, true, 30.0::numeric, NULL::numeric, 6.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '09144', false, NULL::int, NULL::int, true, 48.0::numeric, 34.0::numeric, 15.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '18763A', false, NULL::int, NULL::int, true, 17.8::numeric, 9.1::numeric, NULL::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@18511', false, NULL::int, NULL::int, true, 14.1::numeric, 2.2::numeric, 15.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '14169', false, NULL::int, NULL::int, true, 19.1::numeric, 14.2::numeric, 7.1::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15272', false, NULL::int, NULL::int, true, 24.8::numeric, 7.1::numeric, 7.1::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@18632', false, NULL::int, NULL::int, true, 14.5::numeric, 4.6::numeric, 15.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '025-8GB', false, NULL::int, NULL::int, true, 8.7::numeric, 2.9::numeric, NULL::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$BRINQ05', false, NULL::int, NULL::int, true, 22.0::numeric, 16.2::numeric, 3.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@11827', false, NULL::int, NULL::int, true, 19.0::numeric, 0.7::numeric, 2.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '14970', false, NULL::int, NULL::int, true, 59.0::numeric, 37.5::numeric, 21.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@0320P', false, NULL::int, NULL::int, true, 14.5::numeric, 1.5::numeric, 3.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15483', false, NULL::int, NULL::int, true, 20.7::numeric, 14.0::numeric, 2.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15525', false, NULL::int, NULL::int, true, 5.6::numeric, 5.6::numeric, 0.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15604', false, NULL::int, NULL::int, true, 35.0::numeric, 33.5::numeric, 16.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '19247', false, NULL::int, NULL::int, true, 3.8::numeric, 16.1::numeric, 6.2::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '19288', false, NULL::int, NULL::int, true, 9.6::numeric, 7.0::numeric, NULL::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@01097F', false, NULL::int, NULL::int, true, 13.7::numeric, 1.6::numeric, NULL::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07021B', false, NULL::int, NULL::int, true, 54.2::numeric, 170.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07021D', false, NULL::int, NULL::int, true, 54.2::numeric, 170.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07021F', false, NULL::int, NULL::int, true, 54.2::numeric, 170.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07024', false, NULL::int, NULL::int, true, 54.2::numeric, 213.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$13647', false, NULL::int, NULL::int, true, 29.0::numeric, 5.0::numeric, NULL::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@14884', false, NULL::int, NULL::int, true, 10.7::numeric, 0.4::numeric, 5.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15234', false, NULL::int, NULL::int, true, 43.0::numeric, 15.2::numeric, 7.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '01090', false, NULL::int, NULL::int, true, 13.5::numeric, 1.6::numeric, 3.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '12187', false, NULL::int, NULL::int, true, 13.1::numeric, 1.2::numeric, 3.2::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '04088', false, NULL::int, NULL::int, true, 30.8::numeric, NULL::numeric, 6.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '18704', false, NULL::int, NULL::int, true, 30.6::numeric, 12.9::numeric, 8.2::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '04508B', false, NULL::int, NULL::int, true, 41.0::numeric, 31.0::numeric, 22.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '14294G', false, NULL::int, NULL::int, true, 14.9::numeric, 5.9::numeric, 10.3::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '0320P', false, NULL::int, NULL::int, true, 14.5::numeric, 1.5::numeric, 3.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '05691', false, NULL::int, NULL::int, true, 5.9::numeric, 3.3::numeric, 1.2::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '01096C', false, NULL::int, NULL::int, true, 14.2::numeric, 1.6::numeric, 2.9::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@10503P', false, NULL::int, NULL::int, true, 22.8::numeric, NULL::numeric, 5.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'ER133F', false, NULL::int, NULL::int, true, 13.2::numeric, 1.6::numeric, 4.1::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '01397A', false, NULL::int, NULL::int, true, 12.9::numeric, 3.4::numeric, 6.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '09007', false, NULL::int, NULL::int, true, 13.0::numeric, 29.0::numeric, 22.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '01095C', false, NULL::int, NULL::int, true, 14.2::numeric, 1.3::numeric, 2.9::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '12244B', false, NULL::int, NULL::int, true, 15.8::numeric, 8.9::numeric, 1.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15482', false, NULL::int, NULL::int, true, 20.8::numeric, 14.4::numeric, 2.1::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'ER133B', false, NULL::int, NULL::int, true, 13.2::numeric, 1.6::numeric, 4.1::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '01116', false, NULL::int, NULL::int, true, 24.8::numeric, 6.7::numeric, 21.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '08074', false, NULL::int, NULL::int, true, 30.0::numeric, 36.5::numeric, 16.2::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '19110', false, NULL::int, NULL::int, true, 21.0::numeric, 15.5::numeric, 2.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@04089', false, NULL::int, NULL::int, true, 32.0::numeric, NULL::numeric, 6.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@10503M', false, NULL::int, NULL::int, true, 26.0::numeric, NULL::numeric, 5.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15481', false, NULL::int, NULL::int, true, 20.8::numeric, 14.2::numeric, 2.1::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@18635', false, NULL::int, NULL::int, true, 11.5::numeric, 4.3::numeric, 15.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15438', false, NULL::int, NULL::int, true, 24.0::numeric, 7.5::numeric, NULL::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'E@09579', false, NULL::int, NULL::int, true, 8.1::numeric, 4.3::numeric, 1.1::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$PDP5001', false, NULL::int, NULL::int, true, 16.4::numeric, 53.0::numeric, 19.7::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '08013', false, NULL::int, NULL::int, true, 13.9::numeric, 6.8::numeric, 2.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15629', false, NULL::int, NULL::int, true, 20.8::numeric, 14.3::numeric, 2.2::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '14290', false, NULL::int, NULL::int, true, 44.0::numeric, 33.5::numeric, 17.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$15195', false, NULL::int, NULL::int, true, 15.5::numeric, 3.1::numeric, 8.7::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$01302', false, NULL::int, NULL::int, true, 8.8::numeric, NULL::numeric, 21.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '14950G', false, NULL::int, NULL::int, true, 16.5::numeric, NULL::numeric, 8.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '08038', false, NULL::int, NULL::int, true, 30.0::numeric, 40.0::numeric, 11.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '11786', false, NULL::int, NULL::int, true, 14.9::numeric, 1.4::numeric, 3.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '12172', false, NULL::int, NULL::int, true, 14.7::numeric, 1.5::numeric, 3.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07022D', false, NULL::int, NULL::int, true, 54.2::numeric, 180.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@15182', false, NULL::int, NULL::int, true, 16.0::numeric, 1.9::numeric, 9.3::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07022C', false, NULL::int, NULL::int, true, 54.2::numeric, 180.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$PDP5405', false, NULL::int, NULL::int, true, 16.4::numeric, 53.0::numeric, 19.7::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$PDP5004', false, NULL::int, NULL::int, true, 16.4::numeric, 53.0::numeric, 19.7::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@14550P', false, NULL::int, NULL::int, true, 15.5::numeric, 11.5::numeric, 1.6::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07023A', false, NULL::int, NULL::int, true, 54.2::numeric, 150.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07023B', false, NULL::int, NULL::int, true, 54.2::numeric, 150.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07021C', false, NULL::int, NULL::int, true, 54.2::numeric, 170.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07022B', false, NULL::int, NULL::int, true, 54.2::numeric, 180.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@13137', false, NULL::int, NULL::int, true, 24.0::numeric, 12.5::numeric, 7.2::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$07021E', false, NULL::int, NULL::int, true, 54.2::numeric, 170.0::numeric, 43.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@10503G', false, NULL::int, NULL::int, true, 31.0::numeric, NULL::numeric, 6.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P$BRINQ23', false, NULL::int, NULL::int, true, 5.3::numeric, 5.1::numeric, 12.7::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '01115', false, NULL::int, NULL::int, true, 19.7::numeric, 6.8::numeric, 21.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@14137', false, NULL::int, NULL::int, true, 11.5::numeric, 1.3::numeric, 7.2::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '15265', false, NULL::int, NULL::int, true, 12.3::numeric, 3.4::numeric, 1.5::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '09484', false, NULL::int, NULL::int, true, 46.0::numeric, 29.5::numeric, 13.9::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, 'P@18568', false, NULL::int, NULL::int, true, 12.0::numeric, 4.0::numeric, 15.0::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('d6718a29-e954-4c1b-bd84-03ea24884900'::uuid, '13919', false, NULL::int, NULL::int, true, 20.0::numeric, 15.0::numeric, 9.3::numeric, ARRAY['height_cm','length_cm','width_cm']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81101', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '38302', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '93260', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '97073', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '93254', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '97951', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '92313', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '97349', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '92353', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '97950', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '91934', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '93571', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81111', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81118', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81110', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81120', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81119', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81105', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81116', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81117', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '51102', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81113', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '81112', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '92269', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '94647', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '28040', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '93881', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '34702', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '94090', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '28048', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '92725', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '92356', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '94746', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '98311', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '99416', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '28046', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '99443', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '38250', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid, '97529', true, NULL::int, 1::int, false, NULL::numeric, NULL::numeric, NULL::numeric, ARRAY['weight_g']::text[]);

-- soft-delete-exempt: copia unica dos valores antigos, so para o desfazer, nunca recebe nem perde linha depois
CREATE TABLE IF NOT EXISTS archive.pesos_medidas_20261216 AS
SELECT 'ouro'::text AS camada, p.id, p.supplier_id, p.supplier_reference, p.weight_g, p.height_cm, p.width_cm, p.length_cm,
       p.locked_fields, now() AS guardado_em
  FROM public.products p JOIN _corr k ON k.sup = p.supplier_id AND k.ref = p.supplier_reference
UNION ALL
SELECT 'prata', s.id, s.supplier_id, s.supplier_reference, s.weight_g, s.height_cm, s.width_cm, s.length_cm, NULL, now()
  FROM public.produtos_padronizacao s JOIN _corr k ON k.sup = s.supplier_id AND k.ref = s.supplier_reference;
REVOKE ALL ON archive.pesos_medidas_20261216 FROM PUBLIC, anon, authenticated;

SELECT set_config('app.write_source', 'migration', true);
SELECT set_config('app.bulk_import_mode', 'true', true);

UPDATE public.produtos_padronizacao s
   SET weight_g  = CASE WHEN k.troca_peso   AND (s.weight_g IS NOT DISTINCT FROM k.peso_antes OR s.weight_g = 1) THEN k.peso ELSE s.weight_g END,
       height_cm = CASE WHEN k.troca_medida THEN k.h ELSE s.height_cm END,
       width_cm  = CASE WHEN k.troca_medida THEN k.l ELSE s.width_cm END,
       length_cm = CASE WHEN k.troca_medida THEN k.c ELSE s.length_cm END
  FROM _corr k
 WHERE k.sup = s.supplier_id AND k.ref = s.supplier_reference;

UPDATE public.products p
   SET weight_g  = CASE WHEN k.troca_peso AND p.weight_g IS NOT DISTINCT FROM k.peso_antes THEN k.peso ELSE p.weight_g END,
       height_cm = CASE WHEN k.troca_medida THEN k.h ELSE p.height_cm END,
       width_cm  = CASE WHEN k.troca_medida THEN k.l ELSE p.width_cm END,
       length_cm = CASE WHEN k.troca_medida THEN k.c ELSE p.length_cm END,
       locked_fields = COALESCE((SELECT array_agg(DISTINCT x) FROM unnest(COALESCE(p.locked_fields, '{}') || k.travar) x), '{}'),
       updated_at = now()
  FROM _corr k
 WHERE k.sup = p.supplier_id AND k.ref = p.supplier_reference;
