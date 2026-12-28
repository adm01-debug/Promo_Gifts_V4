/**
 * Leitura do complemento automático de nomes repetidos (trabalho "nomes" da função
 * `ai-textos-produto`).
 */
import { z } from 'zod';
import { lerExecucao } from '@/lib/ai/textos-automaticos';

export const CHAVE_CONFIG_NOMES = 'ai_nomes_produto';

const trocaSchema = z.object({
  codigo: z.string().nullable(),
  id: z.number(),
  nome_antigo: z.string(),
  nome_novo: z.string(),
  product_id: z.string(),
});

const painelSchema = z.object({
  execucao: z.unknown(),
  ligado: z.boolean(),
  na_fila: z.number(),
  repetidos_nomes: z.number(),
  repetidos_produtos: z.number(),
  trocados: z.number(),
  ultimos: z.array(trocaSchema),
});

export type TrocaDeNome = z.infer<typeof trocaSchema>;

export function lerPainelDeNomes(dado: unknown) {
  const painel = painelSchema.parse(dado);
  return { ...painel, execucao: lerExecucao(painel.execucao) };
}
