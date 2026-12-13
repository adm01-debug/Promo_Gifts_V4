import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * P1 linha 31 da auditoria de 2026-11-28: credenciais de fornecedores ficavam
 * em texto puro em `public.suppliers.api_credentials`. A migration de 2026-11-07
 * fechou apenas a leitura da coluna para anon/authenticated; o valor continuou
 * legivel para postgres/service_role e qualquer UPDATE podia gravar um segredo
 * novo ali.
 *
 * Este guarda vigia a migration que move tudo para o Vault:
 *  - precisa criar os segredos com vault.create_secret/update_secret;
 *  - precisa substituir o valor por uma referencia (`vault_ref`), nunca manter
 *    o segredo na tabela;
 *  - precisa de trigger que recuse chave com cara de segredo (reincidencia);
 *  - precisa de pos-condicao que falhe se sobrar credencial literal;
 *  - precisa de rollback que devolva o valor e apague os segredos criados.
 */
const RAIZ = path.resolve(import.meta.dirname, '../..');
const MIGRATION = readFileSync(
  path.join(RAIZ, 'supabase/migrations/20261213140500_supplier_credentials_para_vault.sql'),
  'utf8',
);
const ROLLBACK_PATH = path.join(
  RAIZ,
  'supabase/rollbacks/20261213140500_rollback.sql',
);

const semComentarios = (sql: string) =>
  sql
    .split('\n')
    .map((linha) => linha.replace(/--.*$/, '').trim())
    .filter((linha) => linha.length > 0)
    .join('\n');

const SQL = semComentarios(MIGRATION);

describe('credenciais de fornecedores no Vault', () => {
  it('grava o valor no Vault em vez da tabela', () => {
    expect(SQL).toContain('vault.create_secret');
    expect(SQL).toContain('vault.update_secret');
    expect(SQL).toContain('FROM vault.secrets WHERE name = v_ref');
  });

  it('troca o segredo por referencia na coluna api_credentials', () => {
    expect(SQL).toContain('jsonb_build_object(');
    expect(SQL).toContain("'vault_ref',  v_ref");
    // nenhum UPDATE pode gravar o JSON antigo de volta na coluna
    expect(SQL).not.toMatch(/SET\s+api_credentials\s*=\s*s\.api_credentials/i);
  });

  it('cria trigger que recusa chave com cara de segredo', () => {
    expect(SQL).toContain('CREATE OR REPLACE FUNCTION public.suppliers_api_credentials_guard()');
    expect(SQL).toContain('CREATE TRIGGER suppliers_api_credentials_guard_trg');
    expect(SQL).toMatch(/BEFORE INSERT OR UPDATE OF api_credentials ON public\.suppliers/);
    for (const chave of ['password', 'token', 'api_key', 'secret', 'credential']) {
      expect(SQL).toContain(chave);
    }
    expect(SQL).toContain("ERRCODE = '23514'");
  });

  it('falha se sobrar credencial literal depois da migracao', () => {
    expect(SQL).toMatch(/RAISE EXCEPTION 'supplier_credentials_para_vault: % fornecedor/);
    expect(SQL).toContain("NOT (api_credentials ? 'vault_ref')");
  });

  it('tem rollback que restaura o valor e apaga os segredos criados', () => {
    expect(existsSync(ROLLBACK_PATH)).toBe(true);
    const rollback = semComentarios(readFileSync(ROLLBACK_PATH, 'utf8'));
    expect(rollback).toContain('vault.decrypted_secrets');
    expect(rollback).toContain('DELETE FROM vault.secrets WHERE id = v_id');
    expect(rollback).toContain('DROP TRIGGER IF EXISTS suppliers_api_credentials_guard_trg');
    // a guarda precisa sair antes da restauracao, senao ela bloqueia o proprio rollback
    expect(rollback.indexOf('DROP TRIGGER')).toBeLessThan(
      rollback.indexOf('SET api_credentials = v_valor::jsonb'),
    );
  });
});
