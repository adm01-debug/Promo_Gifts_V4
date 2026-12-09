-- Rollback: 20261209210000_fila_otimizacao_gatilho_updated_at
-- Remove só o gatilho. A função set_optimization_queue_updated_at() e os dados ficam.
-- Efeito no front: updated_at da fila volta a ficar parado na criação (estado anterior).
DROP TRIGGER IF EXISTS trg_optimization_queue_updated_at ON public.optimization_queue;
