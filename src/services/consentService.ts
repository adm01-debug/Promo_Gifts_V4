import { supabase } from '@/integrations/supabase/client';
import { createClientLogger } from '@/lib/telemetry/structuredLogger';

const consentLogger = createClientLogger('consent_service');

/**
 * Versao vigente do documento aceito no login. Trocar aqui quando os Termos
 * mudarem: a linha nova em `consent_logs` passa a apontar para a versao nova e o
 * historico continua mostrando qual versao cada usuario aceitou.
 */
export const TERMS_VERSION = '2026-12-14';

export type ConsentKind = 'cookies' | 'marketing' | 'privacy' | 'terms';

export interface ConsentRecord {
  id: string;
  kind: ConsentKind;
  version: string;
  granted: boolean;
  source: string;
  created_at: string;
}

export type RecordConsentResult =
  { ok: false; error: string } | { ok: true; id: string };

const KINDS: readonly ConsentKind[] = ['terms', 'privacy', 'marketing', 'cookies'];

/**
 * Grava o consentimento do usuario logado. O `user_id` NAO vem daqui: a RPC
 * `record_consent` usa `auth.uid()`, entao o cliente nao consegue registrar
 * consentimento em nome de outra pessoa.
 */
export async function recordConsent(
  kind: ConsentKind,
  granted: boolean,
  options: { version?: string; source?: string } = {},
): Promise<RecordConsentResult> {
  if (!KINDS.includes(kind)) {
    return { ok: false, error: 'invalid_consent_kind' };
  }
  const version = (options.version ?? TERMS_VERSION).trim();
  if (version === '') {
    return { ok: false, error: 'invalid_consent_version' };
  }

  const { data, error } = await supabase.rpc('record_consent', {
    p_kind: kind,
    p_version: version,
    p_granted: granted,
    p_source: options.source ?? 'login',
  });

  if (error || typeof data !== 'string') {
    consentLogger.warn('record_consent_failed', {
      kind,
      granted,
      version,
      error: error?.message ?? 'no_id_returned',
    });
    return { ok: false, error: error?.message ?? 'no_id_returned' };
  }

  return { ok: true, id: data };
}

/** Aceite dos Termos no login (o rodape legal declara que o uso implica aceite). */
export function recordTermsConsent(granted = true): Promise<RecordConsentResult> {
  return recordConsent('terms', granted, { source: 'login' });
}

/** Historico do proprio usuario (policy `consent_logs_select_own`), mais novo primeiro. */
export async function listMyConsents(limit = 50): Promise<ConsentRecord[]> {
  const { data, error } = await supabase
    .from('consent_logs')
    .select('id, kind, version, granted, source, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    consentLogger.warn('list_consents_failed', { error: error.message });
    return [];
  }

  return (data ?? []) as ConsentRecord[];
}