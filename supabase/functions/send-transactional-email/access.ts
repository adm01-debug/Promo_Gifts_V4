/**
 * Quem pode mandar cada e-mail e para quem: chamada de usuário só alcança o
 * cliente do orçamento/pedido que ele mesmo enxerga; o resto é interno.
 */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';
import { isAllowedOrigin } from '../_shared/cors.ts';
import { constantTimeEqual } from '../_shared/dispatcher-auth.ts';
import { RateLimiter } from '../_shared/rate-limiter.ts';

export interface EmailRequest {
  event_type: string;
  recipient_email: string;
  recipient_name?: string;
  data?: Record<string, unknown>;
}

type Row = Record<string, unknown>;

export interface AccessDeps {
  /** Leitura com a sessão de quem pede: a RLS decide o que ele enxerga. */
  findQuote: (column: 'id' | 'quote_number', value: string) => Promise<Row | null>;
  findOrder: (column: 'id' | 'order_number', value: string) => Promise<Row | null>;
  hasApprovalToken: (quoteId: string, token: string) => Promise<boolean>;
}

export type ScopedEmail =
  { ok: true; request: EmailRequest } | { ok: false; status: number; error: string };

export const emailLimiter = new RateLimiter({
  maxRequests: 30,
  windowMs: 60 * 60 * 1000,
  keyPrefix: 'transactional-email',
});

export function isInternalCall(authHeader: string | null, serviceKey: string | undefined): boolean {
  if (!serviceKey || !authHeader?.startsWith('Bearer ')) return false;
  return constantTimeEqual(authHeader.slice(7).trim(), serviceKey);
}

function approvalLink(value: unknown): { url: string; token: string } | null {
  if (typeof value !== 'string' || !URL.canParse(value)) return null;
  const { origin, pathname } = new URL(value);
  const token = /^\/aprovacao\/([A-Za-z0-9_-]+)$/.exec(pathname)?.[1];
  if (!token || !isAllowedOrigin(origin)) return null;
  return { url: `${origin}/aprovacao/${token}`, token };
}

const normalizeEmail = (value: unknown) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

const deny = (status: number, error: string): ScopedEmail => ({ ok: false, status, error });

export async function scopeToRecord(body: EmailRequest, deps: AccessDeps): Promise<ScopedEmail> {
  if (body.event_type === 'step_up_otp') {
    return deny(403, 'Este e-mail só é enviado pelo próprio sistema.');
  }

  const isOrder = body.event_type === 'order_created';
  const data = body.data ?? {};
  const id = data[isOrder ? 'order_id' : 'quote_id'];
  const number = data[isOrder ? 'order_number' : 'quote_number'];
  const value = typeof id === 'string' && id ? id : number;
  const label = isOrder ? 'pedido' : 'orçamento';
  if (typeof value !== 'string' || !value) return deny(422, `Informe o ${label} deste e-mail.`);

  const byId = value === id;
  const record = isOrder
    ? await deps.findOrder(byId ? 'id' : 'order_number', value)
    : await deps.findQuote(byId ? 'id' : 'quote_number', value);
  if (!record) return deny(404, `O ${label} não foi encontrado ou você não tem acesso a ele.`);

  const owner = normalizeEmail(record.client_email);
  if (!owner || owner !== normalizeEmail(body.recipient_email)) {
    return deny(403, `O destinatário não é o e-mail do cliente deste ${label}.`);
  }

  const trusted: Row = isOrder
    ? { order_number: record.order_number }
    : {
        quote_number: record.quote_number,
        total: record.total,
        valid_until: record.valid_until,
      };
  if (body.event_type === 'quote_approval_link') {
    const link = approvalLink(data.approval_url);
    if (!link || !(await deps.hasApprovalToken(String(record.id), link.token))) {
      return deny(403, 'O link de aprovação não é deste orçamento.');
    }
    trusted.approval_url = link.url;
  }

  return {
    ok: true,
    request: {
      ...body,
      recipient_name: typeof record.client_name === 'string' ? record.client_name : undefined,
      data: { ...data, ...trusted },
    },
  };
}

export function supabaseAccessDeps(authHeader: string, admin: SupabaseClient): AccessDeps {
  const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const find = async (table: string, columns: string, column: string, value: string) => {
    const { data, error } = await caller
      .from(table)
      .select(columns)
      .eq(column, value)
      .maybeSingle();
    if (error) throw new Error(`Falha ao conferir o registro: ${error.message}`);
    return data as Row | null;
  };
  return {
    findQuote: (column, value) =>
      find('quotes', 'id,quote_number,client_name,client_email,total,valid_until', column, value),
    findOrder: (column, value) =>
      find('orders', 'id,order_number,client_name,client_email', column, value),
    hasApprovalToken: async (quoteId, token) => {
      const { data, error } = await admin
        .from('quote_approval_tokens')
        .select('id')
        .eq('quote_id', quoteId)
        .eq('token', token)
        .maybeSingle();
      if (error) throw new Error(`Falha ao conferir o link: ${error.message}`);
      return !!data;
    },
  };
}
