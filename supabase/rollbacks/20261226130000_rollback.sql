-- Rollback de 20261226130000_modelos_de_notificacao_voltam_de_archive
--
-- Devolve `notification_templates` para o schema `archive`, com as 7 linhas intactas.
-- ATENÇÃO: depois deste rollback o parâmetro `template_code` da edge function
-- `send-notification` volta a falhar com "relation notification_templates does not
-- exist" (é exatamente o estado anterior à migration). Só rode se a decisão for
-- desligar esse caminho.
--
-- Nenhuma linha é apagada em nenhum momento.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
              WHERE table_schema = 'public' AND table_name = 'notification_templates')
     AND NOT EXISTS (SELECT 1 FROM information_schema.tables
              WHERE table_schema = 'archive' AND table_name = 'notification_templates') THEN

    EXECUTE 'REVOKE ALL ON public.notification_templates FROM authenticated';
    EXECUTE 'ALTER TABLE public.notification_templates SET SCHEMA archive';
    RAISE NOTICE 'ROLLBACK: notification_templates devolvida para archive.';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
