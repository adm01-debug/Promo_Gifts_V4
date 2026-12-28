/**
 * Briefing da IA do Kit Maker: textos derivados, números escolhidos no formulário
 * e mensagens de erro. Fica fora do diálogo para ele caber no limite de tamanho.
 */
import type { KitAISuggestionBrief } from './types';

export interface KitAIBriefingForm {
  audience: string;
  budget: string;
  prompt: string;
  quantity: string;
  style: string;
}

export const KIT_AI_MIN_PROMPT_LENGTH = 6;

/** Título só de apresentação, a partir do briefing: nunca volta para a composição. */
export function buildAlternativeTitle(
  style: string,
  audience: string,
  index: number,
  total: number,
): string {
  const parts = [style, audience].filter(Boolean);
  const base = parts.length > 0 ? `Kit ${parts.join(' ')}` : 'Kit sugerido';
  return total > 1 ? `${base} — Alternativa ${index + 1}` : base;
}

/**
 * Etapa 18: o vendedor precisa saber se o problema é dele (esperar, entrar de novo)
 * ou da operação (financeiro, TI). `bodyErrorCode` separa os dois casos que a edge
 * devolve com o mesmo HTTP 503 (chave ausente e circuit breaker aberto).
 */
export function mapKitAiErrorMessage(
  status: number | undefined,
  errorKind: string | undefined,
  bodyErrorCode?: string,
): string {
  if (bodyErrorCode === 'ai_not_configured') {
    return 'IA não configurada neste ambiente. Fale com o TI.';
  }
  if (status === 401) {
    return 'Sua sessão expirou. Entre novamente para gerar sugestões.';
  }
  if (status === 403) {
    return 'Seu perfil não tem acesso à IA do Kit Maker.';
  }
  if (status === 402) {
    return 'Créditos de IA esgotados. Fale com o financeiro para renovar.';
  }
  if (status === 429) {
    return 'Muitas tentativas em pouco tempo. Tente novamente em 1 minuto.';
  }
  if (status === 504 || errorKind === 'timeout') {
    return 'A IA demorou para responder. Tente gerar novamente.';
  }
  if (status === 503) {
    return 'Serviço temporariamente indisponível. Tente novamente em alguns minutos.';
  }
  return 'Erro ao gerar sugestão. Tente novamente.';
}

/** Resumo em uma frase dos campos que o vendedor de fato escolheu. */
export function buildBriefDescription(audience: string, budget: string, style: string): string {
  const parts: string[] = [];
  if (audience) parts.push(`para ${audience.toLowerCase()}`);
  if (style) parts.push(`estilo ${style.toLowerCase()}`);
  if (budget) parts.push(budget.toLowerCase());
  return parts.length > 0 ? `Sugestão ${parts.join(', ')}.` : '';
}

export function buildStructuredPrompt({
  prompt,
  audience,
  budget,
  style,
  quantity,
}: KitAIBriefingForm): string {
  return [
    prompt.trim(),
    audience && `Público-alvo: ${audience}.`,
    budget && `Faixa de preço por kit: ${budget}.`,
    style && `Estilo desejado: ${style}.`,
    quantity && `Quantidade estimada: ${quantity}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** "50 kits" → 50. Vazio ou sem número inteiro positivo → undefined. */
export function parseKitQuantity(label: string): number | undefined {
  const value = Number.parseInt(label, 10);
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/** "Até R$ 150" → teto; "Acima de R$ 250" → piso. */
export function parseBudgetRange(label: string): { max?: number; min?: number } | undefined {
  const value = Number(label.replace(/\D+/g, ''));
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return /acima/i.test(label) ? { min: value } : { max: value };
}

/**
 * A faixa escolhida no formulário vale mais que a que o modelo devolveu: a
 * composição é montada no catálogo dentro de `target_price_brl`.
 */
export function applyChosenBudget(
  suggestion: KitAISuggestionBrief,
  budget: string,
): KitAISuggestionBrief {
  const range = parseBudgetRange(budget);
  if (!range) return suggestion;
  const { min, max } = suggestion.target_price_brl;
  const target =
    range.max !== undefined
      ? // Piso do modelo acima do teto escolhido não serve: sem piso, para não zerar o resultado.
        { min: min < range.max ? min : 0, max: range.max }
      : { min: range.min ?? min, max: Math.max(max, (range.min ?? min) * 2) };
  return { ...suggestion, target_price_brl: target };
}

/** Nome da alternativa na tela e no kit aplicado: o mesmo nos dois. */
export function resolveAlternativeTitle(
  suggestedTitle: string | undefined,
  composedName: string,
  briefing: KitAIBriefingForm | null,
  index: number,
  total: number,
): string {
  if (suggestedTitle?.trim()) return composedName;
  return buildAlternativeTitle(briefing?.style ?? '', briefing?.audience ?? '', index, total);
}
