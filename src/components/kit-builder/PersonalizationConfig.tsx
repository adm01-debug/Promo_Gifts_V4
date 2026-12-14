/**
 * Personalization Config
 * Configuração de personalização para caixa e itens
 * Integrado com técnicas reais do banco externo via useProductCustomizationOptions
 */

import { useState, useMemo, useEffect, useRef } from 'react';
import {
  Palette,
  Package,
  ChevronDown,
  ChevronUp,
  Check,
  Settings,
  Loader2,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Images,
  Sparkles,
  HelpCircle,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Badge } from '@/components/ui/badge';
import { ImageUploadButton } from '@/components/admin/ImageUploadButton';
import { StorageImage } from '@/components/common/StorageImage';
import { cn } from '@/lib/utils';
import {
  clampDimensionValue,
  combineDimensionMessages,
  dimensionLimitMessage,
  parseDimensionInput,
} from '@/lib/kit-builder/dimension-input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  formatCurrency,
  getKitItemLineId,
  isPersonalizationConfigured,
  type KitBox,
  type KitItem,
  type KitItemPersonalization,
} from '@/lib/kit-builder';
import { useProductCustomizationOptions } from '@/hooks/products';
import { areaFaceLabel, deriveAreaFace } from '@/lib/kit-builder/area-face';
import {
  buildKitMockupRequest,
  medidasAutoritativas,
  percentNaFace,
  recusaPorMedidasAusentes,
  type MedidasProdutoCm,
} from '@/components/kit-builder/kitMockupDimensions';
import { ArtPositionPicker } from '@/components/kit-builder/ArtPositionPicker';

/**
 * Switching the print area is independent of the technique grid, but a technique
 * only applies to the area it was priced for — if the newly chosen area doesn't
 * match the currently selected technique's area, the stale technique/price must
 * be cleared rather than silently kept against a mismatched area.
 */
export function reconcilePersonalizationForArea(
  personalization: KitItemPersonalization,
  area: FlatArea,
  currentTechniqueLocationCode?: string,
): KitItemPersonalization {
  const techniqueMatchesArea = currentTechniqueLocationCode === area.code;
  return {
    ...personalization,
    positionCode: area.code,
    positionName: area.name,
    position: area.name,
    ...(techniqueMatchesArea
      ? {}
      : {
          techniqueId: undefined,
          techniqueName: undefined,
          techniqueCode: undefined,
          estimatedPrice: undefined,
          pricedQuantity: undefined,
          setupCost: undefined,
          totalPrice: undefined,
          generatedMockupUrl: undefined,
        }),
  };
}

// Reexport: o payload do mockup mora em kitMockupDimensions.ts (gate de tamanho),
// mas os consumidores historicos importam daqui — e este arquivo tambem o usa.
export { buildKitMockupRequest };
import { SwapItemBanner } from '@/components/kit-builder/SwapItemBanner';
import { useKitComponentPrintAreas } from '@/hooks/kit-builder/useKitBuilderQueries';
import { useCustomizationPriceReactive } from '@/hooks/simulation';
import type { GravacaoLocation } from '@/types/customization';
import { generateMockupApi } from '@/hooks/mockup/mockupGenerationService';
import { MockupSwitchNotice, useMockupKillSwitch } from '@/components/mockup/MockupSwitchNotice';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { SavedArtworkThumbnail } from '@/components/kit-builder/SavedArtworkThumbnail';

interface PersonalizationConfigProps {
  box: KitBox | null;
  items: KitItem[];
  kitQuantity?: number;
  boxPersonalization: KitItemPersonalization;
  itemPersonalizations: Record<string, KitItemPersonalization>;
  onBoxPersonalizationChange: (config: KitItemPersonalization) => void;
  onItemPersonalizationChange: (itemId: string, config: KitItemPersonalization) => void;
  /** Navigates back to the items step, preserving state. */
  onEditItems?: () => void;
  /** Navigates to the items step to substitute a specific item (line ID). */
  onReplaceItem?: (itemId: string) => void;
  /** Reopens the shared Kit Maker onboarding tour. */
  onOpenGuide?: () => void;
}

/** Flattened technique with location info */
export interface FlatTechnique {
  technique_id: string;
  tecnica_nome: string;
  grupo_tecnica: string;
  codigo_tabela: string;
  location_name: string;
  location_code: string;
  max_cores: number;
  usa_dimensao: boolean;
  efetiva_largura_max: number;
  efetiva_altura_max: number;
}

function clampConfiguredDimension(value: number | undefined, maximum: number): number | undefined {
  if (!Number.isFinite(value) || (value ?? 0) <= 0) return undefined;
  return Math.min(value!, maximum);
}

/**
 * A quotation price is only valid for the exact technique, color count and
 * artwork dimensions it was calculated from. Centralising the reset avoids a
 * stale price being carried from a previous configuration into the quote.
 */
export function reconcilePersonalizationForTechnique(
  personalization: KitItemPersonalization,
  technique: FlatTechnique,
): KitItemPersonalization {
  return {
    ...personalization,
    techniqueId: technique.technique_id,
    techniqueName: technique.tecnica_nome,
    techniqueCode: technique.codigo_tabela,
    positionCode: technique.location_code,
    positionName: technique.location_name,
    position: technique.location_name,
    colors: Math.min(personalization.colors || 1, technique.max_cores),
    width: technique.usa_dimensao
      ? (clampConfiguredDimension(personalization.width, technique.efetiva_largura_max) ??
        technique.efetiva_largura_max)
      : undefined,
    height: technique.usa_dimensao
      ? (clampConfiguredDimension(personalization.height, technique.efetiva_altura_max) ??
        technique.efetiva_altura_max)
      : undefined,
    // A posicao escolhida vale para a area anterior; a nova area pode ter outro
    // ponto de gravacao, entao volta ao centro ate o vendedor escolher de novo.
    artPositionX: undefined,
    artPositionY: undefined,
    estimatedPrice: undefined,
    pricedQuantity: undefined,
    setupCost: undefined,
    totalPrice: undefined,
    generatedMockupUrl: undefined,
  };
}

/** Real print area for a product, derived from useProductCustomizationOptions locations. */
export interface FlatArea {
  code: string;
  name: string;
}

function kitMockupInputFingerprint(
  displayName: string,
  imageUrl: string | null,
  personalization: KitItemPersonalization,
): string {
  return JSON.stringify({
    artPositionX: personalization.artPositionX ?? null,
    artPositionY: personalization.artPositionY ?? null,
    artworkColors: personalization.artworkColors ?? [],
    artworkUrl: personalization.artworkUrl ?? null,
    displayName,
    enabled: personalization.enabled,
    height: personalization.height ?? null,
    imageUrl,
    position: personalization.position ?? null,
    positionCode: personalization.positionCode ?? null,
    positionName: personalization.positionName ?? null,
    techniqueCode: personalization.techniqueCode ?? null,
    techniqueId: personalization.techniqueId ?? null,
    techniqueName: personalization.techniqueName ?? null,
    width: personalization.width ?? null,
  });
}

function flattenTechniques(locations: GravacaoLocation[]): FlatTechnique[] {
  const result: FlatTechnique[] = [];
  for (const loc of locations) {
    for (const tech of loc.options) {
      result.push({
        technique_id: tech.technique_id,
        tecnica_nome: tech.tecnica_nome,
        grupo_tecnica: tech.grupo_tecnica,
        codigo_tabela: tech.codigo_tabela,
        location_name: loc.location_name,
        location_code: loc.location_code,
        max_cores: tech.max_cores,
        usa_dimensao: tech.usa_dimensao,
        efetiva_largura_max: tech.efetiva_largura_max,
        efetiva_altura_max: tech.efetiva_altura_max,
      });
    }
  }
  return result;
}

// ============================================
// Card de personalização — busca técnicas internamente
// ============================================

interface ItemPersonalizationCardProps {
  productId: string;
  displayName: string;
  imageUrl: string | null;
  personalization: KitItemPersonalization;
  onChange: (config: KitItemPersonalization) => void;
  isBox?: boolean;
  kitQuantity: number;
  showInlinePreview?: boolean;
  dimensoes?: MedidasProdutoCm;
}

function ItemPersonalizationCard({
  productId,
  displayName,
  imageUrl,
  personalization,
  onChange,
  isBox = false,
  kitQuantity,
  showInlinePreview = true,
  dimensoes,
}: ItemPersonalizationCardProps) {
  const [isOpen, setIsOpen] = useState(personalization.enabled);

  // Fetch real techniques for this product
  const { data: options, isLoading: loadingTechniques } = useProductCustomizationOptions(productId);
  const techniques = useMemo(
    () => (options?.locations ? flattenTechniques(options.locations) : []),
    [options],
  );

  // Fallback de áreas de gravação (print_area_techniques) — só dispara
  // quando a consulta primária (useProductCustomizationOptions, acima) já
  // resolveu e não trouxe nenhuma localização própria. Sem este gate, cada
  // item do kit disparava uma segunda requisição PostgREST redundante ao
  // abrir a etapa de personalização, mesmo quando a primária já bastava.
  const needsPrintAreaFallback = !loadingTechniques && !options?.locations?.length;
  const { data: kitComponentPrintAreas } = useKitComponentPrintAreas(
    needsPrintAreaFallback ? productId : null,
  );

  // Find current technique for reactive price
  const currentTech = techniques.find(
    (t) =>
      t.technique_id === personalization.techniqueId &&
      (!personalization.positionCode || t.location_code === personalization.positionCode),
  );

  // Medidas digitadas: o texto fica preservado para não esconder valor acima do limite.
  const widthLimit = currentTech?.usa_dimensao ? currentTech.efetiva_largura_max : 0;
  const heightLimit = currentTech?.usa_dimensao ? currentTech.efetiva_altura_max : 0;
  const [widthDraft, setWidthDraft] = useState('');
  const [heightDraft, setHeightDraft] = useState('');
  const lastEmittedDimensions = useRef<{ width?: number; height?: number }>({});

  useEffect(() => {
    if (lastEmittedDimensions.current.width === personalization.width) return;
    setWidthDraft(personalization.width ? String(personalization.width) : '');
  }, [personalization.width]);

  useEffect(() => {
    if (lastEmittedDimensions.current.height === personalization.height) return;
    setHeightDraft(personalization.height ? String(personalization.height) : '');
  }, [personalization.height]);

  const widthError =
    widthLimit > 0 ? dimensionLimitMessage(widthDraft, widthLimit, 'largura') : null;
  const heightError =
    heightLimit > 0 ? dimensionLimitMessage(heightDraft, heightLimit, 'altura') : null;
  const dimensionIssue = combineDimensionMessages(widthError, heightError);

  // Repassa a pendência de medida para o builder bloquear a revisão do kit.
  const dimensionIssueRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const current = dimensionIssueRef.current;
    if (current === dimensionIssue) return;
    dimensionIssueRef.current = dimensionIssue;
    const stored = personalizationRef.current.dimensionIssue;
    if (!dimensionIssue && !stored) return;
    onChangeRef.current({ ...personalizationRef.current, dimensionIssue });
  }, [dimensionIssue]);

  const handleDimensionChange = (dimension: 'height' | 'width', raw: string) => {
    const limit = dimension === 'width' ? widthLimit : heightLimit;
    const parsed = parseDimensionInput(raw);
    const nextWidth =
      dimension === 'width' ? clampDimensionValue(parsed, limit) : personalization.width;
    const nextHeight =
      dimension === 'height' ? clampDimensionValue(parsed, limit) : personalization.height;
    if (dimension === 'width') setWidthDraft(raw);
    else setHeightDraft(raw);

    const nextWidthError =
      dimension === 'width'
        ? dimensionLimitMessage(raw, limit, 'largura')
        : widthLimit > 0
          ? dimensionLimitMessage(widthDraft, widthLimit, 'largura')
          : null;
    const nextHeightError =
      dimension === 'height'
        ? dimensionLimitMessage(raw, limit, 'altura')
        : heightLimit > 0
          ? dimensionLimitMessage(heightDraft, heightLimit, 'altura')
          : null;

    lastEmittedDimensions.current = { width: nextWidth, height: nextHeight };
    onChange({
      ...personalization,
      width: nextWidth,
      height: nextHeight,
      dimensionIssue: combineDimensionMessages(nextWidthError, nextHeightError),
      estimatedPrice: undefined,
      pricedQuantity: undefined,
      setupCost: undefined,
      totalPrice: undefined,
      generatedMockupUrl: undefined,
    });
  };

  // Reactive price from real RPC
  const { price: priceData, loading: priceLoading } = useCustomizationPriceReactive(
    personalization.enabled ? personalization.techniqueId || null : null,
    kitQuantity,
    personalization.colors || 1,
    personalization.width || null,
    personalization.height || null,
    currentTech?.usa_dimensao || false,
  );

  const currentUnitPrice = priceData?.preco_unitario ?? personalization.estimatedPrice;

  // #3 FIX: Sync estimatedPrice with RPC result so price-calculator picks it up
  const onChangeRef = useRef(onChange);
  const personalizationRef = useRef(personalization);

  useEffect(() => {
    onChangeRef.current = onChange;
    personalizationRef.current = personalization;
  }, [onChange, personalization]);

  useEffect(() => {
    if (
      priceData?.success &&
      typeof priceData.preco_unitario === 'number' &&
      Number.isFinite(priceData.preco_unitario)
    ) {
      const rpcPrice = priceData.preco_unitario;
      const rpcSetup = priceData.setup_total ?? 0;
      const rpcTotal = priceData.total_cobrado ?? rpcPrice * kitQuantity;
      const current = personalizationRef.current;
      if (
        current.estimatedPrice !== rpcPrice ||
        current.setupCost !== rpcSetup ||
        current.totalPrice !== rpcTotal ||
        current.pricedQuantity !== kitQuantity
      ) {
        onChangeRef.current({
          ...current,
          estimatedPrice: rpcPrice,
          pricedQuantity: kitQuantity,
          setupCost: rpcSetup,
          totalPrice: rpcTotal,
        });
      }
    }
  }, [
    kitQuantity,
    priceData?.preco_unitario,
    priceData?.setup_total,
    priceData?.success,
    priceData?.total_cobrado,
    personalization.estimatedPrice,
    personalization.setupCost,
    personalization.totalPrice,
    personalization.pricedQuantity,
  ]);

  const handleToggle = (enabled: boolean) => {
    onChange({
      ...personalization,
      enabled,
      estimatedPrice: enabled ? personalization.estimatedPrice : undefined,
      pricedQuantity: enabled ? personalization.pricedQuantity : undefined,
      setupCost: enabled ? personalization.setupCost : undefined,
      totalPrice: enabled ? personalization.totalPrice : undefined,
    });
    setIsOpen(enabled);
  };

  const handleTechniqueChange = (selectionId: string) => {
    const tech = techniques.find(
      (candidate) => `${candidate.technique_id}:${candidate.location_code}` === selectionId,
    );
    if (tech) {
      onChange(reconcilePersonalizationForTechnique(personalization, tech));
    }
  };

  const handleColorsChange = (colors: number) => {
    onChange({
      ...personalization,
      colors,
      artworkColors: personalization.artworkColors?.slice(0, colors),
      estimatedPrice: undefined,
      pricedQuantity: undefined,
      setupCost: undefined,
      totalPrice: undefined,
      generatedMockupUrl: undefined,
    });
  };

  const toggleArtworkColor = (color: string) => {
    const current = personalization.artworkColors ?? [];
    const next = current.includes(color)
      ? current.filter((candidate) => candidate !== color)
      : [...current, color].slice(-maxColors);
    onChange({
      ...personalization,
      artworkColors: next,
      colors: Math.max(1, next.length),
      estimatedPrice: undefined,
      pricedQuantity: undefined,
      setupCost: undefined,
      totalPrice: undefined,
      generatedMockupUrl: undefined,
    });
  };

  const maxColors = currentTech?.max_cores || 6;
  const colorOptions = Array.from({ length: maxColors }, (_, i) => i + 1);

  // Áreas de gravação reais do produto (mesma fonte que alimenta as técnicas).
  // Sem técnica cadastrada, cai para as áreas dos componentes do kit — mantém
  // o texto fixo "Frente" quando nenhuma das duas fontes tem dado real.
  const areaOptions = useMemo(() => {
    if (options?.locations?.length) {
      return options.locations.map((loc) => ({
        code: loc.location_code,
        name: loc.location_name,
      }));
    }
    return kitComponentPrintAreas ?? [];
  }, [options, kitComponentPrintAreas]);
  const selectedAreaCode = personalization.positionCode || areaOptions[0]?.code;
  const visibleTechniques =
    areaOptions.length > 0 && selectedAreaCode
      ? techniques.filter((tech) => tech.location_code === selectedAreaCode)
      : techniques;

  const areaLabel = (name: string, code: string) => {
    const label = areaFaceLabel(deriveAreaFace(code, name));
    if (!label) return name;
    return `${name} (${label})`;
  };

  const handleAreaChange = (code: string) => {
    const area = areaOptions.find((candidate) => candidate.code === code);
    if (!area) return;
    onChange(reconcilePersonalizationForArea(personalization, area, currentTech?.location_code));
  };

  // A área cadastrada pode desaparecer do catálogo (tabela de preço desativada).
  // Sem esta guarda a configuração continua apontando para uma área inexistente,
  // com preço e técnica que já não existem.
  const staleAreaResetRef = useRef(false);
  useEffect(() => {
    if (staleAreaResetRef.current) return;
    if (loadingTechniques || areaOptions.length === 0) return;
    const code = personalization.positionCode;
    if (!code || areaOptions.some((area) => area.code === code)) return;
    staleAreaResetRef.current = true;
    toast.warning(
      `A área "${personalization.positionName ?? code}" não está mais disponível para este produto. Escolha outra área.`,
    );
    onChangeRef.current({
      ...personalizationRef.current,
      positionCode: undefined,
      positionName: undefined,
      position: undefined,
      techniqueId: undefined,
      techniqueName: undefined,
      techniqueCode: undefined,
      estimatedPrice: undefined,
      pricedQuantity: undefined,
      setupCost: undefined,
      totalPrice: undefined,
      generatedMockupUrl: undefined,
    });
  }, [areaOptions, loadingTechniques, personalization.positionCode, personalization.positionName]);

  return (
    <Card className={cn(personalization.enabled && 'border-primary/50 bg-primary/5')}>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-md bg-secondary">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={displayName}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    {isBox ? (
                      <Package className="h-5 w-5 text-muted-foreground" />
                    ) : (
                      <Palette className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                )}
              </div>
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  {displayName}
                  {isBox && (
                    <Badge variant="outline" className="text-xs">
                      Caixa
                    </Badge>
                  )}
                </CardTitle>
                {personalization.enabled && personalization.techniqueName && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {personalization.techniqueName} • {personalization.colors || 1} cor(es)
                    {personalization.position && ` • ${personalization.position}`}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              {personalization.enabled && (
                <span className="text-sm font-semibold">
                  {priceLoading ? (
                    <Loader2 className="inline h-3 w-3 animate-spin text-primary" />
                  ) : !personalization.techniqueId ? (
                    <span className="flex items-center gap-1 text-warning">
                      <AlertTriangle className="h-3 w-3" />
                      Sem técnica
                    </span>
                  ) : Number.isFinite(currentUnitPrice) && (currentUnitPrice ?? -1) >= 0 ? (
                    <span className="text-primary">
                      +{formatCurrency(currentUnitPrice ?? 0)}/un
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-warning">
                      <AlertTriangle className="h-3 w-3" />
                      Preço indisponível
                    </span>
                  )}
                </span>
              )}
              <Switch checked={personalization.enabled} onCheckedChange={handleToggle} />
              {personalization.enabled && (
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Expandir" className="h-8 w-8">
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </Button>
                </CollapsibleTrigger>
              )}
            </div>
          </div>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="pt-0">
            <div
              className={cn(
                'grid gap-4',
                showInlinePreview && 'xl:grid-cols-[minmax(0,1fr)_13rem]',
              )}
            >
              <div className="space-y-4">
                {/* Área de aplicação — só aparece quando o produto tem áreas reais cadastradas */}
                {!loadingTechniques && areaOptions.length > 0 && (
                  <div className="max-w-[16rem] space-y-2">
                    <Label htmlFor={`area-${productId}`}>Área de aplicação</Label>
                    <Select value={selectedAreaCode} onValueChange={handleAreaChange}>
                      <SelectTrigger id={`area-${productId}`}>
                        <SelectValue placeholder="Selecione a área" />
                      </SelectTrigger>
                      <SelectContent>
                        {areaOptions.map((area) => (
                          <SelectItem key={area.code} value={area.code}>
                            {areaLabel(area.name, area.code)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {/* Técnica */}
                <div className="space-y-2">
                  <Label>Técnica de Gravação</Label>
                  {loadingTechniques ? (
                    <div className="flex h-10 items-center gap-2 rounded-md border bg-secondary/50 px-3">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="text-sm text-muted-foreground">Carregando...</span>
                    </div>
                  ) : techniques.length === 0 ? (
                    <p className="py-2 text-sm text-muted-foreground">
                      Nenhuma técnica disponível para este produto
                    </p>
                  ) : (
                    <div
                      className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                      role="group"
                      aria-label="Técnica de gravação"
                    >
                      {visibleTechniques.map((tech) => {
                        const value = `${tech.technique_id}:${tech.location_code}`;
                        const selected =
                          value ===
                          (personalization.techniqueId &&
                          (personalization.positionCode || personalization.position)
                            ? `${personalization.techniqueId}:${personalization.positionCode || personalization.position}`
                            : '');
                        return (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => handleTechniqueChange(value)}
                            className={cn(
                              'flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition-colors',
                              selected
                                ? 'border-primary bg-primary/10 ring-1 ring-primary/40'
                                : 'hover:bg-muted/60',
                            )}
                          >
                            <span className="flex items-center gap-1.5 text-sm font-medium">
                              <Palette className="h-3.5 w-3.5 text-primary" />
                              {tech.tecnica_nome}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {tech.location_name}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              Até {tech.max_cores} {tech.max_cores === 1 ? 'cor' : 'cores'}
                              {tech.usa_dimensao ? ' · Usa dimensão' : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="max-w-[12rem] space-y-2">
                  <Label>Número de Cores</Label>
                  <Select
                    value={String(personalization.colors || 1)}
                    onValueChange={(v) => handleColorsChange(parseInt(v, 10))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {colorOptions.map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {n} {n === 1 ? 'cor' : 'cores'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Cores da arte</Label>
                  <div className="flex flex-wrap gap-2">
                    {['#ffffff', '#111827', '#2563eb', '#dc2626', '#16a34a', '#f59e0b'].map(
                      (color) => {
                        const selected = personalization.artworkColors?.includes(color);
                        return (
                          <button
                            key={color}
                            type="button"
                            aria-label={`Cor ${color}`}
                            aria-pressed={selected}
                            onClick={() => toggleArtworkColor(color)}
                            className={cn(
                              'h-8 w-8 rounded-full border-2 shadow-sm',
                              selected ? 'border-primary ring-2 ring-primary/30' : 'border-border',
                            )}
                            style={{ backgroundColor: color }}
                          />
                        );
                      },
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    A quantidade selecionada alimenta o cálculo; a produção valida as cores finais.
                  </p>
                </div>

                {/* Dimensões — somente se técnica usa dimensão */}
                {currentTech?.usa_dimensao && (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>
                        Largura (cm){' '}
                        <span className="text-xs text-muted-foreground">
                          máx {currentTech.efetiva_largura_max}
                        </span>
                      </Label>
                      <Input
                        type="text"
                        inputMode="decimal"
                        aria-invalid={widthError ? true : undefined}
                        placeholder={`Até ${currentTech.efetiva_largura_max}cm`}
                        value={widthDraft}
                        onChange={(e) => handleDimensionChange('width', e.target.value)}
                      />
                      {widthError && (
                        <p className="text-xs text-destructive" role="alert">
                          {widthError}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label>
                        Altura (cm){' '}
                        <span className="text-xs text-muted-foreground">
                          máx {currentTech.efetiva_altura_max}
                        </span>
                      </Label>
                      <Input
                        type="text"
                        inputMode="decimal"
                        aria-invalid={heightError ? true : undefined}
                        placeholder={`Até ${currentTech.efetiva_altura_max}cm`}
                        value={heightDraft}
                        onChange={(e) => handleDimensionChange('height', e.target.value)}
                      />
                      {heightError && (
                        <p className="text-xs text-destructive" role="alert">
                          {heightError}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Preço detalhado */}
                {priceData?.success && (
                  <div className="space-y-1 rounded-lg bg-secondary/50 p-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Preço unitário</span>
                      <span>{formatCurrency(priceData.preco_unitario ?? 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Gravação ({kitQuantity}un)</span>
                      <span>{formatCurrency(priceData.valor_gravacao ?? 0)}</span>
                    </div>
                    {(priceData.setup_total ?? 0) > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Setup</span>
                        <span>{formatCurrency(priceData.setup_total ?? 0)}</span>
                      </div>
                    )}
                    <div className="mt-1 flex justify-between border-t pt-1 font-semibold">
                      <span>Total gravação</span>
                      <span className="text-primary">
                        {formatCurrency(priceData.total_cobrado ?? 0)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {showInlinePreview && (
                <PersonalizationPreview
                  displayName={displayName}
                  imageUrl={imageUrl}
                  dimensoes={dimensoes}
                  personalization={personalization}
                  onChange={onChange}
                  maxWidthCm={currentTech?.efetiva_largura_max}
                  maxHeightCm={currentTech?.efetiva_altura_max}
                />
              )}
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

function PersonalizationPriceSynchronizer({
  productId,
  personalization,
  onChange,
  quantity,
}: {
  productId: string;
  personalization: KitItemPersonalization;
  onChange: (config: KitItemPersonalization) => void;
  quantity: number;
}) {
  const { data: options } = useProductCustomizationOptions(productId);
  const techniques = useMemo(
    () => (options?.locations ? flattenTechniques(options.locations) : []),
    [options],
  );
  const currentTech = techniques.find(
    (technique) =>
      technique.technique_id === personalization.techniqueId &&
      (!personalization.positionCode || technique.location_code === personalization.positionCode),
  );
  const { price } = useCustomizationPriceReactive(
    personalization.enabled ? personalization.techniqueId || null : null,
    quantity,
    personalization.colors || 1,
    personalization.width || null,
    personalization.height || null,
    currentTech?.usa_dimensao || false,
  );
  const personalizationRef = useRef(personalization);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    personalizationRef.current = personalization;
    onChangeRef.current = onChange;
  }, [onChange, personalization]);

  useEffect(() => {
    if (!price?.success || !Number.isFinite(price.preco_unitario)) return;
    const current = personalizationRef.current;
    const unitPrice = price.preco_unitario ?? 0;
    const setupCost = price.setup_total ?? 0;
    const totalPrice = price.total_cobrado ?? unitPrice * quantity;
    if (
      current.estimatedPrice !== unitPrice ||
      current.setupCost !== setupCost ||
      current.totalPrice !== totalPrice ||
      current.pricedQuantity !== quantity
    ) {
      onChangeRef.current({
        ...current,
        estimatedPrice: unitPrice,
        pricedQuantity: quantity,
        setupCost,
        totalPrice,
      });
    }
  }, [price?.preco_unitario, price?.setup_total, price?.success, price?.total_cobrado, quantity]);

  return null;
}

interface PersonalizationPreviewProps {
  displayName: string;
  imageUrl: string | null;
  /** Medidas reais do produto (cm); ausentes quando o cadastro nao as tem. */
  dimensoes?: MedidasProdutoCm;
  personalization: KitItemPersonalization;
  onChange: (config: KitItemPersonalization) => void;
  savedArtworkUrls?: string[];
  /** Medidas máximas da área de gravação (cm), quando a técnica as informa. */
  maxWidthCm?: number | null;
  maxHeightCm?: number | null;
}

export function PersonalizationPreview({
  displayName,
  imageUrl,
  dimensoes,
  personalization,
  onChange,
  savedArtworkUrls = [],
  maxWidthCm,
  maxHeightCm,
}: PersonalizationPreviewProps) {
  const areaFace = useMemo(
    () =>
      deriveAreaFace(
        personalization.positionCode ?? personalization.position,
        personalization.positionName,
      ),
    [personalization.positionCode, personalization.position, personalization.positionName],
  );
  const [side, setSide] = useState<'back' | 'front'>(areaFace ?? 'front');

  // A face da prévia segue a área de gravação cadastrada: sem isso o vendedor
  // abre "Frente" com uma área de verso selecionada e configura no lado errado.
  useEffect(() => {
    if (areaFace) setSide(areaFace);
  }, [areaFace]);
  const [zoom, setZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const { isBlocked: mockupBlocked } = useMockupKillSwitch();
  const generationRef = useRef(0);
  const personalizationRef = useRef(personalization);

  useEffect(() => {
    personalizationRef.current = personalization;
  }, [personalization]);

  const handleGenerateMockup = async () => {
    const request = buildKitMockupRequest(displayName, imageUrl, personalization, dimensoes);
    if (!request) {
      toast.error('Selecione a técnica e envie uma arte antes de gerar a prévia.');
      return;
    }

    // GUARD: a edge recusa com 422 missing_dimensions quando o produto nao tem
    // medida real cadastrada (geometry.ts -> checkProductDimensions). Recusar aqui
    // evita a ida ate a edge e troca a mensagem de API pela que o vendedor entende.
    const semMedidas = recusaPorMedidasAusentes(dimensoes);
    if (semMedidas) {
      toast.error('Produto sem medidas cadastradas', { description: semMedidas.descricao });
      return;
    }

    const inputFingerprint = kitMockupInputFingerprint(displayName, imageUrl, personalization);
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    setIsGenerating(true);
    try {
      const result = await generateMockupApi(request);
      const generatedMockupUrl = result.singleUrl || result.batchResults[0]?.url;
      if (!generatedMockupUrl) throw new Error('O serviço não retornou uma imagem.');
      if (
        generationRef.current !== generation ||
        kitMockupInputFingerprint(displayName, imageUrl, personalizationRef.current) !==
          inputFingerprint
      ) {
        toast.info('A configuração mudou; gere uma nova prévia com os dados atuais.');
        return;
      }
      onChange({ ...personalizationRef.current, generatedMockupUrl });
      toast.success('Prévia de personalização gerada.');
    } catch (error) {
      toast.error('Não foi possível gerar a prévia', { description: sanitizeError(error) });
    } finally {
      if (generationRef.current === generation) setIsGenerating(false);
    }
  };

  const renderCanvas = (expanded = false) => (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg border bg-background',
        expanded ? 'h-[min(78vh,48rem)] w-full' : 'aspect-[4/5]',
      )}
    >
      <div
        className="h-full w-full transition-transform duration-200 motion-reduce:transition-none"
        style={{ transform: `scale(${zoom})` }}
      >
        {personalization.generatedMockupUrl ? (
          <img
            src={personalization.generatedMockupUrl}
            alt={`Mockup gerado de ${displayName}`}
            className="h-full w-full object-contain"
          />
        ) : imageUrl ? (
          <img
            src={imageUrl}
            alt={`${side === 'front' ? 'Frente' : 'Verso'} de ${displayName}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Palette className="h-10 w-10 text-muted-foreground" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background/55 via-transparent to-transparent" />
        {!personalization.generatedMockupUrl && personalization.artworkUrl && side === 'front' ? (
          <div
            className="absolute flex aspect-square w-[42%] items-center justify-center overflow-hidden rounded border border-primary/40 bg-background/15 p-2 shadow-lg backdrop-blur-[1px]"
            style={{
              left: `${percentNaFace(personalization.artPositionX)}%`,
              top: `${percentNaFace(personalization.artPositionY)}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            {/* personalization-images é bucket privado: a URL devolvida pelo
                upload responde 400. StorageImage assina no render. */}
            <StorageImage
              src={personalization.artworkUrl}
              alt="Arte enviada para personalização"
              className="h-full w-full object-contain"
            />
          </div>
        ) : !personalization.generatedMockupUrl && side === 'front' ? (
          <div
            className="absolute w-[60%] rounded border border-dashed border-primary/50 bg-background/70 px-2 py-3 text-center text-xs font-medium text-muted-foreground backdrop-blur-sm"
            style={{
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
            }}
          >
            Envie ou reutilize uma arte
          </div>
        ) : null}
        {/* O cat?logo guarda UMA foto por produto: o lado B n?o tem imagem real.
            Antes o verso era a mesma foto espelhada (scaleX(-1)), o que dava ao
            cliente a impress?o de ver a traseira do item. Agora o verso aparece
            sem espelhamento e diz explicitamente que a imagem ? ilustrativa. */}
        {!personalization.generatedMockupUrl && imageUrl && side === 'back' ? (
          <div className="absolute inset-x-[8%] bottom-[14%] rounded border border-dashed border-muted-foreground/50 bg-background/85 px-2 py-2 text-center text-[11px] font-medium text-muted-foreground backdrop-blur-sm">
            Imagem ilustrativa: o cat?logo n?o tem foto do verso deste item
          </div>
        ) : null}
      </div>
      {personalization.positionName && (
        <span className="absolute bottom-2 left-2 rounded bg-background/85 px-2 py-1 text-[10px] font-medium">
          {personalization.positionName} · {areaFaceLabel(areaFace ?? side)}
        </span>
      )}
    </div>
  );

  return (
    <aside className="space-y-3 rounded-lg border bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Prévia do item</p>
          <p className="text-xs text-muted-foreground">Frente, verso e zoom</p>
        </div>
        <ImageUploadButton
          currentImageUrl={personalization.artworkUrl ?? null}
          onUpload={(artworkUrl) =>
            onChange({ ...personalization, artworkUrl, generatedMockupUrl: undefined })
          }
          onRemove={() =>
            onChange({
              ...personalization,
              artworkUrl: undefined,
              generatedMockupUrl: undefined,
            })
          }
          folder="kit-maker/artwork"
          deleteOnRemove={false}
        />
      </div>

      <div className="grid grid-cols-2 rounded-md bg-secondary p-1" aria-label="Lado da prévia">
        {(['front', 'back'] as const).map((value) => {
          const areaIsOnSameFace = areaFace === value;
          return (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={side === value ? 'default' : 'ghost'}
              onClick={() => setSide(value)}
              title={
                areaIsOnSameFace ? 'Face da área de gravação selecionada' : 'Outra face do produto'
              }
            >
              {value === 'front' ? 'Frente' : 'Verso'}
              {areaIsOnSameFace && (
                <span className="sr-only"> (face da área de gravação selecionada)</span>
              )}
            </Button>
          );
        })}
      </div>

      <div className="relative">
        {renderCanvas()}
        <div className="absolute right-2 top-2 flex flex-col gap-1">
          <Button
            type="button"
            size="icon"
            variant="secondary"
            aria-label="Aumentar zoom"
            onClick={() => setZoom((current) => Math.min(1.6, current + 0.15))}
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="secondary"
            aria-label="Diminuir zoom"
            onClick={() => setZoom((current) => Math.max(0.7, current - 0.15))}
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="secondary"
            aria-label="Abrir prévia em tela cheia"
            onClick={() => setFullscreen(true)}
          >
            <Maximize2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <ArtPositionPicker
        x={personalization.artPositionX}
        y={personalization.artPositionY}
        positionName={personalization.positionName}
        maxWidthCm={maxWidthCm}
        maxHeightCm={maxHeightCm}
        onChange={(x, y) =>
          onChange({
            ...personalization,
            artPositionX: x,
            artPositionY: y,
            generatedMockupUrl: undefined,
          })
        }
      />

      <MockupSwitchNotice />

      <Button
        type="button"
        className="w-full"
        disabled={
          mockupBlocked ||
          isGenerating ||
          !personalization.enabled ||
          !personalization.techniqueName ||
          !personalization.artworkUrl ||
          !imageUrl
        }
        onClick={handleGenerateMockup}
      >
        {isGenerating ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="mr-2 h-4 w-4" />
        )}
        {isGenerating
          ? 'Gerando prévia...'
          : personalization.generatedMockupUrl
            ? 'Gerar nova prévia'
            : 'Gerar personalização'}
      </Button>

      {savedArtworkUrls.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-1 text-xs font-medium">
            <Images className="h-3.5 w-3.5" /> Artes usadas neste kit
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {/* `personalization-images` é bucket privado: o endpoint
                /object/public/ devolve 404 incondicional
                (useSignedPersonalizationImageUrl.ts:9-17), então o <img src={url}>
                cru que havia aqui nunca mostrava a miniatura. O thumbnail assina a
                URL — é componente próprio porque o hook roda por item do .map(). */}
            {savedArtworkUrls.map((url) => (
              <SavedArtworkThumbnail
                key={url}
                url={url}
                selected={personalization.artworkUrl === url}
                onClick={() =>
                  onChange({ ...personalization, artworkUrl: url, generatedMockupUrl: undefined })
                }
              />
            ))}
          </div>
        </div>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        Prévia indicativa. A arte, a área e a técnica serão validadas antes da produção.
      </p>

      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent className="max-w-5xl">
          <DialogTitle>Prévia de {displayName}</DialogTitle>
          {renderCanvas(true)}
        </DialogContent>
      </Dialog>
    </aside>
  );
}

interface PersonalizationTarget {
  key: string;
  productId: string;
  displayName: string;
  imageUrl: string | null;
  personalization: KitItemPersonalization;
  onChange: (config: KitItemPersonalization) => void;
  isBox: boolean;
  quantity: number;
}

/** Read-only projection of the left-hand target list — no new domain data. */
function PersonalizationSummaryPanel({ targets }: { targets: PersonalizationTarget[] }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Resumo da personalização</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {targets.map((target) => {
          const configured = isPersonalizationConfigured(target.personalization, target.quantity);
          // FT-107: estado inválido — técnica selecionada mas preço retornou 0 ou negativo
          const invalid =
            target.personalization.enabled &&
            Boolean(target.personalization.techniqueId) &&
            typeof target.personalization.pricedQuantity === 'number' &&
            target.personalization.pricedQuantity === target.quantity &&
            typeof target.personalization.estimatedPrice === 'number' &&
            target.personalization.estimatedPrice <= 0;
          const status = !target.personalization.enabled
            ? 'Sem personalização'
            : !target.personalization.techniqueId
              ? 'Pendente'
              : invalid
                ? 'Inválido'
                : configured
                  ? 'Concluído'
                  : 'Em edição';
          const dimensions =
            target.personalization.width && target.personalization.height
              ? `${target.personalization.width} × ${target.personalization.height} cm`
              : null;
          return (
            <div
              key={target.key}
              className="flex items-center justify-between gap-3 rounded-lg border p-2 text-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{target.displayName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {target.personalization.techniqueName || 'Sem técnica'}
                  {dimensions ? ` · ${dimensions}` : ''}
                </p>
                {/* FT-108: custo adicional por unidade — só quando o preço está atualizado para a qty atual */}
                {configured &&
                  typeof target.personalization.estimatedPrice === 'number' &&
                  target.personalization.estimatedPrice > 0 && (
                    <p className="truncate text-xs text-muted-foreground">
                      + R${' '}
                      {(target.personalization.totalPrice! / target.quantity).toLocaleString(
                        'pt-BR',
                        {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        },
                      )}{' '}
                      / unidade
                    </p>
                  )}
              </div>
              <Badge
                variant={
                  status === 'Concluído'
                    ? 'default'
                    : status === 'Sem personalização'
                      ? 'outline'
                      : status === 'Inválido'
                        ? 'destructive'
                        : 'secondary'
                }
                className={cn(
                  'shrink-0 text-[10px]',
                  status === 'Concluído' && 'bg-success/15 text-success',
                )}
              >
                {status}
              </Badge>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

// ============================================
// Componente principal
// ============================================

export function PersonalizationConfig({
  box,
  items,
  kitQuantity = 100,
  boxPersonalization,
  itemPersonalizations,
  onBoxPersonalizationChange,
  onItemPersonalizationChange,
  onEditItems,
  onReplaceItem,
  onOpenGuide,
}: PersonalizationConfigProps) {
  const targets = [
    ...(box
      ? [
          {
            key: 'box',
            productId: box.id,
            displayName: box.name,
            imageUrl: box.imageUrl,
            dimensoes: medidasAutoritativas(box, box.internalWidth, box.internalHeight),
            personalization: boxPersonalization,
            onChange: onBoxPersonalizationChange,
            isBox: true,
            quantity: kitQuantity,
          },
        ]
      : []),
    ...items.map((item) => {
      const lineId = getKitItemLineId(item);
      return {
        key: lineId,
        productId: item.id,
        displayName: item.name,
        imageUrl: item.imageUrl,
        dimensoes: medidasAutoritativas(item, item.width, item.height),
        personalization: itemPersonalizations[lineId] ??
          itemPersonalizations[item.id] ?? { enabled: false },
        onChange: (config: KitItemPersonalization) => onItemPersonalizationChange(lineId, config),
        isBox: false,
        quantity: item.quantity * kitQuantity,
      };
    }),
  ];
  const [activeTargetKey, setActiveTargetKey] = useState(targets[0]?.key ?? '');
  const activeTarget = targets.find((target) => target.key === activeTargetKey) ?? targets[0];
  const firstTargetKey = targets[0]?.key;
  const hasActiveTarget = targets.some((target) => target.key === activeTargetKey);
  const savedArtworkUrls = Array.from(
    new Set(
      targets
        .map((target) => target.personalization.artworkUrl)
        .filter((url): url is string => Boolean(url)),
    ),
  );
  const backgroundPriceTargets = targets
    .filter((target) => {
      if (target.key === activeTarget?.key || !target.personalization.enabled) return false;
      if (!target.personalization.techniqueId) return false;
      return (
        target.personalization.pricedQuantity !== target.quantity ||
        !Number.isFinite(target.personalization.estimatedPrice) ||
        !Number.isFinite(target.personalization.totalPrice)
      );
    })
    .slice(0, 2);

  useEffect(() => {
    if (firstTargetKey && !hasActiveTarget) {
      setActiveTargetKey(firstTargetKey);
    }
  }, [activeTargetKey, firstTargetKey, hasActiveTarget]);

  const totalPersonalizations =
    (boxPersonalization.enabled ? 1 : 0) +
    Object.values(itemPersonalizations).filter((p) => p.enabled).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Settings className="h-5 w-5" />
            Configurar Personalização
          </h3>
          <p className="text-sm text-muted-foreground">
            Escolha quais itens serão personalizados e configure a técnica de gravação
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {totalPersonalizations > 0 && (
            <Badge variant="default" className="text-sm">
              <Check className="mr-1 h-3 w-3" />
              {totalPersonalizations} {totalPersonalizations === 1 ? 'item' : 'itens'}{' '}
              personalizado(s)
            </Badge>
          )}
          {onOpenGuide && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5 text-muted-foreground"
              onClick={onOpenGuide}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Guia de Personalização
            </Button>
          )}
        </div>
      </div>

      {/* Alerta de quantidade mínima */}
      {kitQuantity < 50 && totalPersonalizations > 0 && (
        <div className="flex items-center gap-2.5 rounded-lg border border-warning/20 bg-warning/10 p-3 text-sm">
          <AlertTriangle className="h-4 w-4 flex-shrink-0 text-warning" />
          <div>
            <p className="font-medium text-warning">Quantidade baixa para personalização</p>
            <p className="text-xs text-muted-foreground">
              A maioria das técnicas de gravação exige lote mínimo de 50 unidades. Com {kitQuantity}{' '}
              {kitQuantity === 1 ? 'kit' : 'kits'}, o custo por unidade pode ser significativamente
              maior.
            </p>
          </div>
        </div>
      )}

      {activeTarget && (
        <>
          {backgroundPriceTargets.map((target) => (
            <PersonalizationPriceSynchronizer
              key={`price-sync:${target.key}`}
              productId={target.productId}
              personalization={target.personalization}
              onChange={target.onChange}
              quantity={target.quantity}
            />
          ))}
          <div className="grid gap-4 xl:grid-cols-[18rem_minmax(0,1fr)_20rem]">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Itens do seu kit</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Selecione um item para personalizar.
                </p>
              </CardHeader>
              <CardContent className="space-y-2">
                {targets.map((target) => {
                  const configured = isPersonalizationConfigured(
                    target.personalization,
                    target.quantity,
                  );
                  return (
                    <button
                      key={target.key}
                      type="button"
                      onClick={() => setActiveTargetKey(target.key)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-colors',
                        activeTarget.key === target.key
                          ? 'border-primary bg-primary/10'
                          : 'hover:bg-muted/60',
                      )}
                    >
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded bg-secondary">
                        {target.imageUrl ? (
                          <img
                            src={target.imageUrl}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="m-3 h-6 w-6 text-muted-foreground" />
                        )}
                      </div>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {target.displayName}
                        </span>
                        <span
                          className={cn(
                            'text-xs',
                            configured ? 'text-success' : 'text-muted-foreground',
                          )}
                        >
                          {configured
                            ? 'Personalização concluída'
                            : target.personalization.enabled
                              ? 'Configuração pendente'
                              : 'Sem personalização'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </CardContent>
            </Card>

            <div className="min-w-0 space-y-2">
              {(onEditItems || onReplaceItem) && !activeTarget.isBox && (
                <SwapItemBanner
                  displayName={activeTarget.displayName}
                  onSwap={() => (onReplaceItem ? onReplaceItem(activeTarget.key) : onEditItems?.())}
                />
              )}
              <ItemPersonalizationCard
                key={activeTarget.key}
                productId={activeTarget.productId}
                displayName={activeTarget.displayName}
                imageUrl={activeTarget.imageUrl}
                personalization={activeTarget.personalization}
                onChange={activeTarget.onChange}
                isBox={activeTarget.isBox}
                kitQuantity={activeTarget.quantity}
                showInlinePreview={false}
                dimensoes={activeTarget.dimensoes}
              />
            </div>

            <PersonalizationPreview
              key={activeTarget.key}
              displayName={activeTarget.displayName}
              imageUrl={activeTarget.imageUrl}
              dimensoes={activeTarget.dimensoes}
              personalization={activeTarget.personalization}
              onChange={activeTarget.onChange}
              savedArtworkUrls={savedArtworkUrls}
            />
          </div>
          <PersonalizationSummaryPanel targets={targets} />
        </>
      )}

      {items.length === 0 && !box && (
        <div className="py-12 text-center text-muted-foreground">
          <Palette className="mx-auto mb-3 h-12 w-12 opacity-50" />
          <p>Selecione uma caixa e itens para configurar a personalização</p>
        </div>
      )}
    </div>
  );
}
