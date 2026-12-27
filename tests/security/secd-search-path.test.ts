import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Item P1 da revalidacao 2026-12-05 (anexo A, "Auditoria das funcoes/views SECURITY DEFINER").
 *
 * Medido em producao em 2026-12-13 via `pg_proc`:
 *   select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 *    where n.nspname = 'public' and p.prosecdef;                       -- 707
 *   ... and coalesce(array_to_string(p.proconfig, ','), '') not like '%search_path%'; -- 0
 *
 * O risco de SECURITY DEFINER e o `search_path` herdado do chamador: com ele, um objeto
 * criado por `anon` em schema anterior da busca sequestra a resolucao de nome dentro de uma
 * funcao que roda como o dono. Por isso toda funcao SECURITY DEFINER precisa fixar o
 * `search_path`.
 *
 * Trava do repositorio: nenhuma migration pode deixar a versao FINAL de uma funcao
 * SECURITY DEFINER sem `SET search_path`. Ver `HARDENED_IN_PRODUCTION` para as 17 funcoes
 * cujo `create function` historico nao declara search_path e que estao corretas em producao
 * por ALTER FUNCTION posterior.
 */

const ROOT = join(process.cwd(), 'supabase', 'migrations');
const CREATE_FN = /create\s+(?:or\s+replace\s+)?function\s+([\w."]+)/gi;
const ALTER_FN = /alter\s+function\s+([\w."]+)/gi;

export interface Def {
  file: string;
  name: string;
  secured: boolean;
  hasSearchPath: boolean;
}

function norm(name: string): string {
  return name.replace(/"/g, '').toLowerCase();
}

/** Definicoes declaradas no arquivo, do `create function` ate o `$$` do corpo. */
export function readDefinitions(file: string, sql: string): Def[] {
  const out: Def[] = [];
  CREATE_FN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CREATE_FN.exec(sql)) !== null) {
    const bodyStart = sql.indexOf('$$', m.index);
    if (bodyStart === -1) continue;
    const header = sql.slice(m.index, bodyStart);
    out.push({
      file,
      name: norm(m[1]),
      secured: /security\s+definer/i.test(header),
      hasSearchPath: /set\s+search_path/i.test(header),
    });
  }
  return out;
}

/** `alter function <nome> ... set search_path ...` tambem fecha o buraco da definicao. */
export function readAlters(sql: string): string[] {
  const out: string[] = [];
  ALTER_FN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ALTER_FN.exec(sql)) !== null) {
    const seguinte = sql.slice(m.index, m.index + 300);
    if (/set\s+search_path/i.test(seguinte)) out.push(norm(m[1]));
  }
  return out;
}

/** Estado final por nome, na ordem cronologica dos arquivos (o nome do arquivo e o timestamp). */
export function finalState(files: { file: string; sql: string }[]): Map<string, Def> {
  const state = new Map<string, Def>();
  for (const { file, sql } of files) {
    for (const def of readDefinitions(file, sql)) state.set(def.name, def);
    for (const name of readAlters(sql)) {
      const atual = state.get(name);
      if (atual) state.set(name, { ...atual, hasSearchPath: true });
    }
  }
  return state;
}

/**
 * Funcoes cujo `create function` nas migrations nao declara `SET search_path` e que mesmo
 * assim estao corretas em producao — `proconfig` medido em 2026-12-13. O valor documenta o
 * estado real; `null` = a funcao nao existe mais em producao.
 *
 * Motivo historico comum: as migrations 20260527/20260529 fazem um loop
 * `ALTER FUNCTION ... SET search_path = public` (achatamento) e foram aplicadas em
 * producao em 2026-12-12, depois destas definicoes. Quem esta na lista de
 * `20261223130000_restaura_search_path_achatado_12_12.sql` teve o search_path restaurado.
 *
 * Lista fechada: nome novo sem search_path quebra o teste e precisa de `SET search_path`.
 */
export const HARDENED_IN_PRODUCTION: Record<string, string | null> = {
  'classification_audit.apply_high_confidence_suggestions': 'public, classification_audit',
  'public.fn_capture_connection_snapshot': 'public',
  'public.fn_capture_supplier_promise': 'public',
  'public.fn_cron_watchdog': 'public',
  'public.fn_expire_pending_promises': 'public',
  'public.fn_promote_padronizacao': 'public, pg_temp',
  'public.fn_quotes_validate_discount': 'public',
  'public.fn_rebuild_color_swatches': 'public',
  'public.fn_remove_product_on_sale': null,
  'public.fn_resolve_supplier_arrivals': 'public',
  'public.fn_set_product_on_sale': null,
  'public.fn_should_apply_kill_switch': 'public, pg_catalog',
  fn_sm_populate_colors: 'public',
  'public.fn_sre_set_updated_at': 'public',
  'public.fn_sync_derived_product_flags': 'public',
  'public.get_supplier_reliability_history': 'public',
  'public.sync_user_org_to_org_members': '""',
};

describe('SECURITY DEFINER exige search_path fixo', () => {
  const files = readdirSync(ROOT)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((file) => ({ file, sql: readFileSync(join(ROOT, file), 'utf8') }));
  const estado = finalState(files);

  it('leitor reconhece SECURITY DEFINER com e sem search_path', () => {
    const sql = [
      'create or replace function public.a() returns void language sql security definer set search_path = public, pg_temp as $$ select 1 $$;',
      'create or replace function public.b() returns void language sql security definer as $$ select 1 $$;',
      'create or replace function public.c() returns void language sql as $$ select 1 $$;',
    ].join('\n');
    expect(readDefinitions('sintetico.sql', sql).map((d) => [d.name, d.secured, d.hasSearchPath])).toEqual([
      ['public.a', true, true],
      ['public.b', true, false],
      ['public.c', false, false],
    ]);
  });

  it('alter function posterior corrige a definicao anterior', () => {
    const mapa = finalState([
      {
        file: '001.sql',
        sql: [
          'create function public.x() returns void language sql security definer as $$ select 1 $$;',
          'create function public.y() returns void language sql security definer as $$ select 1 $$;',
        ].join('\n'),
      },
      {
        file: '002.sql',
        sql: 'alter function public.x() set search_path = public, pg_temp;\nalter function public.y() set search_path = public;',
      },
    ]);
    expect(mapa.get('public.x')).toMatchObject({ secured: true, hasSearchPath: true });
    expect(mapa.get('public.y')).toMatchObject({ secured: true, hasSearchPath: true });
  });

  it('cobre as funcoes SECURITY DEFINER das migrations', () => {
    expect([...estado.values()].filter((d) => d.secured).length).toBeGreaterThan(100);
  });

  it('nenhuma funcao SECURITY DEFINER fica sem search_path fora da lista medida', () => {
    const semPath = [...estado.values()]
      .filter((d) => d.secured && !d.hasSearchPath && !(d.name in HARDENED_IN_PRODUCTION))
      .map((d) => `${d.file} :: ${d.name}`);
    expect(semPath).toEqual([]);
  });

  it('a lista medida nao tem entrada morta', () => {
    const mortas = Object.keys(HARDENED_IN_PRODUCTION).filter((n) => !estado.has(n));
    expect(mortas).toEqual([]);
  });
});