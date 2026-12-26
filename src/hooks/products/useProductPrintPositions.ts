/**
 * useProductPrintPositions
 *
 * Posições de impressão declaradas pelo fornecedor Spot (tabela
 * `product_print_positions`, até 8 por produto): componente/local, tamanho da
 * área (ex.: "90 x 90") e técnicas disponíveis com máx. de cores.
 *
 * É só REFERÊNCIA de conferência: o preço e a validação de medida continuam
 * saindo da tabela interna (`fn_get_customization_price`). Anon não tem SELECT
 * na tabela, então sem sessão devolve vazio (mesmo contrato de
 * useProductEngravingOptions).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export interface PrintPositionTechnique {
  nome: string;
  /** Máx. de cores declarado pelo fornecedor; null quando 0/ausente (sem limite informado). */
  maxCores: number | null;
}

export interface SupplierPrintPosition {
  id: string;
  rotulo: string;
  /** Componente e local como o fornecedor nomeia (ex.: "Esferográfica" / "Corpo"). */
  componente: string | null;
  local: string | null;
  areaLabel: string | null;
  tecnicas: PrintPositionTechnique[];
  /** Arquivos-base da foto da área segundo o fornecedor (ex.: "92717_1_1_1.png"); sem cor no nome. */
  arquivosArea: string[];
}

export interface PrintPositionRow {
  id: string;
  position_index: number | null;
  composed_location: string | null;
  component: string | null;
  location: string | null;
  area_label: string | null;
  technique_list: unknown;
  max_colors: unknown;
  area_image?: string | null;
}

const toArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const toMaxCores = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number.parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Normaliza as linhas cruas (jsonb frouxo) para o formato exibido. Esconde linhas sem técnica. */
export function parsePrintPositions(rows: PrintPositionRow[]): SupplierPrintPosition[] {
  const out: SupplierPrintPosition[] = [];
  for (const row of rows) {
    const nomes = toArray(row.technique_list)
      .map((t) => (typeof t === 'string' ? t.trim() : ''))
      .filter(Boolean);
    if (nomes.length === 0) continue;
    const cores = toArray(row.max_colors);
    const rotulo =
      (row.composed_location ?? '').trim() ||
      [row.component, row.location].filter((s) => (s ?? '').trim()).join(' - ') ||
      'Posição de impressão';
    out.push({
      id: row.id,
      rotulo,
      componente: (row.component ?? '').trim() || null,
      local: (row.location ?? '').trim() || null,
      areaLabel: (row.area_label ?? '').trim() || null,
      arquivosArea: (row.area_image ?? '')
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      tecnicas: nomes.map((nome, i) => ({
        nome,
        maxCores: cores.length === nomes.length ? toMaxCores(cores[i]) : null,
      })),
    });
  }
  return out;
}

export function useProductPrintPositions(productId: string | undefined) {
  return useQuery<SupplierPrintPosition[]>({
    queryKey: ['product-print-positions', productId],
    queryFn: async () => {
      if (!productId) return [];
      if (!(await supabase.auth.getSession()).data.session) return [];
      const { data, error } = await supabase
        .from('product_print_positions')
        .select(
          'id, position_index, composed_location, component, location, area_label, technique_list, max_colors, area_image',
        )
        .eq('product_id', productId)
        .order('position_index', { ascending: true });
      if (error) {
        logger.warn('[useProductPrintPositions] Falha ao buscar posições do fornecedor:', error);
        return [];
      }
      return parsePrintPositions(data ?? []);
    },
    enabled: !!productId,
    staleTime: 10 * 60 * 1000,
  });
}
