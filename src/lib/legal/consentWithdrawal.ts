/**
 * Retirada do aceite de Termos/Privacidade. `consent_logs` é só de inclusão: retirar e aceitar de
 * novo são linhas novas. Enquanto o índice único (user_id, kind, version) existir, a linha repetida
 * leva um sufixo na versão.
 */
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { recordConsent } from '@/services/consentService';
import { CONSENT_VERSIONS } from './consent-versions';

const KINDS = ['terms', 'privacy'] as const;
const TIMEOUT_MS = 10_000;

export interface ConsentDecision {
  kind: string;
  granted: boolean;
  source: string;
  accepted_at: string;
}

/**
 * Retirado = algum documento cuja decisão mais recente é a retirada. O registro automático do
 * login (`source: 'login'`) não é decisão da pessoa e não desfaz a retirada.
 */
export function isConsentWithdrawn(rows: ConsentDecision[]): boolean {
  return KINDS.some((kind) => {
    const [latest] = rows
      .filter((r) => r.kind === kind && !(r.granted && r.source === 'login'))
      .sort((a, b) => Date.parse(b.accepted_at) - Date.parse(a.accepted_at));
    return latest?.granted === false;
  });
}

const markerKey = (userId: string) => `consent-withdrawn:${userId}`;

/** Lembra a retirada neste aparelho: é o que segura o acesso se a leitura falhar. */
export function hasWithdrawalMarker(userId: string): boolean {
  try {
    return window.localStorage.getItem(markerKey(userId)) === '1';
  } catch {
    return false;
  }
}

function setWithdrawalMarker(userId: string, withdrawn: boolean): void {
  try {
    if (withdrawn) window.localStorage.setItem(markerKey(userId), '1');
    else window.localStorage.removeItem(markerKey(userId));
  } catch (err) {
    logger.warn('[consent] armazenamento local indisponível', err);
  }
}

export async function fetchConsentWithdrawn(userId: string): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // O filtro por `user_id` é obrigatório: a RLS deixa a supervisão ler os aceites de todos.
    const { data, error } = await supabase
      .from('consent_logs')
      .select('kind,granted,source,accepted_at')
      .eq('user_id', userId)
      .in('kind', [...KINDS])
      .order('accepted_at', { ascending: false })
      .limit(100)
      .abortSignal(controller.signal);
    if (error) throw error;
    const withdrawn = isConsentWithdrawn(data ?? []);
    setWithdrawalMarker(userId, withdrawn);
    return withdrawn;
  } finally {
    clearTimeout(timeout);
  }
}

export async function withdrawConsent(userId: string): Promise<void> {
  const stamp = Date.now();
  const [terms, privacy] = KINDS;
  const retire = (kind: (typeof KINDS)[number]) =>
    recordConsent(kind, false, {
      version: `${CONSENT_VERSIONS[kind]}+retirado.${stamp}`,
      source: 'perfil',
    });

  const first = await retire(terms);
  if (!first.ok) throw new Error(first.error);
  setWithdrawalMarker(userId, true);
  // Os termos já saíram: a falha aqui não desfaz a retirada.
  const second = await retire(privacy);
  if (!second.ok) logger.warn('[consent] retirada da privacidade não gravada', second.error);
}

export async function reacceptConsent(userId: string): Promise<void> {
  for (const kind of KINDS) {
    const version = CONSENT_VERSIONS[kind];
    const options = { source: 'reaceite' };
    let result = await recordConsent(kind, true, { ...options, version });
    if (!result.ok && result.error.includes('duplicate key')) {
      result = await recordConsent(kind, true, {
        ...options,
        version: `${version}+aceite.${Date.now()}`,
      });
    }
    if (!result.ok) throw new Error(result.error);
  }
  setWithdrawalMarker(userId, false);
}
