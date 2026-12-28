import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Clock,
  Palette,
  Settings,
  DollarSign,
  FolderOpen,
  Layers,
  Package,
  Stamp,
} from 'lucide-react';
import { EngravingHealthHeader } from '@/components/engraving/EngravingHealthHeader';
import { TechniquesPanel } from '@/components/engraving/TechniquesPanel';
import { PricingPanel } from '@/components/engraving/PricingPanel';
import { OfficialPriceTablesPanel } from '@/components/engraving/OfficialPriceTablesPanel';
import { EngravingLeadTimesPanel } from '@/components/engraving/EngravingLeadTimesPanel';
import { SupplierEngravingPanel } from '@/components/engraving/SupplierEngravingPanel';
import { ProductGroupsManager } from '@/components/admin/ProductGroupsManager';
import { GroupPersonalizationManager } from '@/components/admin/GroupPersonalizationManager';
import { ProductPersonalizationManager } from '@/components/admin/personalization-manager';
import { TechniquesManager } from '@/components/admin/TechniquesManager';
import { PageSEO } from '@/components/seo/PageSEO';

export function EngravingRegistrationContent() {
  const [activeTab, setActiveTab] = useState('techniques');

  return (
    <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-3 px-3 py-3 pb-24 sm:space-y-4 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
      <PageSEO
        title="Cadastro de Gravações"
        description="Cadastre técnicas de gravação e personalização."
        path="/gravacoes"
        noIndex
      />
      <EngravingHealthHeader />
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full max-w-5xl grid-cols-8">
          <TabsTrigger value="techniques" className="flex items-center gap-2">
            <Settings className="h-4 w-4" />
            <span className="hidden sm:inline">Técnicas</span>
          </TabsTrigger>
          <TabsTrigger value="pricing" className="flex items-center gap-2">
            <DollarSign className="h-4 w-4" />
            <span className="hidden sm:inline">Preços</span>
          </TabsTrigger>
          <TabsTrigger value="lead-times" className="flex items-center gap-2">
            <Clock className="h-4 w-4" />
            <span className="hidden sm:inline">Prazos</span>
          </TabsTrigger>
          <TabsTrigger value="supplier-engraving" className="flex items-center gap-2">
            <Stamp className="h-4 w-4" />
            <span className="sr-only sm:not-sr-only sm:truncate">Gravação do fornecedor</span>
          </TabsTrigger>
          <TabsTrigger value="groups" className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4" />
            <span className="hidden sm:inline">Grupos</span>
          </TabsTrigger>
          <TabsTrigger value="group-rules" className="flex items-center gap-2">
            <Layers className="h-4 w-4" />
            <span className="hidden sm:inline">Regras</span>
          </TabsTrigger>
          <TabsTrigger value="products" className="flex items-center gap-2">
            <Package className="h-4 w-4" />
            <span className="hidden sm:inline">Por Produto</span>
          </TabsTrigger>
          <TabsTrigger value="manage" className="flex items-center gap-2">
            <Palette className="h-4 w-4" />
            <span className="hidden sm:inline">Cadastro</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="techniques">
          <TechniquesPanel />
        </TabsContent>

        <TabsContent value="pricing" className="space-y-4">
          <OfficialPriceTablesPanel />
          <PricingPanel />
        </TabsContent>

        <TabsContent value="lead-times">
          <EngravingLeadTimesPanel />
        </TabsContent>

        <TabsContent value="supplier-engraving">
          <SupplierEngravingPanel />
        </TabsContent>

        <TabsContent value="groups">
          <ProductGroupsManager />
        </TabsContent>

        <TabsContent value="group-rules">
          <GroupPersonalizationManager />
        </TabsContent>

        <TabsContent value="products">
          <ProductPersonalizationManager />
        </TabsContent>

        <TabsContent value="manage">
          <TechniquesManager />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// Default export removed — only EngravingRegistrationContent is used (via AdminCadastrosPage)
