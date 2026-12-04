/**
 * Dinheiro — utilitário único de arredondamento monetário no cliente.
 *
 * O servidor (Postgres `round(numeric, 2)`) arredonda meio centavo para longe
 * do zero e soma as linhas já arredondadas. Somar floats crus e arredondar só
 * no fim diverge disso: duas personalizações de 0,335 viram 0,68 no banco e
 * 0,67 no cliente.
 *
 * Origem: `src/lib/kit-builder/money.ts` (P0 #50 — arredondamento monetário
 * único, com paridade ao Postgres). O módulo antigo continua reexportando daqui
 * para não quebrar os imports existentes.
 */

/**
 * Converte um valor em reais para centavos inteiros, arredondando meio centavo
 * para longe do zero (como `round(numeric, 2)` do Postgres). Os 15 dígitos
 * significativos removem o ruído binário (1,115 × 3 = 3,3449999999999998).
 */
export function toCents(value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Valor monetário inválido: ${value}`);
  }
  const [mantissa, exponent = "0"] = Math.abs(value).toPrecision(15).split("e");
  const cents = Math.round(Number(`${mantissa}e${Number(exponent) + 2}`));
  return value < 0 && cents !== 0 ? -cents : cents;
}

/** Converte centavos inteiros de volta para reais. */
export function fromCents(cents: number): number {
  return cents / 100;
}

/** Arredonda um valor em reais para o centavo, com a mesma regra de `toCents`. */
export function roundMoney(value: number): number {
  return fromCents(toCents(value));
}

/** Soma valores em reais mantendo a precisão de centavos (sem acumular erro). */
export function sumMoney(values: readonly number[]): number {
  return fromCents(values.reduce((acc, v) => acc + toCents(v), 0));
}

/** Aplica um desconto percentual sobre um subtotal, arredondando ao centavo. */
export function discountAmountFor(subtotal: number, percent: number): number {
  return roundMoney((subtotal * percent) / 100);
}
