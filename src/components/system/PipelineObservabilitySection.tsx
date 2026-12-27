/**
 * Bloco de observabilidade do pipeline em /admin/status: Medallion, raspagem por fornecedor,
 * automação do catálogo, histórico do health check, bugs conhecidos e saúde da mídia.
 */
import { CiVitalityCard } from '@/components/system/CiVitalityCard';
import { ImageCoverageTrendCard } from '@/components/system/ImageCoverageTrendCard';
import { ImageQualityCard, VideoHealthCard } from '@/components/system/MediaHealthCard';
import { PipelineHealthCards } from '@/components/system/PipelineHealthCards';
import { PipelineHealthHistoryCard } from '@/components/system/PipelineHealthHistoryCard';
import { PipelineKnownIssuesCard } from '@/components/system/PipelineKnownIssuesCard';
import { PublicContractCard } from '@/components/system/PublicContractCard';
import { SentryConfigCard } from '@/components/system/SentryConfigCard';
import { SiteWatchCard } from '@/components/system/SiteWatchCard';

export function PipelineObservabilitySection() {
  return (
    <>
      <SiteWatchCard />
      {/* Medallion + raspagem por fornecedor (XBZ e Só Marcas) + automação do catálogo.
          Os dois últimos cartões existiam prontos e nenhuma tela os montava. */}
      <PipelineHealthCards />
      <PipelineHealthHistoryCard />
      {/* Vitalidade do Actions medida FORA do Actions (cron ci-vitality-monitor). */}
      <CiVitalityCard />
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
