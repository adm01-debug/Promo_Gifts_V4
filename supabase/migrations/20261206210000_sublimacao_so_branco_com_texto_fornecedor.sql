-- Migration: 20261206210000_sublimacao_so_branco_com_texto_fornecedor
-- Rollback: supabase/rollbacks/20261206210000_rollback.sql
--
-- Regra do dono (06/12/2026, item 13 do plano / R9.8): "sublimação só na cor branca, e ou vem
-- escrito do fornecedor que aceita sublimação, ou o ajuste fino é feito à mão, produto por produto".
--
-- Hoje a sublimação (técnicas SUBL-*) chegou por cópia da categoria: na cópia de 02/12, 240 produtos
-- ativos têm sublimação; só 2 deles dizem no texto do fornecedor que aceitam sublimação E têm
-- variação branca (14764N "Sacola sublimática poliéster PET" e 14767 "Sacochila sublimática").
--
-- Esta migration DESLIGA (não apaga) a sublimação de todo produto ativo que não cumpre as duas
-- condições:
--   1. nome ou descrição do fornecedor cita sublimação ("sublim...");
--   2. tem ao menos uma variação ativa na cor branca.
-- Quem não cumpre e de fato aceita: religar à mão no cadastro (aba Gravação), produto por produto.
-- Peças de kit não têm sublimação (0 na cópia de 02/12).
-- A restrição "só a variação branca" no orçamento é código (fica para a próxima etapa).
-- Cópia em public._bkp_sublimacao_20261206 para o rollback.

CREATE TEMP TABLE _alvo_subl ON COMMIT DROP AS
SELECT p.id AS product_id
  FROM public.products p
 WHERE p.is_active
   AND EXISTS (SELECT 1 FROM public.print_area_techniques pat
                 JOIN public.tabela_preco_gravacao_oficial t ON t.id = pat.tabela_preco_id
                WHERE pat.product_id = p.id AND pat.is_active AND t.codigo ~ '^SUBL')
   AND NOT (
         lower(p.name || ' ' || COALESCE(p.description, '')) ~ 'sublim'
     AND EXISTS (SELECT 1 FROM public.product_variants v
                  WHERE v.product_id = p.id AND COALESCE(v.is_active, true)
                    AND lower(COALESCE(v.color_name, '')) ~ '^\s*branc')
   );

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_sublimacao_20261206 AS
SELECT pat.id, pat.product_id, pat.tabela_preco_id, pat.is_active, pat.notes, now() AS saved_at
  FROM public.print_area_techniques pat
  JOIN public.tabela_preco_gravacao_oficial t ON t.id = pat.tabela_preco_id
  JOIN _alvo_subl a ON a.product_id = pat.product_id
 WHERE pat.is_active AND t.codigo ~ '^SUBL';

ALTER TABLE public._bkp_sublimacao_20261206 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_sublimacao_20261206 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_sublimacao_20261206 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_sublimacao_20261206 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_sublimacao_20261206 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_sublimacao_20261206 IS
  'Copia das tecnicas de sublimacao desligadas pela 20261206210000 (regra: so branco e com texto do fornecedor). Rollback. Sem acesso pelo app.';

UPDATE public.print_area_techniques pat
   SET is_active = false, updated_at = now(),
       notes = concat_ws(' · ', NULLIF(pat.notes, ''),
                         'sublimacao desligada: so branco e com texto do fornecedor (20261206210000)')
  FROM public._bkp_sublimacao_20261206 b
 WHERE pat.id = b.id;

DO $$
DECLARE v_prod integer; v_tec integer; v_ficam integer;
BEGIN
  SELECT count(*) INTO v_prod FROM _alvo_subl;
  SELECT count(*) INTO v_tec FROM public._bkp_sublimacao_20261206;
  SELECT count(DISTINCT pat.product_id) INTO v_ficam
    FROM public.print_area_techniques pat JOIN public.tabela_preco_gravacao_oficial t ON t.id = pat.tabela_preco_id
    JOIN public.products p ON p.id = pat.product_id AND p.is_active
   WHERE pat.is_active AND t.codigo ~ '^SUBL';
  RAISE NOTICE 'Sublimacao: desligada em % produtos (% tecnicas); continua em % produtos (branco + texto do fornecedor)',
    v_prod, v_tec, v_ficam;
END $$;
