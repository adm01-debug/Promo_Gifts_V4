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
import { fetchSourcedSettings, saveSourcedSettings } from '@/lib/sourced-item/admin';
import {
  COST_ENTRY,
  mergeSettings,
  SETTINGS_FIELDS,
  type SettingsDraft,
} from '@/lib/sourced-item/settings';
import { SourcedItemCardState } from './SourcedItemCardState';
import { useSecondFactorRetry } from './useSecondFactorRetry';

export function SourcedItemRulesCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [SOURCED_KEY, 'admin', 'settings'],
    queryFn: fetchSourcedSettings,
  });
  const [draft, setDraft] = useState<SettingsDraft>({});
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
                  {SETTINGS_FIELDS.map((field) => (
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
