-- Migration: 20261226130000_modelos_de_notificacao_voltam_de_archive
-- Rollback: supabase/rollbacks/20261226130000_rollback.sql
--
-- O que está quebrado hoje
--   `supabase/functions/send-notification/index.ts:76` lê
--   `public.notification_templates` quando a chamada manda `template_code` (recurso
--   acrescentado em 11/12/2026, com renderizador próprio em
--   `supabase/functions/send-notification/template.ts`). A tabela não está em `public`:
--   a faxina `20260620150000_faxina_tier1_archive_orphan_tables.sql` a classificou como
--   órfã e a moveu para o schema `archive` em 20/06/2026 — cinco meses ANTES de o
--   consumidor existir. O PostgREST só expõe `public`, então esse caminho nasceu
--   inoperante: toda chamada com `template_code` levanta
--   "relation notification_templates does not exist".
--
-- Por que ela não é órfã (medido em produção, 18/12/2026)
--   `archive.notification_templates` tem 7 linhas, todas `is_active = true`, semeadas em
--   03/01/2026 e cobrindo eventos de negócio reais, em PT-BR:
--     quote_approved, new_order, mockup_ready, payment_confirmed, payment_failed,
--     org_invite, user_added_to_org.
--   As colunas são exatamente as que a edge lê (`code`, `subject`, `body_template`,
--   `is_active`) e `variables` casa com o contrato do renderizador.
--
-- Precedente
--   A mesma faxina já precisou ser curada uma vez, pelo mesmo motivo, em
--   `20260620190003_heal_faxina_live_tables.sql` (notification_preferences,
--   product_target_audiences, user_favorites, também movidas de volta com
--   `set schema public`). Esta migration faz o mesmo para a quarta tabela, que ficou de
--   fora daquela cura porque o consumidor dela só apareceu em dezembro.
--
-- O que NÃO muda
--   * Nenhuma linha é criada, alterada ou apagada: a tabela viaja com os 7 modelos.
--   * Os grants e as 4 policies já existentes viajam junto com a tabela no
--     `set schema`. A leitura segue restrita a supervisor ou acima
--     (`notification_templates_select` → `is_supervisor_or_above(auth.uid())`) e
--     INSERT/UPDATE/DELETE seguem barrados por policy (`false`) para quem usa JWT: só
--     `service_role`/`postgres` escrevem, que é como a edge function opera.
--   * A tabela não guarda preço de custo nem credencial de fornecedor, então a decisão
--     do dono de 16/12/2026 sobre acesso por coluna não é afetada.
--
-- Idempotente e seguro em banco novo: se a faxina não rodou (ou já foi curada), não há
-- cópia em `archive` e o bloco inteiro é no-op.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
              WHERE table_schema = 'archive' AND table_name = 'notification_templates')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables
              WHERE table_schema = 'public' AND table_name = 'notification_templates') THEN

    EXECUTE 'ALTER TABLE archive.notification_templates SET SCHEMA public';

    -- Reafirma o grant de leitura para a API (a faxina tier1b revogou grants de algumas
    -- tabelas enquanto estavam em `archive`). A policy continua governando as linhas.
    EXECUTE 'GRANT SELECT ON public.notification_templates TO authenticated';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_templates TO service_role';

    -- Tira do manifesto de limpeza, como fez a cura de 20/06.
    IF EXISTS (SELECT 1 FROM information_schema.tables
                WHERE table_schema = 'archive' AND table_name = '_cleanup_manifest') THEN
      EXECUTE $sql$DELETE FROM archive._cleanup_manifest
                    WHERE object_name = 'notification_templates' AND to_schema = 'archive'$sql$;
    END IF;

    RAISE NOTICE 'CURA: public.notification_templates restaurada de archive.';
  END IF;
END $$;

COMMENT ON TABLE public.notification_templates IS
  'Modelos das notificações enviadas pela edge function send-notification (parâmetro template_code). Voltou de archive em 20261226130000: a faxina 20260620150000 a arquivou como órfã cinco meses antes de o consumidor existir. Leitura: supervisor ou acima; escrita: só service_role.';

-- Falha a migration se a tabela não estiver legível em `public` no fim: sem isso, o
-- caminho `template_code` da edge continuaria devolvendo erro sem ninguém perceber.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables
                  WHERE table_schema = 'public' AND table_name = 'notification_templates') THEN
    RAISE EXCEPTION 'public.notification_templates nao existe depois da cura — send-notification continuaria quebrada no template_code.';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.notification_templates', 'SELECT') THEN
    RAISE EXCEPTION 'service_role sem SELECT em public.notification_templates — a edge function nao conseguiria ler o modelo.';
  END IF;
END $$;

-- PostgREST precisa recarregar o schema para enxergar a tabela em `public`.
NOTIFY pgrst, 'reload schema';
