/** Parâmetros gerais do orçamento: desconto padrão e pedido mínimo. */
import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DEFAULT_COMMERCIAL_RULES,
  type MinOrderMode,
  useCommercialRules,
} from '@/hooks/quotes/useCommercialRules';
import { sanitizeError } from '@/lib/security/sanitize-error';

export function CommercialRulesCard() {
  const { query, save } = useCommercialRules();
  const saved = query.data;
  const [percent, setPercent] = useState('');
  const [minValue, setMinValue] = useState('');
  const [mode, setMode] = useState<MinOrderMode>('avisar');

  useEffect(() => {
    if (!saved) return;
    setPercent(String(saved.defaultDiscountPercent));
    setMinValue(String(saved.minOrderValue));
    setMode(saved.minOrderMode);
  }, [saved]);

  const next = {
    defaultDiscountPercent: Number(percent),
    minOrderValue: Number(minValue),
    minOrderMode: mode,
    // O prazo de validade é editado aqui; o cartão não muda ele.
    validityDays: saved?.validityDays ?? DEFAULT_COMMERCIAL_RULES.validityDays,
  };
  const valid =
    percent.trim() !== '' &&
    minValue.trim() !== '' &&
    next.defaultDiscountPercent >= 0 &&
    next.defaultDiscountPercent <= 100 &&
    next.minOrderValue >= 0;
  const dirty =
    !!saved &&
    (next.defaultDiscountPercent !== saved.defaultDiscountPercent ||
      next.minOrderValue !== saved.minOrderValue ||
      next.minOrderMode !== saved.minOrderMode);

  return (
    <Card data-testid="commercial-rules-card">
      <CardHeader>
        <CardTitle className="text-base">Regras gerais do orçamento</CardTitle>
        <CardDescription>
          O desconto padrão vale para todo vendedor sem exceção própria. A validade da proposta é de
          7 dias; o vendedor pode reduzir, nunca aumentar.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {query.isLoading ? (
          <Skeleton className="h-16" />
        ) : query.isError ? (
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            Não foi possível carregar as regras.
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void query.refetch();
              }}
            >
              Tentar de novo
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="rules-default-discount">Desconto padrão (%)</Label>
              <Input
                id="rules-default-discount"
                type="number"
                min={0}
                max={100}
                step={0.5}
                className="w-32"
                value={percent}
                onChange={(e) => setPercent(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rules-min-order">Pedido mínimo (R$)</Label>
              <Input
                id="rules-min-order"
                type="number"
                min={0}
                step={100}
                className="w-36"
                value={minValue}
                onChange={(e) => setMinValue(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rules-min-mode">Abaixo do mínimo</Label>
              <Select
                value={mode}
                onValueChange={(v) => setMode(v === 'bloquear' ? 'bloquear' : 'avisar')}
              >
                <SelectTrigger id="rules-min-mode" className="w-72">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="avisar">Só avisar o vendedor</SelectItem>
                  <SelectItem value="bloquear">Só a gestão comercial envia</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              disabled={!dirty || !valid || save.isPending}
              onClick={() =>
                save.mutate(next, {
                  onSuccess: () => toast.success('Regras do orçamento atualizadas'),
                  onError: (e: unknown) => toast.error(sanitizeError(e)),
                })
              }
            >
              <Save className="mr-1 h-4 w-4" /> Atualizar regras
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
