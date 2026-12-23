import { describe, expect, it } from 'vitest';
import { isCredentialRefusal } from '../is-credential-refusal';

describe('isCredentialRefusal', () => {
  it.each([400, 401, 403, 422])('%i conta como tentativa falha', (status) => {
    expect(isCredentialRefusal({ status })).toBe(true);
  });

  it.each([undefined, 0, 429, 500, 503, 504])('%s não conta', (status) => {
    expect(isCredentialRefusal({ status })).toBe(false);
  });

  it('sem erro não conta', () => {
    expect(isCredentialRefusal(null)).toBe(false);
  });
});
