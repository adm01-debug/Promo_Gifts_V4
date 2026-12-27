import { memo, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Move } from 'lucide-react';
import { useProductBounds } from '@/hooks/products';
import { logger } from '@/lib/logger';
import { cmParaPx } from '@/lib/mockup-geometry';
import type { TechniqueColorConfig } from './techniqueColorUtils';
import { getTechniqueFilter } from './logo-editor/logoTechniqueFilters';
import { useElementSize } from './logo-editor/useElementSize';
import { useLogoProcessing } from './logo-editor/useLogoProcessing';
import { useLogoDrag } from './logo-editor/useLogoDrag';
import { LogoPreviewCanvas } from './logo-editor/LogoPreviewCanvas';
import { LogoQuickActions } from './logo-editor/LogoQuickActions';
import { LogoSizeControls } from './logo-editor/LogoSizeControls';
import { PREVIA_INDICATIVA } from './approval/ApprovalCaption';

interface LogoPositionEditorProps {
  productImageUrl: string;
  logoPreview: string | null;
  positionX: number;
  positionY: number;
  logoWidth: number;
  logoHeight: number;
  logoRotation?: number;
  logoScale?: number;
  techniqueCode?: string | null;
  techniqueName?: string;
  maxWidth?: number | null;
  maxHeight?: number | null;
  productHeightCm?: number | null;
  productWidthCm?: number | null;
  techniqueColorConfig?: TechniqueColorConfig | null;
  onColorConfigClick?: () => void;
  onPositionChange: (x: number, y: number) => void;
  onRotationChange?: (rotation: number) => void;
  onSizeChange: (width: number, height: number) => void;
  onLogoScaleChange?: (scale: number) => void;
  headerActions?: React.ReactNode;
}

export const LogoPositionEditor = memo(
  ({
    productImageUrl,
    logoPreview,
    positionX,
    positionY,
    logoWidth,
    logoHeight,
    logoRotation = 0,
    logoScale = 100,
    techniqueCode,
    techniqueName,
    maxWidth,
    maxHeight,
    productHeightCm,
    productWidthCm,
    techniqueColorConfig,
    onColorConfigClick,
    onPositionChange,
    onRotationChange,
    onSizeChange,
    onLogoScaleChange,
    headerActions,
  }: LogoPositionEditorProps) => {
    const { ref: containerRef, size: containerSize } = useElementSize<HTMLDivElement>();
    const productBounds = useProductBounds(productImageUrl);
    const { processedLogoUrl } = useLogoProcessing(logoPreview, techniqueColorConfig);
    const techniqueFilter = useMemo(
      () => getTechniqueFilter(techniqueCode, techniqueName),
      [techniqueCode, techniqueName],
    );

    const colorConfigFilter = useMemo(() => {
      if (!techniqueColorConfig) return null;
      if (techniqueColorConfig.category === 'laser') {
        const tone = techniqueColorConfig.laserTone || 'escuro';
        return tone === 'claro'
          ? { filter: 'grayscale(1) brightness(1.4)', opacity: 0.75 }
          : { filter: 'grayscale(1) brightness(0.6)', opacity: 0.88 };
      }
      if (techniqueColorConfig.category === 'serigrafia') {
        return { filter: 'contrast(1.2)', opacity: 0.92 };
      }
      return null;
    }, [techniqueColorConfig]);

    // cm→px conversion using product physical dimensions.
    // BUG-BOUNDS-1 FIX (2026-08-17): gate on `loading`, not `detected` — `detected`
    // is false (permanently) for most supplier-CDN images (tainted canvas, no CORS),
    // which was blocking the positioning canvas forever after a logo upload even
    // though the fallback bounds (heuristic fractions + real aspect ratio) are
    // perfectly usable for cm→px scaling.
    const boundsReady = !productBounds.loading;
    const logoDisplay = useMemo(() => {
      if (!boundsReady) return null;

      const containerW = containerSize.width || 400;
      const containerH = containerSize.height || containerW;
      const imgAR = productBounds.imageAspectRatio || 1;
      const containerAR = containerW / containerH;
      let renderedImgW: number, renderedImgH: number;
      if (imgAR > containerAR) {
        renderedImgW = containerW;
        renderedImgH = containerW / imgAR;
      } else {
        renderedImgH = containerH;
        renderedImgW = containerH * imgAR;
      }

      const { widthPx, heightPx, physW, physH, estimated } = cmParaPx({
        logoWidthCm: logoWidth,
        logoHeightCm: logoHeight,
        renderedImgW,
        renderedImgH,
        fractionX: productBounds.fractionX,
        fractionY: productBounds.fractionY,
        productWidthCm,
        productHeightCm,
        maxWidthCm: maxWidth,
        maxHeightCm: maxHeight,
      });

      if (estimated) {
        logger.warn('[LogoPositionEditor] Product physical dims missing — using estimates:', {
          physW,
          physH,
        });
      }

      return { widthPx, heightPx };
    }, [
      boundsReady,
      logoWidth,
      logoHeight,
      containerSize.width,
      containerSize.height,
      maxWidth,
      maxHeight,
      productHeightCm,
      productWidthCm,
      productBounds,
    ]);

    const userScaleFactor = (logoScale || 100) / 100;

    // O limite do arraste usa o tamanho que aparece na tela, com a escala do logo.
    const { handlePointerDown, handleKeyDown } = useLogoDrag(containerRef, positionX, positionY, onPositionChange, {
      logoWidthPx: logoDisplay ? logoDisplay.widthPx * userScaleFactor : undefined,
      logoHeightPx: logoDisplay ? logoDisplay.heightPx * userScaleFactor : undefined,
      rotationDeg: logoRotation,
    });

    return (
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Move className="h-4 w-4 text-primary" aria-hidden="true" />
                Posicionar Logo
              </CardTitle>
              <CardDescription className="text-xs">
                Arraste o logo para posicionar. Use os sliders para ajustar tamanho.
              </CardDescription>
            </div>
            {headerActions}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <LogoPreviewCanvas
            containerRef={containerRef}
            productImageUrl={productImageUrl}
            logoPreview={logoPreview}
            logoDisplay={logoDisplay}
            positionX={positionX}
            positionY={positionY}
            logoRotation={logoRotation}
            userScaleFactor={userScaleFactor}
            processedLogoUrl={processedLogoUrl}
            techniqueFilter={techniqueFilter}
            colorConfigFilter={colorConfigFilter}
            techniqueColorConfig={techniqueColorConfig}
            techniqueName={techniqueName}
            productWidthCm={productWidthCm}
            productHeightCm={productHeightCm}
            maxWidthCm={maxWidth}
            maxHeightCm={maxHeight}
            logoWidthCm={logoWidth}
            logoHeightCm={logoHeight}
            onPointerDown={handlePointerDown}
            onKeyDown={handleKeyDown}
            onColorConfigClick={onColorConfigClick}
          />

          <p className="text-center text-xs text-muted-foreground">{PREVIA_INDICATIVA}</p>

          <LogoQuickActions
            logoPreview={logoPreview}
            positionX={positionX}
            positionY={positionY}
            logoRotation={logoRotation}
            onPositionChange={onPositionChange}
            onRotationChange={onRotationChange}
          />

          <LogoSizeControls
            logoPreview={logoPreview}
            logoWidth={logoWidth}
            logoHeight={logoHeight}
            logoScale={logoScale}
            logoRotation={logoRotation}
            positionX={positionX}
            positionY={positionY}
            maxWidth={maxWidth}
            maxHeight={maxHeight}
            onSizeChange={onSizeChange}
            onLogoScaleChange={onLogoScaleChange}
          />
        </CardContent>
      </Card>
    );
  },
);
