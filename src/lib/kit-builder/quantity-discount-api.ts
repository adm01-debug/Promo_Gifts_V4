/**
 * Leitura e escrita das faixas de desconto por quantidade de kit. Ficam em
 * `system_settings`: todo usuário logado lê, só dev, admin e gestor gravam.
 */
import { supabase } from '@/integrations/supabase/client';
import {
  KIT_DISCOUNT_SETTING_KEY,
  parseKitDiscountTiers,
  type KitDiscountCap,
  type KitDiscountTier,
} from './quantity-discount';

export interface KitDiscountSettings {
  tiers: KitDiscountTier[];
  /** `null` = nada gravado ainda. */
  updatedAt: string | null;
}

export async function fetchKitDiscountSettings(): Promise<KitDiscountSettings> {
  const { data, error } = await supabase
    .from('system_settings')
    .select('value, updated_at')
    .eq('key', KIT_DISCOUNT_SETTING_KEY)
    .maybeSingle();
  if (error) throw error;
  return {
    tiers: data ? parseKitDiscountTiers(data.value) : [],
    updatedAt: data?.updated_at ?? null,
  };
}

/** Grava a lista inteira; recusa quando outra pessoa gravou depois da leitura. */
export async function saveKitDiscountTiers(
  tiers: KitDiscountTier[],
  readAt: string | null,
  userId: string,
): Promise<void> {
  const row = {
    value: { version: 1, tiers },
    updated_by: userId,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = readAt
    ? await supabase
        .from('system_settings')
        .update(row)
        .eq('key', KIT_DISCOUNT_SETTING_KEY)
        .eq('updated_at', readAt)
        .select('key')
    : await supabase
        .from('system_settings')
        .insert({
          ...row,
          key: KIT_DISCOUNT_SETTING_KEY,
          description: 'Desconto por quantidade de kit',
        })
        .select('key');
  if (error) throw error;
  if (!data?.length) {
    throw new Error('As faixas mudaram em outra sessão ou você não tem permissão. Recarregue.');
  }
}

/** Teto do vendedor: o menor entre o limite e a alçada; sem cadastro, zero. */
export async function fetchKitDiscountCap(userId: string): Promise<KitDiscountCap> {
  const { data, error } = await supabase
    .from('seller_discount_limits')
    .select('max_discount_percent, approval_required_above, approval_required_above_amount')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return { maxPercent: 0, maxAmount: null };
  const max = Number(data.max_discount_percent);
  return {
    maxPercent: Math.min(max, Number(data.approval_required_above ?? max)),
    maxAmount:
      data.approval_required_above_amount === null
        ? null
        : Number(data.approval_required_above_amount),
  };
}
