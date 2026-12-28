/** Formulário de uma faixa de desconto por quantidade de kit. */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  findOverlappingTier,
  kitDiscountTierSchema,
  KIT_TYPE_OPTIONS,
  type KitDiscountTier,
} from '@/lib/kit-builder/quantity-discount';

export const ALL_KITS = 'all';

interface KitDiscountTierDialogProps {
  /** Faixa em edição; `id` novo para criação. */
  initial: KitDiscountTier;
  tiers: readonly KitDiscountTier[];
  saving: boolean;
  onSave: (tier: KitDiscountTier) => void;
  onClose: () => void;
}

export function KitDiscountTierDialog({
  initial,
  tiers,
  saving,
  onSave,
  onClose,
}: KitDiscountTierDialogProps) {
  const [scope, setScope] = useState<string>(initial.kit_type ?? ALL_KITS);
  const [minQuantity, setMinQuantity] = useState(String(initial.min_quantity || ''));
  const [percent, setPercent] = useState(String(initial.percent || ''));
  const [validFrom, setValidFrom] = useState(initial.valid_from ?? '');
  const [validUntil, setValidUntil] = useState(initial.valid_until ?? '');
  const [active, setActive] = useState(initial.active);
  const [error, setError] = useState<string | null>(null);
  const isNew = !tiers.some((tier) => tier.id === initial.id);

  const submit = () => {
    const parsed = kitDiscountTierSchema.safeParse({
      id: initial.id,
      kit_type: scope === ALL_KITS ? null : scope,
      min_quantity: Number(minQuantity),
      percent: Math.round(Number(percent.replace(',', '.')) * 100) / 100,
      active,
      valid_from: validFrom || null,
      valid_until: validUntil || null,
    });
    if (!parsed.success) {
      setError('Informe uma quantidade inteira (1 ou mais) e um percentual entre 0,01 e 100.');
      return;
    }
    const tier = parsed.data;
    if (tier.valid_from && tier.valid_until && tier.valid_until < tier.valid_from) {
      setError('O fim da vigência não pode ser anterior ao início.');
      return;
    }
    if (findOverlappingTier(tiers, tier)) {
      setError(
        'Já existe uma faixa ativa com essa quantidade, para os mesmos kits, no mesmo período.',
      );
      return;
    }
    setError(null);
    onSave(tier);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isNew ? 'Nova faixa' : 'Editar faixa'}</DialogTitle>
          <DialogDescription>
            O desconto vale a partir da quantidade de kits informada, até a próxima faixa.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="tier-scope">Vale para</Label>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger id="tier-scope">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_KITS}>Todos os kits</SelectItem>
                {KIT_TYPE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    Kit {option.label.toLowerCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tier-min">A partir de (kits)</Label>
            <Input
              id="tier-min"
              type="number"
              min={1}
              value={minQuantity}
              onChange={(e) => setMinQuantity(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tier-percent">Desconto (%)</Label>
            <Input
              id="tier-percent"
              inputMode="decimal"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tier-from">Início da vigência (opcional)</Label>
            <Input
              id="tier-from"
              type="date"
              value={validFrom}
              onChange={(e) => setValidFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tier-until">Fim da vigência (opcional)</Label>
            <Input
              id="tier-until"
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
            />
          </div>
          <div className="col-span-2 flex items-center gap-2">
            <Switch id="tier-active" checked={active} onCheckedChange={setActive} />
            <Label htmlFor="tier-active">Ativa</Label>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar faixa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
