/**
 * Regressão dos falsos negativos/positivos do preflight (E063/E066/E067) reproduzidos na revisão.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  detectBlockingDdl,
  detectExtensionWithoutSchema,
  detectOldReapply,
  detectSecurityDefinerWithoutPgTemp,
  extractReplaceableObjects,
  findMigrationFiles,
  loadMigrationsByVersion,
} from '../../scripts/preflight-migration-apply.mjs';

describe('E063 detectBlockingDdl', () => {
  it.each([
    ['begin;\nselect 1;\ncommit;'],
    ['BEGIN TRANSACTION;\nselect 1;'],
    ['select 1;\nabort;'],
    ['START TRANSACTION ISOLATION LEVEL SERIALIZABLE;'],
    ['VACUUM ANALYZE public.t;'],
    ['ALTER SYSTEM SET work_mem = \'1GB\';'],
  ])('bloqueia %#', (sql) => {
    expect(detectBlockingDdl(sql).length).toBeGreaterThan(0);
  });

  it('VACUUM/ALTER SYSTEM bloqueiam mesmo com opt-out transaction: none', () => {
    expect(detectBlockingDdl('VACUUM public.t;', { hasTransactionNoneOptOut: true }).length).toBe(1);
  });

  it.each([
    ['create function f() returns void language plpgsql as $$\nbegin\n  perform 1;\nend;\n$$;'],
    ['-- VACUUM aqui é só comentário\nselect 1;'],
    ['create table t(x int);'],
  ])('não bloqueia SQL legítimo %#', (sql) => {
    expect(detectBlockingDdl(sql)).toEqual([]);
  });
});

describe('E066 detectSecurityDefinerWithoutPgTemp', () => {
  it('pega SECURITY DEFINER escrito DEPOIS do corpo, sem search_path', () => {
    const sql = `create or replace function public.f() returns void as $$ begin perform 1; perform 2; end; $$ language plpgsql security definer;`;
    expect(detectSecurityDefinerWithoutPgTemp(sql)).toEqual(['public.f']);
  });

  it('pega SECURITY DEFINER antes do corpo (comportamento anterior)', () => {
    const sql = `create function public.g() returns void language plpgsql security definer as $$ begin null; end; $$;`;
    expect(detectSecurityDefinerWithoutPgTemp(sql)).toEqual(['public.g']);
  });

  it('aceita search_path com pg_temp, antes ou depois do corpo', () => {
    const before = `create function public.h() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin null; end; $$;`;
    const after = `create function public.i() returns void as $$ begin null; end; $$ language plpgsql security definer set search_path = public, pg_temp;`;
    expect(detectSecurityDefinerWithoutPgTemp(before)).toEqual([]);
    expect(detectSecurityDefinerWithoutPgTemp(after)).toEqual([]);
  });

  it('search_path sem pg_temp continua reprovado', () => {
    const sql = `create function public.j() returns void as $$ begin null; end; $$ language plpgsql security definer set search_path = public;`;
    expect(detectSecurityDefinerWithoutPgTemp(sql)).toEqual(['public.j']);
  });

  it('função sem SECURITY DEFINER é ignorada, e o texto SECURITY DEFINER dentro do corpo não conta', () => {
    const sql = `create function public.k() returns void as $$ -- security definer\nbegin null; end; $$ language plpgsql;`;
    expect(detectSecurityDefinerWithoutPgTemp(sql)).toEqual([]);
  });
});

describe('E067 detectExtensionWithoutSchema', () => {
  it.each([
    ['CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;'],
    ['create extension pg_trgm with schema extensions;'],
    ['CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA "extensions";'],
    ['CREATE EXTENSION IF NOT EXISTS pgcrypto\n  WITH SCHEMA extensions\n  VERSION \'1.3\';'],
  ])('aceita a forma correta %#', (sql) => {
    expect(detectExtensionWithoutSchema(sql)).toEqual([]);
  });

  it.each([
    ['CREATE EXTENSION IF NOT EXISTS pg_trgm;', 'pg_trgm'],
    ['CREATE EXTENSION "unaccent";', 'unaccent'],
    ['CREATE EXTENSION pg_trgm WITH SCHEMA public;', 'pg_trgm'],
  ])('reprova sem schema extensions %#', (sql, name) => {
    expect(detectExtensionWithoutSchema(sql)).toEqual([name]);
  });
});

// ── E194: reaplicação antiga ──────────────────────────────────────────────────

describe('detectOldReapply (E194)', () => {
  const antiga = 'CREATE OR REPLACE FUNCTION public.f_teste(x int) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;';
  const nova = {
    version: '20270101000000',
    sqlContent: 'create or replace function f_teste(x int) returns int language sql as $$ select 2 $$;',
  };

  it('bloqueia quando versão mais nova aplicada já define a mesma função', () => {
    const p = detectOldReapply({ version: '20261226143000', sqlContent: antiga, newerApplied: [nova] });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('função public.f_teste');
    expect(p[0]).toContain('20270101000000');
  });

  it('libera só com o cabeçalho que cita a versão mais nova', () => {
    const base = { version: '20261226143000', newerApplied: [nova] };
    expect(
      detectOldReapply({ ...base, sqlContent: `-- reaplica-sobre: 20270101000000\n${antiga}` }),
    ).toEqual([]);
    expect(
      detectOldReapply({ ...base, sqlContent: `-- reaplica-sobre: 20260101000000\n${antiga}` }),
    ).toHaveLength(1);
  });

  it('ignora objeto diferente e objeto citado só em comentário', () => {
    const outra = { version: '20270101000000', sqlContent: '-- create function public.f_teste(x int)\nselect 1;' };
    expect(detectOldReapply({ version: '1', sqlContent: antiga, newerApplied: [outra] })).toEqual([]);
  });

  it('reconhece view, policy e trigger, com e sem schema', () => {
    expect([
      ...extractReplaceableObjects(`
        create or replace view v_a as select 1;
        create policy "minha p" on public.t for select using (true);
        create trigger tg before insert or update on t for each row execute function public.g();
      `),
    ]).toEqual(['view public.v_a', 'policy minha p@public.t', 'trigger tg@public.t']);
  });

  it('bloqueia versão registrada como superada mesmo sem objeto em comum', () => {
    const p = detectOldReapply({
      version: '20261226143000',
      sqlContent: 'select 1;',
      superadas: { 20261226143000: { por: ['20270101000000'], motivo: 'kit mais novo' } },
    });
    expect(p).toEqual(['versão 20261226143000 está superada por 20270101000000: kit mais novo']);
  });

  it('o caso real: 20261226143000 é barrada pelas versões em produção mesmo fora da lista', () => {
    const [arquivo] = findMigrationFiles('20261226143000');
    const p = detectOldReapply({
      version: '20261226143000',
      sqlContent: readFileSync(`supabase/migrations/${arquivo}`, 'utf8'),
      newerApplied: loadMigrationsByVersion(['20270101000000', '20270101000400']),
    });
    expect(p.join(' ')).toContain('função public.eventos_publicar');
    expect(p.join(' ')).toContain('função public.registrar_envio_orcamento');
  });
});
