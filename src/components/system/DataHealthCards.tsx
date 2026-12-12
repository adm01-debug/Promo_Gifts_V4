/**
 * Cards de saúde do dado em /admin/status: pipeline Medallion + contrato público Gold↔front.
 *
 * Existe como componente próprio porque `SystemStatusPage.tsx` já está acima do limite de 500
 * linhas do `check-file-size-baseline` e não pode crescer: agrupar os dois cards aqui deixa a
 * página com o mesmo tamanho.
 */
import { MedallionPipelineCard } from '@/components/system/MedallionPipelineCard';
import { PublicContractCard } from '@/components/system/PublicContractCard';

export function DataHealthCards() {
  return (
    <>
      <MedallionPipelineCard />
      <PublicContractCard />
    </>
  );
}
