/**
 * Admin: item fora do catálogo (chave geral, quem informa o valor e regras).
 *
 * Rota: /admin/item-fora-do-catalogo (só administrador).
 */
import { PackagePlus } from 'lucide-react';
import { SourcedItemRulesCard } from '@/components/admin/sourced-item/SourcedItemRulesCard';
import { SourcedItemSellersCard } from '@/components/admin/sourced-item/SourcedItemSellersCard';
import { SourcedItemSwitchCard } from '@/components/admin/sourced-item/SourcedItemSwitchCard';
import { PageSEO } from '@/components/seo/PageSEO';

export default function AdminSourcedItemPage() {
  return (
    <>
      <PageSEO
        title="Item fora do catálogo | Admin"
        description="Ligue o item fora do catálogo, libere vendedores e ajuste as regras."
        path="/admin/item-fora-do-catalogo"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-4 px-3 py-3 pb-24 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3">
            <PackagePlus className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1
              data-testid="page-title-sourced-item"
              className="font-display text-3xl font-bold tracking-tight"
            >
              Item fora do catálogo
            </h1>
            <p className="text-muted-foreground">
              O vendedor pede um item que não temos; o sistema calcula o preço pelo valor do
              fornecedor.
            </p>
          </div>
        </div>
        <SourcedItemSwitchCard />
        <SourcedItemRulesCard />
        <SourcedItemSellersCard />
      </div>
    </>
  );
}
