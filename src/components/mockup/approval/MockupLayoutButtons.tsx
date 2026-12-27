/**
 * MockupLayoutButtons — botões de ação do painel de mockup.
 * "Gerar Mockup" (principal) só compõe a imagem; "Gerar documento" monta o papel timbrado
 * a partir do mockup pronto; "Gerar Layout" mantém a composição estática em alta resolução.
 */

import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Sparkles, ImageIcon, Loader2, FileText } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { detectProductBounds } from '@/lib/product-bounds-detector';
import { cmParaPx } from '@/lib/mockup-geometry';
import { isRealProductPhoto, NO_REAL_PHOTO_MESSAGE } from '@/components/mockup/mockupVariantPhotos';
import { MockupApprovalPreview } from './MockupApprovalPreview';
import type { MockupApprovalData } from '@/types/mockup-approval';
import type { MockupClient } from '@/components/mockup/MockupConfigPanel';
import type { DetectedColor } from '@/hooks/simulation';
import { pantoneDocumentName } from '@/utils/pantoneLabel';

import { logger } from '@/lib/logger';
interface MockupLayoutButtonsProps {
  /** The AI-generated mockup URL */
  generatedMockup: string | null;
  /** Product info */
  product: {
    name: string;
    sku?: string;
    imageUrl?: string;
    color?: string;
    colorHex?: string;
    material?: string;
    heightCm?: number | null;
    widthCm?: number | null;
    diameterCm?: number | null;
    depthCm?: number | null;
    capacityMl?: number | null;
    weightG?: number | null;
  } | null;
  /** Selected technique */
  technique: {
    name: string;
    code?: string | null;
    maxWidth?: number | null;
    maxHeight?: number | null;
    locationName?: string | null;
  } | null;
  /** Selected client */
  client: MockupClient | null;
  /** Seller info */
  seller: {
    name: string;
    email?: string;
  } | null;
  /** Active personalization area dimensions */
  activeArea: {
    logoWidth: number;
    logoHeight: number;
    logoPreview?: string | null;
    positionX: number;
    positionY: number;
    logoRotation?: number;
    logoScale?: number;
    name: string;
  } | null;
  /** Physical product dimensions in cm */
  productHeightCm?: number | null;
  productWidthCm?: number | null;
  /** Pantone colors from logo analysis */
  pantoneColors?: DetectedColor[];
  /** Number of colors from technique config */
  colorsCount?: number;
  /** Callback to save the generated static mockup to history */
  onStaticGenerated?: (
    dataUrl: string,
    extra?: { locationName?: string; colorsCount?: number },
  ) => void;
  /** Callback when layout image is captured from the approval template */
  onLayoutCaptured?: (layoutDataUrl: string) => void;
  /** Trigger AI mockup generation (async). Pode devolver um resultado tipado
   * (ex.: recusa por dimensões ausentes) — daí `unknown`, não `void`. */
  onGenerateMockup?: () => Promise<unknown>;
  /** Whether AI mockup is currently being generated */
  isGeneratingMockup?: boolean;
  /**
   * Mensagem de manutenção vinda de `system_kill_switches.legacy_message`
   * (via useMockupKillSwitch). Quando presente, a geração está desligada:
   * o botão fica inativo e a tooltip mostra o motivo do banco.
   */
  generationBlockedReason?: string | null;
}

export function MockupLayoutButtons({
  generatedMockup,
  product,
  technique,
  client,
  seller,
  activeArea,
  productHeightCm,
  productWidthCm,
  pantoneColors,
  colorsCount,
  onStaticGenerated,
  onLayoutCaptured,
  onGenerateMockup,
  isGeneratingMockup,
  generationBlockedReason,
}: MockupLayoutButtonsProps) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [approvalData, setApprovalData] = useState<MockupApprovalData | null>(null);
  const [isGeneratingStatic, setIsGeneratingStatic] = useState(false);

  const buildApprovalData = useCallback(
    (mockupUrl: string, mode: 'ai' | 'static'): MockupApprovalData => {
      const now = new Date();
      const dateStr = now.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
      const docNumber = `MK-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;

      return {
        documentNumber: docNumber,
        date: dateStr,
        client: {
          name: client?.nome_fantasia || client?.razao_social || client?.name || '—',
          cnpj: client?.cnpj,
          logoUrl: client?.logo_url || undefined,
        },
        seller: {
          name: seller?.name || '—',
          email: seller?.email,
        },
        product: {
          name: product?.name || '—',
          sku: product?.sku,
          imageUrl: product?.imageUrl,
          color: product?.color,
          colorHex: product?.colorHex,
          material: product?.material,
          heightCm: product?.heightCm,
          widthCm: product?.widthCm,
          diameterCm: product?.diameterCm,
          depthCm: product?.depthCm,
          capacityMl: product?.capacityMl,
          weightG: product?.weightG,
        },
        personalization: {
          techniqueName: technique?.name || '—',
          techniqueCode: technique?.code || undefined,
          locationName: technique?.locationName || activeArea?.name || 'Frente',
          widthCm: activeArea?.logoWidth || technique?.maxWidth || 0,
          heightCm: activeArea?.logoHeight || technique?.maxHeight || 0,
          colorsCount,
        },
        pantoneColors: (pantoneColors || []).map((c) => ({
          name: pantoneDocumentName(c),
          hex: c.hex,
        })),
        mockupImageUrl: mockupUrl,
        layoutMode: mode,
      };
    },
    [client, seller, product, technique, activeArea, pantoneColors, colorsCount],
  );

  // "Gerar documento": abre o papel timbrado só a partir de um mockup já pronto.
  const handleGenerateDocument = useCallback(() => {
    if (!generatedMockup || !client) return;
    setApprovalData(buildApprovalData(generatedMockup, 'ai'));
    setPreviewOpen(true);
  }, [generatedMockup, client, buildApprovalData]);

  // "Gerar Mockup": só compõe a imagem — NÃO abre o documento (nem quando o mockup chega).
  const handleGenerateMockup = useCallback(async () => {
    if (!onGenerateMockup) {
      toast.error('Configure o gerador de mockup primeiro.');
      return;
    }
    try {
      await onGenerateMockup();
    } catch (err) {
      // useMockupGenerator.generateMockup já avisa os erros que ele mesmo trata; se o
      // promise rejeitar, ninguém avisou o usuário — então avisamos aqui.
      logger.error('Mockup generation error:', err);
      toast.error('Erro ao gerar mockup. Tente novamente.');
    }
  }, [onGenerateMockup]);

  const handleLayoutStatic = useCallback(async () => {
    if (product && !isRealProductPhoto(product.imageUrl)) {
      toast.error(NO_REAL_PHOTO_MESSAGE);
      return;
    }
    if (!product?.imageUrl || !activeArea?.logoPreview) {
      toast.error('Selecione um produto e faça upload do logo primeiro.');
      return;
    }

    setIsGeneratingStatic(true);
    try {
      const CANVAS_SIZE = 1024;
      const canvas = document.createElement('canvas');
      canvas.width = CANVAS_SIZE;
      canvas.height = CANVAS_SIZE;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      // Load product image with CORS fallback
      const productImg = await loadImageWithFallback(product.imageUrl);

      // Detect product bounds (same as editor's useProductBounds)
      const bounds = await detectProductBounds(product.imageUrl);

      // Draw product centered with object-contain logic (matches editor)
      const imgAR = productImg.naturalWidth / productImg.naturalHeight;
      let renderedImgW: number, renderedImgH: number;
      if (imgAR > 1) {
        renderedImgW = CANVAS_SIZE;
        renderedImgH = CANVAS_SIZE / imgAR;
      } else {
        renderedImgH = CANVAS_SIZE;
        renderedImgW = CANVAS_SIZE * imgAR;
      }
      const imgLeft = (CANVAS_SIZE - renderedImgW) / 2;
      const imgTop = (CANVAS_SIZE - renderedImgH) / 2;
      ctx.drawImage(productImg, imgLeft, imgTop, renderedImgW, renderedImgH);

      // Load logo
      const logoImg = await loadImageWithFallback(activeArea.logoPreview);

      // cm→px: mesma função do editor (SSOT em mockup-geometry)
      const { widthPx: areaW, heightPx: areaH } = cmParaPx({
        logoWidthCm: activeArea.logoWidth,
        logoHeightCm: activeArea.logoHeight,
        renderedImgW,
        renderedImgH,
        fractionX: bounds.fractionX,
        fractionY: bounds.fractionY,
        productWidthCm,
        productHeightCm,
        maxWidthCm: technique?.maxWidth,
        maxHeightCm: technique?.maxHeight,
      });

      // Position: same as editor (left/top % of full container/canvas)
      const areaX = (activeArea.positionX / 100) * CANVAS_SIZE - areaW / 2;
      const areaY = (activeArea.positionY / 100) * CANVAS_SIZE - areaH / 2;

      // Replicate editor's inner img object-contain transform scale/rotate
      const logoAR = logoImg.naturalWidth / logoImg.naturalHeight;
      const areaAR = areaW / areaH;
      let containW: number;
      let containH: number;
      if (logoAR > areaAR) {
        containW = areaW;
        containH = areaW / logoAR;
      } else {
        containH = areaH;
        containW = areaH * logoAR;
      }
      const offsetX = (areaW - containW) / 2;
      const offsetY = (areaH - containH) / 2;

      const rotation = ((activeArea.logoRotation || 0) * Math.PI) / 180;
      const userScale = (activeArea.logoScale ?? 100) / 100;

      // Parent container in editor uses overflow-hidden; replicate by clipping the area rect
      ctx.save();
      ctx.beginPath();
      ctx.rect(areaX, areaY, areaW, areaH);
      ctx.clip();

      // Transform around area center (same visual behavior as CSS transform on child image)
      ctx.translate(areaX + areaW / 2, areaY + areaH / 2);
      ctx.rotate(rotation);
      ctx.scale(userScale, userScale);

      ctx.drawImage(logoImg, -areaW / 2 + offsetX, -areaH / 2 + offsetY, containW, containH);
      ctx.restore();

      const dataUrl = canvas.toDataURL('image/png');
      // Save to history automatically
      onStaticGenerated?.(dataUrl, {
        locationName: technique?.locationName || activeArea?.name || undefined,
        colorsCount,
      });
      // O documento timbrado exige cliente; a imagem já ficou salva no histórico.
      if (!client) {
        toast.info('Layout salvo. Selecione a empresa para abrir o documento timbrado.');
        return;
      }
      setApprovalData(buildApprovalData(dataUrl, 'static'));
      setPreviewOpen(true);
    } catch (err) {
      logger.error('Static composition error:', err);
      toast.error('Erro ao gerar composição estática. Verifique se as imagens estão acessíveis.');
    } finally {
      setIsGeneratingStatic(false);
    }
  }, [
    product,
    activeArea,
    technique,
    productHeightCm,
    productWidthCm,
    buildApprovalData,
    client,
    onStaticGenerated,
    colorsCount,
  ]);

  // Don't show if no product/technique selected
  if (!product || !technique || !activeArea) return null;

  return (
    <>
      <div
        className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
        data-testid="mockup-action-buttons"
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="min-w-[8.5rem] flex-1">
              <Button
                size="sm"
                data-testid="mockup-generate-button"
                onClick={handleGenerateMockup}
                disabled={
                  !activeArea?.logoPreview || !!isGeneratingMockup || !!generationBlockedReason
                }
                className="w-full gap-1.5 !bg-primary font-semibold !text-primary-foreground shadow-md shadow-primary/30 transition-all hover:!bg-primary/80 hover:shadow-lg hover:shadow-primary/40 disabled:cursor-not-allowed disabled:!opacity-40"
              >
                {isGeneratingMockup ? (
                  <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                Gerar Mockup
              </Button>
            </span>
          </TooltipTrigger>
          {(generationBlockedReason || !activeArea?.logoPreview) && (
            <TooltipContent side="bottom">
              <p>{generationBlockedReason || 'Faça upload do logo primeiro'}</p>
            </TooltipContent>
          )}
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <span className="min-w-[8.5rem] flex-1">
              <Button
                size="sm"
                variant="outline"
                onClick={handleGenerateDocument}
                disabled={!generatedMockup || !client || !!isGeneratingMockup}
                className="w-full gap-1.5 font-semibold disabled:cursor-not-allowed disabled:!opacity-40"
              >
                <FileText aria-hidden="true" className="h-3.5 w-3.5" />
                Gerar documento
              </Button>
            </span>
          </TooltipTrigger>
          {(!generatedMockup || !client) && (
            <TooltipContent side="bottom">
              <p>
                {generatedMockup
                  ? 'Selecione a empresa para gerar o documento timbrado'
                  : 'Gere o mockup primeiro'}
              </p>
            </TooltipContent>
          )}
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <span className="min-w-[8.5rem] flex-1">
              <Button
                size="sm"
                variant="outline"
                onClick={handleLayoutStatic}
                disabled={!activeArea?.logoPreview || isGeneratingStatic}
                className="w-full gap-1.5 font-semibold disabled:cursor-not-allowed disabled:!opacity-40"
              >
                {isGeneratingStatic ? (
                  <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImageIcon aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                Gerar Layout
              </Button>
            </span>
          </TooltipTrigger>
          {!activeArea?.logoPreview && (
            <TooltipContent side="bottom">
              <p>Faça upload do logo primeiro</p>
            </TooltipContent>
          )}
        </Tooltip>
      </div>

      {approvalData && (
        <MockupApprovalPreview
          data={approvalData}
          open={previewOpen}
          onOpenChange={setPreviewOpen}
          onLayoutCaptured={onLayoutCaptured}
        />
      )}
    </>
  );
}

/* ─── Util: Load image with CORS fallback ─── */
async function loadImageWithFallback(src: string): Promise<HTMLImageElement> {
  // Try with CORS first
  try {
    return await loadImage(src, true);
  } catch {
    // Fallback: fetch as blob to bypass CORS
    try {
      const response = await fetch(src);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const img = await loadImage(blobUrl, false);
      URL.revokeObjectURL(blobUrl);
      return img;
    } catch {
      // Last resort: try without CORS attribute (will taint canvas but at least renders)
      return loadImage(src, false);
    }
  }
}

function loadImage(src: string, useCors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useCors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}
