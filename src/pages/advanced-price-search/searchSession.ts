/** A busca por preço sobrevive à recarga da página (vale enquanto a aba estiver aberta). */
import { z } from 'zod';
import { DEFAULT_FILTERS } from './types';

export const CHAVE_DA_BUSCA = 'advanced-price-search:v1';

const [PISO_PADRAO, TETO_PADRAO] = DEFAULT_FILTERS.priceRange;
const faixa = z.tuple([z.number().catch(PISO_PADRAO), z.number().catch(TETO_PADRAO)]);
const tipoDePreco = z.enum(['with_personalization', 'without_personalization']);

const esquema = z.object({
  filters: z.object({
    searchQuery: z.string(),
    category: z.string(),
    minQuantity: z.number(),
    colors: z.array(z.string()),
    technique: z.string(),
    priceType: tipoDePreco,
    priceRange: faixa,
  }),
  viewMode: z.enum(['cards', 'list', 'table']),
  isSearching: z.boolean(),
  committedQuery: z.string(),
  committedPriceRange: faixa,
  committedPriceType: tipoDePreco,
});

export type BuscaSalva = z.infer<typeof esquema>;

const BUSCA_VAZIA: BuscaSalva = {
  filters: DEFAULT_FILTERS,
  viewMode: 'cards',
  isSearching: false,
  committedQuery: '',
  committedPriceRange: DEFAULT_FILTERS.priceRange,
  committedPriceType: DEFAULT_FILTERS.priceType,
};

export function lerBusca(): BuscaSalva {
  try {
    const lida = esquema.safeParse(JSON.parse(sessionStorage.getItem(CHAVE_DA_BUSCA) ?? 'null'));
    return lida.success ? lida.data : BUSCA_VAZIA;
  } catch {
    return BUSCA_VAZIA;
  }
}

export function salvarBusca(busca: BuscaSalva): void {
  try {
    sessionStorage.setItem(CHAVE_DA_BUSCA, JSON.stringify(busca));
  } catch {
    // Sem espaço ou bloqueado: a busca segue funcionando, só não volta após recarregar.
  }
}
