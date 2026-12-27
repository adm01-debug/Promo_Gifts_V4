/**
 * O que o cliente pediu para mudar no orçamento. O pedido é registrado no Promo Champions e chega pelo
 * retorno `receive-crm-callback`; quem lê é o dono do orçamento e a supervisão (RLS).
 */
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { MessageSquareWarning } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';

const CHANNEL_LABEL: Record<string, string> = {
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  telefone: 'Telefone',
  reuniao: 'Reunião',
};

export function QuoteChangeRequests({ quoteId }: { quoteId: string }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ['quote-change-requests', quoteId],
    queryFn: async () => {
      const { data: rows, error } = await supabase
        // rls-allow: leitura por orçamento; a RLS confere dono e supervisão
        .from('quote_change_requests')
        .select('id, change_text, change_channel, occurred_at')
        .eq('quote_id', quoteId)
        .order('occurred_at', { ascending: false });
      if (error) throw error;
      return rows;
    },
  });

  if (isError) {
    return (
      <div className="flex items-center gap-3 text-sm text-muted-foreground print:hidden">
        Não foi possível carregar as mudanças pedidas pelo cliente.
        <Button size="sm" variant="outline" onClick={() => void refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (!data?.length) return null;

  return (
    <section
      aria-label="Mudanças pedidas pelo cliente"
      data-testid="quote-change-requests"
      className="space-y-2 rounded-xl border border-warning/40 bg-warning/5 px-4 py-3 print:hidden"
    >
      <p className="flex items-center gap-2 text-sm font-semibold">
        <MessageSquareWarning className="h-4 w-4 text-warning" />
        {data.length === 1
          ? 'O cliente pediu uma mudança'
          : `O cliente pediu ${data.length} mudanças`}
      </p>
      <ul className="space-y-2">
        {data.map((pedido) => (
          <li key={pedido.id} className="text-sm">
            <p className="whitespace-pre-wrap">{pedido.change_text}</p>
            <p className="text-xs text-muted-foreground">
              {format(new Date(pedido.occurred_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })} ·{' '}
              {CHANNEL_LABEL[pedido.change_channel] ?? pedido.change_channel}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
