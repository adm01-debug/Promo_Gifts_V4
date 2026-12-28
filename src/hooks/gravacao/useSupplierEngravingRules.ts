import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  fetchEngravingProductGroups,
  fetchEngravingProductNames,
  fetchEngravingSettings,
  fetchEngravingSuppliers,
  fetchSupplyRules,
  saveEngravingSettings,
  saveSupplyRule,
  type EngravingSettings,
} from '@/lib/engraving-supply/api';
import type { SupplyRuleInput } from '@/lib/engraving-supply/types';
import { sanitizeError } from '@/lib/security/sanitize-error';

export const SUPPLY_RULES_KEY = ['supplier-engraving-rules'] as const;
const SETTINGS_KEY = ['supplier-engraving-settings'] as const;

/** As recusas do banco com dica ou de dado repetido já vêm escritas para quem usa. */
function saveErrorText(error: Error & { code?: string; hint?: string }): string {
  if (error.hint === 'gravacao_fornecedor_desligada') {
    return 'A gravação do fornecedor está desligada. Ligue a chave no topo da aba ou salve a regra desligada.';
  }
  if (error.code === '23505' || error.code === '23514') return error.message;
  return sanitizeError(error);
}

/** Regras e chave só o administrador lê; para os demais nada é consultado. */
export function useSupplierEngravingRules(isAdmin: boolean) {
  const queryClient = useQueryClient();
  const rules = useQuery({
    queryKey: SUPPLY_RULES_KEY,
    queryFn: fetchSupplyRules,
    enabled: isAdmin,
  });
  const settings = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: fetchEngravingSettings,
    enabled: isAdmin,
  });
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
      toast.error('Não foi possível salvar a regra', { description: saveErrorText(error) }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: SUPPLY_RULES_KEY });
      queryClient.invalidateQueries({ queryKey: ['supplier-engraving-item'] });
      queryClient.invalidateQueries({ queryKey: ['supplier-engraving-history'] });
    },
  });

  const saveSettings = useMutation({
    mutationFn: (patch: Partial<EngravingSettings>) => saveEngravingSettings(patch),
    onSuccess: () => toast.success('Chave geral salva'),
    onError: (error) =>
      toast.error('Não foi possível salvar a chave', { description: saveErrorText(error) }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
      queryClient.invalidateQueries({ queryKey: ['supplier-engraving-item'] });
    },
  });

  return { rules, settings, suppliers, groups, productNames, save, saveSettings };
}
