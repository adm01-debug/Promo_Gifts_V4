/**
 * Guarda E030 ? reset em massa de senhas (`bulk-random-passwords`).
 *
 * A edge altera a senha de até 1000 contas de uma vez e a única barreira era o
 * papel `dev` em sessão aal1 (senha). Estes casos travam:
 *  1. exigência de sessão elevada (`requireAal2`);
 *  2. auditoria das duas modalidades, inclusive `dry_run` (que enumera contas).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(
  resolve(process.cwd(), 'supabase/functions/bulk-random-passwords/index.ts'),
  'utf8',
);

describe('bulk-random-passwords: step-up e auditoria', () => {
  it('exige sessão aal2 além do papel dev', () => {
    expect(source).toMatch(/authorize\(req,\s*\{\s*requireRole:\s*'dev',\s*requireAal2:\s*true\s*\}\)/);
  });

  it('audita apply e dry_run com ações distintas', () => {
    expect(source).toContain('"bulk_password_reset"');
    expect(source).toContain('"bulk_password_reset_dry_run"');
    expect(source).not.toMatch(/if\s*\(mode\s*===\s*'apply'\)\s*\{\s*await\s+admin\.from\("admin_audit_log"\)/);
  });

  it('dry_run continua sem expor lista de e-mails', () => {
    expect(source).toContain('E029');
    expect(source).toMatch(/mode\s*===\s*'apply'\s*\?\s*\{\s*mode,\s*count:\s*updatedUsers\.length,\s*users:\s*updatedUsers\s*\}/);
  });
});
