/**
 * Testes — useQuoteFunnel
 *
 * Hook puramente funcional (useMemo) que calcula contagens por etapa
 * do funil de orçamentos: created → sent → approved → converted.
 *
 * Invariantes:
 *   - quotes=[] → todos counts 0, avgCycleDays=null
 *   - total = quotes.length
 *   - etapa 1 é "Criados" (base do funil), NÃO a contagem de status 'draft'
 *   - sentTotal = sent + viewed + approved + converted (pending ainda não saiu)
 *   - approvedTotal = approved + converted
 *   - rateFromPrev: % relativa à etapa anterior, null para a 1ª etapa
 *   - funil cumulativo (etapas incluem as posteriores)
 *   - avgCycleDays: média de dias criação → aprovação
 */
import { renderHook } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { useQuoteFunnel } from '../useQuoteFunnel';
import type { Quote } from '@/hooks/quotes';

function q(id: string, status: string, daysAgo = 0): Quote {
  const created = new Date(Date.now() - (daysAgo + 7) * 86400000).toISOString();
  const updated = new Date(Date.now() - daysAgo * 86400000).toISOString();
  return { id, status, created_at: created, updated_at: updated } as Quote;
}

describe('useQuoteFunnel — funil de orçamentos', () => {
  // Estado vazio
  it('quotes vazio: todos counts=0, avgCycleDays=null, total=0', () => {
    const { result } = renderHook(() => useQuoteFunnel([]));
    const { stages, avgCycleDays, total } = result.current;
    expect(total).toBe(0);
    expect(avgCycleDays).toBeNull();
    expect(stages).not.toHaveLength(0);
    for (const s of stages) expect(s.count).toBe(0);
  });

  it('created rateFromPrev = null (primeira etapa)', () => {
    const { result } = renderHook(() => useQuoteFunnel([q('1', 'draft')]));
    const created = result.current.stages.find((s) => s.id === 'created');
    expect(created?.rateFromPrev).toBeNull();
  });

  // Total
  it('total = quotes.length (inclui todos os status)', () => {
    const quotes = [q('1', 'draft'), q('2', 'sent'), q('3', 'converted')];
    const { result } = renderHook(() => useQuoteFunnel(quotes));
    expect(result.current.total).toBe(3);
  });

  // Funil cumulativo
  it('sentTotal conta o que saiu para o cliente; pendente ainda não saiu', () => {
    const quotes = [
      q('1', 'draft'),
      q('2', 'sent'),
      q('3', 'pending'),
      q('4', 'approved'),
      q('5', 'converted'),
      q('6', 'pending_approval'),
    ];
    const { result } = renderHook(() => useQuoteFunnel(quotes));
    const sent = result.current.stages.find((s) => s.id === 'sent');
    // sent(1) + approved(1) + converted(1) = 3
    expect(sent?.count).toBe(3);
  });

  it('approvedTotal = approved + converted', () => {
    const quotes = [q('1', 'draft'), q('2', 'approved'), q('3', 'converted')];
    const { result } = renderHook(() => useQuoteFunnel(quotes));
    const approved = result.current.stages.find((s) => s.id === 'approved');
    expect(approved?.count).toBe(2); // approved(1) + converted(1)
  });

  it('converted count = somente converted', () => {
    const quotes = [q('1', 'approved'), q('2', 'converted'), q('3', 'converted')];
    const { result } = renderHook(() => useQuoteFunnel(quotes));
    const conv = result.current.stages.find((s) => s.id === 'converted');
    expect(conv?.count).toBe(2);
  });

  // rateFromPrev
  it('rateFromPrev de sent = (sentTotal / total) * 100', () => {
    // 2 de 4 quotes sao sent
    const quotes = [q('1', 'draft'), q('2', 'draft'), q('3', 'sent'), q('4', 'sent')];
    const { result } = renderHook(() => useQuoteFunnel(quotes));
    const sent = result.current.stages.find((s) => s.id === 'sent');
    expect(sent?.rateFromPrev).toBeCloseTo(50, 1); // 2/4 = 50%
  });

  it('rateFromPrev = 0 quando etapa anterior tem 0 items', () => {
    // Nenhum quote enviado, calcular aprovado
    const quotes = [q('1', 'draft')];
    const { result } = renderHook(() => useQuoteFunnel(quotes));
    const approved = result.current.stages.find((s) => s.id === 'approved');
    expect(approved?.rateFromPrev).toBe(0); // sentTotal=0
  });

  // avgCycleDays
  it('avgCycleDays: media de dias entre a criação e a aprovação', () => {
    // aprovado sem resposta registrada: updated_at é a aprovação (7 dias de ciclo)
    const aprovado = q('1', 'approved', 7);
    // convertido 30 dias depois: vale a data da resposta do cliente (3 dias de ciclo)
    const convertido: Quote = {
      ...q('2', 'converted', 0),
      created_at: new Date(Date.now() - 37 * 86400000).toISOString(),
      client_response_at: new Date(Date.now() - 34 * 86400000).toISOString(),
    };
    const { result } = renderHook(() => useQuoteFunnel([aprovado, convertido]));
    expect(result.current.avgCycleDays).toBeCloseTo(5, 0);
  });

  it('convertido sem data de aprovação não entra na média', () => {
    const { result } = renderHook(() => useQuoteFunnel([q('1', 'converted', 1)]));
    expect(result.current.avgCycleDays).toBeNull();
  });

  it('avgCycleDays = null quando nao ha quotes aprovadas/convertidas', () => {
    const quotes = [q('1', 'draft'), q('2', 'sent')];
    const { result } = renderHook(() => useQuoteFunnel(quotes));
    expect(result.current.avgCycleDays).toBeNull();
  });

  // 4 etapas corretas
  it('retorna exatamente 4 etapas na ordem correta', () => {
    const { result } = renderHook(() => useQuoteFunnel([]));
    const ids = result.current.stages.map((s) => s.id);
    expect(ids).toEqual(['created', 'sent', 'approved', 'converted']);
  });

  // Semântica da 1ª etapa: base do funil, não "Rascunho"
  it('1a etapa rotula "Criados" e nao "Rascunho"', () => {
    const { result } = renderHook(() => useQuoteFunnel([q('1', 'draft')]));
    expect(result.current.stages[0].label).toBe('Criados');
  });

  it('expired/cancelled/rejected nao sao contados como rascunho em nenhuma etapa viva', () => {
    // Cenário real de produção (2026-11-18): 2 draft + 5 expired.
    const quotes = [
      q('1', 'draft'),
      q('2', 'draft'),
      q('3', 'expired'),
      q('4', 'expired'),
      q('5', 'expired'),
      q('6', 'cancelled'),
      q('7', 'rejected'),
    ];
    const { result } = renderHook(() => useQuoteFunnel(quotes));
    const byId = Object.fromEntries(result.current.stages.map((s) => [s.id, s.count]));
    // "Criados" é a base do funil: todos os 7 foram criados no período.
    expect(byId.created).toBe(7);
    // Nenhum deles está vivo adiante — nada de inflar o enviado.
    expect(byId.sent).toBe(0);
    expect(byId.approved).toBe(0);
    expect(byId.converted).toBe(0);
  });

  // Status 'viewed' de registro antigo continua contando como enviado
  it('status viewed conta em enviado', () => {
    const { result } = renderHook(() => useQuoteFunnel([q('1', 'viewed')]));
    const byId = Object.fromEntries(result.current.stages.map((s) => [s.id, s.count]));
    expect(byId.sent).toBe(1);
  });
});
