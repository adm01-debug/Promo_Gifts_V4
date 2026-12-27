/**
 * Troca o vendedor do orçamento: gestão, e o coordenador nos orçamentos dos outros.
 * O banco confere quem pode e registra a troca no histórico.
 */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { invalidateQuoteCaches } from '@/hooks/quotes/quoteCacheInvalidation';
import { useQuoteSellers } from '@/hooks/quotes/useQuoteSellers';
import { useQuoteSomenteLeitura } from '@/hooks/quotes/useQuoteSomenteLeitura';
import { supabase } from '@/integrations/supabase/client';
import { sanitizeMessage } from '@/lib/security/sanitize-message';

interface Props {
  quote: { id?: string; seller_id?: string | null };
  onTrocado: () => void;
}

export function QuoteSellerSwitch(props: Props) {
  const { isAdmin } = useAuth();
  const soLeitura = useQuoteSomenteLeitura()(props.quote);
  if (!props.quote.id || !(isAdmin || soLeitura)) return null;
  return <TrocaDeVendedor {...props} soLeitura={soLeitura} />;
}

function TrocaDeVendedor({ quote, onTrocado, soLeitura }: Props & { soLeitura: boolean }) {
  const qc = useQueryClient();
  const [novo, setNovo] = useState('');
  const { data: vendedores = [] } = useQuoteSellers(true);

  const trocar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('quote_trocar_vendedor', {
        p_quote_id: quote.id ?? '',
        p_vendedor: novo,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Vendedor trocado');
      setNovo('');
      invalidateQuoteCaches(qc);
      onTrocado();
    },
    onError: (e: unknown) =>
      toast.error(sanitizeMessage(e, { fallback: 'Não foi possível trocar o vendedor.' })),
  });

  const opcoes = vendedores.filter((v) => v.ativo && v.user_id !== quote.seller_id);
  if (opcoes.length === 0) return null;
  const atual = vendedores.find((v) => v.user_id === quote.seller_id)?.nome ?? '—';

  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-muted/30 px-4 py-2.5 print:hidden"
      data-testid="quote-seller-switch"
    >
      <Label htmlFor="quote-seller-switch" className="text-sm font-normal">
        Vendedor: <b>{atual}</b>
        {soLeitura && <span className="text-muted-foreground"> · somente leitura</span>}
      </Label>
      <div className="ml-auto flex gap-2">
        <Select value={novo} onValueChange={setNovo}>
          <SelectTrigger id="quote-seller-switch" className="h-8 w-56">
            <SelectValue placeholder="Passar para…" />
          </SelectTrigger>
          <SelectContent>
            {opcoes.map((v) => (
              <SelectItem key={v.user_id} value={v.user_id}>
                {v.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          variant="outline"
          onClick={() => trocar.mutate()}
          disabled={!novo || trocar.isPending}
          data-testid="quote-seller-switch-confirm"
        >
          Trocar
        </Button>
      </div>
    </div>
  );
}
