/** Busca, filtros e página do gerenciador de produtos sobrevivem à recarga da aba. */
import { z } from 'zod';

export const CHAVE_DA_LISTA = 'admin-products-list:v1';

const esquema = z.object({
  searchTerm: z.string(),
  currentPage: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  advancedFilters: z.object({
    category_id: z.string().optional(),
    supplier_id: z.string().optional(),
    is_active: z.union([z.boolean(), z.literal('all')]).optional(),
    is_kit: z.boolean().optional(),
    price_min: z.number().optional(),
    price_max: z.number().optional(),
  }),
});

export type ListaSalva = z.infer<typeof esquema>;

const LISTA_INICIAL: ListaSalva = {
  searchTerm: '',
  currentPage: 1,
  pageSize: 50,
  advancedFilters: {},
};

export function lerLista(): ListaSalva {
  try {
    const lida = esquema.safeParse(JSON.parse(sessionStorage.getItem(CHAVE_DA_LISTA) ?? 'null'));
    return lida.success ? lida.data : LISTA_INICIAL;
  } catch {
    return LISTA_INICIAL;
  }
}

export function salvarLista(lista: ListaSalva): void {
  try {
    sessionStorage.setItem(CHAVE_DA_LISTA, JSON.stringify(lista));
  } catch {
    // Sem espaço ou bloqueado: a lista segue funcionando, só não volta após recarregar.
  }
}
