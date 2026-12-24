import { describe, expect, it } from 'vitest';
import {
  classifyHealthStatus,
  dailyLastValue,
  groupVideoHealth,
  variationVsDaysAgo,
  type VideoHealthRow,
} from '../media-health';

describe('classifyHealthStatus', () => {
  it('classifica só pelo emoji inicial', () => {
    expect(classifyHealthStatus('✅ OK')).toBe('ok');
    expect(classifyHealthStatus('⚠️ ATENÇÃO')).toBe('warning');
    expect(classifyHealthStatus('⚠️')).toBe('warning');
    expect(classifyHealthStatus('❌ PROBLEMA')).toBe('problem');
    expect(classifyHealthStatus('📊 INFO')).toBe('info');
    expect(classifyHealthStatus('📹')).toBe('info');
    expect(classifyHealthStatus(null)).toBe('info');
  });

  it('não confia no texto: "OK" sem emoji não vira ok', () => {
    expect(classifyHealthStatus('OK')).toBe('info');
    expect(classifyHealthStatus('PROBLEMA')).toBe('info');
  });
});

describe('groupVideoHealth', () => {
  const rows: VideoHealthRow[] = [
    { categoria: 'QUALIDADE', metrica: 'Vídeos sem duração', valor: '85', status: '⚠️' },
    { categoria: 'GERAL', metrica: 'Total de vídeos', valor: '914', status: '📊' },
    { categoria: 'CLOUDFLARE', metrica: 'Vídeos com erro', valor: '3', status: '❌' },
    { categoria: 'CLOUDFLARE', metrica: 'Vídeos prontos', valor: '833', status: '✅' },
    { categoria: 'ZZ_NOVA', metrica: 'x', valor: '1', status: '✅' },
  ];

  it('agrupa por categoria na ordem conhecida e deixa categorias novas por último', () => {
    const groups = groupVideoHealth(rows);
    expect(groups.map((g) => g.categoria)).toEqual(['GERAL', 'CLOUDFLARE', 'QUALIDADE', 'ZZ_NOVA']);
    expect(groups[1].rows).toHaveLength(2);
  });

  it('marca o pior nível de cada grupo', () => {
    const byName = Object.fromEntries(groupVideoHealth(rows).map((g) => [g.categoria, g.worst]));
    expect(byName).toEqual({
      GERAL: 'info',
      CLOUDFLARE: 'problem',
      QUALIDADE: 'warning',
      ZZ_NOVA: 'info',
    });
  });

  it('lista vazia gera nenhum grupo', () => {
    expect(groupVideoHealth([])).toEqual([]);
  });
});

describe('dailyLastValue', () => {
  it('fica com o último valor de cada dia, em ordem cronológica', () => {
    const out = dailyLastValue([
      { ran_at: '2026-12-02T23:51:00Z', critico_count: 90, sem_normalizacao_count: 10 },
      { ran_at: '2026-12-01T10:51:00Z', critico_count: 100, sem_normalizacao_count: 20 },
      { ran_at: '2026-12-01T23:51:00Z', critico_count: 95, sem_normalizacao_count: 18 },
      { ran_at: '2026-12-02T01:51:00Z', critico_count: 99, sem_normalizacao_count: 12 },
    ]);
    expect(out).toEqual([
      { day: '2026-12-01', critico: 95, semNormalizacao: 18 },
      { day: '2026-12-02', critico: 90, semNormalizacao: 10 },
    ]);
  });
});

describe('variationVsDaysAgo', () => {
  const points = Array.from({ length: 10 }, (_, i) => ({
    day: `2026-12-${String(i + 1).padStart(2, '0')}`,
    critico: 100 - i * 5,
    semNormalizacao: 10,
  }));

  it('compara o último dia com 7 dias antes', () => {
    // último = dia 10 (55); 7 dias antes = dia 03 (90)
    expect(variationVsDaysAgo(points, 'critico', 7)).toEqual({
      delta: -35,
      current: 55,
      previous: 90,
    });
    expect(variationVsDaysAgo(points, 'semNormalizacao', 7)?.delta).toBe(0);
  });

  it('com série curta usa o ponto mais antigo', () => {
    expect(variationVsDaysAgo(points.slice(6), 'critico', 7)).toEqual({
      delta: -15,
      current: 55,
      previous: 70,
    });
  });

  it('sem base de comparação devolve null', () => {
    expect(variationVsDaysAgo([], 'critico')).toBeNull();
    expect(variationVsDaysAgo(points.slice(0, 1), 'critico')).toBeNull();
  });
});
