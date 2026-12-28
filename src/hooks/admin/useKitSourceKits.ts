/** Kits prontos do próprio usuário, para virar kit em destaque. */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export function useKitSourceKits(enabled: boolean) {
  const { user } = useAuth();
  const userId = user?.id;
  return useQuery({
    queryKey: ['kit-template-source-kits', userId ?? 'anon'],
    enabled: enabled && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('custom_kits')
        .select(
          'id, name, description, color, icon, tag, box_data, items_data, personalization_data, volume_usage_percent',
        )
        .eq('user_id', userId ?? '')
        .order('updated_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
}
