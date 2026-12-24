/**
 * Medidas de gravação digitadas na personalização.
 *
 * O clamp silencioso (`Math.min`) fazia o vendedor digitar 20 cm e receber 8 cm
 * sem aviso: o preço e o mockup saíam da medida errada. Aqui o texto digitado é
 * preservado, o valor enviado ao preço continua dentro do máximo da técnica e o
 * excesso vira pendência que bloqueia a revisão do kit.
 */

/** Converte "20,5" ou "20.5" em número. Vazio, negativo ou inválido → undefined. */
export function parseDimensionInput(raw: string): number | undefined {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return undefined;
  const value = Number.parseFloat(normalized);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** Valor que alimenta o cálculo: nunca acima do máximo da técnica/área. */
export function clampDimensionValue(
  value: number | undefined,
  maximum: number,
): number | undefined {
  if (value === undefined) return undefined;
  return Math.min(value, maximum);
}

/**
 * Erro do campo quando a medida digitada passa do máximo da técnica/área.
 * Devolve `null` quando o valor está dentro do limite.
 */
export function dimensionLimitMessage(
  raw: string,
  maximum: number,
  dimension: 'altura' | 'largura',
): string | null {
  if (!Number.isFinite(maximum) || maximum <= 0) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = parseDimensionInput(trimmed);
  if (value === undefined) {
    return `Informe a ${dimension} em centímetros (ex.: 8,5).`;
  }
  if (value <= maximum) return null;
  return `A ${dimension} digitada (${trimmed.replace('.', ',')} cm) passa do máximo de ${maximum} cm desta técnica/área.`;
}

/** Junta os erros dos dois campos no aviso que fica gravado na personalização. */
export function combineDimensionMessages(
  ...messages: Array<string | null | undefined>
): string | undefined {
  const valid = messages.filter((message): message is string => Boolean(message));
  return valid.length > 0 ? valid.join(' ') : undefined;
}
