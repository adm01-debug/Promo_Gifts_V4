import { safeErrorFields } from "./log-safety.ts";
import { getOrCreateRequestId } from "./request-id.ts";
import { createStructuredLogger } from "./structured-logger.ts";

/**
 * Registra status, duração e id de cada chamada sem mexer no corpo da função.
 * Para rotinas agendadas: sem isso, execução que falha ou demora não deixa rastro.
 */
export function withRequestLog(
  fn: string,
  handler: (req: Request) => Response | Promise<Response>,
): (req: Request) => Promise<Response> {
  return async (req) => {
    const log = createStructuredLogger({ fn, requestId: getOrCreateRequestId(req), req });
    try {
      return log.respond(await handler(req));
    } catch (error) {
      log.error("unhandled_error", safeErrorFields(error));
      throw error;
    }
  };
}
