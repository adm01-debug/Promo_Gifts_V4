import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  fetchEngravingProductGroups,
  fetchEngravingProductNames,
  fetchEngravingSuppliers,
  fetchSupplyRules,
  saveSupplyRule,
} from '@/lib/engraving-supply/api';
import type { SupplyRuleInput } from '@/lib/engraving-supply/types';
import { sanitizeError } from '@/lib/security/sanitize-error';

export const SUPPLY_RULES_KEY = ['supplier-engraving-rules'] as const;

export function useSupplierEngravingRules() {
  const queryClient = useQueryClient();
  const rules = useQuery({ queryKey: SUPPLY_RULES_KEY, queryFn: fetchSupplyRules });
  const suppliers = useQuery({
    queryKey: ['supplier-engraving-suppliers'],
    queryFn: fetchEngravingSuppliers,
    staleTime: 5 * 60_000,
  });
  const groups = useQuery({
    queryKey: ['supplier-engraving-groups-list'],
    queryFn: fetchEngravingProductGroups,
    staleTime: 5 * 60_000,
  });
  const productIds = [
    ...new Set((rules.data ?? []).flatMap((r) => (r.product_id ? [r.product_id] : []))),
  ].sort();
  const productNames = useQuery({
    queryKey: ['supplier-engraving-product-names', productIds],
    queryFn: () => fetchEngravingProductNames(productIds),
    enabled: productIds.length > 0,
  });

  const save = useMutation({
    mutationFn: ({ input, id }: { input: Partial<SupplyRuleInput>; id: string | null }) =>
      saveSupplyRule(input, id),
    onSuccess: () => toast.success('Regra salva'),
    onError: (error) =>
      toast.error('Não foi possível salvar a regra', { description: sanitizeError(error) }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: SUPPLY_RULES_KEY });
      queryClient.invalidateQueries({ queryKey: ['supplier-engraving-item'] });
      queryClient.invalidateQueries({ queryKey: ['supplier-engraving-history'] });
    },
  });

  return { rules, suppliers, groups, productNames, save };
}
