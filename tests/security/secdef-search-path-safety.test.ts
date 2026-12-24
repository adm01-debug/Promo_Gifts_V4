import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PAPEIS_BLOQUEANTES,
  PAPEIS_INFORMATIVOS,
  avaliar,
  schemasDoSearchPath,
} from '../../scripts/check-secdef-search-path-safety.mjs';

/**
 * Este guarda trava a invariante que mantém seguras as funções SECURITY
 * DEFINER deste banco cujo `search_path` começa por `public`.
 *
 * Medido em produção em 2026-12-02: 601 funções SECDEF em `public`, 554 sem
 * `pg_catalog` no início do search_path, 584 com `public` em algum ponto — e
 * `has_schema_privilege` = false em CREATE para anon, authenticated e
 * service_role em todos os 8 schemas citados. Por isso o sequestro por
 * sombreamento não é possível HOJE, e por isso reescrever 554 funções seria
 * 554 chances de regressão em troca de risco zero.
 *
 * O que não existia era o que impede a invariante de cair: um
 * `GRANT CREATE ON SCHEMA public TO authenticated`, uma linha numa migration
 * qualquer, tornaria 584 funções sequestráveis em silêncio.
 */
function fixture(rows: unknown[]) {
  const dir = mkdtempSync(join(tmpdir(), 'secdef-sp-'));
  const p = join(dir, 'rows.json');
  writeFileSync(p, JSON.stringify(rows));
  return p;
}

function run(args: string[]) {
  return spawnSync('node', ['scripts/check-secdef-search-path-safety.mjs', ...args], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
    } as Record<string, string | undefined>,
  });
}

describe('schemasDoSearchPath', () => {
  it('lê a lista e tira espaço e aspas', () => {
    expect(schemasDoSearchPath('search_path=public, extensions')).toEqual(['public', 'extensions']);
    expect(schemasDoSearchPath('search_path="public", "net"')).toEqual(['public', 'net']);
  });

  it('descarta pg_catalog e pg_temp — não são criáveis por outro papel', () => {
    expect(schemasDoSearchPath('search_path=pg_catalog, public, pg_temp')).toEqual(['public']);
    expect(schemasDoSearchPath('search_path=pg_catalog')).toEqual([]);
  });

  it('search_path vazio (o mais fechado que existe) não cita schema', () => {
    expect(schemasDoSearchPath('search_path=""')).toEqual([]);
  });

  it('descarta $user, que resolve para o nome do papel e não é alvo deste guarda', () => {
    expect(schemasDoSearchPath('search_path=$user, public')).toEqual(['public']);
  });

  it('entrada que não é search_path devolve lista vazia em vez de chutar', () => {
    expect(schemasDoSearchPath('role=postgres')).toEqual([]);
    expect(schemasDoSearchPath('')).toEqual([]);
    expect(schemasDoSearchPath(null)).toEqual([]);
    expect(schemasDoSearchPath(undefined)).toEqual([]);
    expect(schemasDoSearchPath(42)).toEqual([]);
  });
});

describe('avaliar', () => {
  it('aprova o estado medido em produção: ninguém cria em schema nenhum', () => {
    const r = avaliar([
      { schema: 'public', role: 'anon', can_create: false, secdef_count: 584 },
      { schema: 'public', role: 'authenticated', can_create: false, secdef_count: 584 },
      { schema: 'public', role: 'PUBLIC', can_create: false, secdef_count: 584 },
      { schema: 'public', role: 'service_role', can_create: false, secdef_count: 584 },
    ]);
    expect(r.ok).toBe(true);
    expect(r.bloqueios).toEqual([]);
    expect(r.avisos).toEqual([]);
  });

  it('bloqueia quando authenticated ganha CREATE em public — o cenário que importa', () => {
    const r = avaliar([
      { schema: 'public', role: 'authenticated', can_create: true, secdef_count: 584 },
    ]);
    expect(r.ok).toBe(false);
    expect(r.bloqueios).toEqual([
      { schema: 'public', role: 'authenticated', funcoes_secdef_afetadas: 584 },
    ]);
  });

  it('bloqueia também para anon e para o pseudo-papel PUBLIC', () => {
    for (const role of PAPEIS_BLOQUEANTES) {
      const r = avaliar([{ schema: 'extensions', role, can_create: true, secdef_count: 53 }]);
      expect(r.ok, `papel ${role} deveria bloquear`).toBe(false);
    }
  });

  it('service_role com CREATE é aviso, não bloqueio', () => {
    // É a chave de servidor, não um papel que o cliente assume. Derrubar o gate
    // por causa dele seria alarme que o operador aprende a ignorar.
    for (const role of PAPEIS_INFORMATIVOS) {
      const r = avaliar([{ schema: 'public', role, can_create: true, secdef_count: 584 }]);
      expect(r.ok).toBe(true);
      expect(r.avisos).toHaveLength(1);
    }
  });

  it('ordena do maior raio de alcance para o menor', () => {
    const r = avaliar([
      { schema: 'net', role: 'anon', can_create: true, secdef_count: 23 },
      { schema: 'public', role: 'anon', can_create: true, secdef_count: 584 },
      { schema: 'vault', role: 'anon', can_create: true, secdef_count: 21 },
    ]);
    expect(r.bloqueios.map((b) => b.schema)).toEqual(['public', 'net', 'vault']);
  });

  it('entrada vazia ou indefinida aprova sem estourar', () => {
    expect(avaliar([]).ok).toBe(true);
    expect(avaliar(undefined).ok).toBe(true);
    expect(avaliar([null, undefined]).ok).toBe(true);
  });
});

describe('contrato de execução', () => {
  it('aprova com o estado real e devolve exit 0', () => {
    const r = run([
      `--from-file=${fixture([
        { schema: 'public', role: 'anon', can_create: false, secdef_count: 584 },
        { schema: 'public', role: 'authenticated', can_create: false, secdef_count: 584 },
      ])}`,
    ]);
    expect(r.status).toBe(0);
    expect(r.stdout + r.stderr).toContain('"status":"passed"');
  });

  it('reprova com exit 1 quando a invariante cai, e diz o raio de alcance', () => {
    const r = run([
      `--from-file=${fixture([
        { schema: 'public', role: 'authenticated', can_create: true, secdef_count: 584 },
      ])}`,
    ]);
    expect(r.status).toBe(1);
    const out = r.stdout + r.stderr;
    expect(out).toContain('"status":"failed"');
    expect(out).toContain('584');
    expect(out).toContain('authenticated');
  });

  it('sem credencial fica static-pass (exit 0) — ausência de prova não é reprovação', () => {
    const r = run([]);
    expect(r.status).toBe(0);
    expect(r.stdout + r.stderr).toContain('"status":"static-pass"');
  });

  it('com --require-live, sem credencial vira inconclusive (exit 2), não aprovação', () => {
    const r = run(['--require-live']);
    expect(r.status).toBe(2);
    expect(r.stdout + r.stderr).toContain('"status":"inconclusive"');
  });
});
