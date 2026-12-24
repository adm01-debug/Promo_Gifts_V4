import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatVitalValue, sortVitals, vitalLabel, vitalTone } from '@/lib/telemetry/webVitalsView';
import type { WebVitalRow } from '@/pages/admin/telemetry/useAppHealth';
import { WebVitalsCard } from '../WebVitalsCard';

const row = (name: string, p75: number, over: Partial<WebVitalRow> = {}): WebVitalRow => ({
  name,
  total: 12,
  p75,
  count_good: 8,
  count_needs_improvement: 3,
  count_poor: 1,
  good_pct: 66.7,
  ...over,
});

describe('webVitalsView', () => {
  it('classifica pelo p75 com os limites oficiais', () => {
    expect(vitalTone('lcp', 2500)).toBe('good');
    expect(vitalTone('lcp', 3000)).toBe('needs-improvement');
    expect(vitalTone('lcp', 4001)).toBe('poor');
    expect(vitalTone('cls', 0.1)).toBe('good');
    expect(vitalTone('cls', 0.3)).toBe('poor');
    expect(vitalTone('inp_approx', 200)).toBe('good');
    expect(vitalTone('inp_approx', 501)).toBe('poor');
    expect(vitalTone('desconhecida', 1)).toBe('unknown');
    expect(vitalTone('lcp', null)).toBe('unknown');
  });

  it('formata valores e rótulos', () => {
    expect(formatVitalValue('lcp', 2480)).toBe('2.48 s');
    expect(formatVitalValue('inp_approx', 180.4)).toBe('180 ms');
    expect(formatVitalValue('cls', 0.0421)).toBe('0.042');
    expect(formatVitalValue('lcp', null)).toBe('—');
    expect(vitalLabel('inp_approx')).toBe('INP');
    expect(vitalLabel('xyz')).toBe('XYZ');
  });

  it('ordena LCP, INP, CLS, TTFB e as desconhecidas ao fim', () => {
    const names = sortVitals([row('zzz', 1), row('ttfb', 1), row('cls', 1), row('lcp', 1)]).map(
      (r) => r.name,
    );
    expect(names).toEqual(['lcp', 'cls', 'ttfb', 'zzz']);
  });
});

describe('WebVitalsCard', () => {
  it('mostra carregando', () => {
    render(<WebVitalsCard rows={undefined} isLoading />);
    expect(screen.queryByText('Sem amostras na janela')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('mostra erro', () => {
    render(
      <WebVitalsCard rows={undefined} isLoading={false} error={new Error('relation missing')} />,
    );
    expect(screen.getByRole('alert').textContent).toContain('relation missing');
  });

  it('mostra estado vazio sem amostras', () => {
    render(<WebVitalsCard rows={[]} isLoading={false} />);
    expect(screen.getByText('Sem amostras na janela')).toBeTruthy();
  });

  it('lista p75 e estado por métrica', () => {
    render(<WebVitalsCard rows={[row('lcp', 5000), row('cls', 0.05)]} isLoading={false} />);
    expect(screen.getByText('LCP')).toBeTruthy();
    expect(screen.getByText('5.00 s')).toBeTruthy();
    expect(screen.getByText('ruim')).toBeTruthy();
    expect(screen.getByText('bom')).toBeTruthy();
  });
});
