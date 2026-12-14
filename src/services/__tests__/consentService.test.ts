/**
 * consentService ? o unico caminho do app para gravar consentimento.
 * Defeito que o teste impede: trocar a RPC por insert direto (o cliente passaria a
 * escolher o `user_id`) ou engolir erro sem rastro de log.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  loggerWarn: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: mocks.rpc, from: mocks.from },
}));

vi.mock('@/lib/telemetry/structuredLogger', () => ({
  createClientLogger: () => ({ warn: mocks.loggerWarn, info: vi.fn(), error: vi.fn() }),
}));

import {
  listMyConsents,
  recordConsent,
  recordTermsConsent,
  TERMS_VERSION,
} from '@/services/consentService';

beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.from.mockReset();
  mocks.loggerWarn.mockReset();
});

describe('consentService ? gravar consentimento', () => {
  it('manda a RPC com kind, versao vigente, granted e origem login', async () => {
    mocks.rpc.mockResolvedValue({ data: '11111111-1111-1111-1111-111111111111', error: null });

    const result = await recordTermsConsent();

    expect(result).toEqual({ ok: true, id: '11111111-1111-1111-1111-111111111111' });
    expect(mocks.rpc).toHaveBeenCalledWith('record_consent', {
      p_kind: 'terms',
      p_version: TERMS_VERSION,
      p_granted: true,
      p_source: 'login',
    });
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('revogacao grava granted=false (linha nova, nunca update)', async () => {
    mocks.rpc.mockResolvedValue({ data: '22222222-2222-2222-2222-222222222222', error: null });

    await recordConsent('marketing', false, { source: 'settings' });

    expect(mocks.rpc).toHaveBeenCalledWith('record_consent', {
      p_kind: 'marketing',
      p_version: TERMS_VERSION,
      p_granted: false,
      p_source: 'settings',
    });
  });

  it('tipo desconhecido nao chega ao banco', async () => {
    const result = await recordConsent('tracking' as never, true);
    expect(result).toEqual({ ok: false, error: 'invalid_consent_kind' });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('versao vazia nao chega ao banco', async () => {
    const result = await recordConsent('terms', true, { version: '   ' });
    expect(result).toEqual({ ok: false, error: 'invalid_consent_version' });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('erro da RPC vira resultado explicito e log (nunca sucesso silencioso)', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'rls_denied' } });

    const result = await recordConsent('terms', true);

    expect(result).toEqual({ ok: false, error: 'rls_denied' });
    expect(mocks.loggerWarn).toHaveBeenCalledWith('record_consent_failed', {
      kind: 'terms',
      granted: true,
      version: TERMS_VERSION,
      error: 'rls_denied',
    });
  });

  it('RPC sem id devolve falha (nao inventa consentimento)', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    const result = await recordConsent('privacy', true);
    expect(result).toEqual({ ok: false, error: 'no_id_returned' });
  });
});

describe('consentService ? historico do titular', () => {
  const buildChain = (payload: { data: unknown; error: unknown }) => {
    const limit = vi.fn().mockResolvedValue(payload);
    const order = vi.fn(() => ({ limit }));
    const select = vi.fn(() => ({ order }));
    return { select, order, limit };
  };

  it('le a propria trilha em ordem decrescente', async () => {
    const chain = buildChain({
      data: [
        { id: 'a', kind: 'terms', version: '2026-12-14', granted: true, source: 'login', created_at: '2026-12-14T10:00:00Z' },
      ],
      error: null,
    });
    mocks.from.mockReturnValue(chain);

    const rows = await listMyConsents();

    expect(mocks.from).toHaveBeenCalledWith('consent_logs');
    expect(chain.select).toHaveBeenCalledWith('id, kind, version, granted, source, created_at');
    expect(chain.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(chain.limit).toHaveBeenCalledWith(50);
    expect(rows).toHaveLength(1);
    expect(rows[0].granted).toBe(true);
  });

  it('falha de leitura devolve lista vazia com log, sem quebrar a tela', async () => {
    const chain = buildChain({ data: null, error: { message: 'boom' } });
    mocks.from.mockReturnValue(chain);

    await expect(listMyConsents()).resolves.toEqual([]);
    expect(mocks.loggerWarn).toHaveBeenCalledWith('list_consents_failed', { error: 'boom' });
  });
});