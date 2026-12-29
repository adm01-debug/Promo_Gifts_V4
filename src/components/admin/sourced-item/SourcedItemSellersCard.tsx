/** `sourced_item_cost_sellers`: um interruptor por vendedor; tirar grava `allowed: false`. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { SOURCED_KEY } from '@/hooks/quotes/useSourcedItem';
import { fetchCostSellers, setCostSeller } from '@/lib/sourced-item/admin';
import { SourcedItemCardState } from './SourcedItemCardState';
import { useSecondFactorRetry } from './useSecondFactorRetry';

export function SourcedItemSellersCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [SOURCED_KEY, 'admin', 'sellers'],
    queryFn: fetchCostSellers,
  });
  const { busy, dialog, run } = useSecondFactorRetry();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Vendedores liberados para informar o valor</CardTitle>
        <CardDescription>
          Vale quando a regra está em "Só quem for liberado". Cada mudança fica na auditoria.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SourcedItemCardState query={query}>
          {(sellers) =>
            sellers.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum vendedor ativo encontrado.</p>
            ) : (
              <ul className="divide-y">
                {sellers.map((seller) => (
                  <li key={seller.userId} className="flex items-center justify-between gap-3 py-2">
                    <span className="text-sm">{seller.name}</span>
                    <Switch
                      checked={seller.allowed}
                      disabled={busy || !user}
                      aria-label={`Liberar ${seller.name}`}
                      onCheckedChange={(allowed) => {
                        if (!user) return;
                        run(async () => {
                          await setCostSeller(seller.userId, allowed, user.id);
                          await queryClient.invalidateQueries({ queryKey: [SOURCED_KEY] });
                          toast.success(allowed ? 'Vendedor liberado' : 'Liberação retirada');
                        }).catch(() => undefined);
                      }}
                    />
                  </li>
                ))}
              </ul>
            )
          }
        </SourcedItemCardState>
        {dialog}
      </CardContent>
    </Card>
  );
}
