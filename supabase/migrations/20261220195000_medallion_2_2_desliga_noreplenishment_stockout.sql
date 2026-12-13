-- Medallion 2.2: desliga o mapeamento SPOT NoReplenishment -> is_stockout.
--
-- CAUSA (lido na produção em 13/12/2026, READ ONLY): o fornecedor STRICKER (SPOT) tem dois mapeamentos
-- ativos para o mesmo destino, ambos com prioridade 71 e transform 'cast':
--   eff2f8e4-7ac5-4f11-86fc-ce860f35b529  IsStockOut      -> is_stockout   (fica)
--   4c01ccd6-2142-40b0-b893-273f02f1ebb8  NoReplenishment -> is_stockout   (sai)
-- Com prioridade igual, o vencedor depende da ordem de leitura; NoReplenishment significa "sem previsão de
-- reposição", não "sem estoque", e já vira a tag 'sem-reposicao' por fn_apply_supplier_flag_tags.
-- Relatório: ~/projetos/_tmp/claude/medallion/b22/RELATORIO-2.2.md (D2).
--
-- O QUE FAZ: só is_active = false nessa linha. Nada é apagado; nenhum produto é alterado agora (a próxima
-- padronização da SPOT passa a usar só IsStockOut). Idempotente.

DO $m$
DECLARE
  v_row public.supplier_field_mappings%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.supplier_field_mappings WHERE id = '4c01ccd6-2142-40b0-b893-273f02f1ebb8';
  IF NOT FOUND THEN
    RAISE NOTICE 'medallion 2.2: mapeamento NoReplenishment->is_stockout não existe; nada a fazer';
    RETURN;
  END IF;
  IF v_row.source_field <> 'NoReplenishment' OR v_row.target_field <> 'is_stockout' THEN
    RAISE EXCEPTION 'medallion 2.2: linha 4c01ccd6 mudou (% -> %); revisar antes', v_row.source_field, v_row.target_field;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.supplier_field_mappings
                 WHERE id = 'eff2f8e4-7ac5-4f11-86fc-ce860f35b529' AND source_field = 'IsStockOut'
                   AND target_field = 'is_stockout' AND is_active) THEN
    RAISE EXCEPTION 'medallion 2.2: IsStockOut->is_stockout não está ativo; desligar NoReplenishment deixaria a SPOT sem fonte de is_stockout';
  END IF;
  UPDATE public.supplier_field_mappings
     SET is_active = false, updated_at = now()
   WHERE id = '4c01ccd6-2142-40b0-b893-273f02f1ebb8' AND is_active;
  RAISE NOTICE 'medallion 2.2: NoReplenishment->is_stockout desativado';
END
$m$;
