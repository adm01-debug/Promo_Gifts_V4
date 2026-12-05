import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getStockFreshness,
  DEFAULT_STOCK_FRESHNESS_THRESHOLD_DAYS,
} from './stock-freshness';

describe('getStockFreshness', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const daysAgo = (n: number) =>
    new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

  it('usa 15 dias como limite padrão de estoque', () => {
    expect(DEFAULT_STOCK_FRESHNESS_THRESHOLD_DAYS).toBe(15);
  });

  it('marca como fresh abaixo da metade do limite', () => {
    const f = getStockFreshness(daysAgo(2), 15);
    expect(f.status).toBe('fresh');
    expect(f.shouldWarn).toBe(false);
    expect(f.daysSinceUpdate).toBe(2);
  });

  it('marca como aging entre a metade e o limite', () => {
    const f = getStockFreshness(daysAgo(10), 15);
    expect(f.status).toBe('aging');
    expect(f.shouldWarn).toBe(true);
    expect(f.isStale).toBe(false);
  });

  it('marca como stale ao atingir o limite (>=)', () => {
    expect(getStockFreshness(daysAgo(15), 15).status).toBe('stale');
    expect(getStockFreshness(daysAgo(180), 15).isStale).toBe(true);
  });

  it('trata estrada sem data como unknown sem alarmar', () => {
    for (const v of [null, undefined, '']) {
      const f = getStockFreshness(v, 15);
      expect(f.status).toBe('unknown');
      expect(f.shouldWarn).toBe(false);
      expect(f.daysSinceUpdate).toBeNull();
    }
  });

  it('trata data inválida como unknown', () => {
    expect(getStockFreshness('nao-e-data', 15).status).toBe('unknown');
  });

  it('cai no padrão quando o limite é inválido', () => {
    expect(getStockFreshness(daysAgo(1), 0).thresholdDays).toBe(15);
    expect(getStockFreshness(daysAgo(1), null).thresholdDays).toBe(15);
    expect(getStockFreshness(daysAgo(1), -5).thresholdDays).toBe(15);
  });

  it('nunca reporta dias negativos para data futura', () => {
    const f = getStockFreshness(daysAgo(-3), 15);
    expect(f.daysSinceUpdate).toBe(0);
    expect(f.status).toBe('fresh');
  });

  it('inclui a data absoluta no tooltip', () => {
    const f = getStockFreshness(daysAgo(30), 15);
    expect(f.tooltip).toMatch(/2026/);
    expect(f.tooltip).toMatch(/30 dias/);
  });
});
