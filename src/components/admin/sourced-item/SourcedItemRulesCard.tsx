/** `sourced_item_settings`: cada campo com o efeito que tem para o vendedor. */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
import { useAuth } from '@/contexts/AuthContext';
import { SOURCED_KEY } from '@/hooks/quotes/useSourcedItem';
import {
  fetchSourcedSettings,
  saveSourcedSettings,
  type SourcedSettings,
} from '@/lib/sourced-item/admin';
import { SourcedItemCardState } from './SourcedItemCardState';
import { useSecondFactorRetry } from './useSecondFactorRetry';

type NumberKey = Exclude<keyof SourcedSettings, 'cost_entry'>;

/** Limites iguais aos do banco. */
const FIELDS: {
  key: NumberKey;
  label: string;
  explanation: string;
  min: number;
  max: number;
  integer: boolean;
}[] = [
  {
    key: 'photo_above',
    label: 'Foto obrigatória acima de (R$)',
    explanation:
      'Acima deste total o item só sai com preço se tiver a foto do orçamento do fornecedor. A conta soma os itens sem foto do orçamento.',
    min: 0,
    max: 9_999_999_999,
    integer: false,
  },
  {
    key: 'min_similar',
    label: 'Parecidos necessários no catálogo',
    explanation:
      'Com menos produtos parecidos do que isto o sistema não tem com o que comparar e pede a foto.',
    min: 0,
    max: 30,
    integer: true,
  },
  {
    key: 'cost_valid_days',
    label: 'Validade da cotação (dias)',
    explanation: 'Depois deste prazo o valor informado vence e precisa ser confirmado de novo.',
    min: 1,
    max: 365,
    integer: true,
  },
  {
    key: 'confirm_tolerance_percent',
    label: 'Folga na confirmação de Compras (%)',
    explanation:
      'Se Compras confirmar até este percentual acima do informado, o pedido segue sem mudar o preço.',
    min: 0,
    max: 100,
    integer: false,
  },
  {
    key: 'floor_discount_percent',
    label: 'Desconto no item sem pedir aprovação (%)',
    explanation:
      'Desconto maior que este no item cotado pede a aprovação do Coordenador Comercial.',
    min: 0,
    max: 100,
    integer: false,
  },
  {
    key: 'purchase_hours',
    label: 'Prazo de Compras (horas úteis)',
    explanation: 'Prazo para Compras responder um pedido de cotação.',
    min: 1,
    max: 200,
    integer: true,
  },
];

const COST_ENTRY = [
  { value: 'liberados', label: 'Só quem for liberado abaixo' },
  { value: 'todos', label: 'Todos os vendedores' },
] as const;

type Draft = Partial<Record<NumberKey, string>> & { cost_entry?: SourcedSettings['cost_entry'] };

/** Junta o digitado ao gravado; `null` quando algum campo está fora do limite. */
export function mergeSettings(saved: SourcedSettings, draft: Draft): SourcedSettings | null {
  const next = { ...saved, cost_entry: draft.cost_entry ?? saved.cost_entry };
  for (const field of FIELDS) {
    const text = draft[field.key];
    if (text === undefined) continue;
    const value = Number(text.trim().replace(',', '.'));
    if (text.trim() === '' || !(value >= field.min && value <= field.max)) return null;
    if (field.integer && !Number.isInteger(value)) return null;
    next[field.key] = value;
  }
  return next;
}

export function SourcedItemRulesCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [SOURCED_KEY, 'admin', 'settings'],
    queryFn: fetchSourcedSettings,
  });
  const [draft, setDraft] = useState<Draft>({});
  const { busy, dialog, run } = useSecondFactorRetry();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Regras do item cotado</CardTitle>
        <CardDescription>
          O que o sistema confere antes de dar o preço. Supervisor lê; só o administrador grava.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SourcedItemCardState query={query}>
          {(saved) => {
            const next = mergeSettings(saved, draft);
            const dirty = !!next && JSON.stringify(next) !== JSON.stringify(saved);
            return (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="sourced-cost-entry">Quem informa o valor do fornecedor</Label>
                  <Select
                    value={draft.cost_entry ?? saved.cost_entry}
                    onValueChange={(v) =>
                      setDraft((d) => ({ ...d, cost_entry: v === 'todos' ? 'todos' : 'liberados' }))
                    }
                  >
                    <SelectTrigger id="sourced-cost-entry" className="max-w-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COST_ENTRY.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-sm text-muted-foreground">
                    Quem informa o valor consegue deduzir como o preço é formado. Quem não informa
                    pede a cotação a Compras. Supervisor e acima sempre podem informar.
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {FIELDS.map((field) => (
                    <div key={field.key} className="space-y-1.5">
                      <Label htmlFor={`sourced-${field.key}`}>{field.label}</Label>
                      <Input
                        id={`sourced-${field.key}`}
                        inputMode={field.integer ? 'numeric' : 'decimal'}
                        className="w-40"
                        value={draft[field.key] ?? String(saved[field.key])}
                        onChange={(e) => setDraft((d) => ({ ...d, [field.key]: e.target.value }))}
                      />
                      <p className="text-sm text-muted-foreground">{field.explanation}</p>
                    </div>
                  ))}
                </div>
                {!next && (
                  <p role="alert" className="text-sm text-destructive">
                    Há um valor fora do limite aceito.
                  </p>
                )}
                <Button
                  disabled={busy || !dirty || !user}
                  onClick={() => {
                    if (!next || !user) return;
                    run(async () => {
                      await saveSourcedSettings(next, user.id);
                      await queryClient.invalidateQueries({ queryKey: [SOURCED_KEY] });
                      setDraft({});
                      toast.success('Regras gravadas');
                    }).catch(() => undefined);
                  }}
                >
                  Gravar regras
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
