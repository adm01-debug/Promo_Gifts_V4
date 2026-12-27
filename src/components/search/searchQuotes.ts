import { supabase } from '@/integrations/supabase/client';

interface QuoteSearchParams {
  /** `quote`: a pessoa pediu orçamento. `mixed`: texto livre que também procura orçamento. */
  intentType: 'quote' | 'mixed';
  status?: unknown;
  clientName?: unknown;
  /** Texto digitado. */
  text: string;
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Orçamentos ficam no banco do app (não no CRM externo); a RLS limita o escopo de quem busca. */
export async function searchQuotes({ intentType, status, clientName, text }: QuoteSearchParams) {
  // ilike isolado só precisa remover curingas; vírgula e parênteses fazem parte de nomes.
  const client = String(clientName ?? '')
    .replace(/[%_\\*]/g, '')
    .trim();
  // Numeração gerada: N/AA a partir de 10001. Menos que isso é medida ou ano.
  const number = /\b\d{1,9}\/\d{2}\b|\b\d{5,9}\b/.exec(text)?.[0] ?? '';
  const typed = intentType === 'mixed' ? text.replace(/[%_\\(),*"]/g, '').trim() : '';
  // Busca mista sem texto aproveitável não lista orçamentos aleatórios.
  if (intentType !== 'quote' && !client && !number && !typed) return [];

  let builder = supabase
    .from('quotes') // rls-allow: quotes_select_scope limita vendedor aos próprios
    .select('id, quote_number, client_name, status, total')
    .order('created_at', { ascending: false })
    .limit(5);
  if (status) builder = builder.eq('status', String(status));
  if (number) builder = builder.ilike('quote_number', `%${number}%`);
  else if (client) builder = builder.ilike('client_name', `%${client}%`);
  else if (typed)
    builder = builder.or(`quote_number.ilike.%${typed}%,client_name.ilike.%${typed}%`);

  const { data, error } = await builder;
  if (error) throw error;
  return (data ?? []).map((q) => ({
    id: q.id,
    title: q.quote_number,
    subtitle: `${q.client_name || 'Sem cliente'} • ${q.status} • ${BRL.format(q.total || 0)}`,
    type: 'quote' as const,
    href: `/orcamentos/${q.id}`,
  }));
}
