import { describe, it, expect } from 'vitest';
import {
  capacityLevel,
  capacityMetricLabel,
  capacityStatusText,
  formatGrowthPerDay,
  isDatabaseSizeRow,
  parseCapacityForecast,
} from '@/lib/ops/capacity-forecast';

/** Payload real de fn_capacity_forecast(90) em 2026-12-09 (doufsxqlfjyuvxuezpln). */
const real = [
  {
    metric: 'products',
    current_value: 8481,
    growth_per_day: '5.3333333333333333',
    projected_value: 8961,
    projection_date: '2027-03-09',
    status: '✅ OK',
  },
  {
    metric: 'stock_snapshots',
    current_value: 164977,
    growth_per_day: '3998.8571428571428571',
    projected_value: 524874,
    projection_date: '2027-03-09',
    status: '💡 Purge 14d já ativo via cron',
  },
  {
    metric: 'database_size_mb',
    current_value: 5671,
    growth_per_day: '0.0',
    projected_value: 0,
    projection_date: '2026-12-09',
    status: '💾 5671 MB',
  },
];

describe('parseCapacityForecast', () => {
  it('normaliza numeric textual em número', () => {
    const rows = parseCapacityForecast(real);
    expect(rows).toHaveLength(3);
    expect(rows[0].growth_per_day).toBeCloseTo(5.333, 2);
    expect(rows[1].projected_value).toBe(524874);
  });

  it('descarta linha sem metric ou sem valor atual e aceita payload vazio', () => {
    expect(parseCapacityForecast([{ metric: 'x' }, { current_value: 1 }, null])).toEqual([]);
    expect(parseCapacityForecast(null)).toEqual([]);
  });
});

describe('capacityLevel / capacityStatusText', () => {
  it('classifica pelo emoji do status', () => {
    expect(capacityLevel('✅ OK')).toBe('ok');
    expect(capacityLevel('⚠️ Considere particionamento')).toBe('warn');
    expect(capacityLevel('💡 Purge 14d já ativo via cron')).toBe('info');
    expect(capacityLevel('💾 5671 MB')).toBe('info');
  });

  it('remove o emoji inicial do texto', () => {
    expect(capacityStatusText('⚠️ Considere particionamento')).toBe('Considere particionamento');
    expect(capacityStatusText('✅ OK')).toBe('OK');
    expect(capacityStatusText('')).toBe('');
  });
});

describe('rótulos e formatação', () => {
  it('rótulo conhecido e fallback para o nome técnico', () => {
    expect(capacityMetricLabel('product_variants')).toBe('Variações de produto');
    expect(capacityMetricLabel('outra_tabela')).toBe('outra_tabela');
  });

  it('reconhece a linha de tamanho do banco', () => {
    const rows = parseCapacityForecast(real);
    expect(rows.filter(isDatabaseSizeRow)).toHaveLength(1);
  });

  it('crescimento por dia com sinal e 1 casa', () => {
    expect(formatGrowthPerDay(3998.857)).toBe('+3.998,9');
    expect(formatGrowthPerDay(0)).toBe('0');
    expect(formatGrowthPerDay(-2.5)).toBe('-2,5');
  });
});
