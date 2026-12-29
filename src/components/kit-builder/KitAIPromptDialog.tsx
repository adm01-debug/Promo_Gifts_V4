/**
 * KitAIPromptDialog — briefing estruturado para a edge function kit-ai-builder.
 * A IA devolve intenção semântica; itens, caixas, preços e compatibilidade são
 * resolvidos pelo catálogo carregado e aplicados só após confirmação humana.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { z } from 'zod';
import { KitAIGuideLink } from '@/components/kit-builder/KitAIGuideLink';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sparkles, Loader2, Wand2, RotateCcw, Users, PackageCheck } from 'lucide-react';
import { toast } from 'sonner';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { KitAISuggestionPreview } from '@/components/kit-builder/KitAISuggestionPreview';
import {
  applyChosenBudget,
  buildStructuredPrompt,
  KIT_AI_MIN_PROMPT_LENGTH,
  mapKitAiErrorMessage,
  parseKitQuantity,
  resolveAlternativeTitle,
  type KitAIBriefingForm,
} from '@/lib/kit-builder/ai-briefing';
import {
  resolveKitAICompositions,
  type KitAIComposition,
  type KitAISuggestionBrief,
  type KitBox,
  type KitItem,
} from '@/lib/kit-builder';

export {
  buildAlternativeTitle,
  buildBriefDescription,
  mapKitAiErrorMessage,
} from '@/lib/kit-builder/ai-briefing';

type Suggestion = KitAISuggestionBrief;

const suggestionSchema = z
  .object({
    kit_type: z.enum(['montado', 'original', 'simples']),
    box_keywords: z.array(z.string().trim().min(1).max(80)).min(1).max(4),
    item_keywords: z.array(z.string().trim().min(1).max(80)).min(3).max(6),
    target_price_brl: z.object({
      min: z.number().finite().nonnegative(),
      max: z.number().finite().nonnegative(),
    }),
    narrative: z.string().trim().min(1).max(500),
    title: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().min(1).max(160).optional(),
    style_tag: z.string().trim().min(1).max(40).optional(),
  })
  .strict();

interface KitAIPromptDialogProps {
  catalogItems?: KitItem[];
  catalogBoxes?: KitBox[];
  /** FT-134: true when the kit already has items — triggers replace warning */
  hasExistingItems?: boolean;
  /** Avisa que o diálogo abriu: é quando o catálogo completo passa a ser preciso. */
  onOpen?: () => void;
  catalogLoading?: boolean;
  onApply: (
    suggestion: Suggestion,
    composition: KitAIComposition,
    requestedQuantity?: number,
  ) => void;
  /**
   * Adds the suggestion to the kit that already exists. Without it the only
   * option is replacing the whole composition.
   */
  onAppend?: (suggestion: Suggestion, composition: KitAIComposition) => void;
}

const AUDIENCES = ['Colaboradores', 'Clientes', 'Evento', 'Clientes VIP'];
const BUDGETS = ['Até R$ 100', 'Até R$ 150', 'Até R$ 250', 'Acima de R$ 250'];
const STYLES = ['Moderno e sustentável', 'Executivo', 'Criativo', 'Premium'];
const QUANTITIES = ['25 kits', '50 kits', '100 kits', '250 kits'];

export function KitAIPromptDialog({
  catalogItems = [],
  catalogBoxes = [],
  hasExistingItems = false,
  onApply,
  onAppend,
  onOpen,
  catalogLoading = false,
}: KitAIPromptDialogProps) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [audience, setAudience] = useState('');
  const [budget, setBudget] = useState('');
  const [style, setStyle] = useState('');
  const [quantity, setQuantity] = useState('');
  const [loading, setLoading] = useState(false);
  // Regera??o sobre uma sugest?o existente: mant?m a anterior na tela.
  const [generatingNew, setGeneratingNew] = useState(false);
  // Sugestão e o briefing que a gerou: ela fica na tela até a próxima chegar.
  const [result, setResult] = useState<{
    briefing: KitAIBriefingForm;
    suggestion: Suggestion;
  } | null>(null);
  const suggestion = result?.suggestion ?? null;
  const form: KitAIBriefingForm = { prompt, audience, budget, style, quantity };
  const stale = !!result && buildStructuredPrompt(result.briefing) !== buildStructuredPrompt(form);
  const promptTooShort =
    prompt.trim().length > 0 && prompt.trim().length < KIT_AI_MIN_PROMPT_LENGTH;
  const [alternativeIndex, setAlternativeIndex] = useState(0);
  const generationInFlightRef = useRef(false);
  const latestGenerationRef = useRef(0);
  const alternatives = useMemo(
    () => (suggestion ? resolveKitAICompositions(suggestion, catalogItems, catalogBoxes) : []),
    [catalogBoxes, catalogItems, suggestion],
  );
  const activeAlternative = alternatives[alternativeIndex] ?? alternatives[0] ?? null;
  /**
   * Encaixe não verificado: `resolveKitAICompositions` marca `fitStatus`
   * diferente de `compatible` quando peso/medidas do catálogo não bastam
   * para provar que a composição cabe. Aplicar sem aviso mandava ao cliente
   * um kit que pode não fechar. Exigimos ciência explícita.
   */
  const [fitAcknowledged, setFitAcknowledged] = useState(false);
  useEffect(() => {
    setFitAcknowledged(false);
  }, [alternativeIndex, result]);
  const fitVerified = activeAlternative?.fitStatus === 'compatible';
  const applyBlocked = !!activeAlternative && !fitVerified && !fitAcknowledged;

  const clearForm = () => {
    setPrompt('');
    setAudience('');
    setBudget('');
    setStyle('');
    setQuantity('');
    setResult(null);
    setAlternativeIndex(0);
  };

  /** Descarta a geração em andamento: a resposta que chegar depois é ignorada. */
  const dropGeneration = () => {
    latestGenerationRef.current += 1;
    generationInFlightRef.current = false;
    // Sem isto o bot?o do rodap? continua desabilitado depois do cancelamento.
    setLoading(false);
  };

  const cancelGeneration = () => {
    dropGeneration();
    setGeneratingNew(false);
    toast.info('Geração cancelada.');
  };

  const handleGenerate = async () => {
    if (prompt.trim().length < KIT_AI_MIN_PROMPT_LENGTH) {
      toast.error('Descreva melhor o kit desejado');
      return;
    }
    if (generationInFlightRef.current) return;
    generationInFlightRef.current = true;
    setGeneratingNew(!!result);
    const generation = latestGenerationRef.current + 1;
    latestGenerationRef.current = generation;
    setLoading(true);
    const briefing = form;
    try {
      const { data, error } = await invokeEdge<{ error?: string; suggestion?: Suggestion }>(
        'kit-ai-builder',
        {
          body: {
            prompt: buildStructuredPrompt(briefing),
          },
          // Sem isto, o corpo de um erro não-2xx some — e é ele que distingue
          // "sem chave" de "circuit breaker aberto" (ambos HTTP 503).
          preserveErrorData: true,
          // O default de invokeEdge (10s) é menor que o timeout de 20s da
          // própria function (aiTimeoutMs em kit-ai-builder/index.ts) — sem
          // isto, o client aborta e conta como retry antes do server sequer
          // ter chance de responder, gerando chamadas duplicadas e pagas ao
          // gateway de IA para uma única ação do usuário.
          timeoutMs: 25_000,
          // Geração de IA não é idempotente (contrato v1 não tem
          // idempotency_key) e é billável por chamada — o retry automático
          // de safeAuthCall para erros de rede/timeout (default 2x) cobraria
          // 2-3x pela mesma ação do usuário sem devolver nada a mais. O
          // usuário já tem um jeito seguro de tentar de novo: clicar em
          // "gerar" outra vez.
          //
          // maxRetries conta tentativas TOTAIS (inclui a primeira, ver
          // safeAuthCall.ts) — 0 faz o loop `attempt <= maxRetries` nunca
          // executar, e a function nunca é chamada (achado do Codex review
          // na PR #1898). 1 = só a tentativa inicial, zero retry extra.
          maxRetries: 1,
        },
      );
      if (error) {
        if (latestGenerationRef.current === generation) {
          toast.error(mapKitAiErrorMessage(error.status, error.name, data?.error));
        }
        return;
      }
      const parsed = suggestionSchema
        .refine((value) => value.target_price_brl.max >= value.target_price_brl.min, {
          path: ['target_price_brl', 'max'],
        })
        .safeParse(data?.suggestion);
      if (!parsed.success) throw new Error('Sugestão indisponível');
      // Ignore a stale response if a newer generation has already started.
      if (latestGenerationRef.current === generation) {
        setResult({ briefing, suggestion: applyChosenBudget(parsed.data, briefing.budget) });
        setAlternativeIndex(0);
      }
    } catch (err) {
      if (latestGenerationRef.current !== generation) return;
      // O servidor já devolve mensagens de negócio (sem chave/quota/timeout);
      // o normalizador em invokeEdge preserva esse texto em err.message.
      const message = err instanceof Error && err.message ? err.message : 'Erro ao gerar sugestão';
      toast.error(message);
    } finally {
      if (latestGenerationRef.current === generation) {
        generationInFlightRef.current = false;
        setGeneratingNew(false);
        setLoading(false);
      }
    }
  };

  const handleApply = () => {
    if (!suggestion || !activeAlternative || applyBlocked) return;
    const name = resolveAlternativeTitle(
      suggestion.title,
      activeAlternative.name,
      result?.briefing ?? null,
      alternativeIndex,
      alternatives.length,
    );
    onApply(
      suggestion,
      { ...activeAlternative, name },
      parseKitQuantity(result?.briefing.quantity ?? ''),
    );
    dropGeneration();
    setOpen(false);
    clearForm();
    toast.success('Composição aplicada — revise variantes, estoque e valores antes de continuar.');
  };

  const handleAppend = () => {
    if (!suggestion || !activeAlternative || !onAppend || applyBlocked) return;
    onAppend(suggestion, activeAlternative);
    dropGeneration();
    setOpen(false);
    clearForm();
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      // A response that arrives after closing the dialog belongs to a dead
      // interaction. Invalidate it before a user can reopen and generate a
      // new briefing, otherwise the old suggestion may overwrite the new one.
      dropGeneration();
      setResult(null);
      setAlternativeIndex(0);
    } else {
      onOpen?.();
    }
    setOpen(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Wand2 className="h-3.5 w-3.5 text-primary" />
          Montar com IA
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100vh-2rem)] max-w-5xl overflow-y-auto p-0">
        <DialogHeader className="border-b px-6 py-5">
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Sparkles className="h-5 w-5 text-primary" />
            Montar kit com IA
          </DialogTitle>
          <DialogDescription>
            A IA interpreta o briefing; produtos, caixa e preços vêm do catálogo atual e só entram
            no editor após sua confirmação. <KitAIGuideLink />
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.9fr)]">
          <section className="space-y-5" aria-label="Briefing do kit com IA">
            <div className="space-y-2">
              <Label htmlFor="kit-ai-prompt">
                O que você deseja? <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="kit-ai-prompt"
                placeholder="Ex.: Kit para onboarding, até R$ 150, com foco em bem-estar e sustentabilidade."
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={5}
                disabled={loading}
                maxLength={500}
                aria-invalid={promptTooShort}
                aria-describedby={promptTooShort ? 'kit-ai-prompt-error' : undefined}
              />
              <div className="flex justify-between gap-2 text-xs">
                <p id="kit-ai-prompt-error" role="alert" className="text-destructive">
                  {promptTooShort
                    ? `Descreva com pelo menos ${KIT_AI_MIN_PROMPT_LENGTH} caracteres.`
                    : ''}
                </p>
                <p className="text-muted-foreground">{prompt.length}/500</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <StructuredSelect
                label="Público-alvo"
                icon={<Users className="h-4 w-4" />}
                value={audience}
                onValueChange={setAudience}
                options={AUDIENCES}
                disabled={loading}
              />
              <StructuredSelect
                label="Faixa de preço por kit"
                value={budget}
                onValueChange={setBudget}
                options={BUDGETS}
                disabled={loading}
              />
              <StructuredSelect
                label="Estilo"
                value={style}
                onValueChange={setStyle}
                options={STYLES}
                disabled={loading}
              />
              <StructuredSelect
                label="Quantidade de kits"
                icon={<PackageCheck className="h-4 w-4" />}
                value={quantity}
                onValueChange={setQuantity}
                options={QUANTITIES}
                disabled={loading}
              />
            </div>

            <div className="rounded-xl border bg-muted/30 p-4 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">Dica da IA</p>
              Quanto mais contexto sobre ocasião, materiais e público, melhores serão as composições
              sugeridas.
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              {loading && !result ? (
                <Button type="button" variant="outline" onClick={cancelGeneration}>
                  Cancelar geração
                </Button>
              ) : (
                <Button type="button" variant="outline" onClick={clearForm} className="gap-2">
                  <RotateCcw className="h-4 w-4" /> Limpar campos
                </Button>
              )}
              <Button
                onClick={handleGenerate}
                disabled={
                  loading || catalogLoading || prompt.trim().length < KIT_AI_MIN_PROMPT_LENGTH
                }
                className="gap-2"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                {generatingNew ? (
                  'Gerando nova sugestão...'
                ) : loading && !result ? (
                  'Gerando...'
                ) : catalogLoading ? (
                  'Carregando catálogo...'
                ) : (
                  <span>{'\u0047\u0065\u0072\u0061\u0072\u0020\u0073\u0075\u0067\u0065\u0073\u0074\u00f5\u0065\u0073'}</span>
                )}
              </Button>
              {generatingNew && (
                <Button type="button" variant="secondary" onClick={cancelGeneration}>
                  Cancelar geração
                </Button>
              )}
            </div>
          </section>

          <section
            className="rounded-xl border bg-card p-5"
            aria-live="polite"
            aria-label="Sugestão gerada pela IA"
          >
            <KitAISuggestionPreview
              suggestion={suggestion}
              briefing={result?.briefing ?? null}
              alternatives={alternatives}
              activeIndex={alternativeIndex}
              onIndexChange={setAlternativeIndex}
              loading={loading}
              stale={stale}
              fitAcknowledged={fitAcknowledged}
              onFitAcknowledgedChange={setFitAcknowledged}
              hasExistingItems={hasExistingItems}
              canAppend={!!onAppend}
              onApply={handleApply}
              onAppend={handleAppend}
            />
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StructuredSelect({
  label,
  icon,
  value,
  onValueChange,
  options,
  disabled,
}: {
  label: string;
  icon?: ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  options: string[];
  disabled: boolean;
}) {
  const id = `kit-ai-${label.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`;
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="flex items-center gap-2">
        {icon}
        {label}
      </Label>
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger id={id}>
          <SelectValue placeholder="Selecione" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
