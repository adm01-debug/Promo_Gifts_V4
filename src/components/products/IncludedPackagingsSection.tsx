/**
 * IncludedPackagingsSection — "Embalagem inclusa": o que ja vem com o produto,
 * onde da para gravar e com quais tecnicas (product_included_packagings,
 * included_packaging_print_areas, included_packaging_techniques).
 *
 * Custo de setup/unitario das tecnicas so aparece para coordenacao+ (a coluna
 * nem e pedida ao banco para os demais papeis). Sem embalagem inclusa
 * cadastrada a secao some; erro oferece nova tentativa.
 */
import { AlertCircle, Brush, Gift, Ruler } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/contexts/AuthContext';
import {
  useProductIncludedPackagings,
  type IncludedPackaging,
  type IncludedPrintArea,
  type IncludedTechnique,
} from '@/hooks/products/useProductIncludedPackagings';

interface Props {
  productId: string;
  /** Desliga a busca enquanto o modal/aba esta fechado. */
  enabled?: boolean;
}

const BRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => v.toLocaleString('pt-BR');
const isNum = (v: number | null | undefined): v is number => typeof v === 'number';
const cores = (n: number) => `até ${n} cor${n === 1 ? '' : 'es'}`;

export function formatInternalSize(p: IncludedPackaging): string | null {
  const {
    internal_diameter_cm: d,
    internal_height_cm: h,
    internal_width_cm: w,
    internal_length_cm: l,
  } = p;
  if (isNum(d) && isNum(h)) return `Ø ${num(d)} × ${num(h)} cm`;
  const dims = [w, h, l].filter((v): v is number => isNum(v));
  return dims.length === 0 ? null : `${dims.map(num).join(' × ')} cm`;
}

export function formatPrintArea(a: IncludedPrintArea): string {
  const size = isNum(a.diameter_mm)
    ? `Ø ${num(a.diameter_mm)} mm`
    : isNum(a.width_mm) && isNum(a.height_mm)
      ? `${num(a.width_mm)} × ${num(a.height_mm)} mm`
      : null;
  const parts = [a.area_name ?? a.position ?? 'Área', a.shape, size].filter(Boolean);
  return `${parts.join(' · ')}${isNum(a.max_colors) ? ` · ${cores(a.max_colors)}` : ''}`;
}

function techniqueDetail(t: IncludedTechnique, showCosts: boolean): string {
  const parts: string[] = [];
  if (isNum(t.min_quantity) && t.min_quantity > 1) parts.push(`mín. ${num(t.min_quantity)} un`);
  if (isNum(t.max_colors)) parts.push(cores(t.max_colors));
  if (showCosts) {
    if (isNum(t.setup_cost)) parts.push(`setup ${BRL(t.setup_cost)}`);
    if (isNum(t.unit_cost)) parts.push(`unitário ${BRL(t.unit_cost)}`);
    if (t.has_custom_pricing) parts.push('preço sob consulta');
  }
  return parts.join(' · ');
}

function PackagingCard({
  packaging,
  showCosts,
}: {
  packaging: IncludedPackaging;
  showCosts: boolean;
}) {
  const size = formatInternalSize(packaging);
  const traits = [packaging.material, packaging.color, packaging.finish].filter(Boolean);
  return (
    <div
      className="space-y-2 rounded-lg border border-border/50 bg-secondary/30 p-3"
      data-testid="embalagem-inclusa"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-foreground">{packaging.name ?? 'Embalagem'}</span>
        {packaging.can_be_customized && (
          <Badge variant="secondary" className="text-[10px]">
            Pode personalizar
          </Badge>
        )}
        {packaging.has_inner_cradle && (
          <Badge variant="outline" className="text-[10px]">
            Berço{packaging.cradle_material ? ` de ${packaging.cradle_material}` : ''}
          </Badge>
        )}
      </div>
      {traits.length > 0 && <p className="text-xs text-muted-foreground">{traits.join(' · ')}</p>}
      {size && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Ruler className="h-3.5 w-3.5" aria-hidden /> Medida interna: {size}
        </p>
      )}

      {packaging.print_areas.length > 0 && (
        <div className="space-y-1" data-testid="areas-gravacao">
          <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <Brush className="h-3.5 w-3.5" aria-hidden /> Áreas de gravação
          </p>
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {packaging.print_areas.map((a) => (
              <li key={a.id}>{formatPrintArea(a)}</li>
            ))}
          </ul>
        </div>
      )}

      {packaging.techniques.length > 0 && (
        <div className="space-y-1" data-testid="tecnicas-embalagem">
          <p className="text-xs font-medium text-foreground">Técnicas</p>
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {packaging.techniques.map((t) => {
              const detail = techniqueDetail(t, showCosts);
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-1.5">
                  <span>{t.technique_name ?? 'Técnica'}</span>
                  {t.is_recommended && (
                    <Badge className="text-[10px]" variant="secondary">
                      Recomendada
                    </Badge>
                  )}
                  {detail && <span>· {detail}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export function IncludedPackagingsSection({ productId, enabled = true }: Props) {
  const { isSupervisorOrAbove } = useAuth();
  const query = useProductIncludedPackagings(productId, {
    includeCosts: isSupervisorOrAbove,
    enabled,
  });

  if (!enabled) return null;

  if (query.isLoading) {
    return (
      <div className="space-y-2" data-testid="embalagem-inclusa-loading">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <div
        className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3"
        role="alert"
        data-testid="embalagem-inclusa-erro"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Não foi possível carregar a embalagem inclusa.
          </p>
          <Button size="sm" variant="outline" onClick={() => query.refetch()}>
            Tentar de novo
          </Button>
        </div>
      </div>
    );
  }

  const packagings = query.data ?? [];
  if (packagings.length === 0) return null;

  return (
    <>
      <Separator className="bg-border/50" />
      <div className="space-y-3" data-testid="embalagem-inclusa-secao">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Gift className="h-4 w-4 text-warning" aria-hidden />
          Embalagem inclusa
        </div>
        {packagings.map((p) => (
          <PackagingCard key={p.id} packaging={p} showCosts={isSupervisorOrAbove} />
        ))}
      </div>
    </>
  );
}
