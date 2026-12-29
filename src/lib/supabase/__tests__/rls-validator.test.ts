/**
 * Executa o validador sobre o supabase-js real; só o fetch é simulado.
 * Como num servidor HTTP de verdade, resposta a HEAD não tem corpo.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validateRLSPolicies } from '../rls-validator';
import { findLoggerEvent, resetStructuredLoggerMock } from '@/test/mockStructuredLogger';

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn<typeof fetch>() }));

vi.mock('@/integrations/supabase/client', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient('http://localhost', 'anon-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { retry: false },
    global: { fetch: fetchMock },
  });
  return {
    supabase: {
      auth: { getSession: () => Promise.resolve({ data: { session: {} } }) },
      from: (table: string) => client.from(table),
    },
  };
});
vi.mock('@/lib/telemetry/structuredLogger', async () => {
  const mod = await import('@/test/mockStructuredLogger');
  return mod.structuredLoggerMockFactory();
});

function servidorResponde(status: number, body: string) {
  fetchMock.mockImplementation((_url, init) =>
    Promise.resolve(new Response(init?.method === 'HEAD' ? null : body, { status })),
  );
}

describe('validateRLSPolicies', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    resetStructuredLoggerMock();
  });

  it.each([
    [403, JSON.stringify({ code: '42501', message: 'permission denied' })],
    [500, JSON.stringify({ code: '42P17', message: 'infinite recursion detected in policy' })],
    [404, JSON.stringify({ code: 'PGRST205', message: 'table not found' })],
    [404, ''],
  ])('HTTP %i %s é falha real e vai como error', async (status, body) => {
    servidorResponde(status, body);

    const result = await validateRLSPolicies();

    expect(result.isHealthy).toBe(false);
    expect(result.errors).toHaveLength(4);
    expect(findLoggerEvent('rls.validator', 'rls_validation_failed')?.level).toBe('error');
  });

  it('usuário sem linhas é saudável e a consulta não baixa dados', async () => {
    servidorResponde(200, '[]');

    const result = await validateRLSPolicies();

    expect(result).toMatchObject({ isHealthy: true, errors: [], warnings: [] });
    expect(result.checks).toHaveLength(4);
    for (const [url] of fetchMock.mock.calls) {
      expect(new URL(String(url)).searchParams.get('limit')).toBe('0');
    }
    expect(findLoggerEvent('rls.validator', 'rls_validation_failed')).toBeUndefined();
  });

  it('falha de rede vira aviso, sem alarme de RLS', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const result = await validateRLSPolicies();

    expect(result.isHealthy).toBe(true);
    expect(result.warnings).toHaveLength(4);
    expect(findLoggerEvent('rls.validator', 'rls_validation_failed')).toBeUndefined();
  });
});
