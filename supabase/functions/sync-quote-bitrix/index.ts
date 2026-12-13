import { getCorsHeaders } from '../_shared/cors.ts';
import { z } from '../_shared/zod-validate.ts';
import { fetchWithBreaker, CircuitOpenError, InsecureUrlError, circuitOpenResponse } from '../_shared/external-fetch.ts';
import { authorize } from '../_shared/authorize.ts';
import { resolveCredential } from '../_shared/credentials.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

// BUG-A09 FIX (26/05/2026): SELLER_EMAIL_MAP era hardcoded no código.
// Novo vendedor exigia PR + deploy. Vendedor demitido = ID órfão.
// Fix: busca email → bitrix_id direto da tabela `profiles` (coluna `bitrix_id`).
// Fallback: se o perfil não tiver bitrix_id preenchido, loga warning e segue sem seller_id.
async function resolveSellerBitrixId(
  email: string | null,
  // deno-lint-ignore no-explicit-any
  serviceClient: any,
): Promise<number | null> {
  if (!email) return null;
  try {
    const { data, error } = await serviceClient
      .from('profiles')
      .select('bitrix_id')
      .eq('email', email)
      .maybeSingle();
    if (error) {
      console.warn('[sync-quote-bitrix] erro ao buscar bitrix_id do perfil:', error.message);
      return null;
    }
    if (!data?.bitrix_id) {
      console.warn(`[sync-quote-bitrix] perfil '${email}' sem bitrix_id configurado. Preencha profiles.bitrix_id.`);
      return null;
    }
    return data.bitrix_id as number;
  } catch (err) {
    console.warn('[sync-quote-bitrix] falha ao resolver seller_id:', err);
    return null;
  }
}

// IDEMPOTENCIA DO ENVIO AO CRM (2026-12-13): o n8n devolve o deal criado em formatos
// diferentes conforme o workflow (direto, aninhado em `data`, ou eco de outro passo).
// Lemos as chaves conhecidas; sem deal_id o envio continua valido (so nao grava o id).
function extractBitrixDealId(result: unknown): string | number | null {
  if (!result || typeof result !== 'object') return null;
  const candidates: unknown[] = [];
  const pusher = (obj: unknown) => {
    if (!obj || typeof obj !== 'object') return;
    const rec = obj as Record<string, unknown>;
    candidates.push(rec.deal_id, rec.dealId, rec.DEAL_ID);
  };
  pusher(result);
  pusher((result as Record<string, unknown>).data);
  pusher((result as Record<string, unknown>).result);
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) return candidate;
    if (typeof candidate === 'string' && /^\d+$/.test(candidate.trim())) return candidate.trim();
  }
  return null;
}

const SyncQuoteBitrixSchema = z.object({
  quote: z.record(z.any()).optional(),
  proposalData: z.record(z.any()).optional(),
  pdfUrl: z.string().url().max(2000).optional(),
  filename: z.string().max(500).optional(),
  bitrixCompanyId: z.string().max(50).optional(),
  shippingType: z.string().max(50).optional(),
  shippingCost: z.number().nonnegative().optional(),
  sellerEmail: z.string().email().max(255).optional(),
  // Reenvio deliberado: ignora a janela de deduplicacao (ex.: preco alterado e o
  // vendedor precisa empurrar o deal de novo antes dos 10 minutos).
  forceResend: z.boolean().optional(),
});

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // IDEMPOTENCIA DO ENVIO AO CRM (2026-12-13): as colunas `quotes.synced_to_bitrix`,
  // `synced_at` e `bitrix_deal_id` existiam e NENHUM codigo as lia — dois cliques em
  // "Enviar ao CRM" criavam dois deals (o n8n nao deduplica). O claim e feito aqui,
  // antes do upstream; falha do n8n libera o claim para o vendedor tentar de novo.
  let releaseSyncClaim = async (): Promise<void> => {};

  try {
    // ONDA-16 (30/05/2026): gate de role reativado. O bloqueador do NaN
    // (ROLE_RANK['vendedor'] undefined) foi corrigido em _shared/authorize.ts,
    // entao agora exigimos tier-base interna (vendedor/admin/dev) em vez de
    // apenas "qualquer autenticado". Defesa-em-profundidade prevista na Onda 10.
    const auth = await authorize(req, { requireRole: 'vendedor' });
    if (!auth.ok) return auth.response;

    const authenticatedEmail = auth.user.email ?? null;

    let rawBody: unknown;
    try { rawBody = await req.json(); } catch {
      return new Response(JSON.stringify({ error: 'Invalid request body' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const parsed = SyncQuoteBitrixSchema.safeParse(rawBody);
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { quote, proposalData, pdfUrl, filename, bitrixCompanyId, shippingType, shippingCost, forceResend } = parsed.data;

    const { value: webhookUrl } = await resolveCredential('N8N_QUOTE_WEBHOOK_URL');
    // BUG-CRED-2 FIX (2026-06-28): dependência ausente → 503 (Service Unavailable), não 500.
    // Espelha o precedente BUG-CRED-1 (analyze-logo-colors): webhook não configurado NÃO é
    // bug de código, é falta de credencial. Anti-regressão: NÃO reverter para throw.
    if (!webhookUrl) {
      return new Response(
        JSON.stringify({ error: 'N8N_QUOTE_WEBHOOK_URL não configurada. Configure em /admin/conexoes > Webhooks.' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // BUG-A09 FIX: busca bitrix_id do banco em vez do mapa hardcoded
    const serviceClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const sellerId = await resolveSellerBitrixId(authenticatedEmail, serviceClient);

    const companyId = bitrixCompanyId ? parseInt(bitrixCompanyId, 10) : null;
    // BUG-CRED-2 FIX (2026-06-28): erro de validação de input → 422, não 500.
    if (!companyId || !Number.isFinite(companyId) || companyId <= 0) {
      return new Response(
        JSON.stringify({ error: 'company_id (Bitrix) é obrigatório e deve ser um número positivo.' }),
        { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // BUG-CRED-3 FIX (2026-06-28) [G1]: `items` pode chegar truthy NÃO-array (string/objeto)
    // e passar pelo schema (proposalData é z.record(z.any())). Antes, `proposalData?.items || []`
    // mantinha o não-array e `.filter` lançava TypeError → catch → 500 cego. A guarda
    // Array.isArray normaliza para [] → vira 422 (dado inválido do cliente), coerente com BUG-CRED-2.
    // Forma `const itemsRaw = proposalData?.items` evita reacessar proposalData (que é opcional).
    const itemsRaw = proposalData?.items;
    const rawItems: any[] = Array.isArray(itemsRaw) ? itemsRaw : [];
    const itemsValidos = rawItems.filter((item: any) => !!item.bitrix_product_id);
    const itemsExcluidos = rawItems.length - itemsValidos.length;
    if (itemsExcluidos > 0) console.warn(`${itemsExcluidos} item(ns) excluido(s) por nao ter bitrix_product_id`);
    if (itemsValidos.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Nenhum produto possui bitrix_product_id. Aguarde a importação do catálogo no Bitrix.' }),
        { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const products = itemsValidos.map((item: any) => {
      const quantity = item.quantity || 1;
      // Gravação entra no preço unitário da linha (total_cost é o custo total do item, mesma
      // regra de calcPersTotal no PDF) para a soma das linhas no CRM bater com `total`.
      const persTotal = (Array.isArray(item.personalizations) ? item.personalizations : []).reduce(
        (sum: number, p: any) => sum + (Number(p?.total_cost) || 0),
        0,
      );
      return {
        offer_id: item.bitrix_product_id,
        product_name: item.product_name || item.name,
        quantity,
        unit_price: Number(item.unitPrice ?? item.unit_price ?? item.price ?? 0) + persTotal / quantity,
        color: item.color || null,
      };
    });

    const n8nPayload = {
      quote_id: quote?.id || null,
      quote_number: quote?.quote_number || null,
      company_id: companyId,
      seller_id: sellerId,
      seller_email: authenticatedEmail,
      products,
      pdf_url: pdfUrl || null,
      filename: filename || null,
      shipping_type: shippingType || null,
      shipping_cost: shippingCost ?? null,
      total: proposalData?.total || quote?.total || 0,
      sent_at: new Date().toISOString(),
    };

    // BUG-CRED-3 FIX (2026-06-28) [G2]: isola a chamada ao upstream. `fetchWithBreaker` pode
    // lançar CircuitOpenError (breaker aberto), InsecureUrlError (credencial não-https) ou erro
    // de rede (DNS/conexão/TLS/timeout). Antes, TODOS caíam no catch externo → 500. Agora:
    // circuito→503, credencial inválida→503, rede→502 (upstream inacessível, não bug interno).
    const quoteId = typeof quote?.id === 'string' && quote.id ? quote.id : null;
    const RESYNC_WINDOW_MINUTES = 10;
    if (quoteId && !forceResend) {
      const { data: prior, error: priorErr } = await serviceClient
        .from('quotes')
        .select('synced_at, synced_to_bitrix, bitrix_deal_id, bitrix_quote_id')
        .eq('id', quoteId)
        .maybeSingle();
      if (priorErr) {
        console.warn('[sync-quote-bitrix] falha ao ler estado de sync; seguindo sem dedupe:', priorErr.message);
      }
      // Orcamento ausente no banco => nao ha linha para travar; segue o envio normal.
      if (prior) {
        // Claim atomico: o UPDATE so afeta a linha se ninguem sincronizou nos ultimos
        // RESYNC_WINDOW_MINUTES. Banco indisponivel => fail-open (nao trava o vendedor).
        const cutoffIso = new Date(Date.now() - RESYNC_WINDOW_MINUTES * 60_000).toISOString();
        const { data: claimRows, error: claimErr } = await serviceClient
          .from('quotes')
          .update({ synced_to_bitrix: true, synced_at: new Date().toISOString() })
          .eq('id', quoteId)
          .or(`synced_at.is.null,synced_at.lt.${cutoffIso}`)
          .select('id');
        if (claimErr) {
          console.warn('[sync-quote-bitrix] claim de sync falhou; seguindo sem dedupe:', claimErr.message);
        } else if (!claimRows || claimRows.length === 0) {
          return new Response(
            JSON.stringify({
              ok: true,
              deduplicated: true,
              result: {
                quote_id: prior.bitrix_quote_id ?? null,
                deal_id: prior.bitrix_deal_id ?? null,
                synced_at: prior.synced_at ?? null,
              },
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        } else {
          const previous = {
            synced_at: prior.synced_at ?? null,
            synced_to_bitrix: prior.synced_to_bitrix ?? false,
          };
          releaseSyncClaim = async () => {
            const { error: releaseErr } = await serviceClient.from('quotes').update(previous).eq('id', quoteId);
            if (releaseErr) {
              console.error('[sync-quote-bitrix] falha ao liberar claim de sync:', releaseErr.message);
            }
          };
        }
      }
    }

    let response: Response;
    try {
      response = await fetchWithBreaker('bitrix', webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(n8nPayload),
      });
    } catch (fetchErr) {
      await releaseSyncClaim();
      if (fetchErr instanceof CircuitOpenError) return circuitOpenResponse(fetchErr, corsHeaders);
      if (fetchErr instanceof InsecureUrlError) {
        console.error('sync-quote-bitrix: webhook URL insegura (esperado https):', fetchErr);
        return new Response(
          JSON.stringify({ error: 'N8N_QUOTE_WEBHOOK_URL inválida: deve usar https://. Corrija em /admin/conexoes > Webhooks.' }),
          { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
      console.error('sync-quote-bitrix: falha de rede ao contatar webhook n8n:', fetchErr);
      return new Response(
        JSON.stringify({ error: 'Não foi possível contatar o webhook do n8n (upstream inacessível).' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (!response.ok) {
      const errText = await response.text();
      console.error('n8n webhook error:', response.status, errText);
      await releaseSyncClaim();
      // BUG-CRED-2 FIX (2026-06-28): upstream (n8n) retornou não-2xx → 502 (Bad Gateway), não 500.
      return new Response(
        JSON.stringify({ error: `Webhook do n8n retornou erro ${response.status}.`, upstream_status: response.status }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // BUG-CRED-3 FIX (2026-06-28) [G3]: n8n pode responder 2xx com corpo VAZIO ou não-JSON
    // (ex.: nó "Respond to Webhook" sem body). Antes, `response.json()` lançava → catch → 500,
    // reportando FALHA de uma sincronização que SUCEDEU (falso negativo). Agora trata como
    // sucesso sem payload (result=null) — o upstream aceitou (2xx).
    let result: unknown = null;
    try {
      result = await response.json();
    } catch {
      console.warn('sync-quote-bitrix: n8n 2xx com corpo não-JSON; tratando como sucesso (result=null).');
      result = null;
    }
    // Persiste o envio no orcamento: sem isso o sistema nao sabia que a proposta ja
    // havia ido ao CRM (era o que deixava o duplo clique criar dois deals).
    if (quoteId) {
      const successPatch: Record<string, unknown> = {
        synced_to_bitrix: true,
        synced_at: new Date().toISOString(),
      };
      const dealId = extractBitrixDealId(result);
      if (dealId !== null) successPatch.bitrix_deal_id = String(dealId);
      const { error: persistErr } = await serviceClient.from('quotes').update(successPatch).eq('id', quoteId);
      if (persistErr) {
        console.error('[sync-quote-bitrix] falha ao gravar o resultado do sync no orcamento:', persistErr.message);
      }
    }

    return new Response(JSON.stringify({ ok: true, result }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (err) {
    await releaseSyncClaim();
    // Defesa: CircuitOpenError já é tratado inline na chamada ao n8n; mantido aqui por robustez.
    // Pós-BUG-CRED-2/3, chegar ao catch externo significa erro REALMENTE inesperado (bug interno) —
    // 500 passa a ser sinal honesto, não mais "lixeira" de credencial/validação/upstream.
    if (err instanceof CircuitOpenError) return circuitOpenResponse(err, corsHeaders);
    console.error('sync-quote-bitrix error:', err);
    const message = err instanceof Error ? err.message : 'Erro desconhecido';
    return new Response(JSON.stringify({ error: message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
