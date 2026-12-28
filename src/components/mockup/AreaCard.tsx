import { memo } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Trash2, MapPin, Upload, RefreshCw, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { validarImagem } from '@/lib/security/file-validation';
import type { PersonalizationArea } from './MultiAreaManager';

// Regra única do logo do mockup (SVG fora: a edge generate-mockup rejeita SVG).
// Mensagens idênticas às do arraste em MultiAreaManager.
export const LOGO_ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const LOGO_ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
export const LOGO_MAX_MB = 10;
export const LOGO_MAX_BYTES = LOGO_MAX_MB * 1024 * 1024;
/** Allowlist do logo no formato que `validarImagem` espera (sem gif). */
export const LOGO_FORMATOS = {
  allowedExtensions: LOGO_ALLOWED_EXTENSIONS,
  allowedMimeTypes: LOGO_ALLOWED_TYPES,
};
export const LOGO_FORMAT_ERROR = 'Formato não suportado. Use JPG, PNG ou WebP.';
export const LOGO_SIZE_ERROR = 'Arquivo muito grande. Tamanho máximo: 10 MB.';

/** Valida extensão, tipo e tamanho do logo. Retorna a mensagem de erro ou null. */
export function validateLogoFile(file: File): string | null {
  const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
  if (!LOGO_ALLOWED_TYPES.includes(file.type) || !LOGO_ALLOWED_EXTENSIONS.includes(ext)) {
    return LOGO_FORMAT_ERROR;
  }
  if (file.size > LOGO_MAX_BYTES) return LOGO_SIZE_ERROR;
  return null;
}

interface AreaCardProps {
  area: PersonalizationArea;
  index: number;
  isActive: boolean;
  isReadOnly: boolean;
  canRemove: boolean;
  onSelect: () => void;
  onNameChange: (name: string) => void;
  onLogoUpload: (file: File) => void;
  onLogoRemove: () => void;
  onRemove: () => void;
}

export const AreaCard = memo(
  ({
    area,
    index,
    isActive,
    isReadOnly,
    canRemove,
    onSelect,
    onNameChange,
    onLogoUpload,
    onLogoRemove,
    onRemove,
  }: AreaCardProps) => {
    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      e.stopPropagation();
      const input = e.target;
      const file = input.files?.[0];
      if (file) {
        const invalid = validateLogoFile(file);
        if (invalid) {
          toast.error(invalid);
        } else {
          const { valid, error } = await validarImagem(file, LOGO_MAX_MB, LOGO_FORMATOS);
          if (!valid) {
            toast.error(error || LOGO_FORMAT_ERROR);
          } else {
            onLogoUpload(file);
          }
        }
      }
      // Reset input so the same file can be re-selected
      input.value = '';
    };

    return (
      <div
        className={cn(
          'group flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 transition-all duration-200',
          isActive
            ? 'border-primary/60 bg-primary/5 shadow-sm shadow-primary/10'
            : 'border-border/30 hover:border-primary/40 hover:bg-muted/50',
        )}
        onClick={onSelect}
        role="button"
        tabIndex={0}
        data-testid={`mockup-area-card-${area.id}`}
        aria-pressed={isActive}
        onKeyDown={(e) => {
          // Enter nos botões de dentro (ex.: "Remover logo") é deles, não do card.
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          }
        }}
      >
        {/* Step number */}
        <div
          className={cn(
            'flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-all duration-200',
            isActive
              ? 'scale-110 bg-primary text-primary-foreground'
              : 'bg-primary/10 text-primary',
          )}
        >
          {index + 1}
        </div>

        {/* Area name */}
        <div className="min-w-0 flex-1">
          {isReadOnly ? (
            <>
              <span className={cn('block truncate text-sm', isActive && 'font-medium')}>
                {area.name}
              </span>
              {(area.maxWidthCm || area.maxHeightCm || area.techniquesAvailable) && (
                <span className="block truncate text-[10px] text-muted-foreground">
                  {area.maxWidthCm && area.maxHeightCm && (
                    <>
                      {area.maxWidthCm}×{area.maxHeightCm}cm
                    </>
                  )}
                  {area.techniquesAvailable ? (
                    <>
                      {' '}
                      · {area.techniquesAvailable}{' '}
                      {area.techniquesAvailable === 1 ? 'técnica' : 'técnicas'}
                    </>
                  ) : null}
                  {area.maxColors ? (
                    <>
                      {' '}
                      · até {area.maxColors} cor{area.maxColors > 1 ? 'es' : ''}
                    </>
                  ) : null}
                  {area.isCurved ? <> · curvo</> : null}
                </span>
              )}
            </>
          ) : (
            <Input
              value={area.name}
              onChange={(e) => {
                e.stopPropagation();
                onNameChange(e.target.value);
              }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                'h-7 border-0 bg-transparent p-0 text-sm focus-visible:ring-0',
                isActive && 'font-medium',
              )}
              placeholder="Nome da área"
              aria-label={`Nome da área ${index + 1}`}
            />
          )}
        </div>

        {area.needsSizeCheck && area.logoPreview && (
          <span className="flex-shrink-0 rounded border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-foreground">
            conferir tamanho
          </span>
        )}

        {/* Logo indicator / upload button */}
        {area.logoPreview ? (
          <div className="flex flex-shrink-0 items-center gap-1">
            {/* Logo thumbnail */}
            <div className="relative h-7 w-7 overflow-hidden rounded border border-border/30 bg-background">
              <img
                src={area.logoPreview}
                alt="Miniatura do logo enviado"
                className="h-full w-full object-contain"
                loading="lazy"
              />
            </div>

            {/* Replace button */}
            <div className="relative">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                aria-label={`Substituir logo de ${area.name}`}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label="Substituir logo"
                className="pointer-events-none h-7 w-7 text-muted-foreground hover:bg-primary/10 hover:text-primary"
                title="Substituir logo"
              >
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              </Button>
            </div>

            {/* Remove logo button */}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onClick={(e) => {
                e.stopPropagation();
                onLogoRemove();
              }}
              title="Remover logo"
              aria-label={`Remover logo de ${area.name}`}
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <>
            {/* Position indicator - before upload button */}
            <div className="hidden flex-shrink-0 items-center gap-1 text-[10px] text-muted-foreground sm:flex">
              <MapPin aria-hidden="true" className="h-3 w-3" />
              <span>{area.positionX}%</span>
              <span>×</span>
              <span>{area.positionY}%</span>
            </div>

            {/* Upload button - far right */}
            <div className="relative flex-shrink-0">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                id={`logo-upload-${area.id}`}
                data-testid={`mockup-logo-upload-input-${area.id}`}
                aria-label={`Upload logo para ${area.name}`}
              />
              <Button
                variant="default"
                size="sm"
                className="pointer-events-none h-7 gap-1 bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
              >
                <Upload aria-hidden="true" className="h-3 w-3" />
                Adicionar Logo
              </Button>
            </div>
          </>
        )}

        {/* Remove area button */}
        {!isReadOnly && canRemove && (
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              'h-7 w-7 opacity-0 transition-opacity group-hover:opacity-100',
              'text-muted-foreground hover:bg-destructive/10 hover:text-destructive',
            )}
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            aria-label={`Remover área ${area.name}`}
          >
            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    );
  },
);
AreaCard.displayName = 'AreaCard';
