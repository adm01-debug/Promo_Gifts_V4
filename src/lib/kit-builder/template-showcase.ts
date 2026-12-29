/**
 * Kits em destaque: ordem definida pela administração (em `system_settings`, já
 * que `kit_templates` não tem coluna de ordem) e criação a partir de um kit pronto.
 */
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { calculateTotalKitPrice } from './price-calculator';
import type { KitItemPersonalization } from './types';
import { withKitSnapshotVersion } from './snapshot/format';
import { toSavedKitSnapshot } from './snapshot/read-draft';

export const KIT_TEMPLATE_ORDER_KEY = 'kit_templates_order';

export async function fetchKitTemplateOrder(): Promise<string[]> {
  const { data, error } = await supabase
    .from('system_settings')
    .select('value')
    .eq('key', KIT_TEMPLATE_ORDER_KEY)
    .maybeSingle();
  if (error) throw error;
  const value = data?.value;
  const ids = value && typeof value === 'object' && !Array.isArray(value) ? value.ids : null;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
}

/** A ordem é cosmética: se não puder ser lida, a lista segue como veio. */
export async function readKitTemplateOrder(): Promise<string[]> {
  try {
    return await fetchKitTemplateOrder();
  } catch (error) {
    logger.warn('[kit-templates] Ordem dos destaques indisponível:', error);
    return [];
  }
}

export async function saveKitTemplateOrder(ids: string[], userId: string): Promise<void> {
  const { data, error } = await supabase
    .from('system_settings')
    .upsert(
      {
        key: KIT_TEMPLATE_ORDER_KEY,
        value: { ids },
        description: 'Ordem dos kits em destaque',
        updated_by: userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    )
    .select('key');
  if (error) throw error;
  if (!data?.length) throw new Error('Sem permissão para ordenar os kits em destaque.');
}

/** Ordenados primeiro; os sem posição mantêm a ordem em que chegaram. */
export function sortByTemplateOrder<T extends { id: string }>(
  templates: readonly T[],
  ids: readonly string[],
): T[] {
  const position = new Map(ids.map((id, index) => [id, index]));
  const rank = (template: T) => position.get(template.id) ?? ids.length;
  return [...templates].sort((a, b) => rank(a) - rank(b));
}

export interface TemplateSourceKit {
  box_data: unknown;
  items_data: unknown;
  personalization_data: unknown;
}

/**
 * Conteúdo de um destaque copiado de um kit pronto. Rascunho, contato do cliente
 * e a arte dele não entram: o destaque é visto por todos os vendedores.
 * Devolve `null` quando o kit está ilegível.
 */
export function buildTemplateContent(source: TemplateSourceKit) {
  const snapshot = toSavedKitSnapshot({
    ...source,
    color: null,
    description: null,
    icon: null,
    is_favorite: false,
    kit_quantity: 1,
    kit_type: 'montado',
    name: '',
    tag: null,
  });
  if (!snapshot) return null;

  // Preserva o tipo de entrada para o restante do pipeline continuar enxergando
  // os campos obrigatórios (ex.: `enabled`), só removendo as URLs de arte/mockup.
  const clean = (config: KitItemPersonalization): KitItemPersonalization => {
    const { artworkUrl: _art, generatedMockupUrl: _mockup, ...rest } = config;
    return { ...rest, artworkColors: undefined };
  };
  const personalization = {
    box: clean(snapshot.personalization.box),
    items: Object.fromEntries(
      Object.entries(snapshot.personalization.items).map(([id, config]) => [id, clean(config)]),
    ),
  };

  return {
    box_data: snapshot.box ? structuredClone(snapshot.box) : null,
    items_data: structuredClone(snapshot.items),
    personalization_data: withKitSnapshotVersion(structuredClone(personalization)),
    total_price: calculateTotalKitPrice(snapshot.box, snapshot.items, personalization, 1).total,
  };
}
