-- Rollback de 20261211014000: tira o security_barrier (estado de produção em 13/12).
ALTER VIEW public.v_products_public RESET (security_barrier);
ALTER VIEW public.v_suppliers_public RESET (security_barrier);
