/** Formatos da gravação feita pelo fornecedor (tabela e função do banco). */
import { z } from 'zod';

export const TECHNIQUE_GROUP_LABELS = {
  ADESIVO: 'Adesivo',
  BORDADO: 'Bordado',
  ETIQUETA: 'Etiqueta',
  HOT_STAMPING: 'Hot stamping',
  LASER: 'Laser',
  LASER_CO2: 'Laser CO2',
  SERIGRAFIA: 'Serigrafia',
  SUBLIMACAO: 'Sublimação',
  TAMPOGRAFIA: 'Tampografia',
  TRANSFER_DIGITAL: 'Transfer digital',
  UV_DIGITAL: 'UV digital',
} as const;

export const RULE_LEVELS = [
  'produto_tecnica',
  'produto',
  'grupo_tecnica',
  'grupo',
  'fornecedor_tecnica',
  'fornecedor',
] as const;
export type RuleLevel = (typeof RULE_LEVELS)[number];

export const RULE_LEVEL_LABELS: Record<RuleLevel | 'padrao', string> = {
  fornecedor: 'Regra geral do fornecedor',
  fornecedor_tecnica: 'Fornecedor e técnica',
  grupo: 'Grupo de produtos',
  grupo_tecnica: 'Grupo de produtos e técnica',
  padrao: 'Sem regra',
  produto: 'Produto',
  produto_tecnica: 'Produto e técnica',
};

export const PRICE_SOURCE_LABELS = {
  fornecedor: 'Preço do fornecedor com gravação',
  percentual: 'Percentual sobre o produto',
  sem_acrescimo: 'Sem acréscimo',
} as const;

export const REASON_LABELS = {
  outro: 'Outro',
  prazo: 'Prazo',
  tecnica: 'Técnica',
} as const;

export const BLOCK_MESSAGES = {
  cores: 'a arte tem mais cores do que o fornecedor grava',
  fornecedor_nao_grava: 'o fornecedor não grava este produto',
  quantidade_minima: 'a quantidade está abaixo do mínimo do fornecedor',
  sem_preco_do_fornecedor: 'o fornecedor não informou o preço com gravação',
  tamanho: 'a área de gravação é maior do que o fornecedor faz',
  tecnica_diferente: 'o fornecedor grava com outra técnica',
  tecnica_nao_informada: 'a regra precisa dizer a técnica, porque o fornecedor não informa',
} as const;

export const priceSourceSchema = z.enum(['fornecedor', 'percentual', 'sem_acrescimo']);
export const engravingModeSchema = z.enum(['custo', 'inclusa']);
export const engravingSourceSchema = z.enum(['fornecedor', 'promo']);
export const engravingReasonSchema = z.enum(['outro', 'prazo', 'tecnica']);
const blockSchema = z.enum([
  'cores',
  'fornecedor_nao_grava',
  'quantidade_minima',
  'sem_preco_do_fornecedor',
  'tamanho',
  'tecnica_diferente',
  'tecnica_nao_informada',
]);

const text = z.string().nullish().default(null);
const num = z.number().nullish().default(null);

export const supplyRuleSchema = z.object({
  id: z.string(),
  supplier_id: z.string(),
  product_id: text,
  product_group_id: text,
  technique_group: text,
  mode: engravingModeSchema,
  included_text: text,
  price_source: priceSourceSchema.nullish().default(null),
  price_percent: num,
  min_quantity: num,
  max_engravings: z.number().default(1),
  supplier_lead_days: num,
  max_colors: num,
  max_width_cm: num,
  max_height_cm: num,
  valid_from: text,
  valid_until: text,
  is_active: z.boolean(),
  note: text,
});
export type SupplyRule = z.infer<typeof supplyRuleSchema>;
export type SupplyRuleInput = Omit<SupplyRule, 'id'>;

const list = z
  .array(z.string())
  .nullish()
  .transform((value) => value ?? []);

/** Resposta de `fn_gravacao_do_item`. Campos a mais (custo, por engano) são descartados. */
export const itemEngravingSchema = z
  .object({
    mode: engravingModeSchema,
    included_text: text,
    technique_groups: list,
    supplier_lead_days: num,
    min_quantity: num,
    max_engravings: z.number().default(1),
    max_colors: num,
    max_width_cm: num,
    max_height_cm: num,
    sale_unit_extra: z.number().nonnegative().nullish().default(null),
    rule_id: text,
    origem: z.enum([...RULE_LEVELS, 'padrao']),
    bloqueio: z
      .union([blockSchema, z.literal('')])
      .nullish()
      .transform((value) => value || null),
  })
  .refine((r) => r.mode !== 'inclusa' || r.bloqueio !== null || r.sale_unit_extra !== null, {
    message: 'Gravação inclusa sem o acréscimo de venda',
  });
export type ItemEngraving = z.infer<typeof itemEngravingSchema>;

/** O que o fornecedor grava neste item, como foi guardado nele (`engraving_terms`). */
export const engravingTermsSchema = z.object({
  technique_groups: list,
  max_engravings: z
    .number()
    .nullish()
    .transform((value) => value ?? 1),
  max_colors: num,
  max_width_cm: num,
  max_height_cm: num,
  supplier_lead_days: num,
});
export type EngravingTerms = z.infer<typeof engravingTermsSchema>;

/**
 * Campos do item do orçamento. O servidor preenche regra, acréscimo, texto e
 * condições; a tela manda só origem, técnica e motivo.
 */
export interface EngravingFields {
  engraving_source?: z.infer<typeof engravingSourceSchema> | null;
  engraving_technique_group?: string | null;
  engraving_reason?: z.infer<typeof engravingReasonSchema> | null;
  engraving_reason_text?: string | null;
  engraving_rule_id?: string | null;
  engraving_sale_unit_extra?: number | null;
  engraving_included_text?: string | null;
  engraving_terms?: EngravingTerms | null;
}
export type EngravingReason = z.infer<typeof engravingReasonSchema>;

export function techniqueGroupLabel(group: string | null): string {
  if (!group) return 'Qualquer técnica';
  return Object.entries(TECHNIQUE_GROUP_LABELS).find(([key]) => key === group)?.[1] ?? group;
}
