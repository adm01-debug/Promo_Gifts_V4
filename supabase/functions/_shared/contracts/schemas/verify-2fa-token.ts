/** Contrato de entrada de `verify-2fa-token`. */
import { z } from "npm:zod@3.23.8";

export const Verify2faTokenBodySchema = z.object({
  action: z.enum(["verify", "disable"]),
  token: z.string().max(64).nullable().optional(),
  target_user_id: z.string().uuid().optional(),
  is_admin_bypass: z.boolean().optional(),
}).passthrough();
