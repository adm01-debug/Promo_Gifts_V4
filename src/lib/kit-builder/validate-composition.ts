import { checkItemFits } from './volume-calculator';
import {
  getKitItemLineId,
  type KitBox,
  type KitItem,
  type KitPersonalization,
  type KitValidationIssue,
} from './types';
import { hasKnownKitPrice, hasKnownKitPrices } from './pricing-availability';
import {
  MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA,
  isPecaBranca,
  isTecnicaSublimacao,
} from '@/lib/personalization/sublimacao-so-branca';

interface KitValidationInput {
  /**
   * Nome do kit. Opcional para nao quebrar chamadas antigas, mas quando vem
   * vazio o kit nao pode ser levado ao orcamento: e o nome que o cliente le no
   * PDF e que o vendedor usa para reencontrar o kit depois.
   */
  name?: string | null;
  box: KitBox | null;
  items: KitItem[];
  personalization: KitPersonalization;
  kitQuantity: number;
  volumeUsagePercent: number;
  itemsWeight: number;
}

export function getKitValidationIssues({
  name: kitName,
  box: selectedBox,
  items: selectedItems,
  personalization,
  kitQuantity,
  volumeUsagePercent,
  itemsWeight,
}: KitValidationInput): KitValidationIssue[] {
  const issues: KitValidationIssue[] = [];
  if (kitName !== undefined && !(kitName ?? '').trim())
    issues.push({
      code: 'kit_name_missing',
      category: 'cadastral',
      message: 'Dê um nome ao kit',
      target: 'items',
    });
  if (!selectedBox)
    issues.push({
      code: 'box_missing',
      category: 'cadastral',
      message: 'Selecione uma caixa',
      target: 'box',
    });
  if (selectedItems.length === 0)
    issues.push({
      code: 'items_missing',
      category: 'cadastral',
      message: 'Adicione pelo menos um item ao kit',
      target: 'items',
    });
  if (!hasKnownKitPrices({ box: selectedBox, items: selectedItems }))
    issues.push({
      code: 'price_unknown',
      category: 'financeira',
      message: 'Há preço não informado ou inválido no kit',
      // Caixa sem preço se corrige no passo da caixa; item sem preço, no de itens.
      target: selectedBox && !hasKnownKitPrice(selectedBox) ? 'box' : 'items',
    });
  if (volumeUsagePercent > 100)
    issues.push({
      code: 'volume_exceeded',
      category: 'fisica',
      message: 'Volume dos itens excede a capacidade da caixa',
      target: 'items',
    });

  if (selectedBox) {
    if (selectedBox.dimensionsKnown === false) {
      issues.push({
        code: 'box_dimensions_unknown',
        category: 'cadastral',
        message: 'A caixa selecionada não possui dimensões internas confirmadas',
        target: 'box',
      });
    }
    const itemWithUnknownDimensions = selectedItems.find((item) => item.dimensionsKnown === false);
    if (itemWithUnknownDimensions) {
      issues.push({
        code: 'item_dimensions_unknown',
        category: 'cadastral',
        message: `${itemWithUnknownDimensions.name} não possui dimensões confirmadas para validação`,
        target: 'items',
        lineId: getKitItemLineId(itemWithUnknownDimensions),
      });
    }
    const incompatibleItem = selectedItems.find((item) => {
      const otherItems = selectedItems.filter((candidate) => candidate !== item);
      return !checkItemFits(item, selectedBox, otherItems, item.quantity).fits;
    });
    if (incompatibleItem) {
      issues.push({
        code: 'item_incompatible',
        category: 'fisica',
        message: `${incompatibleItem.name} não é compatível com a caixa selecionada`,
        target: 'items',
        lineId: getKitItemLineId(incompatibleItem),
      });
    }
  }

  // Weight validation
  if (selectedBox?.maxWeight && itemsWeight > selectedBox.maxWeight) {
    issues.push({
      code: 'weight_exceeded',
      category: 'fisica',
      message: `Peso dos itens (${(itemsWeight / 1000).toFixed(1)}kg) excede o limite da caixa (${(selectedBox.maxWeight / 1000).toFixed(1)}kg)`,
      target: 'items',
    });
  }

  const incompletePersonalization = [
    personalization.box,
    ...Object.values(personalization.items),
  ].find(
    (config) =>
      config.enabled &&
      (!config.techniqueId || !(config.positionCode || config.position || config.positionName)),
  );
  if (incompletePersonalization) {
    issues.push({
      code: 'personalization_incomplete',
      category: 'personalizacao',
      message: 'Conclua técnica e área de aplicação da personalização antes de revisar',
      target: 'personalization',
    });
  }

  const outOfLimitPersonalization = [
    personalization.box,
    ...Object.values(personalization.items),
  ].find((config) => config?.enabled && config.dimensionIssue);
  if (outOfLimitPersonalization?.dimensionIssue) {
    issues.push({
      code: 'personalization_dimension_exceeded',
      category: 'personalizacao',
      message: outOfLimitPersonalization.dimensionIssue,
      target: 'personalization',
    });
  }

  // E575: sublimação só em peça branca. Caixa não tem cor (isenta).
  const sublimacaoEmPecaColorida = selectedItems.filter((item) => {
    const config = personalization.items[getKitItemLineId(item)] ?? personalization.items[item.id];
    return (
      config?.enabled &&
      isTecnicaSublimacao({
        techniqueId: config.techniqueId,
        techniqueName: config.techniqueName,
        techniqueCode: config.techniqueCode,
      }) &&
      !isPecaBranca(item.selectedColor?.name)
    );
  });
  for (const item of sublimacaoEmPecaColorida) {
    issues.push({
      code: 'personalization_sublimacao_peca_branca',
      category: 'personalizacao',
      message: `${item.name}: ${MENSAGEM_SUBLIMACAO_EM_PECA_COLORIDA}`,
      target: 'personalization',
      lineId: getKitItemLineId(item),
    });
  }

  const personalizationPricingTargets = [
    { config: personalization.box, quantity: kitQuantity },
    ...selectedItems.map((item) => ({
      config: personalization.items[getKitItemLineId(item)] ?? personalization.items[item.id],
      quantity: item.quantity * kitQuantity,
    })),
  ];
  const personalizationWithoutPrice = personalizationPricingTargets.find(
    ({ config, quantity }) =>
      config?.enabled &&
      (!Number.isFinite(config.estimatedPrice) ||
        (config.estimatedPrice ?? -1) <= 0 ||
        config.pricedQuantity !== quantity ||
        !Number.isFinite(config.totalPrice) ||
        (config.totalPrice ?? -1) <= 0),
  );
  if (personalizationWithoutPrice) {
    issues.push({
      code: 'personalization_price_pending',
      category: 'financeira',
      message: 'Aguarde o preço da personalização antes de revisar ou criar o orçamento',
      target: 'personalization',
    });
  }

  return issues;
}

/** Adaptador string[] para os consumidores atuais (resumo, PDF, barra mobile, gating). */
export function getKitValidationErrors(input: KitValidationInput): string[] {
  return getKitValidationIssues(input).map((issue) => issue.message);
}
