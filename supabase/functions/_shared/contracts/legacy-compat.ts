/**
 * Formato único de erro (`{ code, message, fields[] }`) para funções sem versão
 * de contrato cujos clientes ainda leem as chaves antigas (`error`, `details`…).
 * 400 = corpo ausente ou JSON quebrado; 422 = corpo recusado pela validação.
 */
import type { ContractError, ContractErrorCode, FieldIssue } from "./errors.ts";

type LegacyKeys = Record<string, unknown>;

const MESSAGES: Partial<Record<ContractErrorCode, string>> = {
  missing_body: "Request body is required.",
  invalid_json: "Request body is not valid JSON.",
  validation_failed: "One or more fields are invalid.",
};

export function compatErrorResponse(
  code: "missing_body" | "invalid_json" | "validation_failed",
  corsHeaders: Record<string, string>,
  legacy: LegacyKeys,
  fields: FieldIssue[] = [],
  // Para funções cuja tela exibe `message`: mantém o texto em português que o usuário já via.
  message: string = MESSAGES[code]!,
): Response {
  // Chaves canônicas por último: o legado nunca as sobrescreve.
  const body: ContractError & LegacyKeys = {
    ...legacy,
    code,
    message,
    fields,
  };
  return new Response(JSON.stringify(body), {
    status: code === "validation_failed" ? 422 : 400,
    headers: { ...corsHeaders, "Content-Type": "application/json", "X-Error-Code": code },
  });
}

export type JsonBodyResult =
  | { ok: true; body: unknown }
  | { ok: false; code: "missing_body" | "invalid_json" };

/**
 * Separa "vazio" de "JSON quebrado". A leitura (`req.text()`) fica na função:
 * é por ela que `check-edge-zod-ratchet` sabe que a edge recebe corpo.
 */
export function parseJsonBody(text: string): JsonBodyResult {
  if (!text.trim()) return { ok: false, code: "missing_body" };
  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, code: "invalid_json" };
  }
}
