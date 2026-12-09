import { useState } from 'react';
import { toast } from 'sonner';
import { Calculator, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useDiscoverPackagings,
  type DiscoverMinFit,
  type DiscoverPackagingsResult,
  type DiscoverProfile,
} from '@/hooks/products/usePackagingAdminTools';

const MIN_FIT: { value: DiscoverMinFit; label: string }[] = [
  { value: 'tight', label: 'Justo' },
  { value: 'good', label: 'Bom (justo e bom)' },
  { value: 'loose', label: 'Folgado (aceita todos)' },
];

const PROFILES: { value: DiscoverProfile; label: string }[] = [
  { value: 'default', label: 'Padrão' },
  { value: 'fragile', label: 'Frágil' },
  { value: 'precision', label: 'Precisão' },
  { value: 'bottles', label: 'Garrafas' },
];

const isMinFit = (v: string): v is DiscoverMinFit => MIN_FIT.some((o) => o.value === v);
const isProfile = (v: string): v is DiscoverProfile => PROFILES.some((o) => o.value === v);

export function discoverErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null;
  const message =
    typeof error === 'object' && error !== null && 'message' in error ? error.message : null;
  if (code === '42501') return 'Só administradores podem calcular compatibilidades.';
  return typeof message === 'string' ? message : 'Erro desconhecido.';
export function discoverErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null;
  const message =
    typeof error === 'object' && error !== null && 'message' in error ? error.message : null;
  if (code === '42501') return 'Só administradores podem calcular compatibilidades.';
  return typeof message === 'string' ? message : 'Erro desconhecido.';
}

/** Botão + diálogo que roda fn_admin_discover_packagings (pode levar alguns segundos). */
export function DiscoverPackagingsDialog() {
  const [open, setOpen] = useState(false);
  const [minFit, setMinFit] = useState<DiscoverMinFit>('good');
  const [profile, setProfile] = useState<DiscoverProfile>('default');
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [result, setResult] = useState<DiscoverPackagingsResult | null>(null);
  const discover = useDiscoverPackagings();

  const run = () => {
    setResult(null);
    discover.mutate(
      { minFitRating: minFit, configType: profile, onlyMissing },
      {
        onSuccess: (r) => {
          setResult(r);
          toast.success(
            r.inserted === 0
              ? 'Nenhuma compatibilidade nova encontrada.'
              : `${r.inserted.toLocaleString('pt-BR')} compatibilidades novas calculadas.`,
          );
        },
        onError: (e) => toast.error(`Não foi possível calcular: ${discoverErrorMessage(e)}`),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" data-testid="abrir-calcular-compatibilidades">
          <Calculator className="mr-2 h-4 w-4" aria-hidden />
          Calcular compatibilidades
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Calcular compatibilidades</DialogTitle>
          <DialogDescription>
            Cruza medidas de produtos ativos e de embalagens e grava caixas que servem. Pode levar
            alguns segundos.
            Cruza as medidas dos produtos ativos com as das embalagens e grava as caixas que servem.
            Pode levar alguns segundos.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="disc-min-fit">Encaixe mínimo</Label>
            <Select value={minFit} onValueChange={(v) => isMinFit(v) && setMinFit(v)}>
            <Select value={minFit} onValueChange={(v) => setMinFit(v as DiscoverMinFit)}>
              <SelectTrigger id="disc-min-fit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MIN_FIT.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="disc-profile">Perfil de folga</Label>
            <Select value={profile} onValueChange={(v) => isProfile(v) && setProfile(v)}>
            <Select value={profile} onValueChange={(v) => setProfile(v as DiscoverProfile)}>
              <SelectTrigger id="disc-profile">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROFILES.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="disc-only-missing"
              checked={onlyMissing}
              onCheckedChange={(v) => setOnlyMissing(v === true)}
            />
            <Label htmlFor="disc-only-missing">Só produtos sem opção de caixa</Label>
          </div>

          {result && (
            <div
              className="rounded-lg border border-border/50 bg-secondary/30 p-3 text-sm"
              data-testid="resultado-compatibilidades"
            >
              <p>
                <strong>{result.inserted.toLocaleString('pt-BR')}</strong> compatibilidades novas,{' '}
                <strong>{result.ranked.toLocaleString('pt-BR')}</strong> produtos com caixa
                recomendada definida.
              </p>
              {result.limits_mm && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Folga usada (mm): mínima {result.limits_mm.min}, justa até{' '}
                  {result.limits_mm.tight}, boa até {result.limits_mm.good}, máxima{' '}
                  {result.limits_mm.max}.
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={discover.isPending}>
            Fechar
          </Button>
          <Button onClick={run} disabled={discover.isPending} data-testid="rodar-compatibilidades">
            {discover.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            {discover.isPending ? 'Calculando…' : 'Calcular'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
