-- Rollback: 20261209190000_fn_dev_public_contract
-- Remove a RPC dev-gated fn_dev_public_contract(). fn_assert_public_contract() não é revertida: o
-- corpo anterior consultava a view arquivada v_products_min_price e falhava com 42P01 (a correção
-- é segura de manter).
-- Depois deste rollback o PublicContractCard (/admin/status) volta a ficar em erro até o front ser
-- revertido junto (src/hooks/admin/usePublicContract.ts).

DROP FUNCTION IF EXISTS public.fn_dev_public_contract();
