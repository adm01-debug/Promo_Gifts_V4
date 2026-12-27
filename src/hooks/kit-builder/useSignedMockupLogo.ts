import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

const TTL_SECONDS = 3600;

/** Endereço temporário do logo no bucket privado dos mockups. */
export function useSignedMockupLogo(path: string): string | null {
  const { data } = useQuery({
    queryKey: ['signed-mockup-logo', path],
    queryFn: async () => {
      const { data: signed, error } = await supabase.storage
        .from('mockup-assets')
        .createSignedUrl(path, TTL_SECONDS);
      return error ? null : (signed?.signedUrl ?? null);
    },
    staleTime: (TTL_SECONDS - 60) * 1000,
  });
  return data ?? null;
}
