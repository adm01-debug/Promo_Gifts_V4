import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Item P1 da revalidacao 2026-12-05 (anexo A, "Schema net.* acessivel a anon/PUBLIC").
 *
 * Medido em producao em 2026-12-13: o schema `net` (pg_net) tem USAGE para anon e
 * authenticated e as tabelas net._http_response / net.http_request_queue carregam
 * `=arwdDxtm/supabase_admin` (PUBLIC). Nao e exploravel hoje porque o PostgREST nao expoe
 * `net` (Accept-Profile: net devolve PGRST106 com a lista public, graphql_public, graphql,
 * cron, pgmq, supabase_functions, api) — provado com a chave publica do projeto. E um
 * artefato do owner `supabase_admin`; o papel `postgres` nao consegue revogar um grant de
 * outro grantor (REVOKE ... FROM PUBLIC apenas emite warning e a ACL fica igual).
 *
 * Este teste e a trava do repositorio: nenhuma migration nossa pode abrir `net`, `cron`,
 * `vault`, `pgbouncer`, `repack` ou `pgsodium` para anon/authenticated/PUBLIC. Se abrir,
 * um unico `Accept-Profile` no PostgREST passa a expor fila de HTTP interno e detalhes de
 * execucao de cron — e o risco deixa de ser teorico.
 */

const ROOT = join(process.cwd(), "supabase", "migrations");
const INTERNAL = ["net", "cron", "vault", "pgbouncer", "repack", "pgsodium", "pgsodium_masks"];
const WIDE_ROLES = ["anon", "authenticated", "public"];

function statementsOf(sql: string): string[] {
  return sql
    .split("\n")
    .map((l) => l.replace(/--.*$/, "").trim())
    .filter(Boolean);
}

describe("schemas internos nao sao abertos para anon/authenticated em migration", () => {
  const files = readdirSync(ROOT).filter((f) => f.endsWith(".sql"));

  it("encontra as migrations para varrer", () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it("nenhum GRANT de schema/objeto abre net, cron, vault, pgbouncer, repack ou pgsodium", () => {
    const violacoes: string[] = [];
    for (const f of files) {
      const lines = statementsOf(readFileSync(join(ROOT, f), "utf8"));
      lines.forEach((l, i) => {
        const grant = /^GRANT\s+(.+?)\s+ON\s+(SCHEMA\s+)?([a-z_.\"]+)/i.exec(l);
        if (!grant) return;
        const escopo = (grant[2] ? "schema " : "") + grant[3].toLowerCase();
        const schema = grant[3].toLowerCase().split(".")[0].replace(/"/g, "");
        if (!INTERNAL.includes(schema)) return;
        // `GRANT ... TO service_role` e legitimo (backoffice); o alvo amplo nao e.
        const alvo = l.slice(l.toUpperCase().indexOf(" TO ") + 4).toLowerCase();
        if (!WIDE_ROLES.some((r) => new RegExp(`\\b${r}\\b`).test(alvo))) return;
        violacoes.push(`${f}:${i + 1} -> ${l} (${escopo})`);
      });
    }
    expect(violacoes).toEqual([]);
  });

  it("nenhuma migration concede USAGE de schema interno ao PUBLIC", () => {
    const violacoes: string[] = [];
    for (const f of files) {
      const sql = readFileSync(join(ROOT, f), "utf8");
      const re = /GRANT\s+(?:USAGE|ALL)\s+ON\s+SCHEMA\s+"?([a-z_]+)"?\s+TO\s+([a-z_,\s]+)/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(sql))) {
        if (!INTERNAL.includes(m[1].toLowerCase())) continue;
        const alvo = m[2].toLowerCase();
        if (WIDE_ROLES.some((r) => new RegExp(`\\b${r}\\b`).test(alvo))) {
          violacoes.push(`${f}: ${m[0].replace(/\s+/g, " ")}`);
        }
      }
    }
    expect(violacoes).toEqual([]);
  });
});
