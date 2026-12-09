/**
 * CompareRows — linhas reutilizáveis da tabela de comparação.
 *
 * Extraído de CompareTableView para o arquivo caber no ratchet de tamanho
 * (`scripts/check-file-size-baseline.mjs`) ao receber o lote C6 (zoom na
 * célula + preço histórico). Comportamento idêntico ao anterior.
 */
import { AlertTriangle, Crown } from 'lucide-react';
import { TableCell, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { useComparisonHighlight, highlightClasses } from './ComparisonHighlights';
import type { Product } from '@/types/product-catalog';
import type { ReactNode } from 'react';

export function SimpleRow({
  label,
  products,
  render,
}: {
  label: string;
  products: Product[];
  render: (p: Product) => ReactNode;
}) {
  return (
    <TableRow>
      <TableCell className="sticky left-0 bg-muted/50 font-medium">{label}</TableCell>
      {products.map((p, idx) => (
        <TableCell key={`cell-${idx}`} className="text-center">
          {render(p)}
        </TableCell>
      ))}
    </TableRow>
  );
}

export function HighlightedNumberRow({
  label,
  products,
  valueFn,
  renderFn,
  mode,
  subtitle,
  renderExtra,
}: {
  label: string;
  products: Product[];
  valueFn: (p: Product) => number;
  renderFn: (v: number) => string;
  mode: 'higher-is-better' | 'lower-is-better';
  subtitle?: string;
  /** Conteúdo complementar sob o valor (ex.: preço histórico de 30 dias). */
  renderExtra?: (p: Product, index: number) => ReactNode;
}) {
  const values = products.map(valueFn);
  const highlights = useComparisonHighlight(values, mode);
  return (
    <TableRow>
      <TableCell className="sticky left-0 bg-muted/50 font-medium">
        <div>
          <div>{label}</div>
          {subtitle && (
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {subtitle}
            </div>
          )}
        </div>
      </TableCell>
      {products.map((p, idx) => (
        <TableCell
          key={`cell-${idx}`}
          className={cn('text-center', highlightClasses[highlights[idx]])}
        >
          <div className="flex items-center justify-center gap-1">
            {highlights[idx] === 'best' && <Crown className="h-3.5 w-3.5 text-success" />}
            <span
              className={cn(
                highlights[idx] === 'best'
                  ? 'font-semibold text-success'
                  : highlights[idx] === 'worst'
                    ? 'text-destructive'
                    : '',
              )}
            >
              {renderFn(values[idx])}
            </span>
            {highlights[idx] === 'worst' && <AlertTriangle className="h-3 w-3 text-destructive" />}
          </div>
          {renderExtra && <div className="mt-1">{renderExtra(p, idx)}</div>}
        </TableCell>
      ))}
    </TableRow>
  );
}
