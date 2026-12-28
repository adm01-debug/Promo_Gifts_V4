/** Chave geral da gravação do fornecedor e a margem do acréscimo. */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { EngravingSettings } from '@/lib/engraving-supply/api';

interface SupplierEngravingSettingsProps {
  settings: EngravingSettings;
  saving: boolean;
  onSave: (patch: Partial<EngravingSettings>) => void;
}

export function SupplierEngravingSettings({
  settings,
  saving,
  onSave,
}: SupplierEngravingSettingsProps) {
  const current = settings.extra_multiplier === null ? '' : String(settings.extra_multiplier);
  const [multiplier, setMultiplier] = useState(current);
  const [error, setError] = useState<string | null>(null);

  const saveMultiplier = () => {
    const clean = multiplier.trim().replace(',', '.');
    const value = clean ? Number(clean) : null;
    if (value !== null && !(value >= 1 && value <= 10)) {
      setError('O multiplicador vai de 1 a 10, ou fica vazio.');
      return;
    }
    setError(null);
    onSave({ extra_multiplier: value });
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Chave geral</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-3">
          <Switch
            id="engraving-enabled"
            checked={settings.enabled}
            disabled={saving}
            onCheckedChange={(enabled) => onSave({ enabled })}
          />
          <div>
            <Label htmlFor="engraving-enabled">Gravação do fornecedor ligada</Label>
            <p className="text-xs text-warning">Ligue só depois que o site novo estiver no ar.</p>
            {!settings.enabled && (
              <p className="text-xs text-muted-foreground">
                Desligada, nenhuma regra vale: dá para preparar as regras, que ficam desligadas.
              </p>
            )}
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="engraving-multiplier">Multiplicador do acréscimo</Label>
          <div className="flex gap-2">
            <Input
              id="engraving-multiplier"
              inputMode="decimal"
              className="max-w-40"
              placeholder="mesma margem do produto"
              value={multiplier}
              onChange={(e) => setMultiplier(e.target.value)}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={saving || multiplier === current}
              onClick={saveMultiplier}
            >
              Salvar margem
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Vazio = mesma margem do produto.</p>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
