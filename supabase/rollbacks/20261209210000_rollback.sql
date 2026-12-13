-- Rollback: 20261209210000_fila_otimizacao_gatilho_updated_at
-- Remove o gatilho que religou updated_at em optimization_queue. A funcao
-- set_optimization_queue_updated_at() permanece. Nenhum dado e tocado.
DROP TRIGGER IF EXISTS trg_optimization_queue_updated_at ON public.optimization_queue;
