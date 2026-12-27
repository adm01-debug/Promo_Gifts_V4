/**
 * Artes que o vendedor já enviou antes: as dos kits salvos e os logos dos mockups
 * dele. Só lê o que é do próprio usuário.
 */
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { extractMockupStoragePath } from '@/hooks/mockup/useClientMockups';

export interface KitArtworkHistoryEntry {
  /** `kit`: já está no bucket das artes. `mockup`: precisa ser copiada para lá. */
  source: 'kit' | 'mockup';
  path: string;
  label: string;
}

const HISTORY_LIMIT = 24;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Caminhos de arte gravados na personalização de um kit (caixa e itens). */
export function artworkUrlsFromPersonalization(data: unknown): string[] {
  if (!isRecord(data)) return [];
  const configs = [data.box, ...(isRecord(data.items) ? Object.values(data.items) : [])];
  return configs.flatMap((config) =>
    isRecord(config) && typeof config.artworkUrl === 'string' && config.artworkUrl
      ? [config.artworkUrl]
      : [],
  );
}

export async function fetchKitArtworkHistory(userId: string): Promise<KitArtworkHistoryEntry[]> {
  const [kits, mockups] = await Promise.all([
    supabase
      .from('custom_kits')
      .select('name, personalization_data')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(50),
    supabase
      .from('generated_mockups')
      .select('logo_asset_path, logo_url, client_name')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);
  if (kits.error) throw kits.error;
  if (mockups.error) throw mockups.error;

  const entries = new Map<string, KitArtworkHistoryEntry>();
  for (const kit of kits.data ?? []) {
    for (const path of artworkUrlsFromPersonalization(kit.personalization_data)) {
      if (!entries.has(path)) {
        entries.set(path, { source: 'kit', path, label: `Arte do kit ${kit.name || 'sem nome'}` });
      }
    }
  }
  for (const row of mockups.data ?? []) {
    const path = row.logo_asset_path || extractMockupStoragePath(row.logo_url);
    if (path && !entries.has(path)) {
      const label = row.client_name ? `Logo de ${row.client_name}` : 'Logo de um mockup';
      entries.set(path, { source: 'mockup', path, label });
    }
  }
  return [...entries.values()].slice(0, HISTORY_LIMIT);
}

export function useKitArtworkHistory() {
  const { user } = useAuth();
  const userId = user?.id;
  return useQuery({
    queryKey: ['kit-artwork-history', userId ?? 'anon'],
    queryFn: () => fetchKitArtworkHistory(userId ?? ''),
    enabled: !!userId,
    staleTime: 60_000,
  });
}
