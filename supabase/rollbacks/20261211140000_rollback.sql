-- Rollback: 20261211140000_quotes_sem_leitura_anonima_de_orcamento
-- Recria a policy como estava no repositorio (20250103110000). ATENCAO: isso
-- reabre a leitura anonima de TODO orcamento com `approval_token` preenchido —
-- use so para reverter o repositorio, nunca para "consertar" producao.
CREATE POLICY "Public can view quotes with valid token"
  ON public.quotes FOR SELECT
  USING (approval_token IS NOT NULL);
