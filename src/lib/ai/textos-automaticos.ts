/**
 * Leitura da geração automática de texto de produto (`ai-textos-produto`):
 * configuração, última execução e gasto contra o teto.
 */
import type { Json } from '@/integrations/supabase/types';

export const FUNCAO_TEXTOS = 'ai-textos-produto';
export const CHAVE_CONFIG = 'ai_textos_produto';
export const CHAVE_ESTADO = 'ai_textos_produto_estado';
// Mesmos padrões de `supabase/functions/ai-textos-produto/logic.ts`.
export const TETO_DIARIO_PADRAO = 0.5;
export const TETO_CARGA_INICIAL_PADRAO = 5;

export interface ConfigTextos {
  pausado: boolean;
  tetoDiarioUsd: number;
  tetoCargaInicialUsd: number;
}

export interface ExecucaoTextos {
  em: string;
  motivo: string | null;
  gravados: number;
  recusados: number;
}

export interface LinhaDeGasto {
  estimated_cost_usd: number;
  created_at: string;
  metadata: Json;
}

const campo = (obj: unknown, nome: string): unknown =>
  typeof obj === 'object' && obj !== null ? Reflect.get(obj, nome) : undefined;

const numero = (v: unknown, padrao: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : padrao;

export function lerConfig(valor: unknown): ConfigTextos {
  return {
    pausado: campo(valor, 'pausado') === true,
    tetoDiarioUsd: numero(campo(valor, 'teto_diario_usd'), TETO_DIARIO_PADRAO),
    tetoCargaInicialUsd: numero(campo(valor, 'teto_carga_inicial_usd'), TETO_CARGA_INICIAL_PADRAO),
  };
}

export function lerExecucao(valor: unknown): ExecucaoTextos | null {
  const em = campo(valor, 'em');
  if (typeof em !== 'string') return null;
  const motivo = campo(valor, 'motivo');
  return {
    em,
    motivo: typeof motivo === 'string' ? motivo : null,
    gravados: numero(campo(valor, 'gravados'), 0),
    recusados: numero(campo(valor, 'recusados'), 0),
  };
}

/** Meia-noite de Brasília (UTC-3, sem horário de verão). */
export function inicioDoDia(agora: Date): Date {
  const local = new Date(agora.getTime() - 3 * 3_600_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 3));
}

export function somarGasto(linhas: LinhaDeGasto[], agora: Date) {
  const desde = inicioDoDia(agora).getTime();
  let hoje = 0;
  let inicial = 0;
  for (const linha of linhas) {
    const custo = Number(linha.estimated_cost_usd) || 0;
    if (Date.parse(linha.created_at) >= desde) hoje += custo;
    if (campo(linha.metadata, 'carga') === 'inicial') inicial += custo;
  }
  return { hoje, inicial };
}

const MOTIVOS: Record<string, string> = {
  chave_invalida: 'A chave do DeepSeek foi recusada. Atualize em Conexões.',
  falha_ao_gravar: 'O banco recusou a gravação do texto.',
  limite_do_provedor: 'O DeepSeek pediu para esperar. A próxima execução tenta de novo.',
  modelo_inesperado: 'O provedor respondeu com um modelo que não é o Flash.',
  pedido_recusado: 'O DeepSeek recusou o pedido.',
  provedor_indisponivel: 'O DeepSeek não respondeu. A próxima execução tenta de novo.',
  sem_chave: 'Falta a chave do DeepSeek em Conexões.',
  sem_preco: 'O preço do modelo não está definido; nada é gasto sem ele.',
  sem_saldo: 'A conta do DeepSeek está sem saldo.',
  teto_carga_inicial: 'O teto da carga inicial foi atingido.',
  teto_diario: 'O teto de hoje foi atingido. Volta amanhã.',
};

/** `null` quando não há o que avisar (rodou, ou está pausado pelo botão). */
export function avisoDoMotivo(motivo: string | null): string | null {
  if (!motivo || motivo === 'pausado') return null;
  return MOTIVOS[motivo] ?? `Interrompido: ${motivo}`;
}
