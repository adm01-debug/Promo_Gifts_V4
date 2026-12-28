/**
 * "Novo lembrete": o vendedor agenda o próprio retorno sobre um orçamento.
 */
import { useState } from 'react';
import { addDays, format } from 'date-fns';
import { useQuery } from '@tanstack/react-query';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCreateFollowUpReminder } from '@/hooks/quotes/useFollowUpReminders';
import { dbInvoke } from '@/lib/db/postgrest';

interface QuoteOption {
  id: string;
  quote_number: string | null;
  client_company: string | null;
  client_name: string | null;
}

interface NewFollowUpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Aberto de dentro de um orçamento: o campo de escolha não aparece. */
  quoteId?: string;
  quoteNumber?: string;
}

function rotulo(q: QuoteOption): string {
  return [q.quote_number, q.client_company || q.client_name].filter(Boolean).join(' · ') || q.id;
}

function NewFollowUpForm({ onOpenChange, quoteId, quoteNumber }: NewFollowUpDialogProps) {
  const criar = useCreateFollowUpReminder();
  const [escolhido, setEscolhido] = useState(quoteId ?? '');
  const [data, setData] = useState(() => format(addDays(new Date(), 1), 'yyyy-MM-dd'));
  const [titulo, setTitulo] = useState('');
  const [nota, setNota] = useState('');

  const orcamentos = useQuery({
    queryKey: ['follow-up-quote-options'],
    enabled: !quoteId,
    queryFn: async (): Promise<QuoteOption[]> => {
      const { records } = await dbInvoke<QuoteOption>({
        table: 'quotes',
        operation: 'select',
        select: 'id,quote_number,client_company,client_name',
        orderBy: { column: 'updated_at', ascending: false },
        limit: 200,
      });
      return records ?? [];
    },
  });

  const numero = quoteNumber ?? orcamentos.data?.find((q) => q.id === escolhido)?.quote_number;
  const tituloPadrao = numero ? `Retornar sobre o orçamento ${numero}` : 'Retornar ao cliente';
  const hoje = format(new Date(), 'yyyy-MM-dd');
  const podeSalvar = !!escolhido && data >= hoje && !criar.isPending;

  const salvar = () => {
    if (!podeSalvar) return;
    criar.mutate(
      { quoteId: escolhido, date: data, title: titulo.trim() || tituloPadrao, notes: nota },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
    >
      {!quoteId && (
        <div className="space-y-1">
          <Label htmlFor="follow-up-quote">Orçamento</Label>
          <select
            id="follow-up-quote"
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={escolhido}
            onChange={(e) => setEscolhido(e.target.value)}
            disabled={orcamentos.isLoading}
          >
            <option value="">
              {orcamentos.isLoading ? 'Carregando orçamentos...' : 'Escolha o orçamento'}
            </option>
            {orcamentos.data?.map((q) => (
              <option key={q.id} value={q.id}>
                {rotulo(q)}
              </option>
            ))}
          </select>
          {orcamentos.isError && (
            <p role="alert" className="text-xs text-destructive">
              Não foi possível carregar os orçamentos.
            </p>
          )}
          {orcamentos.data?.length === 0 && (
            <p className="text-xs text-muted-foreground">Você ainda não tem orçamentos.</p>
          )}
        </div>
      )}
      <div className="space-y-1">
        <Label htmlFor="follow-up-date">Data do retorno</Label>
        <Input
          id="follow-up-date"
          type="date"
          min={hoje}
          value={data}
          onChange={(e) => setData(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="follow-up-title">Título</Label>
        <Input
          id="follow-up-title"
          value={titulo}
          maxLength={120}
          placeholder={tituloPadrao}
          onChange={(e) => setTitulo(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="follow-up-notes">Nota (opcional)</Label>
        <Textarea
          id="follow-up-notes"
          value={nota}
          maxLength={1000}
          rows={3}
          onChange={(e) => setNota(e.target.value)}
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!podeSalvar}>
          {criar.isPending ? 'Salvando...' : 'Criar lembrete'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function NewFollowUpDialog(props: NewFollowUpDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Novo lembrete</DialogTitle>
          <DialogDescription>Ele aparece em Follow-ups na data escolhida.</DialogDescription>
        </DialogHeader>
        {/* O conteúdo só monta aberto: cada abertura começa com o formulário limpo. */}
        <NewFollowUpForm {...props} />
      </DialogContent>
    </Dialog>
  );
}
