/**
 * KitStockForecastCard — sugere data ideal de fechamento do kit
 * com base nas previsões de reposição dos itens em deficit.
 */
import { parseISO } from 'date-fns';
import { Link } from 'react-router-dom';
import { CalendarClock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useKitStockForecast } from '@/hooks/kit-builder';
import type { KitItem } from '@/lib/kit-builder';

interface Props {
  items: KitItem[];
  kitQuantity: number;
}

export function KitStockForecastCard({ items, kitQuantity }: Props) {
  const { data, isLoading } = useKitStockForecast(items, kitQuantity);

  if (isLoading || !data) return null;

  if (data.ready) {
    return (
      <Card className="border-success/50 bg-success/5">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Estoque</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-3 pb-4 pt-0">
          <CheckCircle2 className="h-5 w-5 text-success" />
          <div className="text-sm">
            <p className="font-medium text-success">
              Estoque suficiente para {kitQuantity} {kitQuantity === 1 ? 'kit' : 'kits'}
            </p>
            <p className="text-xs text-muted-foreground">
              Todos os itens dispon\u00edveis na quantidade necess\u00e1ria.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const formatDate = (iso: string | null) => {
    if (!iso) return '—';
    return parseISO(iso).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  return (
    <Card className="border-warning/50">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <CalendarClock className="h-4 w-4 text-warning" />
          Previsão de Fechamento
          {data.idealClosingDate && (
            <Badge variant="outline" className="ml-auto">
              {formatDate(data.idealClosingDate)}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-sm font-medium text-destructive">
          Falta estoque para {kitQuantity} {kitQuantity === 1 ? 'kit' : 'kits'}
        </p>
        {data.idealClosingDate ? (
          <p className="text-xs text-muted-foreground">
            Data ideal de fechamento considera reposição prevista + buffer de {data.bufferDays}{' '}
            dias.
          </p>
        ) : (
          <p className="flex items-center gap-1 text-xs text-destructive">
            <AlertTriangle className="h-3 w-3" /> Sem previsão de reposição para itens em deficit.
          </p>
        )}
        <ul className="space-y-1">
          {data.itemsAtRisk.map((it) => (
            <li
              key={it.itemId}
              className="flex items-center justify-between rounded bg-muted/40 px-2 py-1 text-xs"
            >
              <Link to={`/produto/${it.itemId}`} className="flex-1 truncate underline-offset-2 hover:underline">
                {it.itemName}
              </Link>
              <span className="ml-2 font-medium text-destructive">−{it.deficit}</span>
              <span className="ml-2 text-muted-foreground">→ {formatDate(it.nextEntryDate)}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
