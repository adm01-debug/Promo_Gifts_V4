import { AlertCircle } from 'lucide-react';

/**
 * A query de carrinhos falhou (REST fora, 503, rede). Sem este banner a lista
 * vazia seria lida como "nenhum carrinho aberto", escondendo a falha do
 * vendedor. `data-testid` = contrato e2e (e2e/fixtures/selectors.ts).
 */
export function CartsLoadErrorBanner() {
  return (
    <div
      role="alert"
      data-testid="app-error-banner"
      className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm"
    >
      <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 text-destructive" />
      <div className="space-y-1">
        <p className="font-medium text-foreground">Nao foi possivel carregar seus carrinhos</p>
        <p className="text-muted-foreground">
          A conexao com o servidor falhou. Os carrinhos continuam salvos - tente recarregar a
          pagina em instantes.
        </p>
      </div>
    </div>
  );
}
