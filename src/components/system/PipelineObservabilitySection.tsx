/**
 * Bloco de observabilidade do pipeline em /admin/status: Medallion, histórico do health check,
 * bugs conhecidos e saúde da mídia do catálogo (imagens e vídeos).
 */
import { ImageCoverageTrendCard } from '@/components/system/ImageCoverageTrendCard';
import { ImageQualityCard, VideoHealthCard } from '@/components/system/MediaHealthCard';
import { MedallionPipelineCard } from '@/components/system/MedallionPipelineCard';
import { PipelineHealthHistoryCard } from '@/components/system/PipelineHealthHistoryCard';
import { PipelineKnownIssuesCard } from '@/components/system/PipelineKnownIssuesCard';
import { PublicContractCard } from '@/components/system/PublicContractCard';
import { SentryConfigCard } from '@/components/system/SentryConfigCard';

export function PipelineObservabilitySection() {
  return (
    <>
      <MedallionPipelineCard />
      <PipelineHealthHistoryCard />
      <PipelineKnownIssuesCard />
      <PublicContractCard />
      <SentryConfigCard />
      <div className="grid gap-4 lg:grid-cols-2">
        <ImageQualityCard />
        <VideoHealthCard />
      </div>
      <ImageCoverageTrendCard />
    </>
  );
}
