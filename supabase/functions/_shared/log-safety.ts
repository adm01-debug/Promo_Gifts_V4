const SENSITIVE_KEY_RE =
  /(?:authorization|apikey|api_key|key|password|secret|token|access_token|refresh_token|service_role|service_role_key)/i;

const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const BEARER_RE = /(Bearer\s+)[A-Za-z0-9._-]{8,}/gi;
const QUERY_SECRET_RE =
  /([?&](?:auth|apikey|api_key|token|access_token|refresh_token|key|secret)=)[^&#\s"']+/gi;
const SUPABASE_REF_RE = /(https?:\/\/)([a-z0-9]{16,})(\.supabase\.(?:co|in))/gi;
const EMAIL_RE = /\b[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\b/g;
const CPF_FORMATTED_RE = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
const CNPJ_FORMATTED_RE = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g;
const CNPJ_BARE_RE = /\b\d{14}\b/g;
const API_KEY_RE = /\bsk-[A-Za-z0-9_-]{12,}\b/g;
const SUPABASE_PAT_RE = /\bsbp_[A-Za-z0-9]{16,}\b/g;
// `senha=...`, `password: ...` em texto livre — chave e valor sem espaço.
const PASSWORD_RE = /\b(senha|password|passwd|pwd)\b\s*[=:]\s*[^\s,;'"]+/gi;
const URL_QUERY_RE = /\bhttps?:\/\/[^\s"'<>?#]+\?[^\s"'<>]*/g;
const PHONE_BR_RE = /\(\d{2}\)\s?\d{4,5}-?\d{4}\b|\b(?:\+?55\s?)?\d{2}\s?9?\d{4}-?\d{4}\b/g;
const CPF_BARE_RE = /\b\d{11}\b/g;

export function isSensitiveLogKey(key: string): boolean {
  return SENSITIVE_KEY_RE.test(key);
}

function truncate(value: string, max = 240): string {
  return value.length <= max ? value : `${value.slice(0, max)}...(+${value.length - max} chars)`;
}

export function maskLogText(value: unknown, max = 240): string {
  // Mascara primeiro, corta depois: cortar antes parte o e-mail ao meio e ele
  // deixa de casar com a regex, vazando o começo do endereço para o log.
  return truncate(mascarar(String(value ?? 'unknown')), max);
}

/**
 * Máscara para texto que sai do sistema (rastreador de erro). Mesmas regras
 * de `maskLogText`, mas a URL perde a query string inteira: webhook costuma
 * carregar o segredo na própria URL.
 */
export function maskExternalText(value: unknown, max = 240): string {
  return truncate(mascarar(String(value ?? 'unknown').replace(URL_QUERY_RE, semQuery)), max);
}

/**
 * URL vai só como origem. Caminho de webhook é segredo tanto quanto a query
 * (Slack/Discord põem o token no path), então nada de path sai do sistema.
 */
function semQuery(u: string): string {
  const m = u.match(/^(https?:\/\/[^/?#]+)/i);
  return m ? m[1] : u;
}

/** Núcleo compartilhado das duas máscaras de texto. */
function mascarar(texto: string): string {
  return texto
    .replace(JWT_RE, '[masked:jwt]')
    .replace(BEARER_RE, '$1[masked]')
    .replace(QUERY_SECRET_RE, '$1[masked]')
    .replace(PASSWORD_RE, '$1=[masked]')
    .replace(SUPABASE_REF_RE, '$1[masked-ref]$3')
    .replace(EMAIL_RE, '[masked:email]')
    .replace(CNPJ_FORMATTED_RE, '[masked:cnpj]')
    .replace(CPF_FORMATTED_RE, '[masked:cpf]')
    .replace(PHONE_BR_RE, '[masked:phone]')
    .replace(API_KEY_RE, '[masked:key]')
    .replace(SUPABASE_PAT_RE, '[masked:token]')
    .replace(CNPJ_BARE_RE, '[masked:cnpj]')
    .replace(CPF_BARE_RE, '[masked:cpf]');
}

/** Chaves cujo valor nunca pode sair do sistema, mesmo em campo de diagnóstico. */
const PII_KEY_RE = /(?:e-?mail|nome|name|cpf|cnpj|telefone|phone|celular|endereco|address|nascimento|rg)/i;

/**
 * Máscara recursiva de um objeto antes de mandá-lo ao rastreador de erro:
 * chave sensível ou com dado pessoal sai inteira; string passa por
 * `maskExternalText`; número/booleano fica; resto vira marcador de tipo.
 */
export function maskExternalData(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[depth]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return maskExternalText(value);
  if (Array.isArray(value)) return value.map((v) => maskExternalData(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_RE.test(k) || PII_KEY_RE.test(k)
        ? '[redacted]'
        : maskExternalData(v, depth + 1);
    }
    return out;
  }
  return `[${typeof value}]`;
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
