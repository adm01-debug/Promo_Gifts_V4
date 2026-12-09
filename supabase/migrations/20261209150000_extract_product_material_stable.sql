-- Migration: 20261209150000_extract_product_material_stable
-- Rollback: supabase/rollbacks/20261209150000_rollback.sql
--
-- Causa (medida em producao, 2026-12-09, pg_get_functiondef):
--   public.extract_product_material(text, text) esta marcada IMMUTABLE, mas faz
--   SELECT em public.material_types para resolver material_type_id/slug. Uma
--   funcao que le tabela nao e IMMUTABLE: o planner pode cachear/embutir o
--   resultado e devolver material_type_id desatualizado se material_types mudar.
--   A funcao passa a ter caller real (botao "Sugerir pelo nome e descricao" em
--   ProductMaterialsSection), entao a volatilidade precisa estar correta.
--
-- Correcao: IMMUTABLE -> STABLE (le o banco, nao escreve). Nao altera corpo,
--   assinatura, search_path nem grants. Idempotente (ALTER ... STABLE repetido e no-op).

ALTER FUNCTION public.extract_product_material(text, text) STABLE;
