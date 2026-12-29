/**
 * ssrf-guard — bloqueio de Server-Side Request Forgery para fetches cuja URL vem
 * de configuracao do usuario (integracao n8n / webhook / webhook_outbound).
 *
 * Diferente de `url-allowlist.ts` (allowlist fixa de CDNs de catalogo) e de
 * `generate-mockup/fetch-guard.ts` (hosts fixos do projeto), aqui os hosts SAO
 * arbitrarios por natureza: o cliente aponta para o proprio servidor n8n. Por
 * isso a defesa e por NEGACAO: recusa loopback, IP privado/reservado, link-local
 * (metadata cloud 169.254.169.254), IPv6 unico local e nomes internos, alem de
 * recusar `http://` quando `SF_ALLOW_HTTP` nao estiver em "true".
 *
 * Resolucao DNS incluida de proposito: comparar so o literal do hostname deixa
 * passar DNS rebinding (host publico que resolve para 127.0.0.1). Aqui o nome e
 * resolvido ANTES do fetch e todos os enderecos retornados sao checados.
 *
 * P0 da auditoria 2026-11-28, item 55.
 */

/** Codigos de IPv4 privado/reservado (10/8, 172.16/12, 192.168/16, 127/8, 169.254/16, 0/8, 224/4, 240/4). */
export function isBlockedIPv4(ip: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip.trim());
  if (!m) return false;
  const parts = m.slice(1).map(Number);
  if (parts.some((n) => n > 255)) return false;
  const [a, b] = parts;
  if (a === 0 || a === 127 || a === 10) return true;
  if (a === 169 && b === 254) return true;              // link-local / metadata cloud
  if (a === 172 && b >= 16 && b <= 31) return true;     // 172.16/12
  if (a === 192 && b === 168) return true;              // 192.168/16
  if (a === 100 && b >= 64 && b <= 127) return true;    // CGNAT 100.64/10
  if (a >= 224) return true;                            // multicast 224/4 + reservado 240/4
  return false;
}

/** IPv6 de escopo local: ::1, fe80::/10, fc00::/7, ::ffff:127.x (mapped loopback). */
export function isBlockedIPv6(ip: string): boolean {
  const s = ip.replace(/^\[|\]$/g, "").trim().toLowerCase();
  const v4mapped = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(s);
  if (v4mapped) return isBlockedIPv4(v4mapped[1]);
  if (s === "::1" || s === "::") return true;
  if (s.startsWith("fe8") || s.startsWith("fe9") || s.startsWith("fea") || s.startsWith("feb")) return true; // fe80::/10
  if (s.startsWith("fc") || s.startsWith("fd")) return true; // unique local
  return false;
}

/** Nomes que nunca podem virar alvo de fetch a partir do servidor. */
export function isBlockedHostname(hostname: string): boolean {
  const h = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (! h) return true;
  return (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h === "metadata" ||
    h === "metadata.google.internal" ||
    h.endsWith(".internal") ||
    h.endsWith(".local") ||
    h.endsWith(".svc") ||
    h === "instance-data"
  );
}

export type SsrfVerdict = { ok: true } | { ok: false; reason: string };

export interface SsrfOptions {
  /** Permite http:// (tipico de n8n self-hosted em rede local). Default: so https. */
  allowHttp?: boolean;
  /** Resolvedor injetavel (testes). Default: DNS do runtime. */
  resolve?: (hostname: string) => Promise<string[]>;
}

async function defaultResolve(hostname: string): Promise<string[]> {
  const out: string[] = [];
  try {
    out.push(...(await Deno.resolveDns(hostname, "A")));
  } catch { /* sem registro A */ }
  try {
    out.push(...(await Deno.resolveDns(hostname, "AAAA")));
  } catch { /* sem registro AAAA */ }
  return out;
}

/**
 * Verifica se a URL e segura para fetch a partir do edge.
 * `ok: false` traz `reason` curto e sem detalhe de infraestrutura.
 */
export async function assertSafeFetchTarget(
  rawUrl: string,
  opts: SsrfOptions = {},
): Promise<SsrfVerdict> {
  if (!rawUrl || typeof rawUrl !== "string") return { ok: false, reason: "URL vazia" };

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "URL malformada" };
  }

  const allowHttp = opts.allowHttp ?? false;
  if (parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:")) {
    return { ok: false, reason: allowHttp ? "Protocolo nao suportado" : "Exige https" };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (isBlockedHostname(host)) return { ok: false, reason: "Host interno nao permitido" };
  if (isBlockedIPv4(host) || isBlockedIPv6(host)) {
    return { ok: false, reason: "IP privado/reservado nao permitido" };
  }

  // Host ja e IP publico literal: nao precisa de DNS.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return { ok: true };

  const resolve = opts.resolve ?? defaultResolve;
  const addrs = await resolve(host);
  if (addrs.length === 0) return { ok: false, reason: "Host nao resolve" };
  for (const addr of addrs) {
    if (isBlockedIPv4(addr) || isBlockedIPv6(addr)) {
      return { ok: false, reason: "Host resolve para endereco interno" };
    }
  }
  return { ok: true };
}

/** `SF_ALLOW_HTTP=true` libera http:// (n8n self-hosted). Default: bloqueado. */
export function allowHttpFromEnv(env: { get(k: string): string | undefined } = Deno.env): boolean {
  return (env.get("SF_ALLOW_HTTP") || "").toLowerCase() === "true";
}