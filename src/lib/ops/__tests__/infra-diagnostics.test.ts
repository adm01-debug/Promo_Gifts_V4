import { describe, expect, it } from 'vitest';
import {
  formatAgeHours,
  indexRecommendationStatus,
  ingestionAgeStatus,
  ingestionFeedStatus,
  ingestionRunStatus,
  parseIndexUsageReport,
  parseIngestionHealth,
  type IngestionFeedRow,
} from '@/lib/ops/infra-diagnostics';

const feed = (over: Partial<IngestionFeedRow>): IngestionFeedRow => ({
  supplier_code: 'STRICKER',
  feed: 'stock',
  ultimo_status: 'ok',
  ultimo_run: '2026-12-09T07:00:00Z',
  idade_horas: 2,
  fetched: 10,
  upserted: 10,
  errors: 0,
  ...over,
});

describe('ingestionAgeStatus', () => {
  it('verde < 24h, amarelo < 72h, vermelho acima, sem dado = unknown', () => {
    expect(ingestionAgeStatus(23.9)).toBe('ok');
    expect(ingestionAgeStatus(24)).toBe('warn');
    expect(ingestionAgeStatus(71.9)).toBe('warn');
    expect(ingestionAgeStatus(72)).toBe('critical');
    expect(ingestionAgeStatus(null)).toBe('unknown');
    expect(ingestionAgeStatus(Number.NaN)).toBe('unknown');
  });
});

describe('ingestionRunStatus / ingestionFeedStatus', () => {
  it('classifica o status do último run', () => {
    expect(ingestionRunStatus('ok')).toBe('ok');
    expect(ingestionRunStatus('ok_com_erros')).toBe('warn');
    expect(ingestionRunStatus('failed')).toBe('critical');
    expect(ingestionRunStatus('aborted_rate_limit')).toBe('critical');
    expect(ingestionRunStatus(null)).toBe('unknown');
  });

  it('usa o pior entre idade e status', () => {
    expect(ingestionFeedStatus(feed({}))).toBe('ok');
    expect(ingestionFeedStatus(feed({ idade_horas: 4058 }))).toBe('critical');
    expect(ingestionFeedStatus(feed({ ultimo_status: 'failed' }))).toBe('critical');
    expect(ingestionFeedStatus(feed({ ultimo_status: 'ok_com_erros' }))).toBe('warn');
  });
});

describe('formatAgeHours', () => {
  it('mostra horas até 48h e dias depois', () => {
    expect(formatAgeHours(2.4)).toBe('2 h');
    expect(formatAgeHours(193.75)).toBe('8 d');
    expect(formatAgeHours(null)).toBe('—');
  });
});

describe('indexRecommendationStatus', () => {
  it('AVALIAR vira atenção; MANTER/OK viram ok', () => {
    expect(indexRecommendationStatus('AVALIAR: sem uso')).toBe('warn');
    expect(indexRecommendationStatus('OK (usado)')).toBe('ok');
    expect(indexRecommendationStatus('MANTER (PK)')).toBe('ok');
    expect(indexRecommendationStatus(undefined)).toBe('unknown');
  });
});

describe('parseIndexUsageReport', () => {
  it('normaliza linhas e descarta as sem índice', () => {
    const rows = parseIndexUsageReport([
      {
        tabela: 'public.products',
        indice: 'idx_a',
        tamanho: '13 MB',
        scans: '0',
        tipo: 'GIN',
        recomendacao: 'AVALIAR: sem uso',
      },
      { tabela: 'public.x' },
      'lixo',
    ]);
    expect(rows).toEqual([
      {
        tabela: 'public.products',
        indice: 'idx_a',
        tamanho: '13 MB',
        scans: 0,
        tipo: 'GIN',
        recomendacao: 'AVALIAR: sem uso',
      },
    ]);
  });

  it('payload que não é lista vira vazio', () => {
    expect(parseIndexUsageReport(null)).toEqual([]);
    expect(parseIndexUsageReport({})).toEqual([]);
  });
});

describe('parseIngestionHealth', () => {
  it('normaliza o jsonb da RPC', () => {
    const parsed = parseIngestionHealth({
      checked_at: '2026-12-09T09:15:17Z',
      corridas_24h: 0,
      falhas_24h: 2,
      por_fornecedor_feed: [
        {
          supplier_code: 'STRICKER',
          feed: 'stock',
          ultimo_status: 'ok',
          ultimo_run: '2026-06-23T07:00:25Z',
          idade_horas: 4058.25,
          fetched: 3546,
          upserted: 3546,
          errors: 0,
        },
        { feed: 'sem-fornecedor' },
      ],
    });
    expect(parsed.falhas_24h).toBe(2);
    expect(parsed.por_fornecedor_feed).toHaveLength(1);
    expect(parsed.por_fornecedor_feed[0]).toMatchObject({
      supplier_code: 'STRICKER',
      fetched: 3546,
    });
  });

  it('payload vazio ou inválido vira estado vazio', () => {
    expect(parseIngestionHealth(null)).toEqual({
      checked_at: null,
      corridas_24h: 0,
      falhas_24h: 0,
      por_fornecedor_feed: [],
    });
  });
});
