/**
 * Cartões de saúde dos pipelines de dados da página de status: Medallion (Bronze → Prata → Ouro),
 * raspagem por fornecedor (XBZ e Só Marcas) e automação do catálogo (categoria e preço).
 */
import { AutomationStatsCard } from '@/components/system/AutomationStatsCard';
import { MedallionPipelineCard } from '@/components/system/MedallionPipelineCard';
import { SupplierPipelineCard } from '@/components/system/SupplierPipelineCard';

export function PipelineHealthCards() {
  return (
    <>
      <MedallionPipelineCard />
      <SupplierPipelineCard />
      <AutomationStatsCard />
    </>
  );
}
