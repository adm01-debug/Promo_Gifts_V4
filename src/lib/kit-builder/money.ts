/**
 * Kit Builder - Dinheiro em centavos
 *
 * O servidor (`fn_kit_quote_assert_server_price`) arredonda cada linha com
 * `round(numeric, 2)` (meio centavo para longe do zero), soma as linhas já
 * arredondadas e recusa o orçamento se o total do cliente divergir em 1
 * centavo. Somar floats crus e arredondar só no fim diverge disso: duas
 * personalizações de 0,335 viram 0,68 no banco e 0,67 no cliente.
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
  const [mantissa, exponent = '0'] = Math.abs(value).toPrecision(15).split('e');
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
