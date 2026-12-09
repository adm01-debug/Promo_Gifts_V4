-- Migration: 20261209190000_fila_otimizacao_gatilho_updated_at
-- Fila de otimização (optimization_queue): religa o gatilho que mantém updated_at.
--
-- Rollback: supabase/rollbacks/20261209190000_rollback.sql
-- (DROP TRIGGER; a função set_optimization_queue_updated_at() permanece; nenhum dado é tocado.)
--
-- Causa (medida ao vivo em doufsxqlfjyuvxuezpln, 2026-12-09): a função
-- public.set_optimization_queue_updated_at() existe, mas pg_trigger não tem nenhum gatilho
-- não-interno em public.optimization_queue — o trg_optimization_queue_updated_at criado em
-- 20260424213841 nunca chegou ao banco vivo. As RPCs claim_next_optimization,
-- complete_optimization e reset_optimization_queue não escrevem updated_at, então a coluna
-- fica parada na criação e a tela de telemetria (src/pages/admin/telemetry/useOptimizationQueue.ts),
-- que ordena por updated_at, mostra a ordem "mais recente" errada.
--
-- Efeito: todo UPDATE na fila passa a carimbar updated_at = now(). Não reescreve linhas existentes
-- (só atua em UPDATEs futuros). Idempotente.

DROP TRIGGER IF EXISTS trg_optimization_queue_updated_at ON public.optimization_queue;

CREATE TRIGGER trg_optimization_queue_updated_at
  BEFORE UPDATE ON public.optimization_queue
  FOR EACH ROW
  EXECUTE FUNCTION public.set_optimization_queue_updated_at();
