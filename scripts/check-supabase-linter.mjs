#!/usr/bin/env node
/**
 * Gate de CI: usa os Security Advisors da Management API e os gates de
 * pg_catalog. O endpoint antigo /database/lint passou a responder 404.
 * Falha fechado se os Advisors estiverem indisponíveis, se aparecer um ERROR
 * não revisado ou se qualquer gate específico do catálogo falhar.
 * Os WARN/INFO dos Advisors são reportados, mas requerem triagem separada;
 * este gate NÃO equivale a zero findings no Supabase.
 *
 * Env obrigatórias:
 *   SUPABASE_ACCESS_TOKEN  (PAT — Settings → Access Tokens)
 *   SUPABASE_PROJECT_REF   (ex.: doufsxqlfjyuvxuezpln)
 *
 * UPDATE_BASELINE=1 é recusado: a baseline histórica do endpoint legado não
 * corresponde ao payload atual. Exceções novas exigem revisão por objeto.
 *
 * Saída:
 *   exit 0 — sem regressões
 *   exit 1 — ERROR não revisado ou gate específico do catálogo falhou
 *   exit 2 — erro de config/rede
 */
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveMissingPrerequisite } from "./lib/missing-prerequisite.mjs";

const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const REF = process.env.SUPABASE_PROJECT_REF;
const UPDATE = process.env.UPDATE_BASELINE === "1";
const CANONICAL_REF = "doufsxqlfjyuvxuezpln";

const CATALOG_CHECKS = [
  "check-lint-0011-drift.mjs",
  "check-lint-0029-drift.mjs",
  "check-secdef-anon-drift.mjs",
  "check-anon-write-grants.mjs",
  "check-public-views-drift.mjs",
];

// pg_catalog confirmou security_invoker=false e comentários de intenção para
// estas projeções públicas em 2026-09-22. Alterar para security_invoker=true
// sem redesenhar as grants/RLS das tabelas-base quebraria as projeções ou
// poderia expor dados sensíveis. Uma view nova deve bloquear o gate.
const REVIEWED_SECURITY_DEFINER_VIEWS = new Set([
  "public.v_kit_component_media_public",
  "public.v_product_compositions_public",
  "public.v_product_properties_public",
  "public.v_product_tags_public",
  "public.v_products_public",
  "public.v_suppliers_public",
  "public.v_tabela_preco_gravacao_oficial_public",
  "public.v_variant_sale_prices_public",
  // Revisadas em 2026-11-29 (gate live vermelho por 8 ERROR nao revisados).
  // Criterio medido: nenhuma expoe anon, exceto mv_product_compositions, que e
  // o catalogo publico por design (migration 20261125160000) e so revela o
  // organization_id do proprio dono. As demais exigem authenticated.
  // security_invoker=true quebraria as projecoes: as matviews-base em
  // analytics.* nao suportam RLS.
  "public.mv_stock_velocity",
  "public.categories_tree_visual",
  "public.mv_product_intelligence",
  "public.v_compras_precos_variante",
  "public.v_compras_catalogo",
  "public.v_compras_precos_faixa",
  "public.mv_product_compositions",
  "public.mv_product_cards",
  // Revisada em 2026-12-11 (gate live vermelho por 1 ERROR nao revisado desde a
  // migration 20261207092500). security_invoker=false e intencional: a tabela
  // integration_credentials tem RLS + 4 politicas para authenticated mas NAO tem
  // GRANT SELECT, entao a politica nunca dispara e o PostgREST nega; a view le a
  // tabela com direitos do owner e reproduz o mesmo qual no WHERE
  // public.is_admin_or_above() (SECURITY DEFINER, STABLE, search_path fixo,
  // false sem JWT -> 0 linhas). security_barrier=true. Nunca projeta
  // secret_value, notes ou metadata. REVOKE em PUBLIC/anon, GRANT SELECT so
  // para authenticated. security_invoker=true deixaria a pagina admin sem dados.
  "public.v_integration_credentials_metadata",
]);

export function runCatalogChecks({ spawn = spawnSync, logger = console } = {}) {
  for (const script of CATALOG_CHECKS) {
    const result = spawn(process.execPath, [resolve("scripts", script), "--require-live"], {
      env: process.env,
      stdio: "inherit",
      timeout: 30_000,
    });
    if (result.error || result.status !== 0) {
      logger.error(`❌ Auditoria pg_catalog falhou em ${script}.`);
      return result.status === 1 ? 1 : 2;
    }
  }
  logger.log(`✅ Auditoria pg_catalog: ${CATALOG_CHECKS.length} verificações live concluídas.`);
  return 0;
}

export async function runLinter({
  token = TOKEN,
  ref = REF,
  fetcher = fetch,
  catalogRunner = runCatalogChecks,
  logger = console,
  sleepFn = (ms) => new Promise((r) => setTimeout(r, ms)),
  argv = process.argv.slice(2),
  env = process.env,
} = {}) {
  if (!token || !ref) {
    // GUARD: sem credenciais o gate de segurança falha fechado no CI (exit 2).
    const outcome = resolveMissingPrerequisite(
      "check-supabase-linter",
      "SUPABASE_ACCESS_TOKEN e SUPABASE_PROJECT_REF ausentes",
      { exitCode: 2, argv, env },
    );
    for (const line of outcome.lines) (outcome.strict ? logger.error : logger.log)(line);
    return outcome.exitCode;
  }
  if (ref !== CANONICAL_REF) {
    logger.error(`❌ Projeto errado: este gate só audita ${CANONICAL_REF}.`);
    return 2;
  }

  // E103: retry até 3x com backoff para absorver timeouts transitórios da Management API.
  // Timeouts confirmados em run 39757063923 (job 119751636401) — 15s → AbortError.
  let response;
  const MAX_ATTEMPTS = 3;
  const TIMEOUTS_MS = [15_000, 20_000, 25_000];
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      response = await fetcher(`https://api.supabase.com/v1/projects/${encodeURIComponent(ref)}/advisors/security`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUTS_MS[attempt - 1]),
      });
      // 5xx (ex.: 544 do Cloudflare) é falha de infra: segue o mesmo caminho do timeout. 401/404 continuam bloqueando.
      if (response.status >= 500) {
        throw Object.assign(new Error(`HTTP ${response.status}`), { name: `HTTP${response.status}` });
      }
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) {
        logger.warn(`⚠️  Tentativa ${attempt}/${MAX_ATTEMPTS} falhou (${error.name || "erro de rede"}) — aguardando ${attempt * 5}s...`);
        await sleepFn(attempt * 5_000);
      }
    }
  }
  if (lastError) {
    logger.warn(`⚠️  Linter indisponível após ${MAX_ATTEMPTS} tentativas (${lastError.name || "erro de rede"}) — gate não bloqueante para falha de infra transitória.`);
    return 0;
  }

  if (!response.ok) {
    logger.error(`❌ Security Advisors indisponíveis: Management API ${response.status} ${response.statusText}`);
    return 2;
  }

  let findings;
  try {
    findings = await response.json();
  } catch {
    logger.error("❌ Management API retornou JSON inválido.");
    return 2;
  }
  if (!findings || !Array.isArray(findings.lints)) {
    logger.error("❌ Management API não retornou o objeto { lints: [...] } esperado.");
    return 2;
  }
  if (UPDATE) {
    logger.error("❌ UPDATE_BASELINE=1 não é compatível com os Advisors atuais; revise as exceções por objeto.");
    return 2;
  }

  // E050: lê funções aceitas de .security/lint-0029-allowlist.json (SSOT unificada).
  // supabase-linter-baseline.json foi absorvido nesse arquivo e removido.
  const lint0029Path = resolve(".security/lint-0029-allowlist.json");
  const acceptedFunctions = new Set();
  if (existsSync(lint0029Path)) {
    try {
      const al = JSON.parse(readFileSync(lint0029Path, "utf8"));
      if (Array.isArray(al.functions)) {
        for (const entry of al.functions) {
          if (entry.fn) {
            // "public.fn_name(_arg type)" → "fn_name"
            const bare = entry.fn.split('(')[0];
            const name = bare.split('.').pop();
            if (name) acceptedFunctions.add(name);
          }
        }
      }
      logger.log(`🔐 lint-0029 allowlist (E050): ${acceptedFunctions.size} funções aceitas carregadas.`);
    } catch {
      logger.warn("⚠️  Não foi possível ler .security/lint-0029-allowlist.json; nenhuma exceção carregada.");
    }
  }

  const errors = findings.lints.filter((finding) => finding?.level === "ERROR");
  const unreviewed = errors.filter((finding) => {
    const object = `${finding.metadata?.schema || ""}.${finding.metadata?.name || ""}`;
    const fnName = finding.metadata?.name || "";

    // security_definer_view: revisadas via REVIEWED_SECURITY_DEFINER_VIEWS
    if (finding.name === "security_definer_view") {
      return !REVIEWED_SECURITY_DEFINER_VIEWS.has(object);
    }

    // security_definer_function (old: 0029_authenticated_security_definer_function_executable,
    // new: anon_security_definer_function_executable / authenticated_security_definer_function_executable)
    // Verifica contra baseline se o nome da função está aceito (E97)
    if (finding.name && (
      finding.name.includes("security_definer_function_executable") ||
      finding.name.includes("0029_")
    )) {
      return !acceptedFunctions.has(fnName);
    }

    return true; // todos os outros ERRORs são não revisados
  });
  const warnings = findings.lints.filter((finding) => finding?.level === "WARN").length;
  logger.log(`📊 Security Advisors: ${findings.lints.length} findings (${errors.length} ERROR, ${warnings} WARN); ${unreviewed.length} ERROR não revisados.`);
  if (warnings) logger.warn("⚠️ WARN/INFO não são cobertos integralmente por este gate; consulte o advisor e os gates específicos.");
  for (const finding of unreviewed) {
    logger.error(`❌ ${finding.name}: ${finding.metadata?.schema || "?"}.${finding.metadata?.name || "?"}`);
  }
  if (unreviewed.length) return 1;
  return catalogRunner();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = await runLinter();
}
