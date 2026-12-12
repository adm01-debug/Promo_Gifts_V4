/**
 * duplicateCustomKit — cria uma cópia do kit pelo caminho canônico
 * (`save_custom_kit_atomic`), com preço e composição validados no servidor.
 *
 * A cópia é montada a partir da linha já persistida do próprio usuário (não do
 * estado do navegador), e a RPC confere quantidade, preços e o formato de
 * `items_data`/`personalization_data` antes de gravar. O insert direto que
 * existia aqui copiava `total_price`/`items_price`/`box_price` direto para a
 * tabela, sem nenhuma conferência.
 */
import { supabase } from '@/integrations/supabase/client';
import type { CustomKitRow } from '@/hooks/kit-builder/useCustomKitPersistence';

/** Campos de `custom_kits` que a RPC aceita no payload — só o que é copiado. */
export function buildDuplicateKitPayload(kit: CustomKitRow): Record<string, unknown> {
  return {
    name: `${kit.name} (cópia)`,
    status: 'draft',
    kit_type: kit.kit_type ?? 'montado',
    box_data: kit.box_data,
    items_data: kit.items_data,
    personalization_data: kit.personalization_data,
    kit_quantity: kit.kit_quantity,
    box_price: kit.box_price,
    items_price: kit.items_price,
    personalization_price: kit.personalization_price,
    total_price: kit.total_price,
    volume_usage_percent: kit.volume_usage_percent,
    color: kit.color,
    icon: kit.icon,
    tag: kit.tag,
    description: kit.description,
    is_favorite: false,
  };
}

/**
 * Ida: o round-trip garante que so JSON valido chega na coluna jsonb. Mesmo
 * padrao de `stepsToJsonb` em `src/hooks/admin/useWorkflows.ts` — os campos
 * jsonb do kit sao `Record<string, unknown>`, que o TS nao consegue provar que
 * e `Json`; serializar e a conversao de verdade, no lugar de um cast.
 */
function payloadToJsonb(payload: Record<string, unknown>) {
  return JSON.parse(JSON.stringify(payload));
}

export async function duplicateCustomKit(kit: CustomKitRow, requestId: string): Promise<string> {
  const { data, error } = await supabase.rpc('save_custom_kit_atomic', {
    p_request_id: requestId,
    p_kit_id: null!,
    p_expected_revision: null!,
    p_payload: payloadToJsonb(buildDuplicateKitPayload(kit)),
  });

  if (error) throw error;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('O banco não retornou o kit duplicado.');
  }
  const id = (data as { id?: unknown }).id;
  if (typeof id !== 'string') throw new Error('O banco não retornou o kit duplicado.');
  return id;
}