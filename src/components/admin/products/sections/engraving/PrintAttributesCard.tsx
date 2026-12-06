/**
 * PrintAttributesCard — marcas de gravação do produto (itens 12 e 13 do plano de padronização).
 * Cada marca libera ou bloqueia técnicas do modelo da categoria:
 *   corpo cilíndrico      → UV Digital 360° e Serigrafia UV cilíndrica
 *   preparado p/ sublimação → Sublimação
 *   parede simples         → Decalque em vidro borossilicato (parede dupla nunca vai ao forno)
 */
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useProductPrintAttributes, type Parede } from './useProductPrintAttributes';

const PAREDES: readonly { value: Parede; label: string }[] = [
  { value: 'simples', label: 'Simples' },
  { value: 'dupla', label: 'Dupla' },
  { value: 'a_confirmar', label: 'A confirmar' },
];

function toParede(v: string): Parede | undefined {
  return PAREDES.find((p) => p.value === v)?.value;
}

interface Props {
  productId?: string;
}

export function PrintAttributesCard({ productId }: Props) {
  const { attributes, isLoading, loadError, save, isSaving } = useProductPrintAttributes(productId);

  if (!productId) {
    return (
      <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
        Salve o produto para marcar corpo cilíndrico, sublimação e parede.
      </p>
    );
  }
  if (isLoading) return <Skeleton className="h-24 w-full rounded-lg" />;
  if (loadError || !attributes) {
    return (
      <p className="rounded-lg border border-destructive/40 p-3 text-xs text-destructive">
        Falha ao carregar marcas de gravação deste produto.
      </p>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border p-3" data-testid="print-attributes-card">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Marcas de gravação</span>
        {attributes.origem && (
          <Badge variant="outline" className="h-4 text-[10px]">
            origem: {attributes.origem}
          </Badge>
        )}
      </div>

      <label className="flex items-start justify-between gap-3">
        <span className="text-xs">
          <span className="font-medium">Corpo cilíndrico</span>
          <span className="block text-muted-foreground">
            Libera UV Digital 360° e Serigrafia UV cilíndrica.
          </span>
        </span>
        <Switch
          checked={attributes.corpo_cilindrico}
          disabled={isSaving}
          onCheckedChange={(v) => save({ corpo_cilindrico: v })}
          aria-label="Corpo cilíndrico"
        />
      </label>

      <label className="flex items-start justify-between gap-3">
        <span className="text-xs">
          <span className="font-medium">Preparado para sublimação</span>
          <span className="block text-muted-foreground">
            Só peça com revestimento para sublimação recebe a técnica.
          </span>
        </span>
        <Switch
          checked={attributes.preparado_sublimacao}
          disabled={isSaving}
          onCheckedChange={(v) => save({ preparado_sublimacao: v })}
          aria-label="Preparado para sublimação"
        />
      </label>

      <div className="flex items-start justify-between gap-3">
        <span className="text-xs">
          <span className="font-medium">Parede (vidro)</span>
          <span className="block text-muted-foreground">
            Decalque em borossilicato só com parede simples; parede dupla não vai ao forno.
          </span>
        </span>
        <Select
          value={attributes.parede}
          disabled={isSaving}
          onValueChange={(v) => {
            const parede = toParede(v);
            if (parede) save({ parede });
          }}
        >
          <SelectTrigger className="h-7 w-32 text-xs" aria-label="Parede">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAREDES.map((p) => (
              <SelectItem key={p.value} value={p.value} className="text-xs">
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
