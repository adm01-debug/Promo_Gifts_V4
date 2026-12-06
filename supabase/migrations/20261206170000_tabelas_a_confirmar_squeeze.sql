-- Migration: 20261206170000_tabelas_a_confirmar_squeeze
-- Rollback: supabase/rollbacks/20261206170000_rollback.sql
--
-- Cria, DESLIGADAS e sem preco ("a confirmar com a producao", R10), as tabelas de gravacao
-- que o modelo aprovado de Squeeze | Garrafas usa e que ainda nao existem:
-- - Serigrafia epoxi no vidro, plana e 360 (variante aprovada em 04/12/2026, 3c-A);
-- - Jato de areia no vidro, plano e 360 (tecnica-mae criada na 20261205160000, R8c);
-- - Serigrafia em ceramica, em bambu/madeira e em silicone com tinta especial
--   (decisao do dono em 06/12/2026 para garrafas desses materiais).
-- Tabela desligada aparece como "a confirmar com a producao" no orcamento (20261205180000).
-- Ao ter preco, a producao preenche os valores e liga a tabela (ativo = true).
-- Fonte: _docs/Promo_Gifts_V4/analise-padronizacao-2026-12-03/02-MODELOS-DE-GRAVACAO.md e
-- 13-O-QUE-FOI-DEFINIDO.md (secao 10).

INSERT INTO public.tabela_preco_gravacao_oficial
  (codigo_tabela, nome, descricao, codigo_curto, grupo_tecnica, ativo,
   cobra_por_cor, max_cores, custo_setup, custo_manuseio, markup_percent, ordem_exibicao,
   opcoes_modificadores)
SELECT v.codigo, v.nome, v.descricao, v.curto, v.grupo, false,
       v.por_cor, v.max_cores, 0, 0, 115, v.ordem,
       jsonb_build_object('materiais_aplicaveis', v.materiais,
                          'a_confirmar', 'Sem preco: a producao informa (R10). Criada na 20261206170000.')
  FROM (VALUES
    ('SERIEPOXI-PL-01', 'Serigrafia Epóxi | Vidro | Plana', 'Serigrafia com tinta epóxi (Seriepóxi) em vidro, área plana', 'SEP', 'SERIGRAFIA', true, 3, 93, '["vidro", "vidro-borossilicado"]'::jsonb),
    ('SERIEPOXI-CIL-01', 'Serigrafia Epóxi | Vidro | 360°', 'Serigrafia com tinta epóxi (Seriepóxi) em vidro, volta inteira', 'SEC', 'SERIGRAFIA', true, 3, 94, '["vidro", "vidro-borossilicado"]'::jsonb),
    ('JATO-PL-01', 'Jato de Areia | Vidro | Plano', 'Jateamento abrasivo em vidro, área plana', 'JAP', 'JATO_AREIA', false, 1, 95, '["vidro", "vidro-borossilicado"]'::jsonb),
    ('JATO-CIL-01', 'Jato de Areia | Vidro | 360°', 'Jateamento abrasivo em vidro, volta inteira', 'JAC', 'JATO_AREIA', false, 1, 96, '["vidro", "vidro-borossilicado"]'::jsonb),
    ('SERI-CER-01', 'Serigrafia | Cerâmica', 'Serigrafia em garrafa de cerâmica', 'SCE', 'SERIGRAFIA', true, 3, 97, '["ceramica", "porcelana"]'::jsonb),
    ('SERI-MAD-01', 'Serigrafia | Bambu / Madeira', 'Serigrafia em garrafa de bambu ou madeira', 'SMD', 'SERIGRAFIA', true, 3, 98, '["bambu", "madeira", "mdf"]'::jsonb),
    ('SERI-SIL-01', 'Serigrafia | Silicone (tinta especial)', 'Serigrafia com tinta especial para silicone', 'SSI', 'SERIGRAFIA', true, 3, 99, '["silicone"]'::jsonb)
  ) AS v(codigo, nome, descricao, curto, grupo, por_cor, max_cores, ordem, materiais)
 WHERE EXISTS (SELECT 1 FROM public.tecnicas_gravacao t WHERE t.codigo = v.grupo)
ON CONFLICT (codigo_tabela) DO NOTHING;

DO $$
DECLARE v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.tabela_preco_gravacao_oficial
   WHERE codigo_tabela IN ('SERIEPOXI-PL-01', 'SERIEPOXI-CIL-01', 'JATO-PL-01', 'JATO-CIL-01',
                           'SERI-CER-01', 'SERI-MAD-01', 'SERI-SIL-01')
     AND NOT ativo;
  -- replay (shadow so com schema) nao tem o catalogo de tecnicas: a conferencia so vale onde ha
  IF v_n <> 7 AND EXISTS (SELECT 1 FROM public.tecnicas_gravacao WHERE codigo = 'JATO_AREIA') THEN
    RAISE EXCEPTION 'Esperava 7 tabelas a confirmar, achou %', v_n;
  END IF;
  RAISE NOTICE 'Tabelas de gravacao a confirmar criadas: %', v_n;
END $$;
