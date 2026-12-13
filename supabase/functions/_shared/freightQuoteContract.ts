/**
 * Lado Promo do contrato de cotação (`docs/frete/contrato-cotacao-loggi.md`).
 *
 * O bloco `contract` do documento é a fonte única: este arquivo valida o que a
 * transportadora devolveu e traduz a falha dela para o status HTTP do contrato.
 * Puro de propósito (nenhuma API do Deno): o teste roda em vitest.
 */
import { z } from "./zod-validate.ts";

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** `2026-02-30` vira `2026-03-02` no `Date` e precisa ser recusada. */
function dataExiste(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const dataOpcional = z
  .string()
  .regex(DATA_ISO, "a data deve estar no formato AAAA-MM-DD")
  .refine(dataExiste, "a data não existe");

export const upstreamOptionSchema = z.object({
  carrier: z.string().min(1),
  service: z.string().min(1),
  price_brl: z.number().positive(),
  transit_business_days: z.number().int().min(0),
  delivery_date: dataOpcional.optional(),
  option_id: z.string().min(1),
});

export const upstreamQuoteSchema = z.object({
  quote_id: z.string().min(1),
  options: z.array(upstreamOptionSchema).min(1),
  computed_at: z.string().min(1),
});

export type UpstreamQuote = z.infer<typeof upstreamQuoteSchema>;

export type UpstreamParse =
  | { status: "ok"; quote: UpstreamQuote }
  | { status: "error"; error: "carrier_error"; message: string };

/** Corpo fora do contrato é falha da transportadora, não do pedido do Promo. */
export function parseUpstreamQuote(body: unknown): UpstreamParse {
  const parsed = upstreamQuoteSchema.safeParse(body);
  if (parsed.success) return { status: "ok", quote: parsed.data };

  const primeiro = parsed.error.issues[0];
  const caminho = primeiro?.path.join(".") ?? "";
  const detalhe = primeiro?.message ?? "formato inesperado";
  return {
    status: "error",
    error: "carrier_error",
    message: caminho.length > 0 ? `Resposta da transportadora fora do contrato (${caminho}: ${detalhe}).` : `Resposta da transportadora fora do contrato (${detalhe}).`,
  };
}

export interface UpstreamFailureInput {
  /** Status HTTP que a transportadora devolveu; `null` quando não houve resposta. */
  status: number | null;
  /** `true` quando o fetch estourou o tempo (AbortSignal.timeout). */
  timedOut?: boolean;
}

export interface UpstreamFailure {
  status: 502 | 504 | 429;
  error: "carrier_error" | "carrier_timeout" | "rate_limited";
  message: string;
}

/** Falha da transportadora -> erro do contrato, com a mensagem que a tela mostra. */
export function classifyUpstreamFailure(input: UpstreamFailureInput): UpstreamFailure {
  if (input.timedOut) {
    return {
      status: 504,
      error: "carrier_timeout",
      message: "A transportadora não respondeu a tempo. Informe o frete manualmente.",
    };
  }
  if (input.status === 429) {
    return {
      status: 429,
      error: "rate_limited",
      message: "A transportadora limitou as cotações agora. Tente de novo em instantes.",
    };
  }
  return {
    status: 502,
    error: "carrier_error",
    message: "A transportadora respondeu com erro. Informe o frete manualmente.",
  };
}