-- Espelho MÍNIMO de public.webhook_outbox, lido de produção
-- (doufsxqlfjyuvxuezpln) em 2026-12-17 somente com SELECT.
-- Suficiente para provar a regra de elegibilidade da fila sem dados reais.
CREATE TABLE IF NOT EXISTS public.webhook_outbox (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event           text NOT NULL,
  payload         jsonb NOT NULL DEFAULT '{}'::jsonb,
  status          text NOT NULL DEFAULT 'pending',
  attempts        integer NOT NULL DEFAULT 0,
  max_attempts    integer NOT NULL DEFAULT 5,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  sent_at         timestamptz,
  error_message   text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
