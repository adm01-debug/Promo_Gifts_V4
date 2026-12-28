const IPV4_OCTET = '(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)';
const IPV4_RE = new RegExp(`^${IPV4_OCTET}(?:\\.${IPV4_OCTET}){3}$`);
const IPV6_GROUP_RE = /^[0-9a-f]{1,4}$/i;

function isIPv6(value: string): boolean {
  const halves = value.split('::');
  if (halves.length > 2) return false;
  const groups = halves.flatMap((half) => (half ? half.split(':') : []));
  if (!groups.every((group) => IPV6_GROUP_RE.test(group))) return false;
  return halves.length === 2 ? groups.length < 8 : groups.length === 8;
}

/**
 * Entrada aceita pela trava de IP (`_shared/access-rules.ts`): IPv4, IPv6 ou faixa IPv4
 * (`203.0.113.0/24`).
 */
export function isValidIpEntry(raw: string): boolean {
  const value = raw.trim();
  const [address = '', bits, extra] = value.split('/');
  if (extra !== undefined) return false;
  if (bits !== undefined) {
    return IPV4_RE.test(address) && /^\d{1,2}$/.test(bits) && Number(bits) <= 32;
  }
  return IPV4_RE.test(address) || (address.includes(':') && isIPv6(address));
}

const toNumber = (ip: string): number =>
  ip.split('.').reduce((total, octet) => total * 256 + Number(octet), 0);

/** Mesmo critério de `ipMatches` em `_shared/access-rules.ts`, para a tela avisar certo. */
export function ipEntryMatches(entry: string, currentIp: string): boolean {
  const rule = entry.trim().toLowerCase();
  const ip = currentIp.trim().toLowerCase();
  const [base = '', bits] = rule.split('/');
  if (bits === undefined) return rule === ip;
  if (!isValidIpEntry(rule) || !IPV4_RE.test(ip)) return false;
  const size = 2 ** (32 - Number(bits));
  return Math.floor(toNumber(base) / size) === Math.floor(toNumber(ip) / size);
}
