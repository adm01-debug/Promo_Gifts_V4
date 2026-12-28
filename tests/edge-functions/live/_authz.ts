/**
 * tests/edge-functions/live/_authz.ts
 * --------------------------------------------------------------
 * Deriva, a partir do SSOT `edge-authz-manifest.ts`, o comportamento esperado
 * de cada função na fronteira de autenticação + classifica funções destrutivas
 * (que NÃO podem ser exercitadas no happy-path live).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  EDGE_AUTHZ_MANIFEST,
  type AuthzCategory,
} from "../../../supabase/functions/_shared/edge-authz-manifest";
import type { EdgeRole } from "./_live-client";

export { EDGE_AUTHZ_MANIFEST };

export function categoryOf(fn: string): AuthzCategory | undefined {
  return EDGE_AUTHZ_MANIFEST[fn]?.category;
}

/**
 * Funções com `verify_jwt = false`, lidas de supabase/config.toml. Para elas o gateway
 * NÃO exige JWT → a chamada anônima ALCANÇA o handler (que pode validar inline e
 * devolver 400/401/422).
 */
export function funcoesSemJwtNoGateway(configToml: string): Set<string> {
  const nomes = new Set<string>();
  let funcao: string | undefined;
  for (const linha of configToml.split("\n")) {
    const secao = /^\s*\[([^\]]+)\]/.exec(linha);
    if (secao) {
      funcao = /^functions\.([\w-]+)$/.exec(secao[1] ?? "")?.[1];
    } else if (funcao && /^\s*verify_jwt\s*=\s*false\b/.test(linha)) {
      nomes.add(funcao);
    }
  }
  return nomes;
}

export const VERIFY_JWT_FALSE = funcoesSemJwtNoGateway(
  readFileSync(resolve(process.cwd(), "supabase/config.toml"), "utf8"),
);

/**
 * Status aceitáveis para uma chamada ANÔNIMA (sem Authorization).
 * - verify_jwt=false OU public/scoped: o handler é alcançado → qualquer não-5xx
 *   é válido (200 happy, 400/422 validação, 401 assinatura, 429 rate-limit…).
 *   O contrato relevante é "sem crash 500".
 * - demais (gateway verify_jwt=true): gateway rejeita antes do handler → 401/403.
 */
export function expectedAnonStatuses(fn: string): { mode: "reject" | "reach" } {
  if (VERIFY_JWT_FALSE.has(fn)) return { mode: "reach" };
  const cat = categoryOf(fn);
  if (cat === "public" || cat === "scoped") return { mode: "reach" };
  return { mode: "reject" };
}

/**
 * Role a usar no happy-path positivo (quando aplicável).
 * NOTA: o gateway deste projeto aplica verify_jwt=true por padrão (a maioria
 * das funções, mesmo "public" no manifest, exige JWT válido em runtime).
 * Por isso public/scoped também usam um JWT de usuário no happy-path — sem
 * credencial, o happy-path faz skip gracioso.
 */
export function happyPathRole(fn: string): EdgeRole {
  const cat = categoryOf(fn);
  switch (cat) {
    case "supervisor":
      return "supervisor";
    case "dev":
      return "dev";
    default:
      return "authenticated"; // authenticated/public/scoped/service
  }
}

/**
 * Funções destrutivas / com efeito colateral externo: testar NEGATIVE-ONLY
 * (fronteira de auth + validação de input). NUNCA disparar o efeito real,
 * mesmo com credenciais — exceto via dry-run explícito quando suportado.
 */
export const DESTRUCTIVE = new Set<string>([
  // Envio externo (e-mail/push/webhooks reais)
  "send-digest",
  "send-scheduled-reports",
  "send-notification",
  "send-transactional-email",
  "webhook-dispatcher",
  "quote-followup-reminders",
  // Processamento de fila / jobs com escrita
  "process-queue",
  "process-scheduled-reports",
  // Limpezas destrutivas
  "cleanup-notifications",
  "cleanup-novelties",
  // Sync com sistemas externos (escrita)
  "sync-external-db",
  "external-db-bridge",
  "crm-db-bridge",
  // Segurança com efeito amplo
  "bulk-random-passwords",
  "force-global-logout",
  "block-ip-temporarily",
  // Onda 5 (validação): efeitos irreversíveis / assets reais — só NEGATIVE
  "anonymize-user",
  "secure-upload",
  // Mutação de chaves
  "mcp-keys-issue",
  "mcp-keys-revoke",
  "mcp-keys-rotate",
  "mcp-keys-update",
  // Reparo com escrita (mas suporta dry_run → ver SUPPORTS_DRY_RUN)
  "ownership-repair",
  // Secrets
  "secrets-manager",
  // Utilitários de teste — criam e deletam registros no DB
  "cart-concurrency",
  "cart-limit",
  "cart-rls",
]);

/**
 * Funções que ACEITAM corpo inválido de propósito (caem em valores padrão e executam:
 * auditorias, diagnósticos, testes de carga/carrinho). Para elas o teste de "input inválido"
 * NÃO usa JWT: autenticado, a chamada executaria a função de verdade em produção a cada CI
 * (as cart-* criam/apagam registros). Medido em 2026-11-11, quando E2E_DEV_EMAIL passou
 * a existir: todas respondiam 200 a JSON quebrado/null/número.
 */
export const LENIENT_BODY = new Set<string>([
  "audit-suite",
  "bulk-random-passwords",
  "cors-audit",
  "ema-pipeline-health",
  "full-op-diagnostics",
  "load-test",
  "rls-audit",
  "rls-integration-tests",
  "rls-matrix-export",
  "cart-concurrency",
  "cart-limit",
  "cart-rls",
  "test-inventory-orchestrator",
  // não leem o corpo: autenticadas, chamariam integrações reais (external-db-bridge, API do GitHub)
  "github-credentials-test",
  "contract-check",
]);

/** Funções que suportam dry-run seguro (read-only quando dry_run=true). */
export const SUPPORTS_DRY_RUN = new Set<string>(["ownership-repair"]);

export function isDestructive(fn: string): boolean {
  return DESTRUCTIVE.has(fn);
}
