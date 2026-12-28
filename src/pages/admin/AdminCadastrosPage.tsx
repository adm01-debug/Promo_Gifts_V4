import { Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageSEO } from '@/components/seo/PageSEO';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Boxes,
  Building2,
  Package,
  Palette,
  FolderOpen,
  FolderTree,
  Truck,
  Tags,
  Sparkles,
  ClipboardCheck,
  Camera,
  BookOpen,
  Leaf,
  ListTree,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { lazyWithRetry } from '@/lib/lazyWithRetry';

const ProductsManager = lazyWithRetry(() =>
  import('@/components/admin/ProductsManager').then((m) => ({ default: m.ProductsManager })),
);
const SuppliersManager = lazyWithRetry(() =>
  import('@/components/admin/suppliers-manager').then((m) => ({ default: m.SuppliersManager })),
);
const ShippingBoxesManager = lazyWithRetry(() =>
  import('@/components/admin/shipping-boxes').then((m) => ({ default: m.ShippingBoxesManager })),
);
const FreightReadinessReport = lazyWithRetry(() =>
  import('@/components/admin/freight').then((m) => ({ default: m.FreightReadinessReport })),
);
const EngravingRegistrationContent = lazyWithRetry(() =>
  import('@/pages/tools/EngravingRegistrationPage').then((m) => ({
    default: m.EngravingRegistrationContent,
  })),
);

const EcoMaterialsManager = lazyWithRetry(() =>
  import('@/components/admin/eco-materials').then((m) => ({ default: m.EcoMaterialsManager })),
);
const AttributesManager = lazyWithRetry(() =>
  import('@/components/admin/attributes-manager').then((m) => ({
    default: m.AttributesManager,
  })),
);

const BadgesManager = lazyWithRetry(() =>
  import('@/components/admin/badges-manager').then((m) => ({ default: m.BadgesManager })),
);

const ProductVisualSearchPanel = lazyWithRetry(() =>
  import('@/components/admin/ProductVisualSearchPanel').then((m) => ({
    default: m.ProductVisualSearchPanel,
  })),
);
const SupplierPropertyMappingsCard = lazyWithRetry(() =>
  import('@/components/admin/products/SupplierPropertyMappingsCard').then((m) => ({
    default: m.SupplierPropertyMappingsCard,
  })),
);
const CatalogQualityPanel = lazyWithRetry(() =>
  import('@/components/admin/products/CatalogQualityPanel').then((m) => ({
    default: m.CatalogQualityPanel,
  })),
);

const NotebookSpecsPanel = lazyWithRetry(() =>
  import('@/components/admin/products/NotebookSpecsPanel').then((m) => ({
    default: m.NotebookSpecsPanel,
  })),
);

const CategoriesManager = lazyWithRetry(() =>
  import('@/components/admin/categories-manager').then((m) => ({ default: m.CategoriesManager })),
);

const CategoryConfigManager = lazyWithRetry(() =>
  import('@/components/admin/categories-manager').then((m) => ({
    default: m.CategoryConfigManager,
  })),
);

const RamosAtividadeManager = lazyWithRetry(() =>
  import('@/components/admin/ramos-atividade').then((m) => ({
    default: m.RamosAtividadeManager,
  })),
);

const ClassificationAuditManager = lazyWithRetry(() =>
  import('@/components/admin/classification-audit').then((m) => ({
    default: m.ClassificationAuditManager,
  })),
);

function TabFallback() {
  return (
    <div className="space-y-4 p-4">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

const TABS = [
  { value: 'products', label: 'Produtos', Icon: Package },
  { value: 'suppliers', label: 'Fornecedores', Icon: Truck },
  { value: 'caixas', label: 'Caixas de transporte', Icon: Boxes },
  { value: 'categorias', label: 'Categorias', Icon: FolderTree },
  { value: 'ramos', label: 'Ramos de atividade', Icon: Building2 },
  { value: 'classificacao', label: 'Classificação', Icon: Sparkles },
  { value: 'personalizacao', label: 'Personalização', Icon: Palette },
  { value: 'badges', label: 'Badges', Icon: Tags },
  { value: 'eco-materials', label: 'Materiais ecológicos', Icon: Leaf },
  { value: 'atributos', label: 'Atributos', Icon: ListTree },
  { value: 'qualidade', label: 'Qualidade', Icon: ClipboardCheck },
  { value: 'cadernos', label: 'Cadernos', Icon: BookOpen },
  { value: 'busca-foto', label: 'Busca por foto', Icon: Camera },
] as const;

export default function AdminCadastrosPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab = TABS.some((tab) => tab.value === tabParam) ? tabParam : 'products';

  const handleTabChange = (value: string) => {
    setSearchParams({ tab: value }, { replace: true });
  };

  return (
    <>
      <PageSEO
        title="Cadastros"
        description="Gerencie produtos, fornecedores e técnicas de personalização."
        path="/admin/cadastros"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-3 px-3 py-3 pb-24 sm:space-y-4 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3">
            <FolderOpen className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1
              data-testid="page-title-cadastros"
              className="font-display text-3xl font-bold tracking-tight"
            >
              Cadastros
            </h1>
            <p className="text-muted-foreground">
              Gerencie produtos, fornecedores e técnicas de personalização
            </p>
          </div>
        </div>

        <Tabs value={activeTab ?? undefined} onValueChange={handleTabChange} className="space-y-4">
          {/* No celular as últimas abas rolam na horizontal */}
          <TabsList className="flex max-w-full justify-start overflow-x-auto">
            {TABS.map(({ value, label, Icon }) => (
              <TabsTrigger key={value} value={value} className="gap-2">
                <Icon className="h-4 w-4" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="products">
            <Suspense fallback={<TabFallback />}>
              <ProductsManager />
            </Suspense>
          </TabsContent>

          <TabsContent value="suppliers">
            <Suspense fallback={<TabFallback />}>
              <SuppliersManager />
            </Suspense>
          </TabsContent>

          <TabsContent value="caixas">
            <Tabs defaultValue="caixas-lista" className="space-y-4">
              <TabsList>
                <TabsTrigger value="caixas-lista">Caixas</TabsTrigger>
                <TabsTrigger value="sem-dados-frete">Produtos sem dados de frete</TabsTrigger>
              </TabsList>
              <TabsContent value="caixas-lista">
                <Suspense fallback={<TabFallback />}>
                  <ShippingBoxesManager />
                </Suspense>
              </TabsContent>
              <TabsContent value="sem-dados-frete">
                <Suspense fallback={<TabFallback />}>
                  <FreightReadinessReport />
                </Suspense>
              </TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="categorias">
            <Suspense fallback={<TabFallback />}>
              <div className="space-y-6">
                <CategoriesManager />
                <CategoryConfigManager />
              </div>
            </Suspense>
          </TabsContent>

          <TabsContent value="ramos">
            <Suspense fallback={<TabFallback />}>
              <RamosAtividadeManager />
            </Suspense>
          </TabsContent>

          <TabsContent value="classificacao">
            <Suspense fallback={<TabFallback />}>
              <ClassificationAuditManager />
            </Suspense>
          </TabsContent>

          <TabsContent value="personalizacao">
            <Suspense fallback={<TabFallback />}>
              <EngravingRegistrationContent />
            </Suspense>
          </TabsContent>

          <TabsContent value="badges">
            <Suspense fallback={<TabFallback />}>
              <BadgesManager />
            </Suspense>
          </TabsContent>

          <TabsContent value="eco-materials">
            <Suspense fallback={<TabFallback />}>
              <EcoMaterialsManager />
            </Suspense>
          </TabsContent>

          <TabsContent value="atributos">
            <Suspense fallback={<TabFallback />}>
              <AttributesManager />
            </Suspense>
          </TabsContent>

          <TabsContent value="qualidade">
            <Suspense fallback={<TabFallback />}>
              <div className="space-y-4">
                <CatalogQualityPanel />
                <SupplierPropertyMappingsCard />
              </div>
            </Suspense>
          </TabsContent>

          <TabsContent value="cadernos">
            <Suspense fallback={<TabFallback />}>
              <NotebookSpecsPanel />
            </Suspense>
          </TabsContent>

          <TabsContent value="busca-foto">
            <Suspense fallback={<TabFallback />}>
              <ProductVisualSearchPanel />
            </Suspense>
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
