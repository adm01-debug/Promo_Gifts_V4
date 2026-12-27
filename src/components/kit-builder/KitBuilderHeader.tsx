/**
 * Kit Builder Header — 2-tier premium layout
 * Tier 1: Identity (name + status badges) — stripe + colored icon refletem identidade
 * Tier 2: Primary actions (Save, New, Library)
 */
import {
  Save,
  Cloud,
  Loader2,
  RotateCcw,
  Undo2,
  Redo2,
  Check,
  Library,
  Sparkles,
  Package,
  Gift,
  Heart,
  Star,
  Crown,
  Briefcase,
  Coffee,
  Laptop,
  Leaf,
  Trophy,
  Users,
  AlertTriangle,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KitCollaborationDialog } from '@/components/kit-builder/KitCollaborationDialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { BackButton } from '@/components/common/BackButton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { KitAIPromptDialog } from '@/components/kit-builder/KitAIPromptDialog';
import { KitIdentityPicker } from '@/components/kit-builder/KitIdentityPicker';
import { IdentitySuggestionButton } from '@/components/kit-builder/IdentitySuggestionButton';
import { useRBAC } from '@/hooks/auth';
import { useTemplateSnapshot } from '@/hooks/kit-builder';
import type {
  KitAIComposition,
  KitAISuggestionBrief,
  KitBox,
  KitBuilderStep,
  KitIdentity,
  KitItem,
  KitState,
} from '@/lib/kit-builder';
import { cn } from '@/lib/utils';

/** Rótulos alinhados aos usados em WizardSteps.tsx para o mesmo `currentStep`. */
const STEP_LABELS: Record<KitBuilderStep, string> = {
  box: 'Caixa',
  items: 'Itens',
  personalization: 'Personalização',
  summary: 'Resumo',
};

/** Lookup estático dos ícones do PRESET_ICONS — evita namespace import. */
const ICON_MAP: Record<string, LucideIcon | undefined> = {
  Package,
  Gift,
  Heart,
  Star,
  Crown,
  Sparkles,
  Briefcase,
  Coffee,
  Laptop,
  Leaf,
  Trophy,
  Users,
};

interface KitBuilderHeaderProps {
  kitName: string;
  onKitNameChange: (name: string) => void;
  isValid: boolean;
  isSaving: boolean;
  isAutoSaving: boolean;
  lastSavedAt: Date | null;
  autoSaveError?: string | null;
  /**
   * True when the last autosave failed with a PostgreSQL serialization
   * conflict (another user saved the same kit first). The retry replays the
   * pending snapshot against the revision the database now holds.
   */
  isConflictError?: boolean;
  onRetryAutoSave?: () => Promise<void> | void;
  hasContent: boolean;
  isExistingKit: boolean;
  canUndo: boolean;
  canRedo: boolean;
  identity?: KitIdentity;
  onIdentityChange: (next: KitIdentity) => void;
  onSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  aiCatalogItems: KitItem[];
  aiCatalogBoxes: KitBox[];
  onAIApply: (
    suggestion: KitAISuggestionBrief,
    composition: KitAIComposition,
    requestedQuantity?: number,
  ) => void;
  /** Adds the AI suggestion to the kit that is already built. */
  onAIAppend?: (suggestion: KitAISuggestionBrief, composition: KitAIComposition) => void;
  /** Full kit state — used by admin "Save as system template" snapshot. */
  kitState?: KitState;
  /** Quantidade escolhida no builder, usada ao salvar uma variante (P/M/G). */
  kitQuantity?: number;
  /** When set, header indicates we are editing a system template (admin mode). */
  templateId?: string;
  currentKitId?: string;
  /** Passo atual do wizard — alimenta o breadcrumb "Início > Kit Maker > <passo>". */
  currentStep: KitBuilderStep;
}

export function KitBuilderHeader({
  kitName,
  onKitNameChange,
  isValid,
  isSaving,
  isAutoSaving,
  lastSavedAt,
  autoSaveError,
  isConflictError = false,
  onRetryAutoSave,
  hasContent,
  isExistingKit,
  canUndo,
  canRedo,
  identity,
  onIdentityChange,
  onSave,
  onUndo,
  onRedo,
  onReset,
  onAIApply,
  onAIAppend,
  aiCatalogItems,
  aiCatalogBoxes,
  kitState,
  kitQuantity,
  templateId,
  currentKitId,
  currentStep,
}: KitBuilderHeaderProps) {
  const navigate = useNavigate();
  const { isAdmin } = useRBAC();
  const { saveAsTemplate, isSavingTemplate } = useTemplateSnapshot();
  const [collaborationOpen, setCollaborationOpen] = useState(false);
  const SaveIcon = isSaving ? Loader2 : lastSavedAt && !isAutoSaving ? Check : Save;

  const identityColor = identity?.color || '#3B82F6';
  const identityIconName = identity?.icon || 'Package';
  const IdentityIcon = ICON_MAP[identityIconName] ?? Package;

  return (
    <header className="sticky top-0 z-30 border-b bg-card/80 backdrop-blur-md">
      {/* Identity color stripe */}
      <div
        className="h-1 w-full transition-colors"
        style={{ background: identityColor }}
        aria-hidden
      />
      <div className="container py-3">
        <Breadcrumb className="mb-2">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to="/">Início</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to="/montar-kit">Kit Maker</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{STEP_LABELS[currentStep]}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <BackButton fallbackPath="/meus-kits" className="mb-2" />

        {/* TIER 1 — Identity */}
        <div className="mb-3 flex items-center gap-3">
          <div
            className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-colors"
            style={{
              background: `${identityColor}1A`,
              borderColor: `${identityColor}40`,
              color: identityColor,
            }}
          >
            <IdentityIcon className="h-5 w-5" strokeWidth={2.25} />
          </div>
          <div className="min-w-0 flex-1">
            <Input
              value={kitName}
              onChange={(e) => onKitNameChange(e.target.value)}
              placeholder="Kit sem nome"
              aria-label="Nome do kit"
              data-testid="kit-name-input"
              className={cn(
                'h-auto border-0 bg-transparent px-0 py-0 font-display text-2xl font-bold tracking-tight shadow-none focus-visible:ring-0 focus-visible:ring-offset-0',
                !kitName && 'italic text-muted-foreground',
              )}
            />
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>Kit Maker</span>
              {templateId && (
                <Badge className="h-5 gap-1 border-primary/30 bg-primary/15 text-[10px] text-primary">
                  <Sparkles className="h-2.5 w-2.5" /> Editando template do sistema
                </Badge>
              )}
              {kitState?.origin === 'template' && !templateId && (
                <Badge variant="outline" className="h-5 gap-1 text-[10px]">
                  <Sparkles className="h-2.5 w-2.5" /> A partir de template
                </Badge>
              )}
              {kitState?.origin === 'ai' && (
                <Badge variant="outline" className="h-5 gap-1 text-[10px]">
                  <Sparkles className="h-2.5 w-2.5" /> Sugestão IA
                </Badge>
              )}
              {identity?.tag && (
                <Badge variant="secondary" className="h-5 text-[10px]">
                  {identity.tag}
                </Badge>
              )}
              {lastSavedAt && !isAutoSaving && (
                <Badge
                  variant="outline"
                  className="h-5 gap-1 border-success/40 text-[10px] text-success"
                >
                  <Cloud className="h-2.5 w-2.5" />
                  Salvo{' '}
                  {lastSavedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </Badge>
              )}
              {isAutoSaving && (
                <Badge variant="outline" className="h-5 gap-1 text-[10px]">
                  <Loader2 className="h-2.5 w-2.5 animate-spin" /> Salvando…
                </Badge>
              )}
              {autoSaveError && !isAutoSaving && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-5 gap-1 border-warning/40 px-1.5 text-[10px] text-warning hover:text-warning"
                  onClick={() => {
                    onRetryAutoSave?.();
                  }}
                  title={
                    isConflictError
                      ? 'Outro usuário salvou este kit antes. As suas últimas alterações ainda não foram gravadas.'
                      : autoSaveError
                  }
                  aria-label={
                    isConflictError
                      ? 'Conflito de edição: tentar salvar novamente'
                      : 'Rascunho não salvo: tentar salvar novamente'
                  }
                  data-testid={
                    isConflictError ? 'kit-autosave-conflict-banner' : 'kit-autosave-error-banner'
                  }
                >
                  {isConflictError ? (
                    <>
                      <AlertTriangle className="h-2.5 w-2.5" /> Conflito de edição — tentar novamente
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-2.5 w-2.5" /> Rascunho não salvo — tentar novamente
                    </>
                  )}
                </Button>
              )}
              {isValid && hasContent && !isAutoSaving && (
                <Badge className="h-5 gap-1 border-success/30 bg-success/15 text-[10px] text-success hover:bg-success/20">
                  ✓ Kit válido
                </Badge>
              )}
            </div>
          </div>

          {/* TIER 2 — Primary actions */}
          <div className="flex shrink-0 items-center gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Desfazer"
                    disabled={!canUndo}
                    onClick={onUndo}
                  >
                    <Undo2 className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Desfazer (Ctrl+Z)</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Refazer"
                    disabled={!canRedo}
                    onClick={onRedo}
                  >
                    <Redo2 className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Refazer (Ctrl+Y)</TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <KitIdentityPicker identity={identity} onChange={onIdentityChange} />

            <IdentitySuggestionButton
              kitName={kitName}
              items={kitState?.items ?? []}
              description={identity?.description}
              current={identity}
              onApply={(next) =>
                onIdentityChange({
                  color: next.color ?? identity?.color ?? '#3B82F6',
                  icon: next.icon ?? identity?.icon ?? 'Package',
                  tag: next.tag ?? identity?.tag ?? '',
                  description: identity?.description ?? '',
                  isFavorite: identity?.isFavorite ?? false,
                })
              }
            />

            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate('/meus-kits')}
                    className="gap-2"
                    aria-label="Abrir biblioteca de kits"
                  >
                    <Library className="h-4 w-4" />
                    <span className="hidden md:inline">Biblioteca</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Abrir biblioteca de kits</TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {currentKitId && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCollaborationOpen(true)}
                      className="gap-2"
                      aria-label="Abrir colaboração do kit"
                      data-testid="kit-collaboration-trigger"
                    >
                      <Users className="h-4 w-4" />
                      <span className="hidden md:inline">Colaboração</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Convidar colaboradores e ver comentários</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}

            {(isAdmin || templateId) && kitState && hasContent && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => saveAsTemplate({ kitState, templateId })}
                      disabled={isSavingTemplate}
                      className="gap-2 border-primary/40 text-primary hover:bg-primary/10"
                      aria-label="Salvar como template do sistema"
                    >
                      {isSavingTemplate ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      <span className="hidden md:inline">
                        {templateId ? 'Atualizar template' : 'Salvar como template'}
                      </span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {templateId
                      ? 'Atualizar template do sistema'
                      : 'Salvar este kit como template do sistema (admin)'}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}

            <Button
              variant={isValid && hasContent ? 'default' : 'outline'}
              onClick={onSave}
              disabled={isSaving || !hasContent}
              className="font-medium"
            >
              <SaveIcon className={cn('mr-2 h-4 w-4', isSaving && 'animate-spin')} />
              {isExistingKit ? 'Atualizar' : 'Salvar'}
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  data-testid="reset-kit-button"
                  className="font-medium text-destructive hover:text-destructive"
                >
                  <RotateCcw className="mr-2 h-4 w-4" /> Novo kit
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Criar novo kit?</AlertDialogTitle>
                  <AlertDialogDescription>
                    O kit atual será descartado. Esta ação não pode ser desfeita.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction data-testid="confirm-reset-button" onClick={onReset}>
                    Confirmar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <div className="hidden lg:block">
              <KitAIPromptDialog
                catalogItems={aiCatalogItems}
                catalogBoxes={aiCatalogBoxes}
                hasExistingItems={hasContent}
                onApply={onAIApply}
                onAppend={onAIAppend}
              />
            </div>
          </div>
        </div>
      </div>
      {currentKitId && (
        <KitCollaborationDialog
          open={collaborationOpen}
          onOpenChange={setCollaborationOpen}
          kitId={currentKitId}
          kitState={kitState}
          kitQuantity={kitQuantity}
        />
      )}
    </header>
  );
}
