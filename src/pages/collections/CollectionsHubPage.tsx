import { useSearchParams } from 'react-router-dom';
import CollectionsPage from '@/pages/collections/CollectionsPage';
import { B2bCollectionsTab } from '@/components/collections/B2bCollectionsTab';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

/** /colecoes: "Minhas coleções" (pessoais) e "Coleções Promo" (b2b_collections), via ?aba=promo. */
export default function CollectionsHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('aba') === 'promo' ? 'promo' : 'minhas';
  return (
    <>
      <div className="mx-auto w-full max-w-[1920px] px-3 pt-3 sm:px-4 lg:px-6 xl:px-8">
        <Tabs
          value={tab}
          onValueChange={(v) => setSearchParams(v === 'promo' ? { aba: 'promo' } : {})}
        >
          <TabsList aria-label="Tipo de coleção">
            <TabsTrigger value="minhas">Minhas coleções</TabsTrigger>
            <TabsTrigger value="promo">Coleções Promo</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {tab === 'promo' ? (
        <div className="mx-auto w-full max-w-[1920px] px-3 py-3 pb-24 sm:px-4 lg:px-6 xl:px-8">
          <B2bCollectionsTab />
        </div>
      ) : (
        <CollectionsPage />
      )}
    </>
  );
}
