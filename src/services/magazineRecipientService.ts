/**
 * Link da revista por cliente (contato do CRM) — criação, listagem de aberturas,
 * revogação e o lado público (abertura via /api/revista-abrir + progresso de página).
 *
 * Banco: migration 20261223180000_revista_link_por_cliente.sql (aplicada em produção fora do fluxo do workflow; conferida em 2026-12-14 — ver docs/auditoria/2026-12-14/RECONCILIACAO-APPLY-20261214.md). Escrita só por RPC;
 * leitura das tabelas pela RLS (admin, quem gerou o link e o dono da revista).
 */
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';

export type MagazineRecipientLink = Tables<'magazine_recipient_links'>;
export type MagazineRecipientOpen = Tables<'magazine_recipient_opens'> & {
  network?: { ip: string | null; user_agent: string | null } | null;
};

export interface MagazineRecipientContact {
  companyId: string;
  companyName: string;
  contactId: string;
  contactName: string;
  contactPhone?: string | null;
  contactEmail?: string | null;
}

export interface CreatedRecipientLink {
  id: string;
  code: string;
  companySlug: string;
  reused: boolean;
}

/** Domínio dos links com o nome do cliente (`acme.promogifts.com.br/<código>`). */
export const RECIPIENT_VANITY_DOMAIN = 'promogifts.com.br';

/**
 * Monta o endereço que vai para o cliente. Com o DNS do domínio na Vercel (curinga
 * `*.promogifts.com.br`), `VITE_REVISTA_LINK_SUBDOMINIO=1` liga o formato com o nome do
 * cliente; sem isso o link é `<origem>/r/<código>`, que funciona em qualquer ambiente.
 */
export function buildRecipientUrl(
  link: { code: string; companySlug: string },
  options: { origin?: string; subdomain?: boolean } = {},
): string {
  const subdomain = options.subdomain ?? import.meta.env.VITE_REVISTA_LINK_SUBDOMINIO === '1';
  if (subdomain) {
    return `https://${link.companySlug}.${RECIPIENT_VANITY_DOMAIN}/${link.code}`;
  }
  const origin =
    options.origin ??
    (typeof window !== 'undefined' ? window.location.origin : 'https://www.promogifts.com.br');
  return `${origin.replace(/\/$/, '')}/r/${link.code}`;
}

function readString(obj: Record<string, unknown>, key: string): string {
  const value = obj[key];
  return typeof value === 'string' ? value : '';
}

export async function createRecipientLink(
  magazineId: string,
  contact: MagazineRecipientContact,
): Promise<CreatedRecipientLink> {
  const { data, error } = await supabase.rpc('magazine_recipient_link_create', {
    p_magazine_id: magazineId,
    p_crm_company_id: contact.companyId,
    p_company_name: contact.companyName,
    p_crm_contact_id: contact.contactId,
    p_contact_name: contact.contactName,
    p_contact_phone: contact.contactPhone ?? undefined,
    p_contact_email: contact.contactEmail ?? undefined,
  });
  if (error) throw new Error(error.message);
  const obj: Record<string, unknown> =
    data && typeof data === 'object' && !Array.isArray(data) ? { ...data } : {};
  const code = readString(obj, 'code');
  if (!/^[a-z0-9]{10}$/.test(code)) throw new Error('Resposta inválida ao gerar o link.');
  return {
    id: readString(obj, 'id'),
    code,
    companySlug: readString(obj, 'company_slug'),
    reused: obj.reused === true,
  };
}

export async function revokeRecipientLink(linkId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('magazine_recipient_link_revoke', {
    p_link_id: linkId,
  });
  if (error) throw new Error(error.message);
  return data;
}

export interface RecipientLinkWithOpens extends MagazineRecipientLink {
  opens: MagazineRecipientOpen[];
}

export async function listRecipientLinks(magazineId: string): Promise<RecipientLinkWithOpens[]> {
  const { data: links, error } = await supabase
    .from('magazine_recipient_links')
    .select('*')
    .eq('magazine_id', magazineId)
    .order('last_opened_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  if (!links || links.length === 0) return [];

  const { data: opens, error: opensError } = await supabase
    .from('magazine_recipient_opens')
    .select('*')
    .eq('magazine_id', magazineId)
    .order('opened_at', { ascending: false })
    .limit(1000);
  if (opensError) throw new Error(opensError.message);

  // IP/User-Agent: a RLS só devolve linhas para admin; vendedor recebe lista vazia.
  const openIds = (opens ?? []).map((o) => o.id);
  const network = new Map<string, { ip: string | null; user_agent: string | null }>();
  if (openIds.length > 0) {
    const { data: rows } = await supabase
      .from('magazine_recipient_open_network')
      .select('open_id, ip, user_agent')
      .in('open_id', openIds);
    for (const row of rows ?? [])
      network.set(row.open_id, { ip: row.ip, user_agent: row.user_agent });
  }

  return links.map((link) => ({
    ...link,
    opens: (opens ?? [])
      .filter((o) => o.link_id === link.id)
      .map((o) => ({ ...o, network: network.get(o.id) ?? null })),
  }));
}

export type RecipientOpenResult =
  { status: 'error' | 'invalid' | 'unavailable' } | { status: 'ok'; publicToken: string; openId: string | null };

/** Lado público: registra a abertura no servidor da Vercel (cidade/IP reais). */
export async function openRecipientLink(params: {
  code: string;
  slug?: string | null;
  fingerprint: string;
  referrer?: string;
}): Promise<RecipientOpenResult> {
  try {
    const response = await fetch('/api/revista-abrir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: params.code,
        slug: params.slug ?? null,
        fp: params.fingerprint,
        referrer: params.referrer || null,
      }),
    });
    const body: unknown = await response.json().catch(() => null);
    const obj: Record<string, unknown> = body && typeof body === 'object' ? { ...body } : {};
    if (response.ok && obj.status === 'ok' && typeof obj.publicToken === 'string') {
      return {
        status: 'ok',
        publicToken: obj.publicToken,
        openId: typeof obj.openId === 'string' ? obj.openId : null,
      };
    }
    if (response.status === 410) return { status: 'unavailable' };
    if (response.status === 404) return { status: 'invalid' };
    return { status: 'error' };
  } catch {
    return { status: 'error' };
  }
}

/** Progresso de leitura (página máxima). Best-effort: nunca lança. */
export async function reportRecipientProgress(
  code: string,
  openId: string,
  pageIndex: number,
): Promise<void> {
  try {
    await supabase.rpc('magazine_recipient_progress', {
      p_code: code,
      p_open_id: openId,
      p_page_index: pageIndex,
    });
  } catch {
    /* progresso é best-effort */
  }
}
