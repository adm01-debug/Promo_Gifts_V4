/**
 * Shared Zod validation utilities for edge functions.
 * Provides type-safe request body parsing with clear error messages.
 */

// Using Zod from esm.sh for Deno compatibility
export { z } from "./contracts/_zod.ts";
import { z } from "./contracts/_zod.ts";

export type { LegacyErrorKeys } from "./contracts/parse.ts";
import type { LegacyErrorKeys } from "./contracts/parse.ts";
import {
  invalidJsonResponse,
  missingBodyResponse,
  zodValidationErrorResponse,
} from "./contracts/errors.ts";

export interface ParseBodyOptions {
  requestId?: string;
  /** Texto já lido pela função (limite de tamanho, HMAC…). */
  prereadBody?: string;
  /** Valor validado quando o corpo vem vazio. Sem ele, corpo vazio é 400. */
  emptyBody?: unknown;
  /** Chaves antigas mantidas no corpo de erro. Padrão: `error` = mensagem. */
  legacy?: LegacyErrorKeys;
}

export type ParseBodyResult<T extends z.ZodTypeAny> =
  | { data: z.infer<T>; rawBody: unknown }
  | {
    error: Response;
    code: "missing_body" | "invalid_json" | "validation_failed";
    /** Corpo recebido, quando chegou a ser JSON válido. */
    rawBody?: unknown;
    issues?: z.ZodError;
  };

/** Chaves `error` + `details` (fieldErrors do Zod) usadas pela maioria das funções. */
export function legacyDetails(
  validationError = "Validation failed",
  jsonError = "Invalid request body",
): LegacyErrorKeys {
  return {
    json: { error: jsonError },
    validation: (e) => ({ error: validationError, details: e.flatten().fieldErrors }),
  };
}

const DEFAULT_LEGACY: LegacyErrorKeys = {
  json: { error: "Invalid request body" },
  validation: () => ({ error: "Validation failed" }),
};

/**
 * Lê e valida o corpo contra um schema Zod, para funções sem versão de contrato.
 *
 * Falhas saem no formato único de `contracts/errors.ts`
 * (`{ code, message, fields[] }`): 400 para corpo ausente ou JSON quebrado,
 * 422 para corpo recusado pelo schema.
 */
export async function parseBodyWithSchema<T extends z.ZodTypeAny>(
  req: Request,
  schema: T,
  corsHeaders: Record<string, string>,
  opts: ParseBodyOptions = {},
): Promise<ParseBodyResult<T>> {
  const legacy = opts.legacy ?? DEFAULT_LEGACY;
  const base = { corsHeaders, requestId: opts.requestId };

  let rawBody: unknown;
  try {
    const text = opts.prereadBody ?? await req.text();
    if (text.trim() !== "") {
      rawBody = JSON.parse(text);
    } else if (opts.emptyBody !== undefined) {
      rawBody = opts.emptyBody;
    } else {
      return {
        error: missingBodyResponse({ ...base, legacy: legacy.json }),
        code: "missing_body",
      };
    }
  } catch {
    return {
      error: invalidJsonResponse({ ...base, legacy: legacy.json }),
      code: "invalid_json",
    };
  }

  const result = schema.safeParse(rawBody);
  if (!result.success) {
    return {
      error: zodValidationErrorResponse(result.error, {
        ...base,
        legacy: legacy.validation?.(result.error),
      }),
      code: "validation_failed",
      rawBody,
      issues: result.error,
    };
  }

  return { data: result.data, rawBody };
}

// ========== Common reusable schemas ==========

/** UUID v4 string */
export const uuidSchema = z.string().uuid();

/** Non-empty trimmed string */
export const nonEmptyString = z.string().trim().min(1, 'Cannot be empty');

/** Positive integer */
export const positiveInt = z.number().int().positive();

/** Non-negative number (for prices, quantities) */
export const nonNegativeNumber = z.number().nonnegative();

/** Email */
export const emailSchema = z.string().email().max(255);

/** Token (hex string, 64 chars) */
export const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/, 'Invalid token format');

/** Base64 or URL image */
export const imageInputSchema = z.string().min(10).max(10_000_000);

/** Pagination */
export const paginationSchema = z.object({
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(500).default(50),
}).partial();
