/**
 * De-para "texto bruto do fornecedor -> propriedade normalizada" (supplier_property_mappings).
 * Leitura: RPC fn_get_supplier_mappings. Escrita: RPC fn_add_supplier_mapping (upsert por
 * supplier_code + raw_pattern; admin via policies da migration 20261209050003).
 * Módulo puro: validação (zod) e resumo, testáveis direto.
 */
import { z } from 'zod';

export interface SupplierPropertyMapping {
  id: string;
  raw_pattern: string;
  property_code: string;
  property_name: string | null;
  category: string | null;
  priority: number;
  is_thermal: boolean;
}

export const propertyMappingFormSchema = z.object({
  supplier_code: z.string().trim().min(1, 'Escolha o fornecedor'),
  raw_pattern: z.string().trim().min(1, 'Informe o texto do fornecedor (aceita % como curinga)'),
  property_code: z.string().trim().min(1, 'Escolha a propriedade'),
  priority: z
    .number({ error: 'Prioridade deve ser um número inteiro de 0 a 100' })
    .int('Prioridade deve ser um número inteiro de 0 a 100')
    .min(0, 'Prioridade deve ser de 0 a 100')
    .max(100, 'Prioridade deve ser de 0 a 100'),
  notes: z.string().trim().max(500, 'Nota com no máximo 500 caracteres').optional(),
});

export type PropertyMappingForm = z.infer<typeof propertyMappingFormSchema>;

export interface PropertyMappingSummary {
  total: number;
  uniqueProperties: number;
  thermal: number;
}

/** Cartões de resumo calculados da lista ativa do fornecedor selecionado. */
export function summarizeMappings(rows: SupplierPropertyMapping[]): PropertyMappingSummary {
  return {
    total: rows.length,
    uniqueProperties: new Set(rows.map((row) => row.property_code)).size,
    thermal: rows.filter((row) => row.is_thermal).length,
  };
}

/** O upsert troca property_code/priority/notes quando já existe o mesmo padrão ativo. */
export function findExistingPattern(
  rows: SupplierPropertyMapping[],
  rawPattern: string,
): SupplierPropertyMapping | undefined {
  const wanted = rawPattern.trim();
  return rows.find((row) => row.raw_pattern === wanted);
}

/** supplier_code do de-para é minúsculo (ex.: 'asia'); suppliers.code vem em maiúsculas. */
export function toMappingSupplierCode(supplierCode: string | null | undefined): string {
  return (supplierCode ?? '').trim().toLowerCase();
}

/** Normaliza o retorno de fn_get_supplier_mappings. */
export function parseSupplierMappings(raw: unknown): SupplierPropertyMapping[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (row): row is Record<string, unknown> =>
        typeof row === 'object' &&
        row !== null &&
        typeof (row as Record<string, unknown>).id === 'string' &&
        typeof (row as Record<string, unknown>).raw_pattern === 'string',
    )
    .map((row) => ({
      id: row.id as string,
      raw_pattern: row.raw_pattern as string,
      property_code: typeof row.property_code === 'string' ? row.property_code : '',
      property_name: typeof row.property_name === 'string' ? row.property_name : null,
      category: typeof row.category === 'string' ? row.category : null,
      priority: typeof row.priority === 'number' ? row.priority : 0,
      is_thermal: row.is_thermal === true,
    }));
}
