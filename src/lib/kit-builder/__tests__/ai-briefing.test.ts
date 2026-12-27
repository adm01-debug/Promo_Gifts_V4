import { describe, expect, it } from 'vitest';
import {
  applyChosenBudget,
  parseBudgetRange,
  parseKitQuantity,
} from '@/lib/kit-builder/ai-briefing';
import type { KitAISuggestionBrief } from '@/lib/kit-builder/types';

const brief: KitAISuggestionBrief = {
  kit_type: 'montado',
  box_keywords: ['kraft'],
  item_keywords: ['caneca'],
  target_price_brl: { min: 180, max: 220 },
  narrative: 'Boas-vindas',
};

describe('números escolhidos no briefing da IA', () => {
  it('converte as opções do formulário em número', () => {
    expect(parseKitQuantity('50 kits')).toBe(50);
    expect(parseKitQuantity('')).toBeUndefined();
    expect(parseBudgetRange('Até R$ 150')).toEqual({ max: 150 });
    expect(parseBudgetRange('Acima de R$ 250')).toEqual({ min: 250 });
    expect(parseBudgetRange('')).toBeUndefined();
  });

  it('a faixa escolhida prevalece sobre a do modelo', () => {
    expect(applyChosenBudget(brief, 'Até R$ 150').target_price_brl).toEqual({ min: 0, max: 150 });
    expect(applyChosenBudget(brief, 'Até R$ 250').target_price_brl).toEqual({ min: 180, max: 250 });
    expect(applyChosenBudget(brief, 'Acima de R$ 250').target_price_brl).toEqual({
      min: 250,
      max: 500,
    });
  });

  it('sem faixa escolhida devolve a própria sugestão', () => {
    expect(applyChosenBudget(brief, '')).toBe(brief);
  });
});
