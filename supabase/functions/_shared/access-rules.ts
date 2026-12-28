/**
 * Regras de acesso por IP e por país, sem rede e sem banco: a edge busca os dados e
 * pergunta aqui. Lista vazia nunca bloqueia (é "sem restrição", como na tela).
 */

function ipv4ToInt(ip: string): number | null {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value;
}

/** Endereço igual, ou dentro da faixa quando a entrada é CIDR IPv4 (`203.0.113.0/24`). */
export function ipMatches(entry: string, clientIp: string): boolean {
  const rule = entry.trim().toLowerCase();
  const ip = clientIp.trim().toLowerCase();
  if (!rule || !ip) return false;
  if (!rule.includes("/")) return rule === ip;

  const [base, bitsText] = rule.split("/");
  const bits = /^\d{1,2}$/.test(bitsText ?? "") ? Number(bitsText) : NaN;
  const baseInt = ipv4ToInt(base ?? "");
  const ipInt = ipv4ToInt(ip);
  if (baseInt === null || ipInt === null || !(bits >= 0 && bits <= 32)) return false;
  const size = 2 ** (32 - bits);
  return Math.floor(baseInt / size) === Math.floor(ipInt / size);
}

export function ipAllowed(entries: readonly string[], clientIp: string): boolean {
  return entries.length === 0 || entries.some((entry) => ipMatches(entry, clientIp));
}

export interface GeoBlockingConfig {
  enabled: boolean;
  mode: "blacklist" | "whitelist";
}

/** `security_settings.geo_blocking`; formato inesperado = desligado. */
export function parseGeoBlocking(value: unknown): GeoBlockingConfig {
  const record = value && typeof value === "object" ? Object.fromEntries(Object.entries(value)) : {};
  return {
    enabled: record.enabled === true,
    mode: record.mode === "blacklist" ? "blacklist" : "whitelist",
  };
}

export function countryAllowed(
  config: GeoBlockingConfig,
  activeCountries: readonly string[],
  country: string,
): boolean {
  if (!config.enabled || activeCountries.length === 0) return true;
  const listed = activeCountries.some((code) => code.trim().toUpperCase() === country.trim().toUpperCase());
  return config.mode === "blacklist" ? !listed : listed;
}
