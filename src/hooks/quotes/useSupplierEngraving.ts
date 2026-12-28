/** Gravação do fornecedor no orçamento: leitura por item e aplicação automática. */
import { useCallback, useEffect, useRef } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useCustomizationPriceCalculator } from '@/hooks/simulation/useCustomizationPrice';
import {
  fetchItemEngraving,
  fetchTechniqueGroup,
  type ItemEngravingQuery,
} from '@/lib/engraving-supply/api';
import {
  engravingSignature,
  needsPrice,
  normalizePersonalizations,
  syncEngravingPatch,
  withItemEngraving,
  type EngravingItem,
  type EngravingPatch,
  type EngravingPersonalization,
  type TechniqueGroups,
} from '@/lib/engraving-supply/item';

/** Enquanto ninguém decidiu quem grava, a técnica é a da primeira gravação configurada. */
const undecidedTechnique = (item: EngravingItem): string | null =>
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

/** Grupo de cada técnica; só entram no mapa as já consultadas. */
export function useTechniqueGroups(techniqueIds: readonly string[]): TechniqueGroups {
  const ids = [...new Set(techniqueIds.filter(Boolean))];
  const queries = useQueries({ queries: ids.map(techniqueOptions) });
  const groups = new Map<string, string | null>();
  ids.forEach((id, i) => {
    const query = queries[i];
    if (query?.isSuccess) groups.set(id, query.data);
  });
  return groups;
}

export function useItemEngraving(item: EngravingItem) {
  const techniqueId = undecidedTechnique(item);
  const group = useQuery(techniqueOptions(techniqueId));
  const askedGroup = item.engraving_source
    ? (item.engraving_technique_group ?? null)
    : (group.data ?? null);
  const engraving = useQuery(engravingOptions(item, askedGroup, !techniqueId || group.isSuccess));

  return {
    result: engraving.data ?? null,
    askedGroup,
    isError: group.isError || engraving.isError,
    refetch: () => {
      if (group.isError) group.refetch();
      engraving.refetch();
    },
  };
}

const priceKey = (quantity: number, p: EngravingPersonalization) => [
  'supplier-engraving-price',
  p.technique_id,
  quantity,
  p.colors_count ?? 1,
  p.width_cm ?? null,
  p.height_cm ?? null,
];

/**
 * Aplica a regra nos itens sem o vendedor abrir um por um. Item já salvo só é
 * reavaliado depois que quantidade ou técnica mudam: orçamento pronto não muda
 * porque a regra mudou. Devolve a função que o aviso usa nas trocas.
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
    return [{ item, index, techniqueId: undecidedTechnique(item) }];
  });

  const groups = useTechniqueGroups([
    ...targets.flatMap((t) => (t.techniqueId ? [t.techniqueId] : [])),
    ...items.flatMap((item) =>
      item.engraving_source === 'fornecedor'
        ? (item.personalizations ?? [])
            .filter((p) => p.supplier_engraved === undefined)
            .map((p) => p.technique_id)
        : [],
    ),
  ]);

  const asked = targets.flatMap((target) => {
    const { item, techniqueId } = target;
    if (techniqueId && !groups.has(techniqueId)) return [];
    const group = item.engraving_source
      ? (item.engraving_technique_group ?? null)
      : (groups.get(techniqueId ?? '') ?? null);
    const options = engravingOptions(item, group);
    return [{ ...target, group, options, key: JSON.stringify(options.queryKey) }];
  });
  // `useQueries` não aceita chave repetida: uma leitura por pergunta.
  const questions = [...new Map(asked.map((a) => [a.key, a.options])).entries()];
  const results = useQueries({ queries: questions.map(([, options]) => options) });

  // Gravação que deixou de ser do fornecedor volta a ter o preço da Promo.
  const { calculatePriceDetailed } = useCustomizationPriceCalculator();
  const unpriced = items.flatMap((item) =>
    (item.engraving_source === undefined ? [] : (item.personalizations ?? []))
      .filter((p) => needsPrice(p) && !!p.technique_id)
      .map((p) => ({
        quantity: item.quantity,
        p,
        key: JSON.stringify(priceKey(item.quantity, p)),
      })),
  );
  const priceQuestions = [...new Map(unpriced.map((u) => [u.key, u])).values()];
  const prices = useQueries({
    queries: priceQuestions.map(({ quantity, p }) => ({
      queryKey: priceKey(quantity, p),
      queryFn: () =>
        calculatePriceDetailed({
          areaId: p.technique_id,
          quantidade: quantity,
          numCores: p.colors_count ?? 1,
          larguraCm: p.width_cm ?? null,
          alturaCm: p.height_cm ?? null,
        }),
      staleTime: 60_000,
    })),
  });

  useEffect(() => {
    const patched = new Set<number>();
    for (const { item, index, group, key } of asked) {
      const result = results[questions.findIndex(([k]) => k === key)]?.data;
      if (!result) continue;
      const patch = syncEngravingPatch(item, result, group);
      if (!patch) continue;
      patched.add(index);
      apply(index, patch);
    }
    items.forEach((item, index) => {
      // Um ajuste por vez: o próximo parte do item já atualizado.
      if (patched.has(index) || item.engraving_source === undefined) return;
      const normalized = normalizePersonalizations(item, groups);
      const current = normalized ?? item.personalizations ?? [];
      let priced = false;
      const next = current.map((p) => {
        if (!needsPrice(p)) return p;
        const key = JSON.stringify(priceKey(item.quantity, p));
        const price = prices[priceQuestions.findIndex((q) => q.key === key)]?.data?.result;
        if (!price?.total_cobrado) return p;
        priced = true;
        return {
          ...p,
          personalized_quantity: item.quantity,
          setup_cost: price.setup_total,
          unit_cost: price.preco_unitario,
          total_cost: price.total_cobrado,
        };
      });
      if (normalized || priced) apply(index, { personalizations: next });
    });
  });

  return apply;
}
