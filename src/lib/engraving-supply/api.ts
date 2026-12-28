/**
 * Ponto único de leitura e escrita da gravação do fornecedor. Enquanto o banco
 * não tiver a tabela ou a função, as leituras devolvem `null`.
 */
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { untypedFrom, untypedRpc } from '@/lib/supabase-untyped';
import {
  engravingReasonSchema,
  engravingSourceSchema,
  engravingTermsSchema,
  itemEngravingSchema,
  supplyRuleSchema,
  type EngravingFields,
  type ItemEngraving,
  type SupplyRule,
  type SupplyRuleInput,
} from './types';

const MISSING_CODES = ['42703', '42883', '42P01', 'PGRST202', 'PGRST204', 'PGRST205'];

function isMissing(error: { code?: string }): boolean {
  return MISSING_CODES.includes(error.code ?? '');
}

export async function fetchSupplyRules(): Promise<SupplyRule[] | null> {
  const { data, error } = await untypedFrom('engraving_supply_rules').select('*');
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  return z.array(supplyRuleSchema).parse(data ?? []);
}

const settingsSchema = z.object({
  enabled: z.boolean(),
  extra_multiplier: z.number().nullable(),
});
export type EngravingSettings = z.infer<typeof settingsSchema>;

export async function fetchEngravingSettings(): Promise<EngravingSettings | null> {
  const { data, error } = await untypedFrom('engraving_supply_settings')
    .select('enabled,extra_multiplier')
    .maybeSingle();
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  return data ? settingsSchema.parse(data) : null;
}

/** Só administrador altera; sem linha atingida é falta de permissão. */
export async function saveEngravingSettings(patch: Partial<EngravingSettings>): Promise<void> {
  const { data, error } = await untypedFrom('engraving_supply_settings')
    .update(patch)
    .eq('singleton', true)
    .select('enabled');
  if (error) throw error;
  if (!data?.length) throw new Error('A chave não foi gravada: confira a sua permissão.');
}

/** Não há exclusão: desligar é `is_active = false`. */
export async function saveSupplyRule(
  input: Partial<SupplyRuleInput>,
  id: string | null,
): Promise<void> {
  const table = untypedFrom('engraving_supply_rules');
  const { data, error } = id
    ? await table.update(input).eq('id', id).select('id')
    : await table.insert(input).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('A regra não foi gravada: confira a sua permissão.');
}

const historySchema = z
  .object({
    id: z.union([z.string(), z.number()]).transform(String),
    changed_at: z.string().nullish(),
    created_at: z.string().nullish(),
    changed_by: z.string().nullish(),
    old_data: z.record(z.string(), z.unknown()).nullish(),
    new_data: z.record(z.string(), z.unknown()).nullish(),
  })
  .transform((row) => ({
    id: row.id,
    changedAt: row.changed_at ?? row.created_at ?? null,
    changedBy: row.changed_by ?? null,
    before: row.old_data ?? null,
    after: row.new_data ?? null,
  }));

export type SupplyRuleChange = z.output<typeof historySchema> & { author: string | null };

export async function fetchSupplyRuleHistory(ruleId: string): Promise<SupplyRuleChange[] | null> {
  const { data, error } = await untypedFrom('engraving_supply_rules_history')
    .select('*')
    .eq('rule_id', ruleId);
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  const rows = z.array(historySchema).parse(data ?? []);
  const authorIds = [...new Set(rows.flatMap((r) => (r.changedBy ? [r.changedBy] : [])))];
  const names = new Map<string, string | null>();
  if (authorIds.length > 0) {
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('user_id, full_name')
      .in('user_id', authorIds);
    if (profilesError) throw profilesError;
    for (const p of profiles ?? []) { if (p.user_id) names.set(p.user_id, p.full_name ?? ''); }
  }
  return rows
    .map((row) => ({ ...row, author: names.get(row.changedBy ?? '') ?? null }))
    .sort((a, b) => (b.changedAt ?? '').localeCompare(a.changedAt ?? ''));
}

export interface ItemEngravingQuery {
  productId: string;
  variantId: string | null;
  techniqueGroup: string | null;
  quantity: number;
  colors?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
}

export async function fetchItemEngraving(query: ItemEngravingQuery): Promise<ItemEngraving | null> {
  const { data, error } = await untypedRpc('fn_gravacao_do_item', {
    p_product_id: query.productId,
    p_variant_id: query.variantId,
    p_technique_group: query.techniqueGroup,
    p_quantity: query.quantity,
    p_colors: query.colors ?? null,
    p_width_cm: query.widthCm ?? null,
    p_height_cm: query.heightCm ?? null,
  });
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  return itemEngravingSchema.parse(Array.isArray(data) ? data[0] : data);
}

/** Grupo da técnica de uma área de gravação (`technique_id` do item do orçamento). */
export async function fetchTechniqueGroup(printAreaTechniqueId: string): Promise<string | null> {
  const { data: area, error } = await supabase
    .from('print_area_techniques')
    .select('tabela_preco_id')
    .eq('id', printAreaTechniqueId)
    .maybeSingle();
  if (error) throw error;
  if (!area?.tabela_preco_id) return null;
  const { data: table, error: tableError } = await supabase
    .from('tabela_preco_gravacao_oficial')
    .select('grupo_tecnica')
    .eq('id', area.tabela_preco_id)
    .maybeSingle();
  if (tableError) throw tableError;
  return table?.grupo_tecnica ?? null;
}

const storedSchema = z.object({
  id: z.string(),
  engraving_source: engravingSourceSchema.nullish(),
  engraving_technique_group: z.string().nullish(),
  engraving_reason: engravingReasonSchema.nullish(),
  engraving_reason_text: z.string().nullish(),
  engraving_rule_id: z.string().nullish(),
  engraving_sale_unit_extra: z.number().nullish(),
  engraving_included_text: z.string().nullish(),
  engraving_terms: engravingTermsSchema.nullish(),
});

/** O que está gravado nos itens; sem as colunas no banco, devolve vazio. */
export async function fetchStoredItemEngraving(
  itemIds: string[],
): Promise<Map<string, EngravingFields>> {
  const stored = new Map<string, EngravingFields>();
  if (itemIds.length === 0) return stored;
  const { data, error } = await untypedFrom('quote_items')
    .select(
      'id,engraving_source,engraving_technique_group,engraving_reason,engraving_reason_text,engraving_rule_id,engraving_sale_unit_extra,engraving_included_text,engraving_terms',
    )
    .in('id', itemIds);
  if (error) {
    if (isMissing(error)) return stored;
    throw error;
  }
  for (const { id, ...fields } of z.array(storedSchema).parse(data ?? [])) {
    // Sem origem gravada o item nunca passou pela regra: fica sem os campos.
    if (fields.engraving_source) stored.set(id, fields);
  }
  return stored;
}

/** Quais gravações dos itens vêm do fornecedor; sem a coluna no banco, vazio. */
export async function fetchSupplierEngravedFlags(itemIds: string[]): Promise<Map<string, boolean>> {
  const flags = new Map<string, boolean>();
  if (itemIds.length === 0) return flags;
  const { data, error } = await untypedFrom('quote_item_personalizations')
    .select('id,supplier_engraved')
    .in('quote_item_id', itemIds);
  if (error) {
    if (isMissing(error)) return flags;
    throw error;
  }
  const rows = z.array(z.object({ id: z.string(), supplier_engraved: z.boolean().nullish() }));
  for (const row of rows.parse(data ?? [])) {
    if (typeof row.supplier_engraved === 'boolean') flags.set(row.id, row.supplier_engraved);
  }
  return flags;
}

export async function fetchEngravingSuppliers() {
  const { data, error } = await supabase
    .from('suppliers')
    .select('id, name')
    .eq('active', true)
    .order('name');
  if (error) throw error;
  return data ?? [];
}

export async function fetchEngravingProductGroups() {
  const { data, error } = await supabase
    .from('product_groups')
    .select('id, group_name')
    .eq('is_active', true)
    .order('group_name');
  if (error) throw error;
  return data ?? [];
}

/** Produtos do fornecedor por nome ou SKU. */
export async function searchSupplierProducts(supplierId: string, term: string) {
  const clean = term.replace(/[%*,()\\]/g, ' ').trim();
  const { data, error } = await supabase
    .from('products')
    .select('id, name, sku')
    .eq('supplier_id', supplierId)
    .or(`name.ilike.%${clean}%,sku.ilike.%${clean}%`)
    .order('name')
    .limit(20);
  if (error) throw error;
  return data ?? [];
}

export async function fetchEngravingProductNames(ids: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (ids.length === 0) return names;
  const { data, error } = await supabase.from('products').select('id, name, sku').in('id', ids);
  if (error) throw error;
  for (const p of data ?? []) names.set(p.id, p.sku ? `${p.name} (${p.sku})` : p.name);
  return names;
}
