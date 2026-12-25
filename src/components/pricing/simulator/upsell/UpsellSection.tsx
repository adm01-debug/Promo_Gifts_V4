/**
 * UpsellSection — integração do cartão de upsell com o Simulador de Preço.
 *
 * Mantém no mesmo lugar o que a feature precisa (preferência do usuário,
 * técnicas disponíveis do produto e a ação de cada sugestão), para o host
 * só montar a seção.
 */
import { useCallback, useMemo } from 'react';

import { useExternalPrintAreas } from '@/hooks/simulation';
import { useSimulatorPreferences } from '@/hooks/simulation/useSimulatorPreferences';

import type { ConfiguredEngraving } from '../types';
import { flattenProductTechniques } from '../utils';
import { QUANTITY_TIERS, type UpsellSuggestion } from './upsell-engine';
import { UpsellPlusPlus } from './UpsellPlusPlus';

interface UpsellSectionProps {
  product: { id: string; name: string; price: number; category_name?: string | null };
  engravings: ConfiguredEngraving[];
  quantity: number;
  onQuantityChange: (value: number) => void;
  /** Abre o passo de nova gravação — mesmo handler do botão "Adicionar Gravação". */
  onAddEngraving: () => void;
}

export function UpsellSection({
  product,
  engravings,
  quantity,
  onQuantityChange,
  onAddEngraving,
}: UpsellSectionProps) {
  const { preferences } = useSimulatorPreferences();
  const { data: printAreas } = useExternalPrintAreas(product.id);
  const availableTechniques = useMemo(() => flattenProductTechniques(printAreas), [printAreas]);

  const handleSuggestionClick = useCallback(
    (suggestion: UpsellSuggestion) => {
      if (suggestion.type === 'quantity_tier') {
        const nextTier = QUANTITY_TIERS.find((t) => t > quantity);
        if (nextTier) onQuantityChange(nextTier);
        return;
      }
      if (suggestion.type === 'add_position' || suggestion.type === 'technique_upgrade') {
        onAddEngraving();
        return;
      }
      if (suggestion.type === 'complementary' && suggestion.targetSearch) {
        // Abre em nova aba para não descartar a simulação em andamento.
        window.open(
          `/produtos?search=${encodeURIComponent(suggestion.targetSearch)}`,
          '_blank',
          'noopener,noreferrer',
        );
      }
    },
    [quantity, onQuantityChange, onAddEngraving],
  );

  if (!preferences.showUpsellSuggestions) return null;

  return (
    <UpsellPlusPlus
      product={product}
      currentEngravings={engravings}
      availableTechniques={availableTechniques}
      quantity={quantity}
      onSuggestionClick={handleSuggestionClick}
    />
  );
}
