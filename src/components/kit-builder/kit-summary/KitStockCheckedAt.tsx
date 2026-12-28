import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface KitStockCheckedAtProps {
  /** Momento da última resposta de estoque; 0/ausente = ainda não houve. */
  checkedAt?: number;
  isRefreshing?: boolean;
  onRefresh?: () => Promise<unknown>;
}

/** Diz a idade do estoque mostrado e deixa conferir de novo sem sair da revisão. */
export function KitStockCheckedAt({ checkedAt, isRefreshing, onRefresh }: KitStockCheckedAtProps) {
  if (!checkedAt || !onRefresh) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground print:hidden">
      <span>
        Estoque conferido às{' '}
        {new Date(checkedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 gap-1.5 text-xs"
        disabled={isRefreshing}
        onClick={() => {
          onRefresh().catch(() => undefined);
        }}
      >
        <RefreshCw className={cn('h-3 w-3', isRefreshing && 'animate-spin')} />
        Atualizar estoque
      </Button>
    </div>
  );
}
