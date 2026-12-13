import { describe, expect, it, vi, beforeEach } from 'vitest';

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: toastError } }));

import { blockIfDiscountBeyondApproval, exceedsThreshold } from '../discount-approval-guard';

const base = {
  isDiscountBeyondApproval: true,
  realDiscountPercent: 42.5,
  myBlockingThreshold: 40,
};

describe('blockIfDiscountBeyondApproval', () => {
  beforeEach(() => toastError.mockClear());

  it('nao bloqueia rascunho', () => {
    expect(blockIfDiscountBeyondApproval({ ...base, status: 'draft' })).toBe(false);
    expect(toastError).not.toHaveBeenCalled();
  });

  it('nao bloqueia quando o desconto esta dentro da alcada', () => {
    expect(
      blockIfDiscountBeyondApproval({
        ...base,
        status: 'pending_approval',
        isDiscountBeyondApproval: false,
      }),
    ).toBe(false);
    expect(toastError).not.toHaveBeenCalled();
  });

  it('bloqueia envio acima da alcada e explica os percentuais', () => {
    expect(blockIfDiscountBeyondApproval({ ...base, status: 'pending_approval' })).toBe(true);
    expect(toastError).toHaveBeenCalledTimes(1);
    const [, options] = toastError.mock.calls[0];
    expect(options.description).toContain('42.50%');
    expect(options.description).toContain('40.00%');
  });

  it('teto nulo aparece como 0,00% na mensagem', () => {
    blockIfDiscountBeyondApproval({ ...base, status: 'pending', myBlockingThreshold: null });
    const [, options] = toastError.mock.calls[0];
    expect(options.description).toContain('0.00%');
  });
});

describe('exceedsThreshold', () => {
  it('teto nulo nunca excede', () => {
    expect(exceedsThreshold(90, null)).toBe(false);
  });

  it('exatamente no teto nao excede', () => {
    expect(exceedsThreshold(10, 10)).toBe(false);
  });

  it('acima do teto excede', () => {
    expect(exceedsThreshold(10.01, 10)).toBe(true);
  });
});
