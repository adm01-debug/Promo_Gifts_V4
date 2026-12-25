/** Contrato de entrada de `secrets-manager`. */
import { z } from "npm:zod@3.23.8";

export const SecretsManagerBodySchema = z.object({
  action: z.enum([
    "list",
    "set",
    "delete",
    "status",
    "rotate",
    "rotation_history",
    "refresh_cache",
    "cache_metrics",
    "reset_cache_metrics",
  ]),
  names: z.array(z.string()).optional(),
  name: z.string().optional(),
  value: z.string().optional(),
  notes: z.string().max(500).optional(),
});
