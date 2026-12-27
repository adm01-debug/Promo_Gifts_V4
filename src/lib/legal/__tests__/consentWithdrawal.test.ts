import { beforeEach, describe, expect, it, vi } from 'vitest';

const { recordConsent } = vi.hoisted(() => ({ recordConsent: vi.fn() }));
vi.mock('@/services/consentService', () => ({ recordConsent }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import {
  hasWithdrawalMarker,
  isConsentWithdrawn,
  reacceptConsent,
  withdrawConsent,
} from '../consentWithdrawal';
import { CONSENT_VERSIONS } from '../consent-versions';

const row = (kind: string, granted: boolean, day: number, source = 'web') => ({
  kind,
  granted,
  source,
  accepted_at: `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`,
});

describe('isConsentWithdrawn', () => {
  it('vale a decisão mais recente de cada documento', () => {
    expect(isConsentWithdrawn([])).toBe(false);
    expect(isConsentWithdrawn([row('terms', true, 1), row('terms', false, 2)])).toBe(true);
    expect(isConsentWithdrawn([row('terms', false, 2), row('terms', true, 3, 'reaceite')])).toBe(
      false,
    );
  });

  it('o registro automático do login não desfaz a retirada', () => {
    expect(isConsentWithdrawn([row('terms', false, 2), row('terms', true, 3, 'login')])).toBe(true);
  });
});

describe('retirar e aceitar de novo', () => {
  beforeEach(() => {
    recordConsent.mockReset().mockResolvedValue({ ok: true, id: '1' });
    window.localStorage.clear();
  });

  it('retirar grava linhas novas com granted=false', async () => {
    await withdrawConsent('u1');
    expect(recordConsent.mock.calls.map(([kind, granted]) => [kind, granted])).toEqual([
      ['terms', false],
      ['privacy', false],
    ]);
    expect(recordConsent.mock.calls[0]?.[2].version).toContain(`${CONSENT_VERSIONS.terms}+`);
    expect(hasWithdrawalMarker('u1')).toBe(true);
  });

  it('falha ao retirar os termos não marca nada', async () => {
    recordConsent.mockResolvedValue({ ok: false, error: 'rede' });
    await expect(withdrawConsent('u1')).rejects.toThrow('rede');
    expect(hasWithdrawalMarker('u1')).toBe(false);
  });

  it('aceitar de novo a mesma versão grava outra linha', async () => {
    window.localStorage.setItem('consent-withdrawn:u1', '1');
    recordConsent.mockResolvedValueOnce({ ok: false, error: 'duplicate key value' });
    await reacceptConsent('u1');
    expect(recordConsent).toHaveBeenCalledTimes(3);
    expect(recordConsent.mock.calls[1]?.[2].version).toContain('+aceite.');
    expect(hasWithdrawalMarker('u1')).toBe(false);
  });
});
