import { z } from 'zod';
import { untypedRpc } from '@/lib/supabase-untyped';

const margensSchema = z.array(
  z.object({ supplier_id: z.string(), default_markup_percent: z.coerce.number().nullable() }),
);

/**
 * Margem padrão por fornecedor, lida pela função do servidor. `null` = quem está logado não
 * pode ver a margem, ou a leitura falhou: a tela mostra traço e não regrava o campo.
 */
export async function lerMargensFornecedor(): Promise<Map<string, number | null> | null> {
  const { data, error } = await untypedRpc('fn_margens_fornecedor');
  if (error) return null;
  const lidas = margensSchema.safeParse(data);
  if (!lidas.success || lidas.data.length === 0) return null;
  return new Map(lidas.data.map((m) => [m.supplier_id, m.default_markup_percent]));
}

/** Junta a margem a cada fornecedor da lista; `conhecidas` diz se a leitura foi permitida. */
export async function comMargens<T extends { id: string }>(
  fornecedores: T[],
): Promise<{
  lista: Array<T & { default_markup_percent: number | null }>;
  conhecidas: boolean;
}> {
  const margens = await lerMargensFornecedor();
  return {
    lista: fornecedores.map((f) => ({ ...f, default_markup_percent: margens?.get(f.id) ?? null })),
    conhecidas: margens !== null,
  };
}

/** Campo da margem para gravar: some do envio quando a tela não sabe o valor atual. */
export function margemParaSalvar(
  valor: number | null | undefined,
  conhecida: boolean,
): { default_markup_percent?: number | null } {
  if (!conhecida && (valor === null || valor === undefined)) return {};
  return { default_markup_percent: valor ?? null };
}
