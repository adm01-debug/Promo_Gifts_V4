/**
 * Adaptador zod -> `InvokeOptions.validate`.
 *
 * `invokeEdgeSafe` recebe um `(data: unknown) => T` que lanca quando o corpo e
 * invalido. Este helper monta esse validador a partir de um schema zod, para a
 * tela nunca aceitar silenciosamente uma resposta de edge com formato novo.
 *
 * Uso:
 *   const r = await invokeEdge('validate-access', {
 *     body: { ip, userAgent },
 *     validate: zodValidator(validateAccessResponseSchema),
 *   });
 */
import type { z } from 'zod';

/** Erro de contrato com o caminho da primeira violacao (nao vaza o valor). */
export class EdgeResponseContractError extends Error {
  readonly path: string;

  constructor(path: string, detail: string) {
    super(`${path || '<root>'}: ${detail}`);
    this.name = 'EdgeResponseContractError';
    this.path = path;
  }
}

export function zodValidator<S extends z.ZodType>(schema: S): (data: unknown) => z.output<S> {
  return (data: unknown) => {
    const parsed = schema.safeParse(data);
    if (parsed.success) return parsed.data;

    const first = parsed.error.issues[0];
    const path = first?.path.join('.') ?? '';
    throw new EdgeResponseContractError(path, first?.message ?? 'formato inesperado');
  };
}
