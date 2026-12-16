-- Rollback: 20261226050000_so_marcas_site_402_volta_para_fila
-- Devolve o estado guardado aos itens que ainda nao foram lidos de novo.
UPDATE public.supplier_products_raw r
   SET site_status = a.site_status, site_attempts = a.site_attempts, site_last_error = a.site_last_error
  FROM archive.sm_site_402_20261216 a
 WHERE a.id = r.id AND r.site_status = 'pending';
