/**
 * useFullScopeGrants
 *
 * Lista quem está autorizado a emitir chaves MCP de escopo total ('*'), via RPC
 * `get_full_scope_grants` (tabela `mcp_full_grantors`) e resolve os e-mails em `profiles`.
 *
 * A RPC é SECURITY INVOKER e a policy de SELECT da tabela só deixa o papel dev ler
 * ("Devs read mcp_full_grantors"); para admin sem dev ela devolveria [] mesmo com grantors
 * cadastrados. Por isso a consulta só roda com `enabled` (dev) e o card não a chama para os
 * demais.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export interface FullScopeGrant {
  user_id: string;
  granted_by: string | null;
  granted_at: string;
  reason: string | null;
  user_email: string | null;
  granted_by_email: string | null;
}

type RawGrant = Pick<FullScopeGrant, 'granted_at' | 'granted_by' | 'reason' | 'user_id'>;

/** Valida o jsonb da RPC (função pura, testável). */
export function parseFullScopeGrants(data: unknown): RawGrant[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter(
      (g): g is Record<string, unknown> =>
        !!g && typeof g === 'object' && typeof (g as { user_id?: unknown }).user_id === 'string',
    )
    .map((g) => ({
      user_id: g.user_id as string,
      granted_by: typeof g.granted_by === 'string' ? g.granted_by : null,
      granted_at: typeof g.granted_at === 'string' ? g.granted_at : '',
      reason: typeof g.reason === 'string' ? g.reason : null,
    }))
    .sort((a, b) => b.granted_at.localeCompare(a.granted_at));
}

export function useFullScopeGrants(enabled: boolean) {
  return useQuery({
    queryKey: ['mcp-full-scope-grants'],
    enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<FullScopeGrant[]> => {
      const { data, error } = await supabase.rpc('get_full_scope_grants');
      if (error) throw error;
      const grants = parseFullScopeGrants(data);

      const ids = [
        ...new Set(
          grants.flatMap((g) => [g.user_id, g.granted_by]).filter((v): v is string => !!v),
        ),
      ];
      const emails = new Map<string, string>();
      if (ids.length > 0) {
        const { data: profiles, error: profErr } = await supabase
          .from('profiles')
          .select('user_id, email')
          .in('user_id', ids);
        if (profErr) {
          logger.warn('[useFullScopeGrants] e-mails indisponíveis:', profErr);
        } else {
          for (const p of (profiles ?? []) as Array<{ user_id: string; email: string | null }>) {
            if (p.email) emails.set(p.user_id, p.email);
          }
        }
      }

      return grants.map((g) => ({
        ...g,
        user_email: emails.get(g.user_id) ?? null,
        granted_by_email: g.granted_by ? (emails.get(g.granted_by) ?? null) : null,
      }));
    },
  });
}
