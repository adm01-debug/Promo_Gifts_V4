-- Migration: 20261226050000_so_marcas_site_402_volta_para_fila
-- Rollback: supabase/rollbacks/20261226050000_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026, depois da 20261225230000):
--   1.250 itens da So Marcas ficaram em site_status='failed' com 5 tentativas porque o leitor pago respondia HTTP 402.
--   A 20261225230000 passou a ler o site direto, mas so devolve a fila o item esgotado ha mais de 30 dias: muitos foram
--   enfileirados ate 02/12 e so voltariam em janeiro.
--
-- O QUE MUDA
--   So o estado da fila da leitura do site (Bronze): os itens da So Marcas com erro "HTTP 402" voltam a 'pending' com
--   tentativas zeradas. Dado de produto nao muda. O erro anterior fica guardado em archive.sm_site_402_20261216.

-- soft-delete-exempt: copia unica dos valores antigos, so para o desfazer, nunca recebe nem perde linha depois
CREATE TABLE IF NOT EXISTS archive.sm_site_402_20261216 AS
SELECT id, site_status, site_attempts, site_last_error, site_enqueued_at, now() AS guardado_em
  FROM public.supplier_products_raw
 WHERE supplier_id = '841cd690-210a-422a-908c-7676828db272'
   AND site_status = 'failed'
   AND site_last_error LIKE 'HTTP 402%';
REVOKE ALL ON archive.sm_site_402_20261216 FROM PUBLIC, anon, authenticated;

UPDATE public.supplier_products_raw r
   SET site_status = 'pending', site_attempts = 0, site_fetch_req_id = NULL
  FROM archive.sm_site_402_20261216 a
 WHERE a.id = r.id AND r.site_status = 'failed';
