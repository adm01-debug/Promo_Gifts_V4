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
 * Formata um valor numérico como moeda BRL.
 */
export function formatCurrency(value: number): string {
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
  return typeof value === 'number' && Number.isFinite(value) && value >= 0.005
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
