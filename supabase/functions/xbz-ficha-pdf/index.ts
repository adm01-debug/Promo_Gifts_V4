/**
 * xbz-ficha-pdf
 * --------------------------------------------------------------
 * Lê direto do site da XBZ a ficha técnica (PDF) dos kits novos e guarda a medida de cada
 * peça. Substitui a leitura por serviço externo que `fn_xbz_ficha_run_batch` fazia.
 *
 * O banco diz o que falta (`fn_xbz_fichas_a_ler`) e guarda o resultado
 * (`fn_xbz_ficha_registrar`), inclusive "ficha sem medidas", para não reler. A que não abriu
 * vai para o fim da fila (`fn_xbz_ficha_falhou`) e para na quinta falha.
 *
 * Auth: cron, `x-cron-secret` = CRON_SECRET do cofre.
 */
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { getDocumentProxy } from "npm:unpdf@1.4.0";
import { getCorsHeaders } from "../_shared/cors.ts";
import { authorizeCron } from "../_shared/dispatcher-auth.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { type ItemDeTexto, juntarLinhas, linhasDaPagina } from "./texto.ts";

const HOST = "www.xbzbrindes.com.br";
const LOTE = 10;
const MAX_BYTES = 10 * 1024 * 1024;
const PAUSA_MS = 500;

/** Corpo da resposta, parando de baixar quando passa do limite. */
async function lerAte(res: Response, limite: number): Promise<Uint8Array> {
  const partes: Uint8Array[] = [];
  let total = 0;
  for await (const parte of res.body ?? []) {
    total += parte.length;
    if (total > limite) throw new Error("pdf_grande"); // sair do laço cancela o download
    partes.push(parte);
  }
  const tudo = new Uint8Array(total);
  let i = 0;
  for (const parte of partes) {
    tudo.set(parte, i);
    i += parte.length;
  }
  return tudo;
}

export async function lerFicha(url: string): Promise<string> {
  const alvo = new URL(url);
  if (alvo.protocol !== "https:" || alvo.hostname !== HOST) throw new Error("endereco_fora_da_xbz");
  const res = await fetch(alvo, {
    headers: { "user-agent": "PromoGifts-catalogo/1.0" },
    signal: AbortSignal.timeout(30_000),
    redirect: "error", // o endereço conferido é o que vale; desvio não é seguido
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`http_${res.status}`);
  }
  const bytes = await lerAte(res, MAX_BYTES);
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw new Error("nao_e_pdf");
  const pdf = await getDocumentProxy(bytes);
  const paginas: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const conteudo = await (await pdf.getPage(n)).getTextContent();
    paginas.push(linhasDaPagina(conteudo.items as ItemDeTexto[]));
  }
  return juntarLinhas(paginas.join("\n"));
}

export async function handler(req: Request): Promise<Response> {
  const corsHeaders = getCorsHeaders(req);
  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: "xbz-ficha-pdf", requestId, req });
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
  const { data: fila, error } = await banco.rpc("fn_xbz_fichas_a_ler", { p_limite: LOTE });
  if (error) {
    log.error("fila", { message: error.message });
    return json(500, { ok: false, error: "fila" });
  }

  const falhas: { sku: string; motivo: string }[] = [];
  let lidas = 0;
  let pecas = 0;
  for (const { product_sku: sku, url } of (fila ?? []) as { product_sku: string; url: string }[]) {
    try {
      const texto = await lerFicha(url);
      const { data, error: erro } = await banco.rpc("fn_xbz_ficha_registrar", { p_sku: sku, p_texto: texto, p_url: url });
      if (erro) throw new Error(erro.message);
      lidas++;
      pecas += Number(data ?? 0);
    } catch (e) {
      const motivo = e instanceof Error ? e.message : String(e);
      falhas.push({ sku, motivo });
      const { error: erroRegistro } = await banco.rpc("fn_xbz_ficha_falhou", { p_sku: sku, p_erro: motivo });
      if (erroRegistro) log.error("registro_de_falha", { sku, message: erroRegistro.message });
    }
    await new Promise((r) => setTimeout(r, PAUSA_MS));
  }
  if (falhas.length > 0) log.error("fichas_nao_lidas", { falhas });
  // Todas falharam: a rotina parou de funcionar, e isso não pode parecer sucesso.
  return json(falhas.length > 0 && lidas === 0 ? 502 : 200, { ok: falhas.length === 0, lidas, pecas, falhas });
}

if (import.meta.main) Deno.serve(handler);
