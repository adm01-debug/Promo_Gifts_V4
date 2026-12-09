/**
 * CompatiblePackagingsList — "Embalagens compatíveis": caixas vendidas à parte
 * que servem ao produto (fn_find_compatible_packagings). Mostra selo
 * Recomendada, mesma fornecedora, ajuste (Justa/Boa/Folgada), folga em mm e o
 * preço de venda; nunca o custo.
 */
import { Link } from 'react-router-dom';
import { AlertCircle, Boxes } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import {
  FIT_RATING_LABEL,
  useCompatiblePackagings,
  type CompatiblePackaging,
  type FitRating,
} from '@/hooks/products/useCompatiblePackagings';

interface Props {
  productId: string;
  limit?: number;
  /** Desliga a busca enquanto o modal/aba esta fechado. */
  enabled?: boolean;
}

const BRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const isFitRating = (rating: string): rating is FitRating => rating in FIT_RATING_LABEL;

export function fitLabel(rating: string | null): string | null {
  return rating && isFitRating(rating) ? FIT_RATING_LABEL[rating] : null;
export function fitLabel(rating: string | null): string | null {
  return rating && rating in FIT_RATING_LABEL ? FIT_RATING_LABEL[rating as FitRating] : null;
}

function Row({ item }: { item: CompatiblePackaging }) {
  const fit = fitLabel(item.fit_rating);
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/50 bg-secondary/30 p-2.5"
      data-testid="embalagem-compativel"
    >
      <div className="min-w-0 space-y-1">
        <p className="truncate text-sm font-medium text-foreground">
          {item.name ?? 'Embalagem'}
          {item.sku && <span className="ml-1.5 text-xs text-muted-foreground">{item.sku}</span>}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {item.recommended && <Badge className="text-[10px]">Recomendada</Badge>}
          {item.same_supplier && (
            <Badge variant="outline" className="text-[10px]">
              Mesma fornecedora
            </Badge>
          )}
          {fit && (
            <Badge variant="secondary" className="text-[10px]">
              Ajuste: {fit}
              {typeof item.gap_min_mm === 'number' &&
                ` · folga ${item.gap_min_mm.toLocaleString('pt-BR')} mm`}
            </Badge>
          )}
        </div>
      </div>
      {typeof item.price === 'number' && (
        <span className="text-sm font-semibold text-foreground">{BRL(item.price)}</span>
      )}
    </li>
  );
}

export function CompatiblePackagingsList({ productId, limit = 10, enabled = true }: Props) {
  const { isAuthenticated, isAdmin } = useAuth();
  const query = useCompatiblePackagings(productId, { limit, enabled: enabled && isAuthenticated });

  if (!enabled) return null;

  return (
    <div className="space-y-2" data-testid="embalagens-compativeis">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Boxes className="h-4 w-4 text-info" aria-hidden />
        Embalagens compatíveis
      </div>

      {query.isLoading && (
        <div className="space-y-2" data-testid="embalagens-compativeis-loading">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}

      {query.isError && (
        <div
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3"
          role="alert"
          data-testid="embalagens-compativeis-erro"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Não foi possível carregar a lista de embalagens compatíveis.
              Não foi possível carregar as embalagens compatíveis.
            </p>
            <Button size="sm" variant="outline" onClick={() => query.refetch()}>
              Tentar de novo
            </Button>
          </div>
        </div>
      )}

      {query.data?.length === 0 && (
        <p className="text-xs text-muted-foreground" data-testid="embalagens-compativeis-vazio">
          Sem caixa compatível cadastrada.
          {isAdmin && (
            <>
              {' '}
              <Link to="/admin/embalagens" className="underline">
                Ver lacunas de embalagem
              </Link>
            </>
          )}
        </p>
      )}

      {!!query.data?.length && (
        <ul className="space-y-1.5">
          {query.data.map((item) => (
            <Row key={item.packaging_id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}
