// scripts/check-internal-functions-closed.mjs: função interna fechada não pode reabrir.
import { describe, expect, it } from 'vitest';
import {
  checkInternalFunctionsClosed,
  findStaticReopenings,
  liveSql,
  protectedNames,
  protectedSignatures,
} from '../../scripts/check-internal-functions-closed.mjs';

const lista = {
  file: '20270102145000_lista.sql',
  sql: `insert into public.esteira_rpcs_protegidas (assinatura, motivo)
        select s, 'x' from unnest(array['public.rotina_a(uuid,integer)', 'public.rotina_b()']) s;`,
};
const nomes = protectedNames([lista]);
const nova = (sql, file = '20270201100000_nova.sql') => findStaticReopenings([{ file, sql }], nomes);

describe('migrations', () => {
  it('lê os nomes da lista protegida', () => {
    expect([...nomes].sort()).toEqual(['rotina_a', 'rotina_b']);
  });

  it.each([
    ['direto', 'grant execute on function public.rotina_a(uuid, integer) to authenticated;'],
    ['junto com outra', 'GRANT EXECUTE ON FUNCTION public.outra(), public.rotina_b() TO service_role, authenticated;'],
    ['para todos', 'grant all privileges on function rotina_b() to public;'],
    ['com quebra de linha', 'grant execute on function\n  public."rotina_a"(uuid, integer)\n  to anon;'],
    ['em massa', 'grant execute on all functions in schema public to authenticated;'],
    ['pelo padrão', 'alter default privileges in schema public grant execute on functions to authenticated;'],
    ['tirando da lista', "delete from public.esteira_rpcs_protegidas where assinatura = 'x';"],
    ['derrubando o gatilho', 'drop event trigger if exists evt_relock_esteira_rpcs_internas;'],
    ['o valor das credenciais, tabela toda', 'grant select on table public.integration_credentials to authenticated;'],
    ['o valor das credenciais, por coluna', 'grant select (id, secret_value) on public.integration_credentials to authenticated;'],
    ['desligando o gatilho', 'alter event trigger evt_relock_esteira_rpcs_internas disable;'],
  ])('reprova reabrir %s', (_, sql) => {
    expect(nova(sql)).toHaveLength(1);
  });

  it.each([
    ['para o servidor', 'grant execute on function public.rotina_a(uuid, integer) to service_role;'],
    ['de função que não é interna', 'grant execute on function public.outra() to authenticated;'],
    ['de leitura sem o valor', 'grant select (id, secret_name) on public.integration_credentials to authenticated;'],
    ['só em comentário', '-- grant execute on function public.rotina_b() to authenticated;'],
    ['fechando', 'revoke execute on function public.rotina_b() from authenticated;'],
    ['em outro esquema', 'grant execute on all functions in schema extensions to authenticated;'],
  ])('aceita concessão %s', (_, sql) => {
    expect(nova(sql)).toEqual([]);
  });

  it('não julga migration anterior ao fechamento', () => {
    expect(nova('grant execute on function public.rotina_b() to authenticated;', '20260531211237_antiga.sql')).toEqual([]);
  });

  it('o repositório está limpo e a lista não encolheu', async () => {
    const r = await checkInternalFunctionsClosed({ query: async () => ({ kind: 'missing-config' }) });
    expect(r.problems).toEqual([]);
    expect(r.protectedCount).toBeGreaterThanOrEqual(145);
    expect(r.status).toBe('static-pass');
  });
});

describe('banco', () => {
  it('cobra no banco cada assinatura que a migration declarou, com a versão dela', () => {
    expect(protectedSignatures([lista])).toEqual([
      { version: '20270102145000', signature: 'public.rotina_a(uuid,integer)' },
      { version: '20270102145000', signature: 'public.rotina_b()' },
    ]);
    expect(liveSql(protectedSignatures([lista]))).toContain("('20270102145000', 'public.rotina_a(uuid,integer)')");
  });

  const com = (query) => checkInternalFunctionsClosed({ query });

  it('reprova o que o banco apontar', async () => {
    const r = await com(async () => ({ kind: 'live', rows: [{ problema: 'função aberta: public.rotina_a(uuid,integer)' }] }));
    expect(r.problems).toEqual(['função aberta: public.rotina_a(uuid,integer)']);
  });

  it('banco sem problema passa; erro de rede não vira verde', async () => {
    expect((await com(async () => ({ kind: 'live', rows: [] }))).status).toBe('passed');
    expect((await com(async () => ({ kind: 'http-error', httpStatus: 500 }))).status).toBe('inconclusive');
  });
});
