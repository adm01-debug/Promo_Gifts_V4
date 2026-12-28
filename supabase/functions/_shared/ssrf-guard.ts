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

/** Expande um literal IPv6 nos 8 grupos de 16 bits; `null` se nao for um IPv6 valido. */
function parseIPv6(ip: string): number[] | null {
  let s = ip.replace(/^\[|\]$/g, "").trim().toLowerCase().split("%")[0] ?? "";
  const v4 = /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (v4) {
    const [a = 0, b = 0, c = 0, d = 0] = v4.slice(2).map(Number);
    if ([a, b, c, d].some((n) => n > 255)) return null;
    s = `${v4[1]}${(a * 256 + b).toString(16)}:${(c * 256 + d).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const [head = [], tail = []] = halves.map((h) => (h ? h.split(":") : []));
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const groups = [...head, ...Array<string>(missing).fill("0"), ...tail];
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => parseInt(g, 16));
}

/**
 * IPv6 que nao pode ser alvo: ::/96, fc00::/7, fe80::/9, multicast, e as formas
 * que embutem um IPv4 interno (mapped, NAT64, 6to4). O parser de URL entrega
 * `::ffff:127.0.0.1` como `::ffff:7f00:1`, por isso a checagem e numerica.
 */
export function isBlockedIPv6(ip: string): boolean {
  // Sem ":" e nome ou IPv4, nao IPv6 (senao "fcx.com.br" seria lido como fc00::/7).
  if (!ip.includes(":")) return false;
  const g = parseIPv6(ip);
  if (!g) return true;
  const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] = g;
  const embeddedBlocked = (hi: number, lo: number) =>
    isBlockedIPv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  if ((g0 | g1 | g2 | g3) === 0) {
    if (g4 === 0 && g5 === 0) return true;
    if ((g4 === 0 && g5 === 0xffff) || (g4 === 0xffff && g5 === 0)) return embeddedBlocked(g6, g7);
  }
  if (g0 === 0x64 && g1 === 0xff9b) {
    return g2 === 1 || embeddedBlocked(g6, g7);
  }
  if (g0 === 0x2002) return embeddedBlocked(g1, g2);
  return (g0 & 0xfe00) === 0xfc00 || (g0 & 0xff80) === 0xfe80 || (g0 & 0xff00) === 0xff00;
}

/** Nomes que nunca podem virar alvo de fetch a partir do servidor. */
export function isBlockedHostname(hostname: string): boolean {
  const h = hostname.replace(/^\[|\]$/g, "").replace(/\.+$/, "").toLowerCase();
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