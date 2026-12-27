/**
 * Admin: faixas de desconto por quantidade de kit. Rota restrita a dev, admin e
 * gestor, que são os papéis que o banco deixa gravar.
 */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Pencil, Percent, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { KitDiscountPreview } from '@/components/admin/kit-discounts/KitDiscountPreview';
import { KitDiscountTierDialog } from '@/components/admin/kit-discounts/KitDiscountTierDialog';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import {
  KIT_DISCOUNT_QUERY_KEY,
  useKitDiscountSettings,
} from '@/hooks/kit-builder/useKitQuantityDiscount';
import { formatIsoDate, todayInSaoPaulo } from '@/lib/lead-time/formatDate';
import {
  findOverlappingTier,
  isTierInForce,
  KIT_TYPE_OPTIONS,
  type KitDiscountTier,
} from '@/lib/kit-builder/quantity-discount';
import { saveKitDiscountTiers } from '@/lib/kit-builder/quantity-discount-api';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { newRequestId } from '@/lib/telemetry/requestId';

const scopeLabel = (tier: KitDiscountTier) =>
  tier.kit_type === null
    ? 'Todos os kits'
    : `Kit ${KIT_TYPE_OPTIONS.find((o) => o.value === tier.kit_type)?.label.toLowerCase()}`;

function periodLabel(tier: KitDiscountTier): string {
  if (!tier.valid_from && !tier.valid_until) return 'sem prazo de validade';
  const from = tier.valid_from ? `de ${formatIsoDate(tier.valid_from)}` : '';
  const until = tier.valid_until ? `até ${formatIsoDate(tier.valid_until)}` : '';
  return `${from} ${until}`.trim();
}

function statusLabel(tier: KitDiscountTier, today: string): string {
  if (!tier.active) return 'Desativada';
  if (isTierInForce(tier, today)) return 'Valendo';
  return tier.valid_until && tier.valid_until < today ? 'Vencida' : 'Agendada';
}

export default function KitQuantityDiscountsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const settings = useKitDiscountSettings();
  const [editing, setEditing] = useState<KitDiscountTier | null>(null);
  const today = todayInSaoPaulo();
  const tiers = [...(settings.data?.tiers ?? [])].sort(
    (a, b) => scopeLabel(a).localeCompare(scopeLabel(b)) || a.min_quantity - b.min_quantity,
  );

  const save = useMutation({
    mutationFn: async (next: KitDiscountTier[]) => {
      await saveKitDiscountTiers(next, settings.data?.updatedAt ?? null, user?.id ?? '');
    },
    onSuccess: () => {
      toast.success('Faixas de desconto salvas');
      setEditing(null);
    },
    onError: (error) =>
      toast.error('Não foi possível salvar as faixas', { description: sanitizeError(error) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KIT_DISCOUNT_QUERY_KEY }),
  });

  const upsert = (tier: KitDiscountTier) =>
    save.mutate(
      tiers.some((t) => t.id === tier.id)
        ? tiers.map((t) => (t.id === tier.id ? tier : t))
        : [...tiers, tier],
    );

  const toggle = (tier: KitDiscountTier) => {
    const next = { ...tier, active: !tier.active };
    if (findOverlappingTier(tiers, next)) {
      toast.error('Há outra faixa ativa com essa quantidade no mesmo período.');
      return;
    }
    upsert(next);
  };

  return (
    <>
      <PageSEO
        title="Desconto por quantidade de kit"
        description="Faixas de desconto por quantidade de kits."
        path="/admin/desconto-kits"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1200px] animate-fade-in space-y-4 px-3 py-4 pb-24 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1
              data-testid="page-title-kit-discounts"
              className="flex items-center gap-2 font-display text-3xl font-bold tracking-tight"
            >
              <Percent className="h-7 w-7 text-primary" /> Desconto por quantidade de kit
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              A faixa de um tipo de kit vale sobre a geral. O{' '}
              <Link to="/admin/limites-desconto" className="font-medium text-primary underline">
                limite de desconto de cada vendedor
              </Link>{' '}
              continua valendo: quem tem limite menor que a faixa recebe só o limite dele.
            </p>
          </div>
          <Button
            className="gap-2"
            disabled={!settings.data}
            onClick={() =>
              setEditing({
                id: newRequestId(),
                kit_type: null,
                min_quantity: 0,
                percent: 0,
                active: true,
                valid_from: null,
                valid_until: null,
              })
            }
          >
            <Plus className="h-4 w-4" /> Nova faixa
          </Button>
        </div>

        {settings.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : settings.isError ? (
          <Card>
            <CardContent className="space-y-3 py-8 text-center">
              <p role="alert" className="text-sm text-destructive">
                Não foi possível carregar as faixas.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void settings.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </CardContent>
          </Card>
        ) : tiers.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              Nenhuma faixa cadastrada: nenhum kit recebe desconto por quantidade.
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <Table aria-label="Faixas de desconto">
                <TableHeader>
                  <TableRow>
                    <TableHead>Vale para</TableHead>
                    <TableHead className="text-right">A partir de</TableHead>
                    <TableHead className="text-right">Desconto</TableHead>
                    <TableHead>Vigência</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tiers.map((tier) => (
                    <TableRow key={tier.id}>
                      <TableCell>{scopeLabel(tier)}</TableCell>
                      <TableCell className="text-right">{tier.min_quantity} kits</TableCell>
                      <TableCell className="text-right">{tier.percent}%</TableCell>
                      <TableCell className="text-sm">{periodLabel(tier)}</TableCell>
                      <TableCell>
                        <Badge variant={isTierInForce(tier, today) ? 'default' : 'outline'}>
                          {statusLabel(tier, today)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-2">
                          <Switch
                            checked={tier.active}
                            disabled={save.isPending}
                            onCheckedChange={() => toggle(tier)}
                            aria-label={`${tier.active ? 'Desativar' : 'Ativar'} faixa de ${tier.min_quantity} kits`}
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar faixa de ${tier.min_quantity} kits`}
                            onClick={() => setEditing(tier)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {settings.data && <KitDiscountPreview tiers={tiers} today={today} />}

        {editing && (
          <KitDiscountTierDialog
            initial={editing}
            tiers={tiers}
            saving={save.isPending}
            onSave={upsert}
            onClose={() => setEditing(null)}
          />
        )}
      </div>
    </>
  );
}
