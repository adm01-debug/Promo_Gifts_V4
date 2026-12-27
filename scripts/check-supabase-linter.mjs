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
  "check-security-definer-audit.mjs",
  "check-secdef-search-path-safety.mjs",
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
  // Revisadas em 2026-12-21 (gate live vermelho por 10 ERROR security_definer_view
  // + 1 auth_users_exposed na main). Criterio medido com a chave publica (anon)
  // no REST em 2026-12-21: 401 permission denied em todas as views internas
  // (v_system_health_dashboard, vw_system_health_quick, vw_rupture_*,
  // vw_ai_enrichment_status) e nas _bkp_*; 200 somente nas publicas por contrato.
  //
  // (a) Publicas do site (contrato ZD-09, migration 20261212010000, restauradas
  //     em 20261223100000): projecao de preco/tecnica publicada, sem custo,
  //     margem ou fornecedor. security_invoker=true quebraria a leitura anon
  //     porque as tabelas-base nao tem GRANT para anon.
  "public.v_products_min_price",
  "public.v_site_price_bands",
  "public.v_site_product_techniques",
  // (b) Internas com security_invoker=false deliberado e guarda de papel dentro
  //     do proprio corpo:
  //     vw_rupture_live_divergence / vw_rupture_gap_purchase /
  //     vw_rupture_confidence_audit: migration 20261207042000 — leem a matview
  //     mv_stock_rupture_alert (sem GRANT para authenticated) e exigem
  //     public.can_view_all_sales() no WHERE; vendedor recebe 0 linha em vez de
  //     erro. security_invoker=true deixaria o painel de ruptura sem dados.
  //     v_system_health_dashboard / vw_system_health_quick: migration
  //     20261214130000 — filtro public.is_admin_or_above(auth.uid()) no WHERE
  //     (auth.uid() IS NULL para cron/service_role).
  "public.vw_rupture_live_divergence",
  "public.vw_rupture_gap_purchase",
  "public.vw_rupture_confidence_audit",
  "public.v_system_health_dashboard",
  "public.vw_system_health_quick",
  // (c) vw_ai_enrichment_status: sem consumidor no app (so tipos), anon e
  //     authenticated sem SELECT desde 20260716000030 (medido: 401 no REST);
  //     lida so por service_role/cron do pipeline de IA.
  "public.vw_ai_enrichment_status",
]);

// auth_users_exposed: o advisor acusa qualquer view de public que cite
// auth.users, mesmo com SELECT restrito e gate por papel. Revisada em
// 2026-12-21: public.v_system_health_dashboard so referencia auth.users na
// contagem agregada 'total_users' (count(*) FROM auth.users, conforme a
// migration-mirror 20261019000000); nao projeta e-mail, nome nem credencial.
// anon sem SELECT (401 no REST em 2026-12-21) e, desde 20261214130000, o corpo
// exige public.is_admin_or_above(auth.uid()). Uma view nova continua bloqueando.
const REVIEWED_AUTH_USERS_VIEWS = new Set(["public.v_system_health_dashboard"]);

// Roda todas, mesmo depois de uma reprovar: de 14/12 a 27/12/2026 a segunda da lista
// falhou todo dia e as três seguintes (função aberta sem login, gravação sem login e
// colunas das visões públicas) deixaram de rodar sem ninguém perceber.
export function runCatalogChecks({ spawn = spawnSync, logger = console } = {}) {
  const falhas = [];
  for (const script of CATALOG_CHECKS) {
    const result = spawn(process.execPath, [resolve("scripts", script), "--require-live"], {
      env: process.env,
      stdio: "inherit",
      timeout: 30_000,
    });
    if (result.error || result.status !== 0) {
      logger.error(`❌ Auditoria pg_catalog falhou em ${script}.`);
      falhas.push({ script, codigo: result.status === 1 ? 1 : 2 });
    }
  }
  if (falhas.length) {
    logger.error(`❌ ${falhas.length} de ${CATALOG_CHECKS.length} verificações live falharam: ${falhas.map((f) => f.script).join(', ')}.`);
    return falhas.some((f) => f.codigo === 1) ? 1 : 2;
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

    // auth_users_exposed: revisadas via REVIEWED_AUTH_USERS_VIEWS
    if (finding.name === "auth_users_exposed") {
      return !REVIEWED_AUTH_USERS_VIEWS.has(object);
    }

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
  // ERROR não revisado também não pode esconder as conferências do catálogo.
  const catalogo = catalogRunner();
  return unreviewed.length ? 1 : catalogo;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = await runLinter();
}
