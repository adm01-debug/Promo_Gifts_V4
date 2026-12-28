/**
 * Kit publico por token (/kit/:token).
 *
 * O link e gerado pelo vendedor na tela do kit e abre sem login. A montagem
 * (itens, caixa e precos) vem inteira de `get_kit_public_by_token`, que e a
 * unica leitura liberada para anon; token invalido, revogado ou expirado cai
 * no mesmo estado "link indisponivel", sem expor qual dos tres aconteceu.
 */
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Loader2 } from 'lucide-react';

interface KitPublicItem {
  id: string | null;
  name: string | null;
  sku: string | null;
  imageUrl: string | null;
  quantity: number | null;
  price: number | null;
}

interface KitPublicData {
  token: { status: string; expires_at: string | null; client_name: string | null };
  kit: {
    name: string | null;
    description: string | null;
    kit_quantity: number | null;
    total_price: number | null;
    items_price: number | null;
    box_price: number | null;
    personalization_price: number | null;
    box: { name: string | null; imageUrl: string | null } | null;
    items: KitPublicItem[];
  };
}

const brl = (value: number | null | undefined) =>
  typeof value === 'number'
    ? value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    : '—';

export default function KitPublicPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<KitPublicData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let vivo = true;
    const carregar = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      const { data: payload } = await supabase.rpc('get_kit_public_by_token', { _token: token });
      if (!vivo) return;
      setData((payload as KitPublicData | null) ?? null);
      setLoading(false);
    };
    void carregar();
    return () => {
      vivo = false;
    };
  }, [token]);

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Carregando" />
      </main>
    );
  }

  if (!data) {
    return (
      <main className="grid min-h-screen place-items-center bg-background p-6">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-semibold">Link indisponível</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Este kit expirou ou foi despublicado. Peça um link novo para quem enviou.
          </p>
        </div>
      </main>
    );
  }

  const { kit } = data;

  return (
    <main className="mx-auto min-h-screen max-w-3xl space-y-6 bg-background p-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Kit personalizado</p>
        <h1 className="text-2xl font-semibold">{kit.name ?? 'Kit'}</h1>
        {kit.description ? (
          <p className="text-sm text-muted-foreground">{kit.description}</p>
        ) : null}
        {data.token.client_name ? (
          <p className="text-sm text-muted-foreground">Para {data.token.client_name}</p>
        ) : null}
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Itens</h2>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {kit.box ? (
            <li className="flex items-center justify-between gap-4 p-3">
              <div>
                <p className="text-sm font-medium">{kit.box.name ?? 'Caixa'}</p>
                <p className="text-xs text-muted-foreground">Embalagem</p>
              </div>
              <span className="text-sm">{brl(kit.box_price)}</span>
            </li>
          ) : null}
          {kit.items.map((item) => (
            <li key={item.id ?? item.sku ?? item.name} className="flex items-center justify-between gap-4 p-3">
              <div>
                <p className="text-sm font-medium">{item.name ?? 'Item'}</p>
                <p className="text-xs text-muted-foreground">
                  {[item.sku, item.quantity ? `${item.quantity} un.` : null].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span className="text-sm">{brl(item.price)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-1 rounded-lg border border-border p-4">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Itens</span>
          <span>{brl(kit.items_price)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Embalagem</span>
          <span>{brl(kit.box_price)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Personalização</span>
          <span>{brl(kit.personalization_price)}</span>
        </div>
        <div className="mt-2 flex justify-between border-t border-border pt-2 text-base font-semibold">
          <span>Total{kit.kit_quantity ? ` (${kit.kit_quantity} kits)` : ''}</span>
          <span>{brl(kit.total_price)}</span>
        </div>
      </section>
    </main>
  );
}
