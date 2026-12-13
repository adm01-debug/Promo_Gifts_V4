import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Contrato da migration que fecha a leitura cruzada entre vendedores no bucket
 * `art-files` (PDFs de proposta). Sem ela, qualquer usuário autenticado assina e
 * baixa o orçamento de outro vendedor: preço, desconto, margem e cliente.
 *
 * O contrato existe porque a regra vive em RLS de `storage.objects` — não há
 * teste de componente que a exercite. Se alguém trocar a guarda por
 * `bucket_id = 'art-files'` de novo, este teste cai.
 */
const MIGRATION = resolve(
  process.cwd(),
  'supabase/migrations/20261223110000_art_files_leitura_por_dono.sql',
);
const ROLLBACK = resolve(process.cwd(), 'supabase/rollbacks/20261223110000_rollback.sql');

const sql = readFileSync(MIGRATION, 'utf8');
const rollback = existsSync(ROLLBACK) ? readFileSync(ROLLBACK, 'utf8') : '';

describe('art-files — leitura de PDF de proposta só pelo dono, supervisor ou legado sem owner', () => {
  it('remove a policy de leitura ampla por qualquer autenticado', () => {
    expect(sql).toMatch(/DROP POLICY IF EXISTS "art_files_auth_read" ON storage\.objects/);
  });

  it('cria a leitura restrita ao owner, ao supervisor e ao legado sem owner', () => {
    expect(sql).toMatch(
      /CREATE POLICY "art_files_auth_read_own_or_supervisor"\s+ON storage\.objects FOR SELECT/,
    );
    const policy = sql.slice(sql.indexOf('CREATE POLICY "art_files_auth_read_own_or_supervisor"'));
    expect(policy).toMatch(/owner = \(SELECT auth\.uid\(\)\)/);
    expect(policy).toMatch(/is_supervisor_or_above\(\(SELECT auth\.uid\(\)\)\)/);
    expect(policy).toMatch(/owner IS NULL/);
    expect(policy).not.toMatch(/^\s*AND bucket_id = 'art-files'\s*\)\s*;/m);
  });

  it('declara o rollback e o rollback restaura a leitura ampla', () => {
    expect(sql).toMatch(/-- Rollback: supabase\/rollbacks\/20261223110000_rollback\.sql/);
    expect(rollback).not.toBe('');
    expect(rollback).toMatch(/DROP POLICY IF EXISTS "art_files_auth_read_own_or_supervisor"/);
    expect(rollback).toMatch(
      /CREATE POLICY "art_files_auth_read"\s+ON storage\.objects FOR SELECT/,
    );
  });
});
