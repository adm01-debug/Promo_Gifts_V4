/**
 * Configuração do item fora do catálogo (só administrador grava, com segundo fator). Sem a
 * migration no banco, as leituras devolvem `null`.
 */
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { untypedFrom } from '@/lib/supabase-untyped';
import { isMissingInDatabase } from './api';
import { SourcedItemError, toSourcedItemError } from './messages';

export type ManualItemMode = 'automatico' | 'livre' | 'pede_aprovacao';

const NOT_SAVED = 'Nada foi gravado: só o administrador altera.';

const settingsSchema = z.object({
  cost_entry: z.enum(['liberados', 'todos']),
  photo_above: z.coerce.number(),
  min_similar: z.number(),
  cost_valid_days: z.number(),
  confirm_tolerance_percent: z.coerce.number(),
  floor_discount_percent: z.coerce.number(),
  purchase_hours: z.number(),
});
export type SourcedSettings = z.infer<typeof settingsSchema>;

export async function fetchSourcedSettings(): Promise<SourcedSettings | null> {
  const fallback = 'Não foi possível ler as regras.';
  const { data, error } = await untypedFrom('sourced_item_settings')
    .select(Object.keys(settingsSchema.shape).join(','))
    .maybeSingle();
  if (error) {
    if (isMissingInDatabase(error)) return null;
    throw toSourcedItemError(error, fallback);
  }
  const parsed = settingsSchema.safeParse(data);
  if (!parsed.success) throw new SourcedItemError(fallback);
  return parsed.data;
}

export async function saveSourcedSettings(values: SourcedSettings, adminId: string): Promise<void> {
  const { data, error } = await untypedFrom('sourced_item_settings')
    .update({ ...values, updated_by: adminId, updated_at: new Date().toISOString() })
    .eq('singleton', true)
    .select('singleton');
  if (error) throw toSourcedItemError(error, 'Não foi possível gravar as regras.');
  if (!data?.length) throw new SourcedItemError(NOT_SAVED);
}

export async function saveManualItemMode(mode: ManualItemMode): Promise<void> {
  const { data, error } = await untypedFrom('quote_commercial_rules')
    .update({ manual_item_mode: mode })
    .eq('singleton', true)
    .select('singleton');
  if (error) throw toSourcedItemError(error, 'Não foi possível gravar a chave.');
  if (!data?.length) throw new SourcedItemError(NOT_SAVED);
}

export interface CostSeller {
  userId: string;
  name: string;
  allowed: boolean;
}

/** Vendedores ativos, mais quem já teve liberação (para dar para desligar). */
export async function fetchCostSellers(): Promise<CostSeller[] | null> {
  const fallback = 'Não foi possível ler os vendedores.';
  const { data: rows, error } = await untypedFrom('sourced_item_cost_sellers').select(
    'user_id,allowed',
  );
  if (error) {
    if (isMissingInDatabase(error)) return null;
    throw toSourcedItemError(error, fallback);
  }
  const parsed = z.array(z.object({ user_id: z.string(), allowed: z.boolean() })).safeParse(rows);
  if (!parsed.success) throw new SourcedItemError(fallback);
  const allowed = new Map(parsed.data.map((r) => [r.user_id, r.allowed]));

  const { data: roles, error: rolesError } = await supabase
    .from('user_roles')
    .select('user_id')
    .eq('role', 'vendedor');
  if (rolesError) throw toSourcedItemError(rolesError, fallback);
  const sellers = new Set((roles ?? []).map((r) => r.user_id));
  const ids = [...new Set([...sellers, ...allowed.keys()])];
  if (ids.length === 0) return [];

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('user_id,full_name,email,is_active')
    .in('user_id', ids)
    .order('full_name');
  if (profilesError) throw toSourcedItemError(profilesError, fallback);
  return (profiles ?? []).flatMap((p) => {
    const userId = p.user_id;
    if (!userId || (p.is_active === false && !allowed.get(userId))) return [];
    return [
      { userId, name: p.full_name || p.email || 'Sem nome', allowed: allowed.get(userId) === true },
    ];
  });
}

/** Tirar a liberação grava `allowed: false`; a linha nunca é apagada. */
export async function setCostSeller(
  userId: string,
  allowed: boolean,
  adminId: string,
): Promise<void> {
  const { data, error } = await untypedFrom('sourced_item_cost_sellers')
    .upsert(
      { user_id: userId, allowed, updated_by: adminId, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    )
    .select('user_id');
  if (error) throw toSourcedItemError(error, 'Não foi possível gravar a liberação.');
  if (!data?.length) throw new SourcedItemError(NOT_SAVED);
}
