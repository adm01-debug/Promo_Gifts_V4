/**
 * `freight-quote` — lado Promo da cotação de frete (etapas 81-83 do plano).
 *
 * O navegador não fala com a transportadora: ele chama esta edge, que
 *  1. exige usuário autenticado (a cotação é do vendedor, não do visitante);
 *  2. valida o pedido contra o contrato de `docs/frete/contrato-cotacao-loggi.md`;
 *  3. chama o lado Loggi com `x-service-key` (segredo só no servidor);
 *  4. valida a resposta da transportadora e devolve 200/4xx/5xx do contrato.
 *
 * Sem `LOGGI_FREIGHT_QUOTE_URL` ou `LOGGI_SERVICE_KEY` a resposta é 502
 * `carrier_error` com texto de "informe o frete manualmente": a tela tem que
 * continuar funcionando com frete digitado à mão.
 */
import { getCorsHeaders } from "../_shared/cors.ts";
import { authenticateRequest, authErrorResponse } from "../_shared/auth.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { applyRateLimit, rateLimiters } from "../_shared/rate-limiter.ts";
import {
  CircuitOpenError,
  fetchWithBreaker,
  SsrfBlockedError,
} from "../_shared/external-fetch.ts";
import { z } from "../_shared/zod-validate.ts";
import { type FieldIssue, zodErrorToFieldIssues } from "../_shared/contracts/errors.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import {
  classifyUpstreamFailure,
  parseUpstreamQuote,
  type UpstreamFailure,
} from "../_shared/freightQuoteContract.ts";

const CEP = /^\d{5}-\d{3}$/;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const TIMEOUT_MS = 8_000;

const RequestSchema = z.object({
  origin_cep: z.string().regex(CEP, "origin_cep deve estar no formato 00000-000"),
  destination_cep: z.string().regex(CEP, "destination_cep deve estar no formato 00000-000"),
  declared_value_brl: z.number().positive("declared_value_brl deve ser maior que zero"),
  volumes: z
    .array(
      z.object({
        height_cm: z.number().positive(),
        width_cm: z.number().positive(),
        length_cm: z.number().positive(),
        weight_g: z.number().int().positive(),
      }),
    )
    .min(1, "volumes precisa de ao menos um item"),
  ready_date: z.string().regex(DATA_ISO, "ready_date deve estar no formato AAAA-MM-DD").optional(),
});

interface Ctx {
  cors: Record<string, string>;
  requestId: string;
}

function json(ctx: Ctx, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...ctx.cors,
      "Content-Type": "application/json",
      "X-Request-Id": ctx.requestId,
    },
  });
}

function erroDoContrato(ctx: Ctx, status: number, error: string, message: string): Response {
  return json(ctx, status, { error, message, request_id: ctx.requestId });
}

/**
 * Pedido recusado. O status fica em 400 porque é o que o contrato de cotação
 * (`QUOTE_ERROR_CODES`) promete ao cliente; o corpo traz também o formato único.
 */
function pedidoInvalido(
  ctx: Ctx,
  code: "invalid_json" | "validation_failed",
  message: string,
  fields: FieldIssue[] = [],
): Response {
  return json(ctx, 400, {
    error: "invalid_request",
    code,
    message,
    fields,
    request_id: ctx.requestId,
  });
}

function falhaDaTransportadora(ctx: Ctx, failure: UpstreamFailure): Response {
  return erroDoContrato(ctx, failure.status, failure.error, failure.message);
}

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  const requestId = getOrCreateRequestId(req);
  const ctx: Ctx = { cors, requestId };
  const log = createStructuredLogger({ fn: "freight-quote", requestId, req });

  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") {
    return erroDoContrato(ctx, 400, "invalid_request", "Use POST para cotar o frete.");
  }

  try {
    const auth = await authenticateRequest(req);

    const limitado = await applyRateLimit(req, rateLimiters.freight, () => auth.userId);
    if (limitado) {
      const headers = new Headers(limitado.headers);
      for (const [nome, valor] of Object.entries(cors)) headers.set(nome, valor);
      headers.set("X-Request-Id", requestId);
      return new Response(
        JSON.stringify({
          error: "rate_limited",
          message: "Muitas cotações em pouco tempo. Espere alguns segundos e tente de novo.",
          request_id: requestId,
        }),
        { status: 429, headers },
      );
    }

    let corpo: unknown;
    try {
      corpo = await req.json();
    } catch {
      return pedidoInvalido(ctx, "invalid_json", "O corpo do pedido não é JSON válido.");
    }

    const pedido = RequestSchema.safeParse(corpo);
    if (!pedido.success) {
      const primeiro = pedido.error.issues[0];
      const campo = primeiro?.path.join(".") ?? "";
      const detalhe = primeiro?.message ?? "pedido fora do contrato";
      return pedidoInvalido(
        ctx,
        "validation_failed",
        campo.length > 0 ? `${campo}: ${detalhe}` : detalhe,
        zodErrorToFieldIssues(pedido.error),
      );
    }

    const url = Deno.env.get("LOGGI_FREIGHT_QUOTE_URL");
    const serviceKey = Deno.env.get("LOGGI_SERVICE_KEY");
    if (!url || !serviceKey) {
<<<<<<< HEAD
      log.error("freight_quote_sem_credencial");
=======
      log.error("freight_quote_sem_credencial", { request_id: requestId });
>>>>>>> origin/main
      return erroDoContrato(
        ctx,
        502,
        "carrier_error",
        "Cotação automática não está configurada. Informe o frete manualmente.",
      );
    }

    let resposta: Response;
    try {
      resposta = await fetchWithBreaker("loggi", url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-service-key": serviceKey,
          "X-Request-Id": requestId,
        },
        body: JSON.stringify(pedido.data),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      if (err instanceof CircuitOpenError) {
        return falhaDaTransportadora(ctx, classifyUpstreamFailure({ status: null }));
      }
      if (err instanceof SsrfBlockedError) {
        return erroDoContrato(
          ctx,
          502,
          "carrier_error",
          "O destino da cotação não é permitido. Informe o frete manualmente.",
        );
      }
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      return falhaDaTransportadora(
        ctx,
        classifyUpstreamFailure({ status: null, timedOut }),
      );
    }

    if (!resposta.ok) {
      // 401 é do lado Loggi (chave errada), não do vendedor: para a tela é 502.
<<<<<<< HEAD
      log.warn("freight_quote_upstream_error", { status: resposta.status });
=======
      log.error("freight_quote_upstream_error", { status: resposta.status });
>>>>>>> origin/main
      return falhaDaTransportadora(
        ctx,
        classifyUpstreamFailure({ status: resposta.status }),
      );
    }

    let jsonDaResposta: unknown;
    try {
      jsonDaResposta = await resposta.json();
    } catch {
      return falhaDaTransportadora(ctx, classifyUpstreamFailure({ status: 502 }));
    }

    const cota = parseUpstreamQuote(jsonDaResposta);
    if (cota.status === "error") {
<<<<<<< HEAD
      log.warn("freight_quote_contrato", { motivo: cota.message });
=======
      log.error("freight_quote_contrato", { motivo: cota.message });
>>>>>>> origin/main
      return falhaDaTransportadora(ctx, classifyUpstreamFailure({ status: 502 }));
    }

    log.info("freight_quote_ok", {
<<<<<<< HEAD
      opcoes: cota.quote.options.length,
      quote_id: cota.quote.quote_id,
    });
=======
        opcoes: cota.quote.options.length,
        quote_id: cota.quote.quote_id,
      });
>>>>>>> origin/main
    return json(ctx, 200, cota.quote);
  } catch (err) {
    return authErrorResponse(err, cors);
  }
});