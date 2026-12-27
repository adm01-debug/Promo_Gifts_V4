/**
 * cotacao-foto
 * --------------------------------------------------------------
 * Compras, no Supply, abre a foto do orçamento do fornecedor que o vendedor anexou ao pedido
 * de cotação. O arquivo não sai do Gifts: a resposta é um endereço que vale 2 minutos.
 *
 * POST assinado como os avisos entre sistemas (HMAC, janela de 5 min), com a chave de nome
 * "supply" da eventos-inbox: { gifts_item_id, revisao, foto_ref, dp_colaborador_id } → { url, expira_em }.
 * Só abre a foto do pedido informado; qualquer outra referência responde 404.
 */
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { lerChaves } from "../_shared/promo-tarefas/envelope.ts";
import { json, lerPostAssinado, UUID } from "../_shared/promo-tarefas/http.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";

const DEPOSITO = "cotacoes-de-item";
const VALIDADE_S = 120;

export async function handler(req: Request): Promise<Response> {
  const log = createStructuredLogger({ fn: "cotacao-foto", requestId: getOrCreateRequestId(req), req });
  // Só a chave do Supply: a foto mostra custo, e as dos outros sistemas não abrem.
  const chaves = Object.entries(lerChaves(Deno.env.get("PROMO_EVENTOS_WEBHOOK_SECRETS")));
  const doSupply = chaves.filter(([nome]) => nome.split(".")[0] === "supply").map(([, chave]) => chave);
  const lido = await lerPostAssinado(req, doSupply);
  if ("resposta" in lido) return lido.resposta;

  const { gifts_item_id: item, foto_ref: foto, dp_colaborador_id: pessoa, revisao } = lido.corpo;
  const uuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
  if (!uuid(item) || !uuid(foto) || !uuid(pessoa) || !Number.isInteger(revisao)) {
    return json({ erro: "pedido_invalido" }, 400);
  }

  const banco = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: caminho, error } = await banco.rpc("fn_cotacao_foto", {
    p_quote_item_id: item,
    p_revisao: revisao,
    p_foto: foto,
  });
  if (error) {
    log.error("consulta", { message: error.message });
    return json({ erro: "falha_no_banco" }, 500);
  }
  if (typeof caminho !== "string") return json({ erro: "foto_nao_encontrada" }, 404);

  const { data: assinado, error: erroAssinar } = await banco.storage.from(DEPOSITO).createSignedUrl(caminho, VALIDADE_S);
  if (erroAssinar || !assinado) {
    log.error("endereco", { message: erroAssinar?.message });
    return json({ erro: "falha_no_deposito" }, 500);
  }
  log.info("foto_aberta", { gifts_item_id: item, dp_colaborador_id: pessoa });
  return json({ url: assinado.signedUrl, expira_em: new Date(Date.now() + VALIDADE_S * 1000).toISOString() });
}

if (import.meta.main) Deno.serve(handler);
