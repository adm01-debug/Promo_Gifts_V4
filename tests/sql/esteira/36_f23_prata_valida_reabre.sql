-- Cenário 36 (F2.3): a Prata valida e o enriquecimento reabre a promoção.
--   36.0 a migration não reabre nenhuma Prata existente (o gatilho vale daqui para frente).
--   36.1 UPDATE que não muda conteúdo (updated_at, status igual, estoque, tags, validation_errors) NÃO reabre.
--   36.2 enriquecer um campo de conteúdo de uma Prata 'promoted' (direto e pela rotina real fn_enrich_padronizacao)
--        a devolve a 'standardized' (o marcador é o próprio status).
--   36.3 a promoção pelo caminho real (fn_standardize_supplier + fn_promote_supplier, como o cron) leva a mudança ao
--        Ouro, devolve 'promoted' e não reabre de novo (sem laço).
--   36.4 campo travado por pessoa no Ouro continua travado; a Prata recebe o valor novo.
--   36.5 validação: registra faltas em validation_errors sem mudar status nem updated_at, e nunca bloqueia a gravação.
-- Depende da migration 20261211030000 (rode com APLICAR=...); sem ela, SKIP.
BEGIN;
\ir _lib.sql
DO $teste$
DECLARE
  c text; v_forn text; v_pai text; v_pid uuid; v_r jsonb; v_sid uuid; v_pad uuid;
  v_st text; v_u0 timestamptz; v_u1 timestamptz; v_valor text; v_ouro text; v_n int; v_prom jsonb; v_ve jsonb; v_trava text[]; v_admin uuid;
  v_tem boolean := to_regprocedure('public.fn_f23_prata_valida_e_reabre()') IS NOT NULL
                   AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_zz_pad_f23_valida_e_reabre'
                                AND tgrelid = 'public.produtos_padronizacao'::regclass);
BEGIN
  IF NOT v_tem THEN
    PERFORM pg_temp.skip('todos', '36 F2.3 Prata valida e reabre', 'migration 20261211030000 não aplicada (use APLICAR=)');
    RETURN;
  END IF;

  -- 36.0 nenhuma Prata existente foi reaberta pela migration (reabrir grava standardized_at = now() = início desta transação)
  SELECT count(*) INTO v_n FROM public.produtos_padronizacao
   WHERE supplier_reference NOT LIKE 'ZZE%' AND standardized_at = now();
  PERFORM pg_temp.rpt('todos', '36.0 a migration não reabre Prata existente', v_n = 0,
    format('Pratas reabertas na aplicação: %s', v_n));

  FOREACH c IN ARRAY pg_temp.fornecedores() LOOP
    v_forn := pg_temp.nome_forn(c);
    BEGIN
      v_sid := pg_temp.sup(c);
      v_pai := pg_temp.clonar(c, 'f');
      v_r := pg_temp.esteira(c);
      v_pid := pg_temp.prod(c, v_pai);
      SELECT id INTO v_pad FROM public.produtos_padronizacao WHERE supplier_id = v_sid AND supplier_reference = v_pai;
      IF v_pid IS NULL OR v_pad IS NULL THEN
        PERFORM pg_temp.rpt(v_forn, '36 F2.3', false, 'preparo falhou: produto não nasceu; ' || pg_temp.erros_esteira(v_r));
        CONTINUE;
      END IF;
      SELECT status::text INTO v_st FROM public.produtos_padronizacao WHERE id = v_pad;
      IF v_st <> 'promoted' THEN
        PERFORM pg_temp.rpt(v_forn, '36 F2.3', false, 'preparo falhou: Prata não ficou promoted: ' || v_st);
        CONTINUE;
      END IF;

      -- 36.1 gravações sem mudança de conteúdo não reabrem
      PERFORM pg_temp.nova_transacao();
      UPDATE public.produtos_padronizacao SET updated_at = now() + interval '1 second' WHERE id = v_pad;
      UPDATE public.produtos_padronizacao SET status = 'promoted' WHERE id = v_pad;
      UPDATE public.produtos_padronizacao SET stock_quantity = COALESCE(stock_quantity, 0) + 777, is_stockout = false WHERE id = v_pad;
      UPDATE public.produtos_padronizacao SET tags = '["f23"]'::jsonb, meta_keywords = ARRAY['f23'] WHERE id = v_pad;
      UPDATE public.produtos_padronizacao SET validation_errors = '[{"field":"x","error":"y","nivel":"revisar"}]'::jsonb WHERE id = v_pad;
      SELECT status::text INTO v_st FROM public.produtos_padronizacao WHERE id = v_pad;
      PERFORM pg_temp.rpt(v_forn, '36.1 updated_at/status/estoque/tags/validação não reabrem', v_st = 'promoted', 'status ' || v_st);

      -- 36.2a enriquecer campo de conteúdo direto na Prata reabre
      v_valor := 'CAIXA F23 ' || c;
      UPDATE public.produtos_padronizacao SET packing_type = v_valor WHERE id = v_pad;
      SELECT status::text, packing_type INTO v_st, v_valor FROM public.produtos_padronizacao WHERE id = v_pad;
      PERFORM pg_temp.rpt(v_forn, '36.2a enriquecer a Prata promovida a reabre', v_st = 'standardized', 'status ' || v_st);

      -- 36.3 promoção pelo caminho real: Ouro recebe, volta a promoted, sem laço
      v_r := pg_temp.esteira(c);
      SELECT status::text INTO v_st FROM public.produtos_padronizacao WHERE id = v_pad;
      SELECT packing_type INTO v_ouro FROM public.products WHERE id = v_pid;
      PERFORM pg_temp.rpt(v_forn, '36.3a promoção leva a mudança ao Ouro e limpa o marcador',
        v_st = 'promoted' AND v_ouro IS NOT DISTINCT FROM v_valor,
        format('status %s; Ouro "%s" x Prata "%s"; %s', v_st, v_ouro, v_valor, pg_temp.erros_esteira(v_r)));
      v_r := pg_temp.esteira(c);
      SELECT status::text INTO v_st FROM public.produtos_padronizacao WHERE id = v_pad;
      PERFORM pg_temp.rpt(v_forn, '36.3b segunda rodada não reabre (sem laço)',
        v_st = 'promoted' AND COALESCE((v_r->'prom'->>'pais_promovidos')::int, 0) = 0,
        format('status %s; pais promovidos na 2a rodada: %s', v_st, COALESCE(v_r->'prom'->>'pais_promovidos', '?')));

      -- 36.2b pela rotina real de enriquecimento (fn_enrich_padronizacao preenche descrição vazia a partir do Bronze)
      PERFORM set_config('app.f23_nao_reabrir', 'on', true);
      UPDATE public.produtos_padronizacao SET description = NULL WHERE id = v_pad;      -- preparo, sem reabrir (válvula)
      PERFORM set_config('app.f23_nao_reabrir', '', true);
      SELECT status::text INTO v_st FROM public.produtos_padronizacao WHERE id = v_pad;
      IF v_st <> 'promoted' THEN
        PERFORM pg_temp.rpt(v_forn, '36.2b válvula app.f23_nao_reabrir segura a reabertura', false, 'status ' || v_st);
      ELSE
        PERFORM pg_temp.rpt(v_forn, '36.2b válvula app.f23_nao_reabrir segura a reabertura', true, 'status promoted');
        PERFORM public.fn_enrich_padronizacao(v_pad);
        SELECT status::text, description INTO v_st, v_valor FROM public.produtos_padronizacao WHERE id = v_pad;
        IF v_valor IS NULL THEN
          PERFORM pg_temp.skip(v_forn, '36.2c fn_enrich_padronizacao reabre', 'o Bronze deste produto não tem descrição para a rotina preencher');
        ELSE
          PERFORM pg_temp.rpt(v_forn, '36.2c fn_enrich_padronizacao reabre', v_st = 'standardized',
            format('status %s; descrição preenchida (%s caracteres)', v_st, length(v_valor)));
        END IF;
        v_r := pg_temp.esteira(c);
        SELECT status::text INTO v_st FROM public.produtos_padronizacao WHERE id = v_pad;
        PERFORM pg_temp.rpt(v_forn, '36.2d promoção devolve promoted depois da rotina real', v_st = 'promoted', 'status ' || v_st);
      END IF;

      -- 36.4 campo travado por pessoa no Ouro continua travado
      PERFORM pg_temp.nova_transacao();
      SELECT user_id INTO v_admin FROM public.user_roles WHERE role = 'admin' ORDER BY user_id LIMIT 1;
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);   -- pessoa logada
      UPDATE public.products SET description = 'DESCRIÇÃO ESCRITA POR PESSOA' WHERE id = v_pid;
      PERFORM set_config('request.jwt.claims', '{}', true);
      SELECT locked_fields INTO v_trava FROM public.products WHERE id = v_pid;
      IF NOT (COALESCE(v_trava, '{}') @> ARRAY['description']) THEN
        PERFORM pg_temp.rpt(v_forn, '36.4 Ouro travado continua travado', false,
          'preparo falhou: trava não nasceu (' || COALESCE(array_to_string(v_trava, ','), 'nada') || ')');
      ELSE
        UPDATE public.produtos_padronizacao SET description = 'Descrição enriquecida F23 ' || c WHERE id = v_pad;
        SELECT status::text INTO v_st FROM public.produtos_padronizacao WHERE id = v_pad;
        v_r := pg_temp.esteira(c);
        SELECT description INTO v_ouro FROM public.products WHERE id = v_pid;
        SELECT status::text, description INTO v_st, v_valor FROM public.produtos_padronizacao WHERE id = v_pad;
        PERFORM pg_temp.rpt(v_forn, '36.4 Ouro travado continua travado',
          v_ouro = 'DESCRIÇÃO ESCRITA POR PESSOA' AND v_valor LIKE 'Descrição enriquecida F23%' AND v_st = 'promoted',
          format('Ouro "%s"; Prata "%s"; status %s', v_ouro, v_valor, v_st));
      END IF;

      -- 36.5 validação registra e não bloqueia
      PERFORM pg_temp.nova_transacao();
      UPDATE public.produtos_padronizacao SET cost_price = 0, suggested_price = 0 WHERE id = v_pad;   -- sem preço: grava e reabre
      SELECT validation_errors, status::text INTO v_ve, v_st FROM public.produtos_padronizacao WHERE id = v_pad;
      PERFORM pg_temp.rpt(v_forn, '36.5a gravação sem preço é aceita e registra a falta',
        v_ve @> '[{"error":"sem_preco","nivel":"portao"}]'::jsonb AND v_st = 'standardized',
        format('status %s; validation_errors %s', v_st, left(COALESCE(v_ve::text, 'NULL'), 200)));
      UPDATE public.produtos_padronizacao SET validation_errors = '[{"field":"x","error":"velho","nivel":"revisar"}]'::jsonb WHERE id = v_pad;
      SELECT updated_at, status::text INTO v_u0, v_st FROM public.produtos_padronizacao WHERE id = v_pad;
      v_r := public.fn_f23_validar_prata(v_pad);
      SELECT validation_errors, updated_at, status::text INTO v_ve, v_u1, v_valor FROM public.produtos_padronizacao WHERE id = v_pad;
      PERFORM pg_temp.rpt(v_forn, '36.5b fn_f23_validar_prata só registra (status e updated_at ficam)',
        (v_r->>'success')::boolean AND v_valor = v_st AND v_ve @> '[{"error":"sem_preco"}]'::jsonb
        AND v_u0 = v_u1
        AND NOT (v_ve @> '[{"error":"velho"}]'::jsonb),
        format('status %s -> %s; %s', v_st, v_valor, left(v_ve::text, 160)));
    EXCEPTION WHEN OTHERS THEN
      PERFORM pg_temp.erro(v_forn, '36 F2.3', SQLERRM);
    END;
  END LOOP;

  -- 36.6 lote: só grava validation_errors, não muda status nem updated_at de nenhuma Prata
  BEGIN
    CREATE TEMP TABLE _snap_lote AS SELECT id, status, updated_at FROM public.produtos_padronizacao;
    v_prom := public.fn_f23_validar_prata_lote();
    SELECT count(*) INTO v_n FROM _snap_lote s JOIN public.produtos_padronizacao pp ON pp.id = s.id
     WHERE pp.status IS DISTINCT FROM s.status OR pp.updated_at IS DISTINCT FROM s.updated_at;
    PERFORM pg_temp.rpt('todos', '36.6 lote só grava validation_errors', v_n = 0 AND (v_prom->>'success')::boolean,
      format('examinadas %s, gravadas %s, linhas com status/updated_at diferente: %s', v_prom->>'examinadas', v_prom->>'gravadas', v_n));
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.erro('todos', '36.6 lote', SQLERRM);
  END;
END
$teste$;
\ir _fim.sql
ROLLBACK;
