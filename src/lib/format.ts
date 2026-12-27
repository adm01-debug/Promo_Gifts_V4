/**
 * format.ts — Centralização de formatação e utilitários numéricos/monetários
 */

const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const BRL_COMPACT_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Texto exibido quando o preço do produto não existe no catálogo.
 * Nunca usar "R$ 0,00" para preço ausente: zero comunica grátis.
 */
export const PRICE_UNAVAILABLE_LABEL = 'Sob consulta';

/**
 * Formata um valor numérico como moeda BRL.
 *
 * Sem guarda de ausência: `formatCurrency(0)` devolve "R$ 0,00". Use
 * `formatCurrencyOrUnavailable` quando o valor puder ser ausente.
 */
export function formatCurrency(value: number): string {
  return BRL_FORMATTER.format(value);
}

/**
 * Formata um preço que pode não existir no catálogo.
 *
 * `null`, `undefined`, `NaN` e valores não positivos viram "Sob consulta"
 * em vez de "R$ 0,00". Preço zero num catálogo de brindes significa "não
 * precificado", não "de graça" — exibir R$ 0,00 faz o cliente achar que o
 * produto é gratuito e gera orçamento errado.
 */
export function formatCurrencyOrUnavailable(
  value: number | null | undefined,
): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return PRICE_UNAVAILABLE_LABEL;
  }
  return BRL_FORMATTER.format(value);
}

/**
 * Formata um valor numérico como moeda BRL compacta (sem centavos).
 */
export function formatCurrencyCompact(value: number): string {
  return BRL_COMPACT_FORMATTER.format(value);
}

/**
 * Formata um preço unitário (ex: R$ 10,00/un).
 */
export function formatUnitPrice(value: number): string {
  return `${BRL_FORMATTER.format(value)}/un`;
}

/**
 * Formata um preço de produto, tratando preço ausente (0/nulo — ex.: sale_price nulo
 * no catálogo) como "Sob consulta" em vez de exibir "R$ 0,00".
 */
export function formatProductPrice(
  value: number | null | undefined,
  format: (v: number) => string = formatCurrency,
): string {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? format(value)
    : 'Sob consulta';
}

/**
 * Arredondamento Half-up para 2 casas decimais.
 * SSOT para persistência monetária e cálculos de impostos/margens.
 */
export const round2 = (n: number | null | undefined): number => {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0;
  return Math.round((v + Number.EPSILON) * 100) / 100;
};
