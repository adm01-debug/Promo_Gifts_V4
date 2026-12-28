/**
 * Aceite de Termos de Uso / Politica de Privacidade (LGPD).
 *
 * A versao e a data de atualizacao publicada nas paginas (`/termos` e `/privacidade`,
 * `src/pages/auth/TermsPage.tsx` e `PrivacyPage.tsx`: "Ultima atualizacao: 16 de maio de
 * 2026"). Mudou o texto? Atualize a versao em `consent-versions.ts` e o gate passa a pedir novo aceite.
 */
import { supabase } from '@/integrations/supabase/client';
import { CONSENT_VERSIONS } from './consent-versions';

export { CONSENT_VERSIONS };

export type ConsentKind = keyof typeof CONSENT_VERSIONS;
export const CONSENT_KINDS: readonly ConsentKind[] = ['terms', 'privacy'];

export const CONSENT_LABELS: Record<ConsentKind, string> = {
  terms: 'Termos de Uso',
  privacy: 'Política de Privacidade',
};

export interface AcceptedConsent {
  kind: string;
  version: string;
  accepted_at: string;
}

/**
 * Tipos sem aceite da versao vigente. Vale qualquer linha com a versao vigente: o login grava
 * outra versao no mesmo historico, e a ordem das linhas nao pode decidir o bloqueio.
 */
export function missingConsents(accepted: AcceptedConsent[]): ConsentKind[] {
  return CONSENT_KINDS.filter(
    (kind) => !accepted.some((a) => a.kind === kind && a.version === CONSENT_VERSIONS[kind]),
  );
}

/**
 * Aceites do proprio usuario. O filtro por `user_id` e obrigatorio: a RLS deixa supervisor e
 * admin lerem os aceites de todos. Propaga o erro: quem chama decide o que fazer sem tabela.
 */
export async function fetchAcceptedConsents(userId: string): Promise<AcceptedConsent[]> {
  const { data, error } = await supabase
    .from('consent_logs')
    .select('kind,version,accepted_at')
    .eq('user_id', userId)
    .eq('granted', true)
    .in('kind', CONSENT_KINDS as unknown as string[])
    .order('accepted_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as AcceptedConsent[];
}

/**
 * Registra o aceite da versao vigente. Idempotente: `consent_logs` tem indice unico
 * (user_id, kind, version), entao reaceitar a mesma versao nao duplica linha.
 */
export async function recordConsent(userId: string, kind: ConsentKind): Promise<void> {
  const { error } = await supabase.from('consent_logs').insert({
    user_id: userId,
    kind,
    granted: true,
    version: CONSENT_VERSIONS[kind],
    user_agent: typeof navigator === 'undefined' ? null : navigator.userAgent.slice(0, 500),
  });
  if (!error) return;
  // 23505 = unique_violation: o aceite desta versao ja existe, nada a fazer.
  if (error.code === '23505') return;
  throw error;
}
