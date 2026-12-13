/**
 * useFunilProdutos — funil de produtos Bronze -> Prata -> Ouro por fornecedor, lido da RPC
 * `fn_dev_funil_produtos` (SECURITY DEFINER, só papel dev; migration 20261211070000).
 * Mesmo padrão do useMedallionHealth. Consumido pelo FunilProdutosCard em /admin/status.
 */
import { useQuery } from '@tanstack/react-query';
import { parseFunilProdutos, type FunilProdutos } from '@/lib/ops/funil-produtos';
import { untypedRpc } from '@/lib/supabase-untyped';

export async function fetchFunilProdutos(): Promise<FunilProdutos> {
  const { data, error } = await untypedRpc('fn_dev_funil_produtos');
  if (error) throw new Error(error.message);
  return parseFunilProdutos(data);
}

export function useFunilProdutos() {
  return useQuery({
    queryKey: ['funil-produtos'],
    queryFn: fetchFunilProdutos,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
