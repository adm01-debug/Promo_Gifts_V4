// notify-quote-client-response: DESLIGADA, responde 410 a qualquer chamada.
// Avisava o Promo Champions da resposta dada pelo cliente na página pública de
// aprovação. O orçamento não tem link público (decisão do dono, 27/12/2026).
// Não consulta banco, não envia nada ao Champions nem devolve dado.

import { buildPublicCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";

Deno.serve((req) => {
  const preflight = handleCorsPreflight(req, { public: true });
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: "notify-quote-client-response", requestId, req });
  log.warn("link_publico_desligado");

  return log.respond(
    new Response(JSON.stringify({
        error: "link_unavailable",
        message: "Este link não está mais disponível. Fale com o seu vendedor.",
        request_id: requestId,
      }), {
      status: 410,
      headers: { ...buildPublicCorsHeaders(), "Content-Type": "application/json" },
    }),
  );
});
