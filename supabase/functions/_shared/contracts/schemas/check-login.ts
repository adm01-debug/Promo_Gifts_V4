/** Contrato de entrada de `check-login`. */
import { z } from "npm:zod@3.23.8";

export const CheckLoginBodySchema = z.object({
  email: z.string().max(320).trim().toLowerCase().regex(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    "E-mail inválido",
  ),
  turnstile_token: z.string().max(4096).optional(),
}).passthrough();
