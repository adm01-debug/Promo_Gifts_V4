import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * O ai-router reservava cota ANTES de resolver o routing. Quando a funcao nao
 * tem routing ativo, a chamada ja havia inserido uma reserva
 * `ai_usage_logs(status='pending', model='router-pending')` e travado
 * `ai_usage_quotas` FOR UPDATE ? para depois falhar em `no_routing`, sem
 * nenhum uso de IA. Em producao isso deixou 47 linhas 'router-pending'
 * (ultima em 2026-12-03 18:16Z).
 *
 * A guarda compara as posicoes no corpo de `callAiForFunction`: `getRouting(`
 * tem de aparecer antes de `acquireAiQuota(`. Antes da correcao a ordem era a
 * inversa.
 */

const RAIZ = path.resolve(import.meta.dirname, '../..');
const FONTE = path.join(RAIZ, 'supabase/functions/_shared/ai-router/index.ts');

const src = readFileSync(FONTE, 'utf8');

const corpoDe = (nome: string): string => {
  const inicio = src.indexOf(`export async function ${nome}(`);
  expect(inicio, `funcao ${nome} nao encontrada`).toBeGreaterThan(-1);
  const fim = src.indexOf('\n}', inicio);
  expect(fim, `fim de ${nome} nao encontrado`).toBeGreaterThan(inicio);
  return src.slice(inicio, fim);
};

describe('ai-router: routing resolvido antes de reservar cota', () => {
  const corpo = corpoDe('callAiForFunction');

  it('getRouting aparece antes de acquireAiQuota no corpo da funcao', () => {
    const posRouting = corpo.indexOf('await getRouting(');
    const posQuota = corpo.indexOf('await acquireAiQuota(');
    expect(posRouting).toBeGreaterThan(-1);
    expect(posQuota).toBeGreaterThan(-1);
    expect(posRouting).toBeLessThan(posQuota);
  });

  it('a falha por falta de routing acontece antes da chamada de quota', () => {
    const posNoRouting = corpo.indexOf('outcome: "no_routing"');
    const posQuota = corpo.indexOf('await acquireAiQuota(');
    expect(posNoRouting).toBeGreaterThan(-1);
    expect(posNoRouting).toBeLessThan(posQuota);
  });

  it('a quota continua sendo reservada no caminho feliz (nao foi removida)', () => {
    expect(corpo).toMatch(/if \(!opts\.skipQuota\) \{[\s\S]*await acquireAiQuota\(/);
    expect(corpo).toContain('outcome: "quota_blocked"');
    expect(corpo).toContain('throw new QuotaExceededError(quota);');
  });
});
