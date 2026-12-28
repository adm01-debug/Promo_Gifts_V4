import { describe, it, expect } from 'vitest';
import { checkAccess } from './access-policy';
import { type AppRole } from '@/contexts/AuthContext';

describe('checkAccess', () => {
  it('should allow access when no policy is provided', () => {
    const result = checkAccess(['agente'], 'aal1', {});
    expect(result.allowed).toBe(true);
  });

  it('should block non-dev users when requireDev is true', () => {
    const result = checkAccess(['supervisor'], 'aal1', { requireDev: true });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('insufficient_role');
  });

  it('should allow dev users when requireDev is true', () => {
    const result = checkAccess(['dev'], 'aal1', { requireDev: true });
    expect(result.allowed).toBe(true);
  });

  it('should block non-supervisors when requiredRole is supervisor', () => {
    const result = checkAccess(['agente'], 'aal1', { requiredRole: 'supervisor' as AppRole });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('insufficient_role');
  });

  it('should allow supervisor or dev when requiredRole is supervisor', () => {
    const result1 = checkAccess(['supervisor'], 'aal1', { requiredRole: 'supervisor' as AppRole });
    const result2 = checkAccess(['dev'], 'aal1', { requiredRole: 'supervisor' as AppRole });
    expect(result1.allowed).toBe(true);
    expect(result2.allowed).toBe(true);
  });

  // Migration 20261224230000: is_admin() = dev, admin ou manager; supervisor fora.
  it('requiredRole admin recusa supervisor e vendedor', () => {
    for (const roles of [['supervisor'], ['agente'], ['vendedor']] as AppRole[][]) {
      const result = checkAccess(roles, 'aal2', { requiredRole: 'admin' as AppRole });
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('insufficient_role');
    }
  });

  it('requiredRole admin aceita dev, admin e manager', () => {
    for (const roles of [['dev'], ['admin'], ['manager']] as AppRole[][]) {
      expect(checkAccess(roles, 'aal2', { requiredRole: 'admin' as AppRole }).allowed).toBe(true);
    }
  });

  it('should block aal1 sessions when requireMfa is true', () => {
    const result = checkAccess(['dev'], 'aal1', { requireMfa: true });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('mfa_required');
  });

  it('should allow aal2 sessions when requireMfa is true', () => {
    const result = checkAccess(['dev'], 'aal2', { requireMfa: true });
    expect(result.allowed).toBe(true);
  });
});
