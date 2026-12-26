/**
 * Contrato das funções de autenticação/segredos: schema real + envelope único
 * com as chaves antigas preservadas. O alias do vitest usa zod 4; a produção
 * usa Zod 3, por isso o mock.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('zod', async () => await import('zod/v3'));

import {
  invalidJsonResponse,
  missingBodyResponse,
  validationErrorResponse,
} from '../../supabase/functions/_shared/contracts/errors';
import {
  compatErrorResponse,
  parseJsonBody,
} from '../../supabase/functions/_shared/contracts/legacy-compat';
import { CheckLoginBodySchema } from '../../supabase/functions/_shared/contracts/schemas/check-login';
import { LogLoginAttemptBodySchema } from '../../supabase/functions/_shared/contracts/schemas/log-login-attempt';
import { SecretsManagerBodySchema } from '../../supabase/functions/_shared/contracts/schemas/secrets-manager';
import { Verify2faTokenBodySchema } from '../../supabase/functions/_shared/contracts/schemas/verify-2fa-token';

const UUID = '11111111-1111-4111-8111-111111111111';

interface Case {
  schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: Array<{ path: (string | number)[] }> } } };
  valid: Record<string, unknown>;
  invalid: Array<[label: string, body: unknown, path: string]>;
}

const CASES: Record<string, Case> = {
  'check-login': {
    schema: CheckLoginBodySchema,
    valid: { email: 'a@b.co' },
    invalid: [
      ['ausente', {}, 'email'],
      ['tipo incorreto', { email: 1 }, 'email'],
      ['vazio', { email: '' }, 'email'],
      ['só espaços', { email: '   ' }, 'email'],
      ['captcha com tipo incorreto', { email: 'a@b.co', turnstile_token: 1 }, 'turnstile_token'],
    ],
  },
  'verify-2fa-token': {
    schema: Verify2faTokenBodySchema,
    valid: { action: 'verify', token: '123456' },
    invalid: [
      ['ausente', {}, 'action'],
      ['tipo incorreto', { action: 1 }, 'action'],
      ['vazio', { action: '' }, 'action'],
      ['alvo que não é UUID', { action: 'disable', target_user_id: '' }, 'target_user_id'],
      ['flag com tipo incorreto', { action: 'disable', is_admin_bypass: 'sim' }, 'is_admin_bypass'],
    ],
  },
  'log-login-attempt': {
    schema: LogLoginAttemptBodySchema,
    valid: { email: 'a@b.co', success: false, user_id: null },
    invalid: [
      ['email ausente', { success: true }, 'email'],
      ['success ausente', { email: 'a@b.co' }, 'success'],
      ['tipo incorreto', { email: 'a@b.co', success: 'sim' }, 'success'],
      ['vazio', { email: '', success: true }, 'email'],
      ['user_id vazio', { email: 'a@b.co', success: true, user_id: '' }, 'user_id'],
    ],
  },
  'secrets-manager': {
    schema: SecretsManagerBodySchema,
    valid: { action: 'list' },
    invalid: [
      ['ausente', {}, 'action'],
      ['ação desconhecida', { action: 'drop' }, 'action'],
      ['vazio', { action: '' }, 'action'],
      ['tipo incorreto', { action: 'list', names: UUID }, 'names'],
      ['nota longa', { action: 'set', notes: 'x'.repeat(501) }, 'notes'],
    ],
  },
};

describe.each(Object.entries(CASES))('%s', (_name, { schema, valid, invalid }) => {
  it('aceita o payload válido', () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it.each(invalid)('recusa: %s', (_label, body, path) => {
    const result = schema.safeParse(body);
    expect(result.success).toBe(false);
    expect(result.error!.issues.map((i) => i.path.join('.'))).toContain(path);
  });
});

describe('envelope com chaves legadas', () => {
  const fields = [{ path: 'email', message: 'E-mail inválido', code: 'invalid_string' }];

  it.each([
    ['missing_body', () => missingBodyResponse()],
    ['invalid_json', () => invalidJsonResponse()],
    ['validation_failed', () => validationErrorResponse(fields)],
  ] as const)('%s tem status e corpo iguais ao formato canônico', async (code, canonical) => {
    const body = code === 'validation_failed' ? fields : [];
    const compat = compatErrorResponse(code, {}, {}, body);
    const expected = canonical();
    expect(compat.status).toBe(expected.status);
    expect(await compat.json()).toEqual(await expected.json());
  });

  it('mantém a chave antiga sem deixá-la sobrescrever as canônicas', async () => {
    const response = compatErrorResponse(
      'validation_failed',
      { 'Access-Control-Allow-Origin': 'https://exemplo.test' },
      { error: 'invalid_email', code: 'antigo' },
      fields,
    );
    expect(response.headers.get('X-Error-Code')).toBe('validation_failed');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://exemplo.test');
    expect(await response.json()).toMatchObject({ error: 'invalid_email', code: 'validation_failed', fields });
  });

  it('aceita mensagem em português sem mudar código nem campos', async () => {
    const response = compatErrorResponse('validation_failed', {}, {}, fields, 'Dados inválidos');
    expect(await response.json()).toEqual({ code: 'validation_failed', message: 'Dados inválidos', fields });
  });

  it.each([
    ['', 'missing_body'],
    ['   ', 'missing_body'],
    ['{', 'invalid_json'],
  ])('parseJsonBody(%j) → %s', (raw, code) => {
    expect(parseJsonBody(raw)).toEqual({ ok: false, code });
  });

  it('parseJsonBody devolve o JSON lido', () => {
    expect(parseJsonBody('{"a":1}')).toEqual({ ok: true, body: { a: 1 } });
  });
});
