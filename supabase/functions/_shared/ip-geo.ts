/**
 * Localização aproximada de um IP, sempre por HTTPS. É o mesmo serviço que a tela
 * de bloqueio por país já consulta; o plano gratuito do anterior só atendia HTTP.
 */
export interface IpGeo {
  ip: string;
  city: string;
  region: string;
  country: string;
  org: string;
}

export const ipGeoUrl = (ip: string): string => `https://ipapi.co/${encodeURIComponent(ip)}/json/`;

export function parseIpGeo(data: unknown, ip: string): IpGeo | null {
  if (!data || typeof data !== "object") return null;
  const body = data as Record<string, unknown>;
  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string) : "");
  const country = text("country_code");
  if (body.error || !country) return null;
  return {
    ip: text("ip") || ip,
    city: text("city") || "Desconhecida",
    region: text("region"),
    country,
    org: text("org"),
  };
}
