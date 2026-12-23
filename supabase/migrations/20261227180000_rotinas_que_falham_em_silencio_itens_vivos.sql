-- Migration: 20261227180000_rotinas_que_falham_em_silencio_itens_vivos
-- Rollback: supabase/rollbacks/20261227180000_rollback.sql
--
-- Recupera o trabalho da PR #5707 (claude/fix-rotinas-que-falham-261215-1539), que
-- diagnosticou tres rotinas agendadas que falham em toda execucao. Dos tres itens,
-- apenas dois continuam abertos na main; o primeiro ja foi corrigido por
-- 20261222150000_restaura_claim_confirm_notificacoes.sql.
--
--   ITEM 1 (SUPERADO, nao incluido): process_notifications_queue. O DELETE final ja
--     usa o alias wn_purge (linhas 76-79 da migration de 20261222150000), portanto a
--     ambiguidade "column reference created_at is ambiguous" nao ocorre mais.
--
--   ITEM 2 (ABERTO): check-dead-letters-daily. fn_check_dead_letters filtra
--     "created_at" em public.crm_callback_events, mas a tabela (20260706181356) so tem
--     occurred_at e received_at. A funcao levanta 42703 em toda execucao desde 07/07,
--     entao nenhum alerta de callback com result='error' jamais foi emitido.
--     Correcao: filtrar received_at (quando o callback chegou no nosso lado).
--
--   ITEM 3 (ABERTO): ci-vitality-monitor. CI_VITALITY_SECRET e criado no Vault por
--     20261224170000_ci_vitality_monitor.sql:173-184 e consumido na linha 215, mas
--     nunca foi adicionado a lista aceita de public.get_edge_function_secret. Toda
--     chamada termina em "Nome de secret nao autorizado".
--     Correcao: acrescentar CI_VITALITY_SECRET a lista.
--
-- A trava de md5 da PR original nao e reproduzida: os corpos de
-- process_notifications_queue e get_edge_function_secret mudaram depois de 15/12 e o
-- md5 congelado (282efc72..., 51fccd33...) abortaria a migration em producao. No lugar,
-- cada passo usa pre-condicao estrutural que falha alto se o formato mudou.
--
-- Assinaturas, search_path e permissoes nao mudam (CREATE OR REPLACE preserva a ACL).

DO $mig$
DECLARE
  v_def text;
  v_novo text;
BEGIN
  ---------------------------------------------------------------------------
  -- ITEM 2: fn_check_dead_letters passa a filtrar received_at
  ---------------------------------------------------------------------------
  IF to_regclass('public.crm_callback_events') IS NULL THEN
    RAISE EXCEPTION 'Pre-condicao falhou: public.crm_callback_events nao existe';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'crm_callback_events'
      AND column_name = 'created_at'
  ) THEN
    RAISE EXCEPTION 'Pre-condicao falhou: crm_callback_events agora tem created_at; revisar antes de aplicar';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'crm_callback_events'
      AND column_name = 'received_at'
  ) THEN
    RAISE EXCEPTION 'Pre-condicao falhou: crm_callback_events sem received_at';
  END IF;

  v_def := pg_get_functiondef('public.fn_check_dead_letters(integer)'::regprocedure);

  IF v_def NOT LIKE '%AND created_at >=%' THEN
    IF v_def LIKE '%AND received_at >=%' THEN
      RAISE NOTICE 'fn_check_dead_letters ja filtra received_at; nada a fazer';
      v_def := NULL;
    ELSE
      RAISE EXCEPTION 'fn_check_dead_letters em formato inesperado: filtro de janela nao encontrado';
    END IF;
  END IF;

  IF v_def IS NOT NULL THEN
    IF length(v_def) - length(replace(v_def, 'AND created_at >=', '')) <> length('AND created_at >=') THEN
      RAISE EXCEPTION 'Pre-condicao falhou: "AND created_at >=" aparece mais de uma vez em fn_check_dead_letters';
    END IF;
    EXECUTE replace(v_def, 'AND created_at >=', 'AND received_at >=');
  END IF;

  ---------------------------------------------------------------------------
  -- ITEM 3: CI_VITALITY_SECRET entra na lista aceita
  ---------------------------------------------------------------------------
  v_def := pg_get_functiondef('public.get_edge_function_secret(text)'::regprocedure);

  IF v_def LIKE '%CI_VITALITY_SECRET%' THEN
    RAISE NOTICE 'CI_VITALITY_SECRET ja esta na lista aceita; nada a fazer';
  ELSE
    -- ancora viva: ultima entrada da lista (ver 20261027233000)
    IF v_def NOT LIKE '%''XBZ_IMAGE_UPLOADER_CRON_SECRET''%' THEN
      RAISE EXCEPTION 'Pre-condicao falhou: lista aceita de get_edge_function_secret mudou de formato';
    END IF;

    IF length(v_def) - length(replace(v_def, '''XBZ_IMAGE_UPLOADER_CRON_SECRET''', ''))
       <> length('''XBZ_IMAGE_UPLOADER_CRON_SECRET''') THEN
      RAISE EXCEPTION 'Pre-condicao falhou: XBZ_IMAGE_UPLOADER_CRON_SECRET aparece mais de uma vez';
    END IF;

    v_novo := replace(
      v_def,
      '''XBZ_IMAGE_UPLOADER_CRON_SECRET''',
      E'''XBZ_IMAGE_UPLOADER_CRON_SECRET'',\n    ''CI_VITALITY_SECRET'''
    );
    EXECUTE v_novo;
  END IF;

  ---------------------------------------------------------------------------
  -- Pos-condicoes
  ---------------------------------------------------------------------------
  IF (SELECT prosrc FROM pg_proc WHERE oid = 'public.fn_check_dead_letters(integer)'::regprocedure)
     LIKE '%AND created_at >=%' THEN
    RAISE EXCEPTION 'Pos-condicao falhou: fn_check_dead_letters continua filtrando created_at';
  END IF;

  IF (SELECT prosrc FROM pg_proc WHERE oid = 'public.get_edge_function_secret(text)'::regprocedure)
     NOT LIKE '%''CI_VITALITY_SECRET''%' THEN
    RAISE EXCEPTION 'Pos-condicao falhou: CI_VITALITY_SECRET nao entrou na lista aceita';
  END IF;
END
$mig$;