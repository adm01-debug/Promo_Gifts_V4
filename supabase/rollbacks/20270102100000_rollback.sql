-- Rollback de 20270102100000_colecao_publica_por_token.sql
-- A migration só cria a função; removê-la faz a página pública voltar a mostrar erro ao abrir.
DROP FUNCTION IF EXISTS public.get_colecao_publica(text);
