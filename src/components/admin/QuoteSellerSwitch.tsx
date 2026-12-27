/** Troca o vendedor de um orçamento. O banco confere quem pode e registra no histórico. */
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
import { useQuoteSellers } from '@/hooks/quotes/useQuoteSellers';
import { supabase } from '@/integrations/supabase/client';
import { sanitizeMessage } from '@/lib/security/sanitize-message';

interface Props {
  quoteId: string;
  sellerId: string | null;
}

export function QuoteSellerSwitch({ quoteId, sellerId }: Props) {
  const qc = useQueryClient();
  const [novo, setNovo] = useState('');
  const { data: vendedores = [] } = useQuoteSellers(true);

  const trocar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('quote_trocar_vendedor', {
        p_quote_id: quoteId,
        p_vendedor: novo,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Vendedor trocado');
      setNovo('');
      qc.invalidateQueries({ queryKey: ['discount-approval-detail'] });
      qc.invalidateQueries({ queryKey: ['discount-approval-queue'] });
    },
    onError: (e: unknown) =>
      toast.error(sanitizeMessage(e, { fallback: 'Não foi possível trocar o vendedor.' })),
  });

  const opcoes = vendedores.filter((v) => v.ativo && v.user_id !== sellerId);
  if (opcoes.length === 0) return null;
  const atual = vendedores.find((v) => v.user_id === sellerId)?.nome;

  return (
    <div className="space-y-1.5" data-testid="quote-seller-switch">
      <Label htmlFor="quote-seller-switch">
        Trocar vendedor do orçamento{atual ? ` (hoje: ${atual})` : ''}
      </Label>
      <div className="flex gap-2">
        <Select value={novo} onValueChange={setNovo}>
          <SelectTrigger id="quote-seller-switch">
            <SelectValue placeholder="Escolha o novo vendedor" />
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
