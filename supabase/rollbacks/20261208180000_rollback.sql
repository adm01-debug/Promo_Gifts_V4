-- Rollback: 20261208180000_asia_desativa_copias_pp
-- Reativa as copias e devolve descricao, embalagem e travas dos produtos tocados.
UPDATE public.products p
   SET is_active = b.is_active,
       description = b.description,
       description_packaging_info = b.description_packaging_info,
       locked_fields = b.locked_fields
  FROM public._bkp_asia_pp_20261208 b
 WHERE p.id = b.product_id;
