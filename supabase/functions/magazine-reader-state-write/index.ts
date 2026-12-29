// magazine-reader-state-write: DESLIGADA, responde 410 a qualquer chamada.
// Gravava os marcadores de quem lia a revista pelo link público. A revista deixou de abrir por
// link público (decisão do dono, 27/12/2026). Não consulta banco nem devolve dado.
// verify_jwt segue false em supabase/config.toml para o navegador antigo receber o 410.

import { buildPublicCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";

Deno.serve((req) => {
  const preflight = handleCorsPreflight(req, { public: true });
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: "magazine-reader-state-write", requestId, req });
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
