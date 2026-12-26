import { describe, expect, it } from 'vitest';
import { legacyDetails, parseBodyWithSchema, z } from '../../supabase/functions/_shared/zod-validate';
import { expectContractError, makeRequest } from './_helpers';

const schema = z.object({ nome: z.string().min(1), itens: z.array(z.object({ qtd: z.number() })).optional() });
const cors = { 'Access-Control-Allow-Origin': 'https://app.example.com' };

describe('parseBodyWithSchema', () => {
  it('devolve os dados validados e o corpo original', async () => {
    const r = await parseBodyWithSchema(makeRequest({ body: { nome: 'a', extra: 1 } }), schema, cors);
    expect(r).toEqual({ data: { nome: 'a' }, rawBody: { nome: 'a', extra: 1 } });
  });

  it('aponta o caminho do campo dentro de listas, com CORS e X-Error-Code', async () => {
    const r = await parseBodyWithSchema(makeRequest({ body: { nome: '', itens: [{ qtd: 'x' }] } }), schema, cors, {
      requestId: 'req-1',
    });
    if (!('error' in r)) throw new Error('devia recusar');
    expect(r.code).toBe('validation_failed');
    expect(r.error.headers.get('access-control-allow-origin')).toBe('https://app.example.com');
    expect(r.error.headers.get('x-error-code')).toBe('validation_failed');
    expect(r.error.headers.get('x-request-id')).toBe('req-1');
    await expectContractError(r.error, {
      status: 422,
      code: 'validation_failed',
      fieldPaths: ['nome', 'itens[0].qtd'],
    });
  });

  it('separa corpo ausente de JSON quebrado', async () => {
    const vazio = await parseBodyWithSchema(makeRequest({ body: '  ' }), schema, cors);
    const quebrado = await parseBodyWithSchema(makeRequest({ body: '{' }), schema, cors);
    if (!('error' in vazio) || !('error' in quebrado)) throw new Error('devia recusar');
    await expectContractError(vazio.error, { status: 400, code: 'missing_body' });
    await expectContractError(quebrado.error, { status: 400, code: 'invalid_json' });
  });

  it('emptyBody vale só para corpo vazio, nunca para JSON quebrado', async () => {
    const opts = { emptyBody: { nome: 'padrão' } };
    expect(await parseBodyWithSchema(makeRequest({ body: '' }), schema, cors, opts)).toMatchObject({
      data: { nome: 'padrão' },
    });
    expect(await parseBodyWithSchema(makeRequest({ body: '{' }), schema, cors, opts)).toMatchObject({
      code: 'invalid_json',
    });
  });

  it('soma as chaves antigas sem deixar sobrescrever code e fields', async () => {
    const r = await parseBodyWithSchema(makeRequest({ body: {} }), schema, cors, {
      legacy: { validation: () => ({ error: 'antigo', code: 'X', fields: 'X' }) },
    });
    if (!('error' in r)) throw new Error('devia recusar');
    const corpo = await expectContractError(r.error, { status: 422, code: 'validation_failed', fieldPaths: ['nome'] });
    expect(corpo).toMatchObject({ error: 'antigo' });
  });

  it('legacyDetails mantém error + details por campo', async () => {
    const r = await parseBodyWithSchema(makeRequest({ body: {} }), schema, cors, { legacy: legacyDetails('Dados inválidos') });
    if (!('error' in r)) throw new Error('devia recusar');
    expect(await r.error.json()).toMatchObject({ error: 'Dados inválidos', details: { nome: [expect.any(String)] } });
  });
});
