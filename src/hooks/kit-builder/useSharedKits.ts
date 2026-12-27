/**
 * useSharedKits — kits de colegas em que o usuário é colaborador.
 *
 * O convite, a RLS e a edição por colaborador já existiam; faltava o caminho: a
 * biblioteca só listava `user_id` próprio, então o convidado não achava o kit.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { CustomKitRow } from './useCustomKitPersistence';

export interface SharedKit {
  permission: 'edit' | 'view';
  kit: CustomKitRow;
}

export async function fetchSharedKits(userId: string): Promise<SharedKit[]> {
  const { data, error } = await supabase
    .from('kit_collaborators')
    .select('permission, kit:custom_kits(*)')
    .eq('user_id', userId)
    .returns<Array<{ permission: 'edit' | 'view'; kit: CustomKitRow | null }>>();
  if (error) throw error;
  // Kit excluído ou fora do alcance da RLS volta nulo no embed.
  return (data ?? [])
    .flatMap(({ permission, kit }) =>
      kit && kit.status !== 'archived' ? [{ permission, kit }] : [],
    )
    .sort((a, b) => b.kit.updated_at.localeCompare(a.kit.updated_at));
}

export function useSharedKits() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['shared-kits', user?.id],
    queryFn: () => fetchSharedKits(user?.id ?? ''),
    enabled: !!user?.id,
  });
}
