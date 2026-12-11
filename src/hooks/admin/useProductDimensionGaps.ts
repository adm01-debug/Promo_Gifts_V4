/**
 * Cadastro incompleto para o cálculo de frete.
 *
 * O frete cuba por dimensão (`freight_settings` divide volume por fator) e o
 * peso entra na tabela da transportadora. Produto ativo sem largura, altura,
 * comprimento ou peso cai na cubagem errada — ou nem cota. Nenhuma tela de
 * admin mostrava esse buraco: `width_cm`/`height_cm`/`length_cm` só apareciam
 * em orçamento e kit-builder, que consomem o dado em silêncio.
 *
 * Contagens com `countMode: 'exact'` e `limit: 1`: os 8 mil ativos não descem
 * para o navegador só para somar.
 */
import { useQuery } from '@tanstack/react-query';

import { dbInvoke } from '@/lib/db/postgrest';

const GAP_SELECT =
<<<<<<< HEAD
  'id, name, sku, supplier_reference, width_cm, height_cm, length_cm, weight_gr, is_active';
=======
  'id, name, sku, supplier_reference, width_cm, height_cm, length_cm, weight_g, is_active';
>>>>>>> origin/claude/fix-pr4536-261209-1900

export interface DimensionCoverage {
  /** Produtos ativos no catálogo. */
  ativos: number;
  /** Sem largura cadastrada. */
  semLargura: number;
  /** Sem altura cadastrada. */
  semAltura: number;
  /** Sem comprimento cadastrado. */
  semComprimento: number;
  /** Sem peso cadastrado. */
  semPeso: number;
}

export interface DimensionGapRow {
  id: string;
  name: string | null;
  sku: string | null;
  supplierReference: string | null;
  widthCm: number | null;
  heightCm: number | null;
  lengthCm: number | null;
<<<<<<< HEAD
  weightGr: string | null;
=======
  weightG: number | null;
>>>>>>> origin/claude/fix-pr4536-261209-1900
  /** Campos que faltam, em português, para a coluna "O que falta". */
  faltando: string[];
}

interface RawRow {
  id?: string | null;
  name?: string | null;
  sku?: string | null;
  supplier_reference?: string | null;
  width_cm?: number | null;
  height_cm?: number | null;
  length_cm?: number | null;
<<<<<<< HEAD
  weight_gr?: string | null;
=======
  weight_g?: number | null;
>>>>>>> origin/claude/fix-pr4536-261209-1900
}

/** Lista os campos de frete ausentes na linha. */
export function camposFaltando(r: {
  width_cm?: number | null;
  height_cm?: number | null;
  length_cm?: number | null;
<<<<<<< HEAD
  weight_gr?: string | null;
=======
  weight_g?: number | null;
>>>>>>> origin/claude/fix-pr4536-261209-1900
}): string[] {
  const faltas: string[] = [];
  if (r.width_cm === null || r.width_cm === undefined) faltas.push('largura');
  if (r.height_cm === null || r.height_cm === undefined) faltas.push('altura');
  if (r.length_cm === null || r.length_cm === undefined) faltas.push('comprimento');
<<<<<<< HEAD
  const peso = r.weight_gr === null || r.weight_gr === undefined ? '' : String(r.weight_gr).trim();
  if (peso === '' || peso === '0') faltas.push('peso');
=======
  if (r.weight_g === null || r.weight_g === undefined || r.weight_g <= 0) faltas.push('peso');
>>>>>>> origin/claude/fix-pr4536-261209-1900
  return faltas;
}

async function contar(filters: Record<string, unknown>): Promise<number> {
  const { count } = await dbInvoke<RawRow>({
    table: 'products',
    operation: 'select',
    select: 'id',
    filters: { is_active: true, ...filters },
    limit: 1,
    countMode: 'exact',
  });
  return count ?? 0;
}

export function useDimensionCoverage() {
  return useQuery({
    queryKey: ['product-dimension-gaps', 'coverage'],
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<DimensionCoverage> => {
      const [ativos, semLargura, semAltura, semComprimento, semPeso] = await Promise.all([
        contar({}),
        contar({ width_cm: null }),
        contar({ height_cm: null }),
        contar({ length_cm: null }),
<<<<<<< HEAD
        contar({ weight_gr: null }),
=======
        contar({ weight_g: null }),
>>>>>>> origin/claude/fix-pr4536-261209-1900
      ]);
      return { ativos, semLargura, semAltura, semComprimento, semPeso };
    },
  });
}

async function buscarFalta(
  coluna: 'height_cm' | 'length_cm' | 'width_cm',
  termo: string,
  limite: number,
): Promise<RawRow[]> {
  const filters: Record<string, unknown> = { is_active: true, [coluna]: null };
  if (termo) filters._search = termo;
  const { records } = await dbInvoke<RawRow>({
    table: 'products',
    operation: 'select',
    select: GAP_SELECT,
    filters,
    orderBy: { column: 'name', ascending: true },
    limit: limite,
  });
  return records ?? [];
}

/**
 * Fila de cadastro: produtos ativos sem pelo menos uma das três dimensões.
 * Uma consulta por coluna (o PostgREST do projeto só compõe filtros com AND),
 * unidas e sem repetição, cortadas em `limite`.
 */
export function useProductsMissingDimensions(busca = '', limite = 50) {
  const termo = busca.trim();
  return useQuery({
    queryKey: ['product-dimension-gaps', 'queue', termo, limite],
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<DimensionGapRow[]> => {
      const partes = await Promise.all([
        buscarFalta('width_cm', termo, limite),
        buscarFalta('height_cm', termo, limite),
        buscarFalta('length_cm', termo, limite),
      ]);

      const porId = new Map<string, RawRow>();
      for (const r of partes.flat()) {
        if (r.id && !porId.has(r.id)) porId.set(r.id, r);
      }

      return [...porId.values()]
        .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR'))
        .slice(0, limite)
        .map((r) => ({
          id: r.id!,
          name: r.name ?? null,
          sku: r.sku ?? null,
          supplierReference: r.supplier_reference ?? null,
          widthCm: r.width_cm ?? null,
          heightCm: r.height_cm ?? null,
          lengthCm: r.length_cm ?? null,
<<<<<<< HEAD
          weightGr: r.weight_gr ?? null,
=======
          weightG: r.weight_g ?? null,
>>>>>>> origin/claude/fix-pr4536-261209-1900
          faltando: camposFaltando(r),
        }));
    },
  });
}
