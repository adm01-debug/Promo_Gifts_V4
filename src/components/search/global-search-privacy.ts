/**
 * FIX BUG-GS-14: Redact potential PII from search queries before logging to analytics.
 * Patterns: CPF (###.###.###-##), CNPJ (##.###.###/####-##), e-mail addresses.
 * Any matched pattern is replaced with '[REDACTED]' so analytics remain useful
 * (query length, intent type, latency) without storing personal identifiers.
 */
export function redactPii(query: string): string {
  return query
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[REDACTED]') // CPF
    .replace(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[REDACTED]') // CNPJ
    .replace(/\S+@\S+\.\S+/g, '[REDACTED]'); // e-mail
}
