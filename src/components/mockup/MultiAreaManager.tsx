import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Layers, ChevronDown, ChevronUp, Copy, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible';
import { Clickable } from '@/components/shared/Clickable';
import { AreaCard } from './AreaCard';

export interface PersonalizationArea {
  id: string;
  name: string;
  positionX: number;
  positionY: number;
  logoWidth: number;
  logoHeight: number;
  logoRotation?: number;
  logoScale?: number;
  logoPreview: string | null;
  /** Recebeu a logo de outra área e o tamanho ainda não foi conferido. */
  needsSizeCheck?: boolean;
  /** File handle for the logo (used during upload, before persistence). */
  logoFile?: File | null;
  /** Vista própria da área; `base` é a foto da seleção em que ela foi escolhida. */
  photo?: { url: string; base: string };
  // ─── Metadata vinda do RPC fn_get_product_customization_options ───
  /** Largura máxima de gravação na área (cm) */
  maxWidthCm?: number | null;
  /** Altura máxima de gravação na área (cm) */
  maxHeightCm?: number | null;
  /** Máximo de cores suportadas na área */
  maxColors?: number | null;
  /** Se a área aceita gravação em superfície curva */
  isCurved?: boolean;
  /** Quantas técnicas estão disponíveis para esta área */
  techniquesAvailable?: number;
}

interface MultiAreaManagerProps {
  areas: PersonalizationArea[];
  activeAreaId: string | null;
  onAreasChange: (areas: PersonalizationArea[]) => void;
  onActiveAreaChange: (areaId: string | null) => void;
  /** Resolve `false` quando o arquivo é recusado na validação. */
  onLogoUpload: (areaId: string, file: File) => Promise<boolean>;
  onLogoRemove?: (areaId: string) => void;
  /** Erro por id de área do último lote; a área ganha botão para regerar só ela. */
  areaErrors?: Record<string, string>;
  retryingAreaIds?: string[];
  onRetryArea?: (areaId: string) => void;
  productLocations?: { code: string; name: string; order: number }[] | null;
}

export function MultiAreaManager({
  areas,
  activeAreaId,
  onAreasChange,
  onActiveAreaChange,
  onLogoUpload,
  onLogoRemove,
  areaErrors,
  retryingAreaIds,
  onRetryArea,
}: MultiAreaManagerProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const activeAreaHasLogo = areas.find((a) => a.id === activeAreaId)?.logoPreview;

  const applyLogoToAllAreas = () => {
    const activeArea = areas.find((a) => a.id === activeAreaId);
    if (!activeArea?.logoPreview) {
      toast.error('Selecione uma área com logo primeiro');
      return;
    }
    onAreasChange(
      areas.map((a) => ({
        ...a,
        logoPreview: activeArea.logoPreview,
        logoFile: activeArea.logoFile ?? null,
        // Só a marca é copiada: tamanho e técnica de cada área continuam os dela.
        needsSizeCheck:
          a.id !== activeArea.id && a.logoPreview !== activeArea.logoPreview
            ? true
            : a.needsSizeCheck,
      })),
    );
    toast.success(`Logo aplicado em ${areas.length} áreas`);
  };

  return (
    <Card
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
      }}
      onDrop={async (e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        // SVG excluded: the generate-mockup edge function rejects SVGs (assertNotSvg),
        // so accepting them here would succeed at upload but fail at generation — confusing UX.
        const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
        const MAX_SIZE_BYTES = 10 * 1024 * 1024;
        if (!ALLOWED_TYPES.includes(file.type)) {
          toast.error('Formato não suportado. Use JPG, PNG ou WebP.');
          return;
        }
        if (file.size > MAX_SIZE_BYTES) {
          toast.error('Arquivo muito grande. Tamanho máximo: 10 MB.');
          return;
        }
        const targetAreaId = activeAreaId || areas[0]?.id;
        if (!targetAreaId) return;
        // O sink valida de forma assíncrona (magic number): só avisa de sucesso
        // depois que ele aceitar o arquivo, senão a mensagem mente.
        const applied = await onLogoUpload(targetAreaId, file);
        if (!applied) return;
        toast.success(
          `Logo aplicado na área "${areas.find((a) => a.id === targetAreaId)?.name || 'ativa'}"`,
        );
      }}
      className={cn(
        'border-border/30 transition-all duration-200',
        isDraggingOver && 'border-primary bg-primary/5 ring-2 ring-primary',
      )}
    >
      <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
        <CardHeader className="pb-3">
          <Clickable
            onClick={() => setIsExpanded((open) => !open)}
            isExpanded={isExpanded}
            className="flex items-center justify-between rounded-sm hover:opacity-80"
          >
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle className="text-base">Áreas de Personalização</CardTitle>
              <Badge variant="secondary" className="text-xs">
                {areas.length} {areas.length === 1 ? 'área' : 'áreas'}
              </Badge>
            </div>
            {isExpanded ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            )}
          </Clickable>
          <CardDescription className="text-xs">
            {isDraggingOver
              ? '🎯 Solte a imagem para aplicar como logo'
              : areas.some((a) => a.maxWidthCm != null || a.techniquesAvailable != null)
                ? `${areas.length} ${areas.length === 1 ? 'área oficial do produto' : 'áreas oficiais do produto'}`
                : `${areas.length} ${areas.length === 1 ? 'local configurado' : 'locais configurados'} para este produto`}
          </CardDescription>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="space-y-3 pt-0">
            {/* Areas list — read-only, no add/remove */}
            <div className="space-y-2">
              {areas.map((area, index) => (
                <AreaCard
                  key={area.id}
                  area={area}
                  index={index}
                  isActive={activeAreaId === area.id}
                  isReadOnly
                  canRemove={false}
                  onSelect={() => {
                    onActiveAreaChange(area.id);
                    if (!area.needsSizeCheck) return;
                    onAreasChange(
                      areas.map((a) => (a.id === area.id ? { ...a, needsSizeCheck: false } : a)),
                    );
                  }}
                  onNameChange={() => {}}
                  onLogoUpload={(file) => onLogoUpload(area.id, file)}
                  onLogoRemove={() => {
                    const updated = areas.map((a) =>
                      a.id === area.id ? { ...a, logoPreview: null, logoFile: null } : a,
                    );
                    onAreasChange(updated);
                    onLogoRemove?.(area.id);
                  }}
                  onRemove={() => {}}
                />
              ))}
            </div>

            {areas
              .filter((a) => areaErrors?.[a.id])
              .map((area) => (
                <div
                  key={area.id}
                  role="alert"
                  className="flex items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1.5 text-xs text-destructive"
                >
                  <span>
                    {area.name}: {areaErrors?.[area.id]}
                  </span>
                  {onRetryArea && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={retryingAreaIds?.includes(area.id)}
                      onClick={() => onRetryArea(area.id)}
                    >
                      <RefreshCw
                        className={cn(
                          'mr-1 h-3 w-3',
                          retryingAreaIds?.includes(area.id) && 'animate-spin',
                        )}
                        aria-hidden="true"
                      />
                      Regerar esta área
                    </Button>
                  )}
                </div>
              ))}

            {areas.length > 1 && activeAreaHasLogo && (
              <Button
                variant="secondary"
                size="sm"
                onClick={applyLogoToAllAreas}
                className="w-full"
              >
                <Copy className="mr-1 h-4 w-4" aria-hidden="true" /> Aplicar Logo em Todas as Áreas
              </Button>
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
