import { describe, it, expect, vi, beforeEach } from 'vitest';
import { telemetryService } from '../telemetryService';

const { insert } = vi.hoisted(() => ({ insert: vi.fn() }));

vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), warn: vi.fn(), error: vi.fn(), log: vi.fn() },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ insert }) },
}));

describe('telemetryService', () => {
  beforeEach(() => {
    insert.mockReset();
    insert.mockResolvedValue({ error: null });
    telemetryService.__reset();
  });

  it('junta os eventos e grava num único insert', async () => {
    telemetryService.log({ event_type: 'error', name: 'a' });
    telemetryService.log({ event_type: 'api_fail', name: 'b', durationMs: -5 });
    expect(insert).not.toHaveBeenCalled();

    await telemetryService.__flushNow();

    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0]?.[0]).toEqual([
      expect.objectContaining({ event_type: 'error', name: 'a' }),
      expect.objectContaining({ event_type: 'api_fail', name: 'b', duration_ms: 0 }),
    ]);
  });

  it('metadado grande demais é substituído por um resumo', async () => {
    telemetryService.log({
      event_type: 'error',
      name: 'grande',
      metadata: { texto: 'x'.repeat(9000) },
    });

    await telemetryService.__flushNow();

    expect(insert.mock.calls[0]?.[0]?.[0]?.metadata).toEqual(
      expect.objectContaining({ truncated: true }),
    );
  });

  it('medida de desempenho abaixo de 100 ms não entra', async () => {
    telemetryService.logPerformance('rapida', 50);

    await telemetryService.__flushNow();

    expect(insert).not.toHaveBeenCalled();
  });
});
