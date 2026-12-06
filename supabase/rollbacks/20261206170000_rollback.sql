-- Rollback de 20261206170000_tabelas_a_confirmar_squeeze
-- Remove as 7 tabelas a confirmar se nada as referencia (produto ou modelo de categoria).
DELETE FROM public.tabela_preco_gravacao_oficial t
 WHERE t.codigo_tabela IN ('SERIEPOXI-PL-01', 'SERIEPOXI-CIL-01', 'JATO-PL-01', 'JATO-CIL-01',
                           'SERI-CER-01', 'SERI-MAD-01', 'SERI-SIL-01')
   AND t.opcoes_modificadores->>'a_confirmar' LIKE '%20261206170000%'
   AND NOT EXISTS (SELECT 1 FROM public.print_area_techniques p WHERE p.tabela_preco_id = t.id);
