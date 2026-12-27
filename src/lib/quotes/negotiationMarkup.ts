/**
 * Teto do acréscimo de negociação do orçamento. Fixo por decisão comercial; o
 * banco repete o mesmo valor no CHECK `valid_negotiation_markup_range`.
 */
export const MAX_NEGOTIATION_MARKUP_PERCENT = 50;

export const clampNegotiationMarkup = (percent?: number | null): number =>
  Math.max(0, Math.min(MAX_NEGOTIATION_MARKUP_PERCENT, percent || 0));
