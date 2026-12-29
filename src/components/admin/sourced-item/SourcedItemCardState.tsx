/** Carregando, erro e banco sem a atualização: o mesmo nos três cartões. */
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface Props<T> {
  query: {
    data: T | null | undefined;
    isError: boolean;
    refetch: () => Promise<unknown>;
  };
  children: (data: T) => ReactNode;
}

export function SourcedItemCardState<T>({ query, children }: Props<T>) {
  if (query.isError) {
    return (
      <div role="alert" className="flex items-center gap-3 text-sm text-muted-foreground">
        Não foi possível carregar.
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            query.refetch().catch(() => undefined);
          }}
        >
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (query.data === undefined) return <Skeleton className="h-24" />;
  if (query.data === null) {
    return (
      <p className="text-sm text-muted-foreground">
        Ainda não disponível: o banco não recebeu a atualização do item fora do catálogo.
      </p>
    );
  }
  return <>{children(query.data)}</>;
}
