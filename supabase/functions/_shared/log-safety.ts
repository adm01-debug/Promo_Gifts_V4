const SENSITIVE_KEY_RE =
  /(?:authorization|apikey|api_key|key|password|secret|token|access_token|refresh_token|service_role|service_role_key)/i;

const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const BEARER_RE = /(Bearer\s+)[A-Za-z0-9._-]{8,}/gi;
const QUERY_SECRET_RE =
  /([?&](?:auth|apikey|api_key|token|access_token|refresh_token|key|secret)=)[^&#\s"']+/gi;
const SUPABASE_REF_RE = /(https?:\/\/)([a-z0-9]{16,})(\.supabase\.(?:co|in))/gi;
const EMAIL_RE = /\b[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\b/g;
const CPF_FORMATTED_RE = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
const PHONE_BR_RE = /\(\d{2}\)\s?\d{4,5}-?\d{4}\b|\b(?:\+?55\s?)?\d{2}\s?9?\d{4}-?\d{4}\b/g;
const CPF_BARE_RE = /\b\d{11}\b/g;
const CNPJ_FORMATTED_RE = /\b[A-Z0-9]{2}\.[A-Z0-9]{3}\.[A-Z0-9]{3}\/[A-Z0-9]{4}-\d{2}\b/gi;
const CNPJ_BARE_RE = /\b\d{14}\b/g;
const API_KEY_RE =
  /\b(?:sk-[A-Za-z0-9_-]{16,}|(?:sbp|gh[pousr])_[A-Za-z0-9]{20,}|sb_(?:secret|publishable)_[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{30,}|xox[abprs]-[A-Za-z0-9-]{10,})/g;
const ASSIGNED_SECRET_RE =
  /\b(password|senha|secret|token|api[_-]?key)(["']?\s*[:=]\s*["']?)(?!\[masked)[^\s"'&,;}]{4,}/gi;
const URL_RE = /(https?:\/\/)(?:[^\s/@"'<>]+@)?([^\s/?#"'<>)]+)[^\s"'<>)]*/gi;
const PII_KEY_RE =
  /(?:e-?mail|cpf|cnpj|phone|telefone|celular|whats_?app|documento?|nome|full_?name|address|endere[cç]o)/i;

export function isSensitiveLogKey(key: string): boolean {
  return SENSITIVE_KEY_RE.test(key);
}

function truncate(value: string, max = 240): string {
  return value.length <= max ? value : `${value.slice(0, max)}...(+${value.length - max} chars)`;
}

export function maskLogText(value: unknown, max = 240): string {
  // Mascara antes de cortar: o corte no meio de um e-mail ou token o deixaria escapar.
  const masked = String(value ?? 'unknown')
    .replace(JWT_RE, '[masked:jwt]')
    .replace(BEARER_RE, '$1[masked]')
    .replace(QUERY_SECRET_RE, '$1[masked]')
    .replace(API_KEY_RE, '[masked:key]')
    .replace(ASSIGNED_SECRET_RE, '$1$2[masked]')
    .replace(SUPABASE_REF_RE, '$1[masked-ref]$3')
    .replace(EMAIL_RE, '[masked:email]')
    .replace(CNPJ_FORMATTED_RE, '[masked:cnpj]')
    .replace(CPF_FORMATTED_RE, '[masked:cpf]')
    .replace(CNPJ_BARE_RE, '[masked:cnpj]')
    .replace(PHONE_BR_RE, '[masked:phone]')
    .replace(CPF_BARE_RE, '[masked:cpf]');
  return truncate(masked, max);
}

/**
 * Texto que sai do sistema (rastreador de erro). Além da máscara de log, a URL
 * fica só com o host: caminho e query costumam carregar token.
 */
export function maskExternalText(value: unknown, max = 2000): string {
  return maskLogText(String(value ?? 'unknown').replace(URL_RE, '$1$2'), max);
}

/** Extras de evento externo: chave com segredo ou dado pessoal sai inteira. */
export function maskExternalData(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return maskExternalText(value);
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value !== 'object') return undefined;
  if (depth >= 4) return '[objeto:profundo]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => maskExternalData(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [
      k,
      SENSITIVE_KEY_RE.test(k) || PII_KEY_RE.test(k) ? '[redacted]' : maskExternalData(v, depth + 1),
    ]),
  );
}

export function safeErrorFields(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    const maybe = error as Error & { code?: unknown; status?: unknown };
    return {
      name: error.name,
      message: maskLogText(error.message),
      code: maybe.code ?? undefined,
      status: maybe.status ?? undefined,
    };
  }
  if (error && typeof error === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, raw] of Object.entries(error as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = '[redacted]';
      } else if (typeof raw === 'string') {
        out[key] = maskLogText(raw);
      } else if (typeof raw === 'number' || typeof raw === 'boolean' || raw === null) {
        out[key] = raw;
      } else {
        out[key] = `[${Array.isArray(raw) ? 'array' : typeof raw}]`;
      }
    }
    return out;
  }
  return { message: maskLogText(error) };
}

export function safeCount(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}
