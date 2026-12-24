import { useParams } from 'react-router-dom';
import { AlertTriangle, Clock, Package, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCurrency } from '@/lib/format';
import {
  useMarkKitViewed,
  usePublicKit,
  type PublicKitItem,
  type PublicKitPayload,
} from '@/hooks/kits/usePublicKit';

/**
 * Kit compartilhado por token — `/kit/:token`.
 *
 * Acessível sem login (rota em `public-routes`). Tudo vem de
 * `get_kit_public_by_token`, RPC anon-safe: estoque, dados do vendedor e
 * rascunho de personalização não chegam ao navegador. Não há ação de escrita
 * nesta tela — é apresentação, não aprovação (o aceite segue em
 * `/aprovacao/:token`).
 */
export default function PublicKitPage() {
  const { token } = useParams<{ token: string }>();
  const { data, isLoading, isError } = usePublicKit(token);
  // Registra a primeira abertura do link — é como o vendedor sabe que o
  // cliente viu o kit.
  useMarkKitViewed(token, Boolean(data));

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <InvalidLink
        title="Não foi possível abrir o kit"
        description="Ocorreu uma falha de conexão. Verifique sua internet e recarregue a página."
      />
    );
  }

  if (!data) {
    return (
      <InvalidLink
        title="Link inválido ou expirado"
        description="Este link de kit não existe mais ou passou do prazo de validade. Peça um novo link ao seu vendedor."
      />
    );
  }

  return <KitPortal payload={data} />;
}

function InvalidLink({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center">
      <AlertTriangle className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function KitPortal({ payload }: { payload: PublicKitPayload }) {
  const { token: t, kit } = payload;
  const itens = kit.items ?? [];
  const temPersonalizacao =
    typeof kit.personalization_price === 'number' && kit.personalization_price > 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          Proposta de kit personalizado
        </p>
        <h1 className="text-xl font-semibold">{kit.name || 'Kit personalizado'}</h1>
        {t.client_name && <p className="text-sm text-muted-foreground">Para {t.client_name}</p>}
        {kit.description && <p className="pt-1 text-sm text-muted-foreground">{kit.description}</p>}
        <div className="flex flex-wrap gap-2 pt-1">
          {t.expires_at && (
            <Badge variant="outline" className="gap-1">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Válido até {formatDate(t.expires_at)}
            </Badge>
          )}
          {typeof kit.kit_quantity === 'number' && kit.kit_quantity > 0 && (
            <Badge variant="secondary">
              {kit.kit_quantity} {kit.kit_quantity === 1 ? 'kit' : 'kits'}
            </Badge>
          )}
          {temPersonalizacao && (
            <Badge className="gap-1">
              <Sparkles className="h-3 w-3" aria-hidden="true" /> Com personalização
            </Badge>
          )}
        </div>
      </header>

      {kit.box && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Embalagem</CardTitle>
          </CardHeader>
          <CardContent className="flex gap-3">
            {kit.box.imageUrl && (
              <img
                src={kit.box.imageUrl}
                alt={kit.box.name ?? 'Embalagem do kit'}
                className="h-16 w-16 shrink-0 rounded-md border object-cover"
                loading="lazy"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{kit.box.name || 'Embalagem'}</p>
              <p className="text-xs text-muted-foreground">
                {[kit.box.boxType, kit.box.material].filter(Boolean).join(' · ') || '—'}
              </p>
              {medidasInternas(kit.box) && (
                <p className="text-xs text-muted-foreground">{medidasInternas(kit.box)}</p>
              )}
            </div>
            {typeof kit.box.price === 'number' && (
              <p className="shrink-0 text-sm font-medium">{formatCurrency(kit.box.price)}</p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            {itens.length === 1 ? '1 item' : `${itens.length} itens`}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {itens.length === 0 && (
            <p className="text-sm text-muted-foreground">Este kit ainda não possui itens.</p>
          )}
          {itens.map((item, i) => (
            <ItemLinha key={item.id ?? `item-${i}`} item={item} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Valores</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <Linha rotulo="Itens" valor={kit.items_price} />
          <Linha rotulo="Embalagem" valor={kit.box_price} />
          <Linha rotulo="Personalização" valor={kit.personalization_price} />
          {typeof kit.total_price === 'number' && (
            <div className="flex items-center justify-between border-t border-border/50 pt-2 text-base font-semibold">
              <span>Total do kit</span>
              <span>{formatCurrency(kit.total_price)}</span>
            </div>
          )}
        </CardContent>
      </Card>

      <p className="pb-4 text-center text-xs text-muted-foreground">
        Dúvidas sobre esta proposta? Responda ao seu vendedor pelo mesmo canal em que recebeu o
        link.
      </p>
    </div>
  );
}

function ItemLinha({ item }: { item: PublicKitItem }) {
  return (
    <div className="flex gap-3 border-b border-border/50 pb-3 last:border-0">
      {item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt={item.name ?? 'Item do kit'}
          className="h-14 w-14 shrink-0 rounded-md border object-cover"
          loading="lazy"
        />
      ) : (
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md border bg-muted/50">
          <Package className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.name || 'Item'}</p>
        <p className="text-xs text-muted-foreground">
          {[item.sku, item.category, item.material].filter(Boolean).join(' · ') || '—'}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {typeof item.quantity === 'number' && (
            <span className="text-xs text-muted-foreground">
              {item.quantity} {item.quantity === 1 ? 'unidade' : 'unidades'}
            </span>
          )}
          {item.allowsPersonalization && (
            <span className="text-xs text-muted-foreground">Personalizável</span>
          )}
          {item.isOptional && <span className="text-xs text-muted-foreground">Opcional</span>}
        </div>
      </div>
      {typeof item.price === 'number' && (
        <p className="shrink-0 text-sm font-medium">{formatCurrency(item.price)}</p>
      )}
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: number | null }) {
  if (typeof valor !== 'number') return null;
  return (
    <div className="flex items-center justify-between text-muted-foreground">
      <span>{rotulo}</span>
      <span>{formatCurrency(valor)}</span>
    </div>
  );
}

/** "20 × 15 × 8 cm" — só sai quando as três medidas existem. */
function medidasInternas(box: {
  internalWidth: number | null;
  internalHeight: number | null;
  internalDepth: number | null;
}): string | null {
  const { internalWidth: l, internalHeight: a, internalDepth: p } = box;
  if (typeof l !== 'number' || typeof a !== 'number' || typeof p !== 'number') return null;
  return `${l} × ${a} × ${p} cm (interno)`;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR');
}
