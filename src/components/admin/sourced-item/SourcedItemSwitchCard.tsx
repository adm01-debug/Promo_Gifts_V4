/** Chave geral: `quote_commercial_rules.manual_item_mode`. */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SOURCED_KEY } from '@/hooks/quotes/useSourcedItem';
import { saveManualItemMode, type ManualItemMode } from '@/lib/sourced-item/admin';
import { fetchManualItemMode } from '@/lib/sourced-item/api';
import { SourcedItemCardState } from './SourcedItemCardState';
import { useSecondFactorRetry } from './useSecondFactorRetry';

export const MODES: { value: ManualItemMode; label: string; explanation: string }[] = [
  {
    value: 'livre',
    label: 'Desligado',
    explanation: 'O vendedor não vê o botão. Linha sem produto do catálogo segue como hoje.',
  },
  {
    value: 'pede_aprovacao',
    label: 'Desligado, item à mão pede aprovação',
    explanation: 'O vendedor não vê o botão. Linha sem produto pede aprovação para finalizar.',
  },
  {
    value: 'automatico',
    label: 'Ligado',
    explanation:
      'O vendedor vê "Item fora do catálogo" e o sistema calcula o preço. Ligue quando Compras já estiver recebendo os pedidos de cotação.',
  },
];

export function SourcedItemSwitchCard() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: [SOURCED_KEY, 'mode'], queryFn: fetchManualItemMode });
  const [chosen, setChosen] = useState<ManualItemMode | null>(null);
  const { busy, dialog, run } = useSecondFactorRetry();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Chave geral</CardTitle>
        <CardDescription>Vale para todos os vendedores.</CardDescription>
      </CardHeader>
      <CardContent>
        <SourcedItemCardState query={query}>
          {(saved) => {
            const current = MODES.find((m) => m.value === (chosen ?? saved)) ?? MODES[0];
            return (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sourced-mode">Item fora do catálogo</Label>
                  <Select
                    value={current?.value}
                    onValueChange={(v) =>
                      setChosen(MODES.find((m) => m.value === v)?.value ?? null)
                    }
                  >
                    <SelectTrigger id="sourced-mode" className="max-w-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MODES.map((mode) => (
                        <SelectItem key={mode.value} value={mode.value}>
                          {mode.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-sm text-muted-foreground">{current?.explanation}</p>
                </div>
                <Button
                  disabled={busy || !chosen || chosen === saved}
                  onClick={() => {
                    if (!chosen) return;
                    run(async () => {
                      await saveManualItemMode(chosen);
                      await queryClient.invalidateQueries({ queryKey: [SOURCED_KEY, 'mode'] });
                      setChosen(null);
                      toast.success('Chave gravada');
                    }).catch(() => undefined);
                  }}
                >
                  Gravar chave
                </Button>
              </div>
            );
          }}
        </SourcedItemCardState>
        {dialog}
      </CardContent>
    </Card>
  );
}
