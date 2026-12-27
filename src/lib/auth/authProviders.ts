import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

/**
 * O provedor de login está ligado no servidor? Lê a configuração pública do Auth
 * (`/auth/v1/settings`). Sem resposta = `false`: botão que só dá erro não aparece.
 */
export async function isAuthProviderEnabled(
  provider: string,
  signal?: AbortSignal,
): Promise<boolean> {
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      signal,
    });
    if (!response.ok) return false;
    const settings: { external?: Record<string, unknown> } | null = await response.json();
    return settings?.external?.[provider] === true;
  } catch (error) {
    if (!signal?.aborted) logger.warn('[auth] configuração dos provedores indisponível:', error);
    return false;
  }
}
