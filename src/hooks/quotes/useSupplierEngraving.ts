/** Gravação do fornecedor no orçamento: leitura por item e aplicação automática. */
import { useCallback, useEffect, useRef } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  fetchItemEngraving,
  fetchSupplyRule,
  fetchTechniqueGroup,
  type ItemEngravingQuery,
} from '@/lib/engraving-supply/api';
import {
  engravingSignature,
  syncEngravingPatch,
  withItemEngraving,
  type EngravingItem,
  type EngravingPatch,
} from '@/lib/engraving-supply/item';

/** A técnica só entra na pergunta enquanto ninguém decidiu quem grava. */
const chosenTechnique = (item: EngravingItem): string | null =>
  item.engraving_source ? null : (item.personalizations?.[0]?.technique_id ?? null);

const techniqueOptions = (techniqueId: string | null) => ({
  queryKey: ['supplier-engraving-technique', techniqueId],
  queryFn: () => fetchTechniqueGroup(techniqueId ?? ''),
  enabled: !!techniqueId,
  staleTime: 10 * 60_000,
});

function engravingOptions(item: EngravingItem, techniqueGroup: string | null, ready = true) {
  const query: ItemEngravingQuery = {
    productId: item.product_id,
    variantId: item.product_variant_id ?? null,
    techniqueGroup,
    quantity: item.quantity,
  };
  return {
    queryKey: [
      'supplier-engraving-item',
      query.productId,
      query.variantId,
      query.techniqueGroup,
      query.quantity,
    ],
    queryFn: () => fetchItemEngraving(query),
    enabled: ready && !!query.productId && query.quantity >= 1,
    staleTime: 60_000,
  };
}

export function useItemEngraving(item: EngravingItem) {
  const techniqueId = chosenTechnique(item);
  const group = useQuery(techniqueOptions(techniqueId));
  const engraving = useQuery(
    engravingOptions(item, group.data ?? null, !techniqueId || group.isSuccess),
  );
  const result = engraving.data ?? null;
  const ruleId = item.engraving_source === 'fornecedor' ? (item.engraving_rule_id ?? null) : null;
  const sameRule = !!ruleId && result?.rule_id === ruleId;
  // O item guarda a regra, não o texto dela: se hoje vence outra, lê a gravada.
  const stored = useQuery({
    queryKey: ['supplier-engraving-rule', ruleId],
    queryFn: () => fetchSupplyRule(ruleId ?? ''),
    enabled: !!ruleId && !engraving.isLoading && !sameRule,
  });
  const source = sameRule ? result : stored.data;

  return {
    result,
    includedText: source?.included_text ?? null,
    leadDays: source?.supplier_lead_days ?? null,
    isError: group.isError || engraving.isError,
    refetch: () => {
      if (group.isError) group.refetch();
      engraving.refetch();
    },
  };
}

/**
 * Aplica a regra nos itens sem o vendedor abrir um por um. Item já salvo só é
 * reavaliado depois que quantidade, variação ou técnica mudam: orçamento pronto
 * não muda porque a regra mudou. Devolve a função que o aviso usa na troca.
 */
export function useSupplierEngravingSync<T extends EngravingItem>(
  items: readonly T[],
  setItems: (update: (prev: T[]) => T[]) => void,
) {
  const apply = useCallback(
    (index: number, patch: EngravingPatch) =>
      setItems((prev) => withItemEngraving(prev, index, patch)),
    [setItems],
  );
  const firstSeen = useRef(new Map<string, string>());
  const touched = useRef(new Set<string>());
  const targets = items.flatMap((item, index) => {
    if (item.id) {
      const signature = engravingSignature(item);
      const first = firstSeen.current.get(item.id);
      if (first === undefined) firstSeen.current.set(item.id, signature);
      else if (first !== signature) touched.current.add(item.id);
      if (!touched.current.has(item.id)) return [];
    }
    return [{ item, index, techniqueId: chosenTechnique(item) }];
  });

  // `useQueries` não aceita chave repetida: uma leitura por técnica e por pergunta.
  const techniqueIds = [...new Set(targets.flatMap((t) => (t.techniqueId ? [t.techniqueId] : [])))];
  const groups = useQueries({ queries: techniqueIds.map(techniqueOptions) });
  const asked = targets.flatMap((target) => {
    const group = target.techniqueId ? groups[techniqueIds.indexOf(target.techniqueId)] : undefined;
    if (target.techniqueId && !group?.isSuccess) return [];
    const options = engravingOptions(target.item, group?.data ?? null);
    return [{ ...target, options, key: JSON.stringify(options.queryKey) }];
  });
  const questions = [...new Map(asked.map((a) => [a.key, a.options])).entries()];
  const results = useQueries({ queries: questions.map(([, options]) => options) });

  useEffect(() => {
    for (const { item, index, key } of asked) {
      const result = results[questions.findIndex(([k]) => k === key)]?.data;
      if (!result) continue;
      const patch = syncEngravingPatch(item, result);
      if (patch) apply(index, patch);
    }
  });

  return apply;
}
