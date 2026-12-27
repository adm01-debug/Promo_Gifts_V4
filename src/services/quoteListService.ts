/**
 * Lista completa de orçamentos. `quoteService.fetchQuotes` devolve só os 500 mais
 * recentes; quando esse teto é atingido, as páginas mais antigas são buscadas aqui,
 * para busca, filtros, ordenação e totais valerem sobre todos.
 */
import { supabase } from '@/integrations/supabase/client';
import { quoteService } from '@/services/quoteService';
import { sanitizeQuoteStatus } from '@/services/quoteService.status';
import type { Quote } from '@/hooks/quotes/quoteTypes';

export const TETO_DA_PRIMEIRA_PAGINA = 500;
export const TAMANHO_DA_PAGINA = 500;
// Relê o fim da primeira página: ela não desempata datas iguais.
const SOBREPOSICAO = 10;

const COLUNAS =
  'id,quote_number,client_id,contact_id,client_name,client_email,client_phone,client_company,seller_id,status,payment_method,subtotal,discount_percent,discount_amount,total,valid_until,payment_terms,delivery_time,shipping_type,shipping_cost,notes,internal_notes,bitrix_deal_id,bitrix_quote_id,synced_to_bitrix,synced_at,client_response,client_response_at,client_response_notes,created_at,updated_at,sent_at,discount_approval_status,discount_approved_at,freight_plan,freight_mix_mode,show_freight_plan_to_client,crm_deal_id,crm_synced_at';

async function buscarPagina(userId: string, scope: string, inicio: number): Promise<Quote[]> {
  let query = supabase
    // rls-allow: mesmo escopo de quoteService.fetchQuotes (self → seller_id); RLS reforça
    .from('quotes')
    .select(COLUNAS)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(inicio, inicio + TAMANHO_DA_PAGINA - 1);
  if (scope === 'self') query = query.eq('seller_id', userId);

  const { data, error } = await query.overrideTypes<Quote[], { merge: false }>();
  if (error) throw error;
  return (data ?? []).map((q) => ({ ...q, status: sanitizeQuoteStatus(q) }));
}

export async function fetchTodosOrcamentos(userId: string, scope: string): Promise<Quote[]> {
  const recentes = await quoteService.fetchQuotes(userId, scope);
  if (recentes.length < TETO_DA_PRIMEIRA_PAGINA) return recentes;

  const vistos = new Set(recentes.map((q) => q.id));
  const todos = [...recentes];
  let inicio = TETO_DA_PRIMEIRA_PAGINA - SOBREPOSICAO;
  for (;;) {
    const pagina = await buscarPagina(userId, scope, inicio);
    for (const quote of pagina) {
      if (vistos.has(quote.id)) continue;
      vistos.add(quote.id);
      todos.push(quote);
    }
    if (pagina.length < TAMANHO_DA_PAGINA) return todos;
    inicio += TAMANHO_DA_PAGINA;
  }
}
