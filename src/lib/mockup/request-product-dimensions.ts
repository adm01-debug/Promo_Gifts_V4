/**
 * Pedido de cadastro das medidas de um produto: o vendedor não edita cadastro,
 * então quem edita recebe uma notificação com o link da ficha do produto.
 */
import { supabase } from '@/integrations/supabase/client';

const THROTTLE_MS = 24 * 60 * 60 * 1000;

const throttleKey = (userId: string, productId: string) =>
  `mockup:pedido-medidas:${userId}:${productId}`;

export function hasRecentDimensionRequest(userId: string, productId: string): boolean {
  try {
    const last = Number(localStorage.getItem(throttleKey(userId, productId)));
    return last > 0 && Date.now() - last < THROTTLE_MS;
  } catch {
    return false;
  }
}

export interface DimensionRequest {
  userId: string;
  productId: string;
  productName: string;
  sku: string | null;
}

export type DimensionRequestResult = 'failed' | 'no_recipient' | 'sent';

export async function requestProductDimensions({
  userId,
  productId,
  productName,
  sku,
}: DimensionRequest): Promise<DimensionRequestResult> {
  const { data, error } = await supabase
    .from('user_roles') // rls-allow: leitura de papéis para endereçar o pedido
    .select('user_id, role')
    .in('role', ['admin', 'dev', 'manager']);
  if (error) return 'failed';

  // Dev só recebe quando não há quem cuide do cadastro.
  const catalog = (data ?? []).filter((row) => row.role !== 'dev');
  const targets = [...new Set((catalog.length ? catalog : (data ?? [])).map((row) => row.user_id))];
  if (targets.length === 0) return 'no_recipient';

  const label = sku ? `${productName} (${sku})` : productName;
  const results = await Promise.all(
    targets.map((target) =>
      supabase.rpc('fn_notify_user', {
        _target_user_id: target,
        _title: 'Pedido de cadastro de medidas',
        _message: `${label} está sem medidas e por isso o mockup não pode ser gerado.`,
        _type: 'warning',
        _category: 'catalog',
        _action_url: `/admin/cadastros/produto/${productId}`,
        _metadata: { product_id: productId, requested_by: userId },
      }),
    ),
  );
  if (results.every((result) => result.error)) return 'failed';

  try {
    localStorage.setItem(throttleKey(userId, productId), String(Date.now()));
  } catch {
    // sem armazenamento local o pedido já foi; só não lembramos dele
  }
  return 'sent';
}
