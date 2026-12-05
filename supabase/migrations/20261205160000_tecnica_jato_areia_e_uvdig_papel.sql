-- Migration: 20261205160000_tecnica_jato_areia_e_uvdig_papel
-- Rollback: supabase/rollbacks/20261205160000_rollback.sql
--
-- Itens 3 e 5 do plano unico (aprovado pelo dono em 05/12/2026):
-- 1. Jato de areia vira a 17a tecnica-mae (JATO_AREIA), decisao 3b-A de 04/12/2026.
--    Entra DESLIGADA: ainda nao ha tabela de preco (R10). Fica igual a LASER_UV e
--    DECALQUE, que tambem esperam preco.
-- 2. A tabela UVDIG-PL-02 (UV Digital plano) passa a aceitar papel, kraft e couro
--    sintetico (capa de caderno), decisao de 05/12/2026. Hoje so fn_recomendar_tecnica
--    le esse campo.

INSERT INTO public.tecnicas_gravacao (codigo, nome, slug, ativo, ordem_exibicao)
VALUES ('JATO_AREIA', 'Jato de Areia', 'jato-de-areia', false, 72)
ON CONFLICT DO NOTHING;

UPDATE public.tabela_preco_gravacao_oficial
   SET opcoes_modificadores = jsonb_set(
         opcoes_modificadores, '{materiais_aplicaveis}',
         COALESCE(opcoes_modificadores->'materiais_aplicaveis', '[]'::jsonb)
         || (SELECT COALESCE(jsonb_agg(v), '[]'::jsonb)
               FROM unnest(ARRAY['papel', 'kraft', 'couro_sintetico']) v
              WHERE NOT COALESCE(opcoes_modificadores->'materiais_aplicaveis', '[]'::jsonb) ? v)),
       updated_at = now()
 WHERE codigo = 'UVDIG-PL-02';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tecnicas_gravacao WHERE codigo = 'JATO_AREIA') THEN
    RAISE EXCEPTION 'JATO_AREIA nao foi criada';
  END IF;
  -- So confere onde a tabela existe: o replay do E40 roda sobre um banco so com schema.
  IF EXISTS (SELECT 1 FROM public.tabela_preco_gravacao_oficial WHERE codigo = 'UVDIG-PL-02')
     AND NOT EXISTS (SELECT 1 FROM public.tabela_preco_gravacao_oficial
                  WHERE codigo = 'UVDIG-PL-02' AND opcoes_modificadores->'materiais_aplicaveis' ? 'papel') THEN
    RAISE EXCEPTION 'UVDIG-PL-02 nao recebeu papel';
  END IF;
END $$;
