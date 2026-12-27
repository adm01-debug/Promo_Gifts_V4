/** Leituras que a tela de envio faz antes do clique: canais do vendedor e cadências. */
import { z } from 'zod';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';

const Canais = z.object({
  canais: z
    .array(
      z.object({
        canal: z.enum(['email', 'whatsapp']),
        pronto: z.boolean(),
        falta: z.string().optional(),
      }),
    )
    .nullable(),
});
export type CanalDoVendedor = NonNullable<z.infer<typeof Canais>['canais']>[number];

/** Sem resposta em 3 segundos = `null`: a tela deixa enviar e o resultado diz o que houve. */
export async function consultarCanais(): Promise<CanalDoVendedor[] | null> {
  const { data, error } = await invokeEdge<unknown>('envio-canais', {
    body: {},
    timeoutMs: 3500,
    maxRetries: 0,
  });
  if (error) return null;
  const lido = Canais.safeParse(data);
  return lido.success ? lido.data.canais : null;
}

const Cadencias = z.object({
  cadencias: z.array(z.object({ id: z.string(), nome: z.string() })),
});

/** Lista do Champions; sem ela, a tela fica só com a cadência padrão. */
export async function listarCadencias(): Promise<Array<{ id: string; nome: string }>> {
  const { data, error } = await invokeEdge<unknown>('champions-cadencias', {
    body: {},
    maxRetries: 0,
  });
  if (error) return [];
  const lido = Cadencias.safeParse(data);
  return lido.success ? lido.data.cadencias : [];
}
