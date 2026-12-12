import { describe, expect, it } from 'vitest';
import { pivotAutomationStats } from '../automation-stats';

describe('pivotAutomationStats', () => {
  it('pivota as 7 métricas e calcula os percentuais', () => {
    const stats = pivotAutomationStats([
      { metric: 'total_products', value: 200 },
      { metric: 'with_category', value: 150 },
      { metric: 'without_category', value: 50 },
      { metric: 'with_sale_price', value: '120' },
      { metric: 'without_sale_price', value: 80 },
      { metric: 'category_assignments', value: 310 },
      { metric: 'material_links', value: 95 },
    ]);
    expect(stats).toMatchObject({
      totalProducts: 200,
      withCategory: 150,
      withoutCategory: 50,
      withSalePrice: 120,
      withoutSalePrice: 80,
      categoryAssignments: 310,
      materialLinks: 95,
      categoryPct: 75,
      salePricePct: 60,
    });
  });

  it('arredonda a 1 casa', () => {
    const stats = pivotAutomationStats([
      { metric: 'total_products', value: 3 },
      { metric: 'with_category', value: 1 },
    ]);
    expect(stats.categoryPct).toBe(33.3);
  });

  it('sem produtos ou sem linhas: zeros e percentual nulo', () => {
    for (const input of [[], null, undefined]) {
      const stats = pivotAutomationStats(input);
      expect(stats.totalProducts).toBe(0);
      expect(stats.categoryPct).toBeNull();
      expect(stats.salePricePct).toBeNull();
    }
  });

  it('ignora métrica desconhecida e valor inválido', () => {
    const stats = pivotAutomationStats([
      { metric: 'outra', value: 9 },
      { metric: 'total_products', value: 'x' },
    ]);
    expect(stats.totalProducts).toBe(0);
  });
});
