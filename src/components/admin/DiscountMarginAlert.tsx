/**
 * Aviso de margem na aprovação de desconto: mostra a quem aprova se a venda fica
 * abaixo de 2x o custo. É só aviso (decisão do dono, 14/12/2026): não trava a
 * aprovação. O banco recusa a consulta para quem não é da gestão comercial.
 */
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

const marginAlertSchema = z.object({
  custo_disponivel: z.boolean(),
  itens: z.number(),
  itens_sem_custo: z.number(),
  multiplo_do_custo: z.number().nullable(),
  margem_percentual: z.number().nullable(),
  abaixo_de_2x: z.boolean(),
});

const num = (v: number | null) => (v ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export function DiscountMarginAlert({ quoteId }: { quoteId: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['discount-margin-alert', quoteId],
    retry: 0,
    queryFn: async () => {
      const { data: row, error } = await supabase.rpc('quote_margin_alert', {
        p_quote_id: quoteId,
      });
      if (error) throw error;
      return marginAlertSchema.parse(row);
    },
  });

  if (isLoading) return <p className="text-xs text-muted-foreground">Calculando a margem…</p>;

  if (isError || !data?.custo_disponivel) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
        <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {isError
          ? 'Não foi possível calcular a margem. Decida sabendo que ela não foi conferida.'
          : 'Margem não calculada: os produtos deste orçamento estão sem custo cadastrado.'}
      </p>
    );
  }

  // O coordenador recebe só o aviso, sem os números (daria para calcular o custo).
  const comNumeros = data.multiplo_do_custo !== null;
  const Icon = data.abaixo_de_2x ? AlertTriangle : CheckCircle2;
  return (
    <div
      role="status"
      data-testid="discount-margin-alert"
      data-below={data.abaixo_de_2x}
      className={cn(
        'flex items-start gap-2 rounded-md border p-2.5 text-xs',
        data.abaixo_de_2x
          ? 'border-destructive/40 bg-destructive/10'
          : 'border-border/60 bg-muted/40',
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 h-3.5 w-3.5 shrink-0',
          data.abaixo_de_2x ? 'text-destructive' : 'text-emerald-600',
        )}
        aria-hidden="true"
      />
      <div>
        <p>
          {data.abaixo_de_2x && <b>Venda abaixo de 2x o custo. </b>}
          {comNumeros ? (
            <>
              Com este desconto, os produtos saem por <b>{num(data.multiplo_do_custo)}x</b> o custo
              (margem de {num(data.margem_percentual)}%).
            </>
          ) : (
            !data.abaixo_de_2x && 'Com este desconto, a venda fica em 2x o custo ou mais.'
          )}
        </p>
        <p className="text-muted-foreground">
          Conta só os produtos, sem gravação nem frete.
          {data.itens_sem_custo > 0 &&
            ` ${data.itens_sem_custo} de ${data.itens} itens sem custo cadastrado ficaram de fora.`}
        </p>
      </div>
    </div>
  );
}
