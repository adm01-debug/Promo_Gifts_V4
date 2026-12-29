/**
 * Estado dos provedores externos de login, lido do endpoint público de
 * configuração do Supabase Auth (`GET /auth/v1/settings`).
 *
 * Motivação (E049/AUT-039, AUT-051): a tela de login montava o botão do Google
 * sem condição, mesmo com o provedor desligado — o vendedor só descobria no
 * clique, com erro na primeira tela do sistema. Com 0 contas Google em produção,
 * o botão sai da tela até o provedor ser realmente ligado.
 *
 * Regra: em qualquer falha de leitura (rede, 4xx, timeout, corpo inesperado),
 * o provedor é considerado DESLIGADO — a tela nunca promete um caminho que não
 * existe.
 */

import { SUPABASE_URL } from '@/integrations/supabase/client';

const CACHE_KEY = '__auth_external_providers';
/** TTL do cache: 5 min é suficiente para refletir a ligação do provedor sem
 *  uma requisição por carregamento de tela. */
const CACHE_TTL_MS = 5 * 60_000;
/** Falha a leitura do endpoint: não deixe a tela esperar mais que isso. */
const FETCH_TIMEOUT_MS = 4_000;

export interface ExternalProviders {
  google: boolean;
}

const DISABLED: ExternalProviders = { google: false };

interface CacheEntry {
  providers: ExternalProviders;
  fetchedAt: number;
}

function readCache(): CacheEntry | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CacheEntry>;
    if (typeof parsed?.fetchedAt !== 'number' || !parsed.providers) return null;
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) return null;
    return { providers: { google: Boolean(parsed.providers.google) }, fetchedAt: parsed.fetchedAt };
  } catch {
    return null;
  }
}

function writeCache(providers: ExternalProviders): void {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ providers, fetchedAt: Date.now() }));
  } catch {
    // sessionStorage indisponível (modo privado restrito): seguir sem cache.
  }
}

/** Lê `external.google` do endpoint público de configuração do login. */
export async function fetchExternalProviders(): Promise<ExternalProviders> {
  const cached = readCache();
  if (cached) return cached.providers;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      method: 'GET',
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '' },
      signal: controller.signal,
    });
    if (!response.ok) return DISABLED;
    const body = (await response.json()) as { external?: Record<string, unknown> };
    const providers: ExternalProviders = { google: body?.external?.google === true };
    writeCache(providers);
    return providers;
  } catch {
    return DISABLED;
  } finally {
    clearTimeout(timer);
  }
}

/** Somente para testes: limpa o cache de sessão. */
export function clearExternalProvidersCache(): void {
  try {
    sessionStorage.removeItem(CACHE_KEY);
  } catch {
    // ignorado
  }
}
