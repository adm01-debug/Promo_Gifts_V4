/**
 * Limpeza das revistas criadas pelo E2E, pelo MESMO caminho de permissão do app.
 *
 * Por que existe: `magazine-publish-smoke.spec.ts` roda em toda PR contra o
 * banco de produção e criava 1 revista publicada por execução sem nunca
 * apagá-la. A edge `e2e-cleanup` só cuida de orçamentos e nem recebe
 * `E2E_CLEANUP_TOKEN` no Gate 3 — logo nada limpava as revistas.
 *
 * Como limpa:
 *   - Exclusão = RPC `magazine_soft_delete_v2`, a mesma do botão "Excluir" do
 *     app (`src/services/magazineService.ts`), com o JWT da sessão do próprio
 *     usuário de teste. Sem service_role. A revista sai da lista e o link
 *     público deixa de abrir (status `archived` + `deleted_at`).
 *   - Cada teste registra o id assim que `magazine_create_v2` responde e o
 *     `afterEach` exclui — inclusive quando o teste falha ou estoura o tempo.
 *   - Varredura no início do teste cobre execução morta no meio (job
 *     cancelado): exclui só revistas do PRÓPRIO usuário (`owner_id`), com o
 *     marcador `MAGAZINE_AUTOCLEAN_LABEL` no título e criadas há mais de
 *     `SWEEP_MIN_AGE_MS` (não alcança execução paralela em andamento).
 *     O marcador é novo de propósito: as revistas antigas
 *     (`[E2E] magazine-publish <ts>`) ficam intactas para o dono decidir.
 */
import type { Page } from '@playwright/test';

import { e2eName, getTestPrefix } from '../fixtures/test-user';

/** Marcador do título das revistas que este helper pode excluir. */
export const MAGAZINE_AUTOCLEAN_LABEL = 'magazine-publish-autolimpa';

/** Idade mínima para a varredura: bem acima do timeout do teste (10 min). */
const SWEEP_MIN_AGE_MS = 30 * 60 * 1000;
/** Teto por execução: limita o tempo gasto se muitas execuções morreram. */
const SWEEP_LIMIT = 20;
const DELETE_ATTEMPTS = 3;

export interface MagazineSession {
  baseUrl: string;
  anonKey: string;
  jwt: string;
  userId: string;
}

/** Título com o marcador que a varredura reconhece. */
export function autocleanMagazineTitle(): string {
  return e2eName(MAGAZINE_AUTOCLEAN_LABEL);
}

/**
 * Lê URL/chave pública do ambiente e JWT + user id da sessão do app.
 * Devolve `null` (com motivo) quando falta algo — o chamador decide se falha.
 */
export async function readMagazineSession(
  page: Page,
): Promise<{ session: MagazineSession } | { session: null; reason: string }> {
  const baseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(
    /\/$/,
    '',
  );
  const anonKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    '';
  if (!baseUrl || !anonKey) {
    return { session: null, reason: 'VITE_SUPABASE_URL/VITE_SUPABASE_PUBLISHABLE_KEY ausentes' };
  }
  const auth = await page
    .evaluate(() => {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith('sb-') || !k.endsWith('-auth-token')) continue;
        try {
          const parsed = JSON.parse(localStorage.getItem(k) ?? '{}') as {
            access_token?: string;
            user?: { id?: string };
          };
          if (parsed.access_token && parsed.user?.id) {
            return { jwt: parsed.access_token, userId: parsed.user.id };
          }
        } catch {
          /* chave malformada: tenta a próxima */
        }
      }
      return null;
    })
    .catch(() => null);
  if (!auth) return { session: null, reason: 'sessão Supabase ausente no localStorage' };
  return { session: { baseUrl, anonKey, ...auth } };
}

async function rest(
  s: MagazineSession,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<{ status: number; body: string }> {
  const res = await fetch(`${s.baseUrl}/rest/v1/${path}`, {
    method: init.method ?? 'GET',
    headers: {
      apikey: s.anonKey,
      Authorization: `Bearer ${s.jwt}`,
      'Content-Type': 'application/json',
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  return { status: res.status, body: await res.text() };
}

/**
 * Exclui (soft delete do app) uma revista do usuário de teste.
 * Idempotente: revista já excluída ou invisível conta como sucesso.
 * Lança em falha real — erro de limpeza não pode virar "ok" silencioso.
 */
export async function softDeleteMagazine(s: MagazineSession, magazineId: string): Promise<void> {
  let lastError = '';
  for (let attempt = 1; attempt <= DELETE_ATTEMPTS; attempt += 1) {
    const read = await rest(
      s,
      `magazines?select=edit_version&id=eq.${encodeURIComponent(magazineId)}` +
        `&owner_id=eq.${encodeURIComponent(s.userId)}&deleted_at=is.null`,
    );
    if (read.status !== 200) {
      lastError = `leitura ${read.status}: ${read.body}`;
      continue;
    }
    const rows = JSON.parse(read.body) as Array<{ edit_version: number }>;
    if (rows.length === 0) return; // já excluída (ou nunca foi deste usuário)

    const del = await rest(s, 'rpc/magazine_soft_delete_v2', {
      method: 'POST',
      body: { p_magazine_id: magazineId, p_expected_edit_version: rows[0].edit_version },
    });
    if (del.status >= 200 && del.status < 300) return;
    lastError = `magazine_soft_delete_v2 ${del.status}: ${del.body}`;
    // Repete só o que é transitório: 40001 = magazine_edit_conflict (autosave
    // concorrente, relê a versão) e 5xx. 4xx determinístico sai na hora.
    const conflict = del.body.includes('40001') || del.body.includes('magazine_edit_conflict');
    if (!conflict && del.status < 500) break;
  }
  throw new Error(`[magazine-cleanup] não excluiu a revista ${magazineId}: ${lastError}`);
}

/**
 * Varredura de execuções que morreram antes do `afterEach`. Nunca lança:
 * falha aqui só é avisada, para não derrubar o smoke por causa de lixo antigo.
 */
export async function sweepStaleAutocleanMagazines(s: MagazineSession): Promise<void> {
  const cutoff = new Date(Date.now() - SWEEP_MIN_AGE_MS).toISOString();
  const params = new URLSearchParams({
    select: 'id',
    owner_id: `eq.${s.userId}`,
    deleted_at: 'is.null',
    title: `like.${getTestPrefix()}*${MAGAZINE_AUTOCLEAN_LABEL}*`,
    created_at: `lt.${cutoff}`,
    order: 'created_at.asc',
    limit: String(SWEEP_LIMIT),
  });
  try {
    const list = await rest(s, `magazines?${params.toString()}`);
    if (list.status !== 200) {
      console.warn(`[magazine-cleanup] varredura: leitura ${list.status}: ${list.body}`);
      return;
    }
    const rows = JSON.parse(list.body) as Array<{ id: string }>;
    for (const row of rows) await softDeleteMagazine(s, row.id);
    if (rows.length > 0) {
      console.log(
        `[magazine-cleanup] varredura excluiu ${rows.length} revista(s) de execução morta`,
      );
    }
  } catch (error) {
    console.warn(`[magazine-cleanup] varredura falhou: ${String(error)}`);
  }
}
