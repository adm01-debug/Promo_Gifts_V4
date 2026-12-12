-- Rollback: 20261208180000_asia_pede_desativacao_copias_pp
-- Cancela os pedidos de desativacao ainda pendentes criados pela migration e devolve descricao,
-- embalagem e travas dos produtos reais. Pedidos ja aprovados por uma pessoa nao sao desfeitos aqui.
UPDATE public.product_deactivation_requests
   SET status = 'cancelled', notes = coalesce(notes, '') || ' | cancelado pelo rollback'
 WHERE status = 'pending' AND notes LIKE 'migration 20261208180000;%';

UPDATE public.products p
   SET description = b.description,
       description_packaging_info = b.description_packaging_info,
       locked_fields = b.locked_fields
  FROM public._bkp_asia_pp_20261208 b
 WHERE p.id = b.product_id;
