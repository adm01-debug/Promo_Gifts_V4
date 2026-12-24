-- Migration: 20261226090000_indice_hash_das_fotos_volta
-- Rollback: supabase/rollbacks/20261226090000_rollback.sql
--
-- CAUSA (medida em producao, 21/12/2026, somente leitura):
--   A 20261226080000 (fotos de area da SPOT em 500 px) falhou na aplicacao (run 50020186656) por
--   "canceling statement due to statement timeout" (10 min) e foi desfeita inteira: nada mudou no banco.
--   O gatilho fn_autolink_canonical_on_content_hash procura fotos pelo content_hash a cada troca de hash,
--   e product_images nao tem indice nessa coluna: cada busca le as 76.140 linhas (62 ms medidos, Seq Scan).
--   Sao 3 a 4 buscas por foto e 11.947 fotos, ou seja, mais de 35 minutos.
--   O indice idx_pi_content_hash existia (20260616171502) e foi removido como "sem uso" pela
--   20261022100011, antes de o content_hash ser preenchido e de o gatilho passar a depender dele.
--
-- O QUE MUDA
--   Recria o indice, com o mesmo nome e a mesma definicao de antes. Nenhum dado muda.
--   CREATE INDEX comum (dentro da transacao do aplicador): a tabela tem 76 mil linhas e a criacao leva
--   menos de um segundo; durante esse tempo a tabela aceita leitura e segura escrita.
--
-- ORDEM DE APLICACAO: esta primeiro, depois a 20261226080000.

CREATE INDEX IF NOT EXISTS idx_pi_content_hash
    ON public.product_images (content_hash)
 WHERE content_hash IS NOT NULL;

COMMENT ON INDEX public.idx_pi_content_hash IS
  'Usado pelo gatilho fn_autolink_canonical_on_content_hash a cada troca de content_hash. Nao remover como "sem uso": sem ele cada troca le a tabela inteira (20261226090000).';
