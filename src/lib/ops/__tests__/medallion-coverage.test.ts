import { describe, it, expect } from 'vitest';
import {
  buildCoverageTrend,
  formatTrendDay,
  parseCoverageHistory,
  parseCoverageRegressions,
  regressionSeverity,
  regressionsOverall,
  type CoverageRegressionRow,
} from '@/lib/ops/medallion-coverage';

const reg = (queda: number): CoverageRegressionRow => ({
  fornecedor: 'XBZ',
  camada: 'ouro',
  metrica: 'ncm',
  maximo_7d: 99,
  atual: 99 - queda,
  queda_pp: queda,
});

describe('regressionSeverity / regressionsOverall', () => {
  it('vermelho só acima de 5 pontos', () => {
    expect(regressionSeverity(2.1)).toBe('warn');
    expect(regressionSeverity(5)).toBe('warn');
    expect(regressionSeverity(5.1)).toBe('critical');
  });

  it('selo geral: verde sem quedas, amarelo, vermelho se alguma passa de 5', () => {
    expect(regressionsOverall([])).toBe('ok');
    expect(regressionsOverall([reg(3)])).toBe('warn');
    expect(regressionsOverall([reg(3), reg(8)])).toBe('critical');
  });
});

describe('parseCoverageRegressions', () => {
  it('aceita numeric como string e descarta linha sem queda válida', () => {
    const rows = parseCoverageRegressions([
      {
        fornecedor: 'Spot',
        camada: 'prata',
        metrica: 'tags',
        maximo_7d: '88.5',
        atual: '84.0',
        queda_pp: '4.5',
      },
      { fornecedor: 'Spot', camada: 'prata', metrica: 'ipi', queda_pp: null },
      'lixo',
    ]);
    expect(rows).toEqual([
      {
        fornecedor: 'Spot',
        camada: 'prata',
        metrica: 'tags',
        maximo_7d: 88.5,
        atual: 84,
        queda_pp: 4.5,
      },
    ]);
  });

  it('payload que não é lista vira vazio', () => {
    expect(parseCoverageRegressions(undefined)).toEqual([]);
    expect(parseCoverageRegressions({})).toEqual([]);
  });
});

describe('parseCoverageHistory / buildCoverageTrend', () => {
  const history = parseCoverageHistory([
    { dia: '2026-12-02', camada: 'ouro', cobertura_media: '91.2' },
    { dia: '2026-12-01', camada: 'ouro', cobertura_media: 90 },
    { dia: '2026-12-01', camada: 'bronze', cobertura_media: 40.5 },
    { dia: '2026-12-02', camada: 'bronze', cobertura_media: null },
    { camada: 'ouro', cobertura_media: 1 },
  ]);

  it('descarta pontos inválidos', () => {
    expect(history).toHaveLength(3);
  });

  it('pivota por dia, ordena por data e lista as camadas', () => {
    const trend = buildCoverageTrend(history);
    expect(trend.camadas).toEqual(['bronze', 'ouro']);
    expect(trend.points).toEqual([
      { dia: '2026-12-01', ouro: 90, bronze: 40.5 },
      { dia: '2026-12-02', ouro: 91.2 },
    ]);
  });

  it('histórico vazio gera tendência vazia', () => {
    expect(buildCoverageTrend([])).toEqual({ camadas: [], points: [] });
  });

  it('formata o dia sem aplicar fuso', () => {
    expect(formatTrendDay('2026-12-09')).toBe('09/12');
    expect(formatTrendDay('x')).toBe('x');
  });
});
