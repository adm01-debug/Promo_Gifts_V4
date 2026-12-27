import { getCorsHeaders } from "../_shared/cors.ts";
import { fetchWithBreaker, CircuitOpenError, circuitOpenResponse } from "../_shared/external-fetch.ts";
/**
 * Edge Function: send-transactional-email
 * Envia emails transacionais para eventos do sistema.
 * Suporta: quote_sent, quote_approved, quote_rejected, order_created.
 *
 * BUG-A01 FIX (26/05/2026): Email nunca era enviado — apenas registrava
 * uma notificação interna e retornava "Email queued successfully".
 * Agora envia de fato via Resend usando a credencial RESEND_API_KEY.
 */
import {
  SendTransactionalEmailSchemas,
} from '../_shared/contracts/schemas/send-transactional-email.ts';
import { parseContract } from '../_shared/contracts/index.ts';
import { authenticateRequest, authErrorResponse } from '../_shared/auth.ts';
import { resolveCredential } from '../_shared/credentials.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import {
  type EmailRequest,
  emailLimiter,
  isInternalCall,
  scopeToRecord,
  supabaseAccessDeps,
} from './access.ts';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Itens da cotação no corpo do e-mail. Aceita só o formato que a tela de envio manda. */
function quoteItemsTable(items: unknown): string {
  if (!Array.isArray(items) || items.length === 0) return '';
  const rows = items.slice(0, 200).map((raw) => {
    const item = (raw ?? {}) as Record<string, unknown>;
    return `<tr><td>${esc(item.name)}</td><td align="right">${esc(item.quantity)}</td><td align="right">R$ ${esc(item.total)}</td></tr>`;
  });
  return `<table cellpadding="6" style="border-collapse:collapse"><tr><th align="left">Produto</th><th align="right">Quantidade</th><th align="right">Total</th></tr>${rows.join('')}</table>`;
}

export function buildEmailContent(event: EmailRequest): { subject: string; html: string } {
  const name = esc(event.recipient_name ?? 'Cliente');
  const data = event.data ?? {};

  switch (event.event_type) {
    case 'quote_sent':
      return {
        subject: `Cotação ${data.quote_number ?? ''} enviada — Promo Gifts`,
        html:
          `<h2>Olá, ${name}!</h2><p>Segue a sua cotação <strong>${esc(data.quote_number)}</strong>.</p>` +
          quoteItemsTable(data.items) +
          `<p>Valor total: <strong>R$ ${esc(data.total ?? '—')}</strong></p>` +
          (data.valid_until ? `<p>Válida até <strong>${esc(data.valid_until)}</strong>.</p>` : '') +
          (data.seller_name ? `<p>${esc(data.seller_name)}<br>Promo Brindes</p>` : ''),
      };
    case 'quote_approved':
      return {
        subject: `Cotação ${data.quote_number ?? ''} aprovada — Promo Gifts`,
        html: `<h2>Ótima notícia, ${name}!</h2><p>Sua cotação <strong>${data.quote_number ?? ''}</strong> foi aprovada.</p>`,
      };
    case 'quote_rejected':
      return {
        subject: `Cotação ${data.quote_number ?? ''} — retorno necessário`,
        html: `<h2>Olá, ${name}.</h2><p>Precisamos conversar sobre a cotação <strong>${data.quote_number ?? ''}</strong>.</p>`,
      };
    case 'quote_approval_link': {
      // `approval_url` vem validada por contrato como https do proprio app;
      // mesmo assim escapa aspas para nao quebrar o atributo do <a>.
      const url = String(data.approval_url ?? '').replace(/"/g, '&quot;');
      const validade = data.valid_until
        ? `<p>O link fica disponivel ate <strong>${String(data.valid_until)}</strong>.</p>`
        : '';
      return {
        subject: `Cotacao ${String(data.quote_number ?? '')} para aprovacao — Promo Gifts`,
        html: `<h2>Ola, ${name}!</h2><p>A cotacao <strong>${String(data.quote_number ?? '')}</strong> esta pronta para aprovacao.</p><p>Valor total: <strong>R$ ${String(data.total ?? '—')}</strong></p>${validade}<p><a href="${url}" style="background:#111;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">Aprovar ou recusar a cotacao</a></p><p>Se o botao nao abrir, copie o endereco: ${url}</p><p>Qualquer duvida estamos a disposicao.</p><p>Promo Brindes</p>`,
      };
    }
    case 'order_created':
      return {
        subject: `Pedido ${data.order_number ?? ''} recebido — Promo Gifts`,
        html: `<h2>Pedido recebido, ${name}!</h2><p>Seu pedido <strong>${data.order_number ?? ''}</strong> está em processamento.</p>`,
      };
    case 'step_up_otp': {
      // O código fica SÓ no corpo do e-mail. O assunto é propositalmente
      // genérico porque ele é gravado em `workspace_notifications.title` logo
      // abaixo e vai no `preview` da resposta de dry-run — um OTP no assunto
      // viraria OTP em log.
      const minutes = data.expires_in_minutes ?? 5;
      const what = data.action ? `a ação <strong>${data.action}</strong>` : 'uma ação privilegiada';
      return {
        subject: `Código de confirmação — Promo Gifts`,
        html:
          `<h2>Olá, ${name}.</h2>` +
          `<p>Use o código abaixo para confirmar ${what}:</p>` +
          `<p style="font-size:28px;font-weight:700;letter-spacing:4px">${data.otp ?? '——————'}</p>` +
          `<p>Ele vale por ${minutes} minuto(s) e serve uma única vez.</p>` +
          `<p>Se não foi você que pediu, ignore este e-mail e avise o administrador: ` +
          `alguém com acesso à sua sessão tentou uma operação privilegiada.</p>`,
      };
    }
    default:
      return {
        subject: `Notificação Promo Gifts`,
        html: `<p>Olá, ${name}. Você tem uma nova notificação da Promo Gifts.</p>`,
      };
  }
}

const responseHeaders = { 'X-Function': 'send-transactional-email' };

const serveHandler = async (req: Request): Promise<Response> => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // `userId` nulo = chamada interna (service role), que não passa pelo escopo.
  const authHeader = req.headers.get('Authorization');
  let userId: string | null = null;
  if (!isInternalCall(authHeader, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))) {
    try {
      userId = (await authenticateRequest(req)).userId;
    } catch (authErr) {
      return authErrorResponse(authErr, corsHeaders);
    }
  }

  try {
    const contractResult = await parseContract(req, SendTransactionalEmailSchemas, {
      corsHeaders,
    });
    if (!contractResult.ok) return contractResult.response;
    let body = contractResult.data as EmailRequest;
    const reply = (status: number, error: string) =>
      new Response(JSON.stringify({ error }), {
        status,
        headers: { ...corsHeaders, ...responseHeaders, 'Content-Type': 'application/json' },
      });

    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    if (userId) {
      if (!(await emailLimiter.check(userId)).allowed) {
        return reply(429, 'Limite de e-mails por hora atingido. Tente mais tarde.');
      }
      const scoped = await scopeToRecord(body, supabaseAccessDeps(authHeader!, adminClient));
      if (!scoped.ok) return reply(scoped.status, scoped.error);
      body = scoped.request;
    }

    const { subject, html } = buildEmailContent(body);

    // Store email log in workspace_notifications as a record
    if (userId) {
      await adminClient.from('workspace_notifications').insert({
        user_id: userId,
        title: `📧 Email: ${subject}`,
        message: `Email transacional (${body.event_type}) para ${body.recipient_email}`,
        type: 'info',
        category: 'emails',
      });
    }

    // BUG-A01 FIX (26/05/2026): Email era "queued" mas nunca enviado.
    // Agora envia de fato via Resend usando a credencial configurada.
    const { value: resendKey } = await resolveCredential('RESEND_API_KEY');
    if (!resendKey) {
      console.error('[send-transactional-email] RESEND_API_KEY nao configurado');
      return new Response(
        JSON.stringify({ error: 'Email service not configured. Set RESEND_API_KEY in /admin/conexoes.' }),
        { status: 503, headers: { ...corsHeaders, ...responseHeaders, 'Content-Type': 'application/json' } }
      );
    }

    async function sendViaResend(apiKey: string, to: string, subj: string, htmlBody: string, replyTo?: string) {
      const res = await fetchWithBreaker('resend', 'https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'Promo Gifts <noreply@promobrindes.com.br>',
          to: [to],
          ...(replyTo ? { reply_to: replyTo } : {}),
          subject: subj,
          html: htmlBody,
        }),
      });
      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Resend error ${res.status}: ${err}`);
      }
      return res.json();
    }

    // Na cotação a resposta do cliente tem que chegar ao vendedor, não ao noreply.
    // O endereço vem do cadastro de quem está logado, nunca do corpo do pedido.
    let replyTo: string | undefined;
    if (userId && body.event_type === 'quote_sent') {
      const { data: sender } = await adminClient.auth.admin.getUserById(userId);
      replyTo = sender?.user?.email ?? undefined;
    }
    const sendResult = await sendViaResend(resendKey, body.recipient_email, subject, html, replyTo);
    console.log('[send-transactional-email] sent via Resend', sendResult?.id);

    // Log activity (non-fatal)
    console.info('[send-transactional-email] activity', JSON.stringify({
      userId, action: 'email_sent', resourceType: 'email',
      event_type: body.event_type, recipient: body.recipient_email, email_id: sendResult?.id,
    }));

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Email sent successfully',
        email_id: sendResult?.id ?? null,
        preview: { subject, recipient: body.recipient_email, event_type: body.event_type },
      }),
      { headers: { ...corsHeaders, ...responseHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? 'Internal error');
    console.error('[send-transactional-email] error:', message);
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
};

export { serveHandler as handler };
if (import.meta.main) Deno.serve(serveHandler);
