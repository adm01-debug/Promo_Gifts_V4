/**
 * Guarda de inventario: nenhuma edge function de categoria restrita pode
 * publicar um `index.ts` sem prova de verificacao de quem chamou.
 *
 * Cobre o buraco do gate `scripts/check-edge-authorization.mjs`, que so
 * verifica as categorias `supervisor` e `dev` (linha 120:
 * `if (!ROLE_REQUIRED[entry.category]) continue;`). Edges `authenticated`,
 * `scoped` e `service` podiam perder a checagem de login num refactor e o
 * gate seguia verde.
 *
 * Regra: categoria `public` nao exige prova. Qualquer outra exige ao menos
 * uma primitiva reconhecida no index.ts (comentarios removidos antes da
 * checagem, porque comentario nao executa).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const FN_DIR = join(process.cwd(), "supabase", "functions");
const MANIFEST = join(FN_DIR, "_shared", "edge-authz-manifest.ts");

// `external-db-bridge` e 410 Gone desde a fase 4B (cabecalho do proprio arquivo);
// nao existe caminho de dado para proteger.
const DECOMMISSIONED = new Set(["external-db-bridge"]);

const AUTH_PRIMITIVES: RegExp[] = [
  /\bauthorize\s*\(\s*req/,
  /\bauthenticateRequest\s*\(/,
  /\bauthErrorResponse\s*\(/,
  /\bauthorizeCron\s*\(/,
  /\bauthorizeDispatcher\s*\(/,
  /requireRole\s*:/,
  /\.rpc\s*\(\s*["'](?:is_dev|has_role)["']/,
  /\b(?:has_role|is_dev)\s*\(/,
  /\buser_roles\b/,
  /auth\s*\.\s*(?:getUser|getClaims)\s*\(/,
  /\bgetClaims\s*\(/,
  /\bconstantTimeEqual\s*\(/,
  /timingSafeEqual\s*\(/,
  /\bMcpAuthError\b/,
  /\bctx\.scopes\b/,
  /x-api-key/i,
  /x-admin-token/,
  /SIMULATION_BYPASS_KEY/,
  /resolveCredential\s*\(/,
  /CRON_SECRET/,
  /WEBHOOK_SECRET/,
  /verifySignature|hmac/i,
];

interface Entry {
  category: string;
  enforcedBy: string;
  declaredNonFunction: boolean;
}

function readManifest(): Map<string, Entry> {
  const src = readFileSync(MANIFEST, "utf8");
  const entries = new Map<string, Entry>();
  const re = /^\s+"([a-z0-9-]+)":\s*\{([^}]+)\}/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const body = m[2];
    const category = body.match(/category:\s*"([a-z]+)"/)?.[1];
    if (!category) continue;
    entries.set(m[1], {
      category,
      enforcedBy: body.match(/enforcedBy:\s*"([a-z-]+)"/)?.[1] ?? "shared-authorize",
      declaredNonFunction:
        /skipAnonBypassTest:\s*true/.test(body) && /skipAuthBypassTest:\s*true/.test(body),
    });
  }
  return entries;
}

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, "$1");
}

function edgeDirs(): string[] {
  return readdirSync(FN_DIR).filter((d) => {
    if (d.startsWith("_")) return false;
    // Cache local do deno test; nao e uma edge e nunca vai para o deploy.
    if (d === "node_modules") return false;
    try {
      return statSync(join(FN_DIR, d)).isDirectory();
    } catch {
      return false;
    }
  });
}

describe("inventario de autorizacao das edges", () => {
  const entries = readManifest();
  const dirs = edgeDirs();

  it("toda edge restrita tem primitiva de auth reconhecida", () => {
    const semAuth: string[] = [];

    for (const fn of dirs) {
      if (DECOMMISSIONED.has(fn)) continue;
      const entry = entries.get(fn);
      if (!entry) continue;
      if (entry.category === "public") continue;

      let src: string;
      try {
        src = readFileSync(join(FN_DIR, fn, "index.ts"), "utf8");
      } catch {
        if (entry.declaredNonFunction) continue;
        semAuth.push(`${fn} (index.ts ausente)`);
        continue;
      }

      const limpo = stripComments(src);
      if (!AUTH_PRIMITIVES.some((re) => re.test(limpo))) {
        semAuth.push(`${fn} (categoria=${entry.category}, enforcedBy=${entry.enforcedBy})`);
      }
    }

    expect(semAuth, `edges restritas sem verificacao de chamador:\n${semAuth.join("\n")}`).toEqual([]);
  });

  it("toda edge no filesystem esta declarada no manifesto", () => {
    const naoDeclaradas = dirs.filter((d) => !entries.has(d) && !d.startsWith("test-"));
    expect(naoDeclaradas).toEqual([]);
  });
});
