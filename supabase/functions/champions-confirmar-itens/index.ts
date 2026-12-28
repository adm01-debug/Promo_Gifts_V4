/**
 * champions-confirmar-itens
 * --------------------------------------------------------------
 * Avisa o Champions de que Compras confirmou o custo dos itens de um orçamento já aprovado
 * pelo cliente. Só então o pedido nasce lá.
 *
 * Contrato: INTEGRACAO/GIFTS-CHAMPIONS-ITEM-SEM-VALOR-E-QUEM-GRAVA.md. Mesma porta e mesma
 * chave do envio do orçamento, com `action: "confirm_quote_items"`. Não leva preço nem custo.
 *
 * A fila é `quote_item_confirmations`: o que falhar volta sozinho, cada vez mais espaçado.
 * Auth: cron, `x-cron-secret` = CRON_SECRET do cofre.
 */
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { getCorsHeaders } from "../_shared/cors.ts";
import { resolveCredential } from "../_shared/credentials.ts";
import { authorizeCron } from "../_shared/dispatcher-auth.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";

const URL_PADRAO = "https://usyxfpqlsspldubptrdl.supabase.co/functions/v1/receive-quote-webhook";

export interface Pendente {
  quote_id: string;
  itens: string[];
  event_at: string;
  /** Itens do orçamento que o Gifts ainda não confirmou. */
  faltam: number;
}

export function montarAviso({ quote_id, itens, event_at }: Omit<Pendente, "faltam">) {
  return {
    action: "confirm_quote_items",
    source: "gifts-store",
    // o Champions reconhece a repetição por ação, orçamento e instante
    timestamp: event_at,
    quote_id,
    event_at,
    itens: itens.map((gifts_item_id) => ({ gifts_item_id, valor_situacao: "confirmado" })),
  };
}

/** Texto do erro, ou null quando o Champions aceitou. */
async function enviar(url: string, chave: string, pendente: Pendente): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": chave,
        "x-correlation-key": `gift_store:confirm_quote_items:${pendente.quote_id}:${pendente.event_at}`,
      },
      body: JSON.stringify(montarAviso(pendente)),
      signal: AbortSignal.timeout(15_000),
    });
    const corpo = await res.text();
    if (!res.ok) return `http_${res.status} ${corpo.slice(0, 300)}`;
    // Aceitou, mas ainda espera mais do que falta aqui: não reconheceu algum item, e o pedido não nasceria.
    const esperando = Number((JSON.parse(corpo || "{}") as { itens_a_confirmar?: unknown }).itens_a_confirmar ?? 0);
    return esperando > pendente.faltam ? `champions_espera_${esperando}_e_aqui_faltam_${pendente.faltam}` : null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

export async function handler(req: Request): Promise<Response> {
  const corsHeaders = getCorsHeaders(req);
  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: "champions-confirmar-itens", requestId, req });
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json", "x-request-id": requestId },
    });
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const auth = await authorizeCron(req, { corsHeaders, secretEnvName: "CRON_SECRET", headerName: "x-cron-secret" });
  if (!auth.ok) return auth.response;

  const banco = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data, error } = await banco.rpc("fn_confirmacoes_a_enviar", { p_limite: 20 });
  if (error) {
    log.error("fila", { message: error.message });
    return json(500, { ok: false, error: "fila" });
  }
  const pendentes = (data ?? []) as Pendente[];
  if (pendentes.length === 0) return json(200, { ok: true, enviados: 0, falhas: 0 });

  const [{ value: chave }, { value: url }] = await Promise.all([
    resolveCredential("QUOTE_SYNC_API_KEY"),
    resolveCredential("PROMO_CHAMPIONS_QUOTE_WEBHOOK_URL"),
  ]);

  let falhas = 0;
  for (const pendente of pendentes) {
    const erro = chave ? await enviar(url?.trim() || URL_PADRAO, chave, pendente) : "sem_chave_de_envio";
    if (erro) {
      falhas++;
      log.error("confirmacao_nao_aceita", { quote_id: pendente.quote_id, erro });
    }
    const { error: erroRegistro } = await banco.rpc("fn_confirmacao_registrar", {
      p_quote_id: pendente.quote_id,
      p_itens: pendente.itens,
      p_erro: erro,
    });
    // Sem registro, a próxima rodada envia de novo: o Champions responde 200 sem refazer.
    if (erroRegistro) log.error("registro", { quote_id: pendente.quote_id, message: erroRegistro.message });
  }
  return json(falhas === pendentes.length ? 502 : 200, { ok: falhas === 0, enviados: pendentes.length - falhas, falhas });
}

if (import.meta.main) Deno.serve(handler);
