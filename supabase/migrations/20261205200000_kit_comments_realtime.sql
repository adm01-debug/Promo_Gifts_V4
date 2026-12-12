-- Migration: 20261205200000_kit_comments_realtime
-- Colaboração do Kit Maker: comentários passam a chegar em tempo real.
--
-- Rollback: supabase/rollbacks/20261205200000_rollback.sql
-- (ALTER PUBLICATION ... DROP TABLE public.kit_comments; nenhum dado é tocado.)
--
-- Causa (L104 do P1 revalidado): `src/hooks/kit-builder/useKitCollaboration.ts`
-- assina `postgres_changes` em `public.kit_comments`, mas a tabela nunca foi
-- adicionada à publicação `supabase_realtime`. O canal sobe sem erro e nunca
-- entrega nada: comentário de outro usuário só aparecia recarregando a página.
--
-- Não inclui `integration_credentials` de propósito: o payload do
-- postgres_changes carrega a linha inteira (inclusive `secret_value`), e
-- credencial não deve trafegar por broadcast. O banner de credenciais alteradas
-- passou a detectar mudança por polling de `secret_name`/`updated_at`.
--
-- Idempotente: `ADD TABLE` falha se a tabela já estiver na publicação, então o
-- bloco só executa quando ela ainda não está.

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime'
       AND schemaname = 'public'
       AND tablename = 'kit_comments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.kit_comments;
  END IF;
END
$migration$;
