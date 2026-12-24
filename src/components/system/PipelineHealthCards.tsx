/**
 * Cartões de saúde dos pipelines de dados da página de status: Medallion (Bronze → Prata → Ouro),
 * funil de produtos por fornecedor, raspagem por fornecedor (XBZ e Só Marcas) e automação do
 * catálogo (categoria e preço).
 */
import { AutomationStatsCard } from '@/components/system/AutomationStatsCard';
import { FunilProdutosCard } from '@/components/system/FunilProdutosCard';
import { MedallionPipelineCard } from '@/components/system/MedallionPipelineCard';
import { SupplierPipelineCard } from '@/components/system/SupplierPipelineCard';

export function PipelineHealthCards() {
  return (
    <>
      <MedallionPipelineCard />
      <FunilProdutosCard />
      <SupplierPipelineCard />
      <AutomationStatsCard />
    </>
  );
}
