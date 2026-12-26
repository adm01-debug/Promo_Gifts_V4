/** Contrato de entrada de `log-login-attempt`. */
import { z } from "npm:zod@3.23.8";

export const LogLoginAttemptBodySchema = z.object({
  email: z.string().email().max(255).transform((e) => e.trim().toLowerCase()),
  user_id: z.string().uuid().nullish(),
  // Aceito por compatibilidade com clientes antigos, mas IGNORADO —
  // qualquer valor vindo do body é forjável. O IP gravado é o da conexão.
  ip_address: z.string().max(45).optional(),
  success: z.boolean(),
  failure_reason: z.string().max(500).nullish(),
  user_agent: z.string().max(512).nullish(),
});
