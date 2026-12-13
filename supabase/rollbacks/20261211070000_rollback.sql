-- Rollback: 20261211070000_f4d_fn_dev_funil_produtos
-- Remove a RPC de leitura fn_dev_funil_produtos(). Nenhum dado e tocado.
-- Depois deste rollback o card "Funil de produtos" (/admin/status) mostra estado de erro ate o front ser
-- revertido junto (src/hooks/admin/useFunilProdutos.ts).

DROP FUNCTION IF EXISTS public.fn_dev_funil_produtos();
