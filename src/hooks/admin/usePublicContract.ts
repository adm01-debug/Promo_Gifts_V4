/**
 * usePublicContract — smoke test do contrato público Gold↔front (somente leitura), lido via RPC
 * `fn_dev_public_contract` (SECURITY DEFINER, só papel dev; migration 20261209190000). A função
 * original `fn_assert_public_contract` segue só com EXECUTE para service_role.
 *
 * Checks (check_name): custo/preço sugerido não vazam em v_products_public, anon sem grant de custo,
 * paridade view x produtos ativos x cards, produtos sem preço, variantes/imagens órfãs, matviews
 * populadas. Consumido pelo PublicContractCard em /admin/status.
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';

export type PublicContractStatus = 'FAIL' | 'PASS' | 'WARN';

export interface PublicContractCheck {
  check_name: string;
  status: PublicContractStatus;
  detail: string;
}

/** Checks cujo FAIL significa custo de produto exposto ao público (destaque P0 no card). */
export const PUBLIC_CONTRACT_COST_CHECKS = [
  'P0_cost_price_nao_vaza',
  'P0_suggested_nao_vaza',
  'anon_SEM_grant_custo',
] as const;

export function isPublicContractCheck(value: unknown): value is PublicContractCheck {
  if (typeof value !== 'object' || value === null) return false;
  return (
    'check_name' in value &&
    typeof value.check_name === 'string' &&
    'detail' in value &&
    typeof value.detail === 'string' &&
    'status' in value &&
    (value.status === 'PASS' || value.status === 'WARN' || value.status === 'FAIL')
  );
}

/** Valida a forma do payload do RPC; rejeita (em vez de assumir) qualquer coisa fora do contrato. */
export function parsePublicContract(data: unknown): PublicContractCheck[] {
  if (data === null || data === undefined) return [];
  if (!Array.isArray(data) || !data.every(isPublicContractCheck)) {
    throw new Error('Resposta inesperada de fn_dev_public_contract');
  }
  return data;
}

/** Checks de custo que estão em FAIL (vazamento de custo ao público). */
export function costLeakFailures(checks: PublicContractCheck[]): PublicContractCheck[] {
  return checks.filter(
    (c) => c.status === 'FAIL' && PUBLIC_CONTRACT_COST_CHECKS.some((name) => name === c.check_name),
  );
}

async function fetchPublicContract(): Promise<PublicContractCheck[]> {
  const { data, error } = await untypedRpc('fn_dev_public_contract');
  if (error) throw new Error(error.message);
  return parsePublicContract(data);
}

export function usePublicContract() {
  return useQuery({
    queryKey: ['public-contract'],
    queryFn: fetchPublicContract,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
