-- Rollback de 20261205160000_tecnica_jato_areia_e_uvdig_papel
DELETE FROM public.tecnicas_gravacao t
 WHERE t.codigo = 'JATO_AREIA'
   AND NOT EXISTS (SELECT 1 FROM public.tabela_preco_gravacao_oficial p WHERE p.grupo_tecnica = 'JATO_AREIA');
UPDATE public.tabela_preco_gravacao_oficial
   SET opcoes_modificadores = jsonb_set(opcoes_modificadores, '{materiais_aplicaveis}',
         (SELECT COALESCE(jsonb_agg(v ORDER BY n), '[]'::jsonb)
            FROM jsonb_array_elements_text(opcoes_modificadores->'materiais_aplicaveis') WITH ORDINALITY x(v, n)
           WHERE v NOT IN ('papel', 'kraft', 'couro_sintetico'))),
       updated_at = now()
 WHERE codigo = 'UVDIG-PL-02';
