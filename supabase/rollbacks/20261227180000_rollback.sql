-- Rollback: 20261227180000_rotinas_que_falham_em_silencio_itens_vivos
--
-- Desfaz a migration irma. Atencao: reverter ESTA migration reintroduz dois bugs.
--  1. fn_check_dead_letters volta a filtrar created_at, que nao existe em
--     public.crm_callback_events -> a funcao volta a falhar (42703) em toda execucao
--     e nenhum alerta de callback do CRM com erro e emitido.
--  2. get_edge_function_secret deixa de aceitar CI_VITALITY_SECRET -> o cron
--     ci-vitality-monitor volta a receber "Nome de secret nao autorizado".
-- Rode apenas em banco descartavel ou se a migration causou dano maior.

DO $rb$
DECLARE
  v_def text;
BEGIN
  ---------------------------------------------------------------------------
  -- ITEM 3: remove CI_VITALITY_SECRET da lista aceita
  ---------------------------------------------------------------------------
  v_def := pg_get_functiondef('public.get_edge_function_secret(text)'::regprocedure);

  IF v_def NOT LIKE '%''CI_VITALITY_SECRET''%' THEN
    RAISE NOTICE 'CI_VITALITY_SECRET ja nao esta na lista aceita';
  ELSE
    IF length(v_def) - length(replace(v_def, E',\n    ''CI_VITALITY_SECRET''', '')) <> length(E',\n    ''CI_VITALITY_SECRET''') THEN
      RAISE EXCEPTION 'Pre-condicao falhou: CI_VITALITY_SECRET em formato inesperado em get_edge_function_secret';
    END IF;
    EXECUTE replace(v_def, E',\n    ''CI_VITALITY_SECRET''', '');
  END IF;

  ---------------------------------------------------------------------------
  -- ITEM 2: fn_check_dead_letters volta a filtrar created_at
  ---------------------------------------------------------------------------
  v_def := pg_get_functiondef('public.fn_check_dead_letters(integer)'::regprocedure);

  IF v_def NOT LIKE '%AND received_at >=%' THEN
    RAISE NOTICE 'fn_check_dead_letters ja filtra created_at';
  ELSE
    IF length(v_def) - length(replace(v_def, 'AND received_at >=', '')) <> length('AND received_at >=') THEN
      RAISE EXCEPTION 'Pre-condicao falhou: "AND received_at >=" aparece mais de uma vez';
    END IF;
    EXECUTE replace(v_def, 'AND received_at >=', 'AND created_at >=');
  END IF;

  RAISE WARNING 'Rollback aplicado: os dois bugs silenciosos voltaram a existir (ver cabecalho do arquivo).';
END
$rb$;