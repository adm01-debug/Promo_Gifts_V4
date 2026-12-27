import type { BatchMockupResult } from '@/hooks/mockup/mockupGeneratorModel';

/** Grade "Todas as áreas" do lote, anexa ao preview. */
export function MockupBatchGrid({ mockups }: { mockups: BatchMockupResult[] }) {
  if (mockups.length <= 1) return null;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-muted-foreground">Todas as áreas ({mockups.length})</p>
      <div className="grid grid-cols-2 gap-2">
        {mockups.map((batch, idx) => (
          <div
            key={batch.areaId ?? idx}
            className="overflow-hidden rounded-lg border border-border/30 bg-card"
          >
            <img
              src={batch.url}
              alt={batch.areaName}
              className="aspect-square w-full object-contain"
              loading="lazy"
            />
            <div className="p-2 text-center">
              <p className="truncate text-[10px] font-medium">{batch.areaName}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
