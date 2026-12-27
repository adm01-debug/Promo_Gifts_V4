import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileText, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useClientOrdersHistory } from '@/hooks/bi/useClientOrdersHistory';
import { supabase } from '@/integrations/supabase/client';
import { formatCurrency } from '@/lib/format';
import { getQuoteStatusLabel } from '@/lib/quote-status-config';

const RECENT_QUOTES = 10;
const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR') : 'sem data';

function useClientQuotes(clientId: string | undefined) {
  return useQuery({
    queryKey: ['client-quotes', clientId],
    enabled: !!clientId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, count, error } = await supabase
        // rls-allow: filtrado por client_id; RLS de quotes aplica o escopo do vendedor
        .from('quotes')
        .select('id, quote_number, status, total, created_at', { count: 'exact' })
        .eq('client_id', clientId ?? '')
        .order('created_at', { ascending: false })
        .limit(RECENT_QUOTES);
      if (error) throw error;
      return { quotes: data ?? [], count: count ?? 0 };
    },
  });
}

/** Histórico comercial do cliente: orçamentos e pedidos que a pessoa pode ver. */
export function ClientHistoryCard({ clientId }: { clientId: string | undefined }) {
  const quotes = useClientQuotes(clientId);
  const orders = useClientOrdersHistory(clientId);
  const isError = quotes.isError || orders.isError;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4 text-primary" /> Histórico comercial
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {isError ? (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert" className="text-sm text-destructive">
              Não foi possível carregar o histórico deste cliente.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="gap-1"
              onClick={() => {
                quotes.refetch();
                orders.refetch();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : !quotes.data || !orders.data ? (
          <Skeleton className="h-16" />
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {orders.data.ordersCount === 0
                ? 'Nenhum pedido registrado.'
                : `${orders.data.ordersCount} ${orders.data.ordersCount === 1 ? 'pedido' : 'pedidos'} · ${formatCurrency(orders.data.totalLtv)} no total · último em ${formatDate(orders.data.lastOrderAt)}`}
            </p>
            {quotes.data.quotes.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Nenhum orçamento para este cliente.
              </p>
            ) : (
              <ul className="space-y-1">
                {quotes.data.quotes.map((quote) => (
                  <li key={quote.id}>
                    <Link
                      to={`/orcamentos/${quote.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md p-2 text-sm transition-colors hover:bg-muted/50"
                    >
                      <span className="font-medium">{quote.quote_number}</span>
                      <span className="text-xs text-muted-foreground">
                        {getQuoteStatusLabel(quote.status ?? '')} · {formatDate(quote.created_at)}
                      </span>
                      <span className="tabular-nums">{formatCurrency(quote.total ?? 0)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {quotes.data.count > quotes.data.quotes.length && (
              <p className="text-xs text-muted-foreground">
                Mostrando os {quotes.data.quotes.length} mais recentes de {quotes.data.count}.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
