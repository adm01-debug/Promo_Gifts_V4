/**
 * Generation + download/share/favorite handlers extracted from useMagicUpState
 */
import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { sanitizeError } from '@/lib/security/sanitize-error';
import type { TablesInsert } from '@/integrations/supabase/types';
import { storeMagicUpImage, toJson, toJsonRecord } from '@/hooks/intelligence/magicUpPersistence';
import {
  type VariationItem,
  type MagicUpProduct,
  type Technique,
  type SelectedClient,
  type ProductColor,
} from '@/hooks/intelligence/useMagicUpState';
import { magicUpShareFileName, prepareMagicUpShare } from '@/hooks/intelligence/magicUpShare';
import type { ScenePrompt } from '@/components/magic-up/PromptBank';
import type { GenerationHistoryItem } from '@/components/magic-up/AdImageResult';
import {
  buildQualityDiagnosis,
  type MagicUpBatchVariant,
  type MagicUpBrandKit,
  type MagicUpBrief,
  type MagicUpCampaign,
  type MagicUpCopyPack,
  type MagicUpCreativeControls,
  type MagicUpCurationStatus,
  type MagicUpGenerationResult,
  type MagicUpQualityDiagnosis,
  type MagicUpQualityScore,
  type MagicUpRefinement,
} from '@/pages/magic-up/magicUpStrategy';
import { createClientLogger } from '@/lib/telemetry/structuredLogger';

import { logger } from '@/lib/logger';
import { invokeEdge, newIdempotencyKey } from '@/lib/edge/safeInvokeCall';
const GENERATION_BLOCKED_MESSAGE =
  'Geração indisponível no momento — verifique limites de uso e tente de novo.';
const MISSING_PRODUCT_OR_LOGO_MESSAGE = 'Selecione o produto e envie o logo antes de gerar.';
/** Clique repetido antes de a tela refletir o estado (evita duas geracoes pagas). */
const IN_FLIGHT_MESSAGE =
  'Ja existe uma geracao em andamento — aguarde ou cancele antes de gerar de novo.';
/** Cancelamento pedido pelo usuario (nao e falha do provedor). */
const CANCELED_MESSAGE = 'Geracao cancelada.';

interface GenerationDeps {
  selectedProduct: MagicUpProduct | null;
  currentImage: string | null;
  logoPreview: string | null;
  effectivePrompt: string;
  selectedColor: ProductColor | null;
  selectedTechnique: Technique | null;
  selectedLocationName: string | null;
  selectedScene: ScenePrompt | null;
  selectedClient: SelectedClient | null;
  userId: string | undefined;
  brief: MagicUpBrief;
  creativeControls: MagicUpCreativeControls;
  qualityScore: MagicUpQualityScore;
  copyPack: MagicUpCopyPack;
  fullPromptPreview: string;
  activeCampaign: MagicUpCampaign | null;
  brandKit: MagicUpBrandKit;
  brandNotes: string;
  activeRefinement: MagicUpRefinement | null;
  /**
   * Magic Up modo de geração:
   * - 'pro' (default): Gemini 3 Pro Image Preview, qualidade máxima
   * - 'fast': Gemini 2.5 Flash Image Preview ("nano-banana"), mais rápido/barato
   *   para iterações e refinamentos
   */
  imageModel?: 'fast' | 'pro';
}

export function useMagicUpGeneration(deps: GenerationDeps) {
  const queryClient = useQueryClient();
  const [generating, setGenerating] = useState(false);
  const [variations, setVariations] = useState<VariationItem[]>([]);
  const [activeVariation, setActiveVariation] = useState(0);
  const [qualityDiagnosis, setQualityDiagnosis] = useState<MagicUpQualityDiagnosis>(() =>
    buildQualityDiagnosis(deps.qualityScore),
  );
  const [curationStatus, setCurationStatus] = useState<MagicUpCurationStatus>('draft');

  const canGenerate = !!(
    deps.selectedProduct &&
    deps.currentImage &&
    deps.logoPreview &&
    deps.effectivePrompt
  );
  const currentVariation = variations[activeVariation] || null;

  // Trava de clique duplo/duas abas: enquanto a geracao paga esta no ar, um novo
  // pedido nao sai (o edge tambem devolve 409 `generation_in_progress`).
  const inFlightRef = useRef(false);
  // AbortController da geracao em andamento: `cancelGeneration` aborta o
  // pedido, encerra o wrapper SEM retry (safeAuthCall) e descarta a imagem.
  const abortRef = useRef<AbortController | null>(null);

  /**
   * Cancela a geracao paga em andamento. Devolve `false` quando nao ha nada
   * para cancelar (ex.: a imagem ja chegou — o custo foi feito e ela e salva).
   */
  const cancelGeneration = useCallback((): boolean => {
    const controller = abortRef.current;
    if (!controller) return false;
    controller.abort();
    return true;
  }, []);

  const analyzeQuality = useCallback(
    async (
      imageUrl: string,
      variantBrief: MagicUpBrief,
      variantControls: MagicUpCreativeControls,
    ): Promise<MagicUpQualityDiagnosis> => {
      const fallback = buildQualityDiagnosis(deps.qualityScore);
      const log = createClientLogger('magicUp.score');
      log.info('score_start', { channel: variantBrief.channel });
      try {
        // E-4/L1155: sem timeout a tela ficava em "gerando" para sempre quando a
        // edge de score pendurava, com a imagem já paga e invisível para o vendedor.
        const { data, error } = await invokeEdge<MagicUpQualityDiagnosis>('magic-up-score', {
          body: {
            imageUrl,
            productName: deps.selectedProduct?.name,
            clientName: deps.selectedClient?.name || deps.activeCampaign?.clientName,
            campaignBrief: variantBrief,
            brandKit: deps.brandKit,
            creativeControls: variantControls,
            promptText: deps.fullPromptPreview || deps.effectivePrompt,
            channel: variantBrief.channel,
            aspectRatio: variantControls.aspectRatio,
          },
          headers: log.headers(),
          timeoutMs: 15_000,
          maxRetries: 1,
        });
        if (error || !data) throw new Error(error?.message || 'Score indisponível');
        // O generic de invokeEdge é só um cast: a edge pode devolver outra forma
        // (200 com corpo de outro contrato) e `data.criteria` chegar ausente, o
        // que estourava TypeError em MagicUpQualityChecklist.tsx:14 e apagava a
        // tela inteira — com a imagem já gerada e paga invisível para o vendedor,
        // exatamente o que o fallback de E-4/L1155 existe para evitar.
        if (!Array.isArray(data.criteria)) throw new Error('Score em formato inesperado');
        log.info('score_ok', { total: data.total, source: data.source });
        return { ...data, source: data.source || 'ai' };
      } catch (error) {
        log.warn('score_fallback', { err: error });
        return fallback;
      }
    },
    [deps],
  );

  const handleGenerate = useCallback(
    async (batchVariant?: MagicUpBatchVariant): Promise<MagicUpGenerationResult> => {
      if (!canGenerate) return { ok: false, error: GENERATION_BLOCKED_MESSAGE };
      const selectedProduct = deps.selectedProduct;
      const logoPreview = deps.logoPreview;
      if (!selectedProduct || !logoPreview) {
        return { ok: false, error: MISSING_PRODUCT_OR_LOGO_MESSAGE };
      }
      if (inFlightRef.current) {
        return { ok: false, error: IN_FLIGHT_MESSAGE };
      }

      const controller = new AbortController();
      abortRef.current = controller;
      inFlightRef.current = true;
      setGenerating(true);
      const log = createClientLogger('magicUp.generate', {
        base: { productId: deps.selectedProduct?.id, channel: deps.brief.channel },
      });
      log.info('generate_start', { batch: batchVariant?.id ?? null });
      try {
        const isLogoUrl = logoPreview.startsWith('http');
        const variantBrief = batchVariant
          ? {
              ...deps.brief,
              channel: batchVariant.channel || deps.brief.channel,
              tone: batchVariant.tone || deps.brief.tone,
            }
          : deps.brief;
        const variantControls = batchVariant?.aspectRatio
          ? { ...deps.creativeControls, aspectRatio: batchVariant.aspectRatio }
          : deps.creativeControls;
        const variantPrompt = [
          batchVariant?.scenePrompt || deps.effectivePrompt,
          batchVariant?.refinementInstruction || deps.activeRefinement?.instruction,
        ]
          .filter(Boolean)
          .join('\n\nREFINEMENT INSTRUCTION: ');
        const { data, error } = await invokeEdge<{
          imageUrl?: string;
          model?: string;
          outputChannel?: string;
          aspectRatio?: string;
          qualityMode?: string;
          creativeMode?: string;
          compositionMode?: string;
          error?: string;
        }>('generate-ad-image', {
          // BUG-MAGICUP-TIMEOUT-1 FIX (2026-08-17): default invokeEdge timeout is
          // 10s; image generation (especially "pro" mode, multimodal) routinely
          // takes longer, causing edge.generate-ad-image_thrown → exhausted after
          // 2 retries at 10s each even when the call would have succeeded.
          timeoutMs: 60_000,
          // Mesma Idempotency-Key para a intencao inteira: se a resposta se
          // perder e o wrapper repetir, `generate-ad-image` devolve a imagem ja
          // gerada (ou 409 enquanto roda) em vez de cobrar outra geracao.
          idempotencyKey: newIdempotencyKey(),
          signal: controller.signal,
          headers: log.headers(),
          body: {
            productImageUrl: deps.currentImage,
            logoBase64: isLogoUrl ? undefined : logoPreview,
            logoUrl: isLogoUrl ? logoPreview : undefined,
            productName: selectedProduct.name,
            productColor: deps.selectedColor?.name || null,
            techniqueName: deps.selectedTechnique?.name || null,
            locationName: deps.selectedLocationName || null,
            scenePrompt: variantPrompt,
            sceneCategory: deps.selectedScene?.category || batchVariant?.id || 'custom',
            brandColorHex: deps.selectedClient?.cor_primaria_hex || null,
            brandColorName: deps.selectedClient?.cor_primaria_nome || null,
            campaignBrief: variantBrief,
            outputChannel: variantBrief.channel,
            aspectRatio: variantControls.aspectRatio,
            qualityMode: variantControls.qualityMode,
            compositionMode: variantControls.composition,
            creativeMode: variantControls.creativeMode,
            negativePrompt: variantControls.negativePrompt,
            brandKit: {
              primaryColor: deps.brandKit.primaryColor,
              secondaryColor: deps.brandKit.secondaryColor,
              toneOfVoice: deps.brandKit.toneOfVoice,
              visualStyle: deps.brandKit.visualStyle,
              requiredWords: deps.brandKit.requiredWords,
              forbiddenWords: deps.brandKit.forbiddenWords,
              notes: deps.brandNotes,
            },
            refinementInstruction:
              batchVariant?.refinementInstruction || deps.activeRefinement?.instruction || null,
            batchVariant: batchVariant || null,
            imageModel: deps.imageModel ?? 'pro',
          },
        });
        if (error) throw new Error(error.message);
        if (data?.imageUrl) {
          // Imagem ja gerada (e paga): daqui em diante cancelar descartaria um
          // resultado cobrado, entao a operacao deixa de ser cancelavel.
          abortRef.current = null;
          let genId: string | null = null;
          const diagnosis = await analyzeQuality(data.imageUrl, variantBrief, variantControls);
          setQualityDiagnosis(diagnosis);
          setCurationStatus('draft');
          const image = await storeMagicUpImage(deps.userId, data.imageUrl);
          if (deps.userId) {
            const generationPayload: TablesInsert<'magic_up_generations'> = {
              user_id: deps.userId,
              campaign_id: deps.activeCampaign?.id || null,
              product_name: selectedProduct.name,
              product_id: selectedProduct.id,
              product_sku: selectedProduct.sku,
              scene_title: deps.selectedScene?.title || null,
              scene_category: deps.selectedScene?.category || batchVariant?.id || 'custom',
              generated_image_url: image.saved,
              client_name: deps.selectedClient?.name || deps.activeCampaign?.clientName || null,
              prompt_text: deps.fullPromptPreview || deps.effectivePrompt,
              // A função não devolve o modelo: vale o modo pedido.
              model: data.model || `magic-up-${deps.imageModel ?? 'pro'}`,
              channel: data.outputChannel || variantBrief.channel,
              aspect_ratio: data.aspectRatio || variantControls.aspectRatio,
              quality_score: diagnosis.total,
              status: 'draft',
              tags: [
                variantBrief.channel,
                variantBrief.objective,
                variantBrief.tone,
                batchVariant?.id,
              ].filter((tag): tag is string => Boolean(tag)),
              copy_pack: deps.copyPack,
              export_presets: ['png', 'jpg-whatsapp', variantControls.aspectRatio],
              metadata: {
                brief: variantBrief,
                creativeControls: variantControls,
                qualityScore: diagnosis.total,
                qualityDiagnosis: diagnosis,
                qualitySource: diagnosis.source,
                curation: { status: 'draft', selectedAt: new Date().toISOString() },
                campaign: deps.activeCampaign,
                brandKit: deps.brandKit,
                brandNotes: deps.brandNotes,
                refinement: deps.activeRefinement,
                batch: batchVariant || null,
                scenePrompt: variantPrompt,
                functionResult: {
                  qualityMode: data.qualityMode,
                  aspectRatio: data.aspectRatio,
                  creativeMode: data.creativeMode,
                  compositionMode: data.compositionMode,
                },
              },
            };
            const { data: inserted, error: insertError } = await supabase
              .from('magic_up_generations')
              .insert(generationPayload)
              .select('id')
              .single();
            if (insertError) {
              toast.warning('Imagem gerada, mas não foi salva no histórico.');
              logger.error('Magic Up history insert error:', insertError);
            }
            if (inserted) genId = inserted.id;
            queryClient.invalidateQueries({ queryKey: ['magic-up-history'] });
          }
          const newVariation: VariationItem = {
            id: genId,
            imageUrl: image.url,
            isFavorite: false,
            qualityScore: diagnosis.total,
            qualityDiagnosis: diagnosis,
            curationStatus: 'draft',
          };
          setVariations((prev) => {
            setActiveVariation(prev.length);
            return [...prev, newVariation];
          });
          log.info('generate_ok', { qualityScore: diagnosis.total, hasGenId: !!genId });
          toast.success('🎉 Imagem publicitária gerada com sucesso!');
          return { ok: true };
        }
        throw new Error(data?.error || 'Nenhuma imagem retornada');
      } catch (err: unknown) {
        // Cancelamento pedido pelo usuario nao e falha: sem toast de erro, sem
        // retry (uma nova tentativa seria outra geracao paga) e sem historico.
        if (controller.signal.aborted) {
          log.warn('generate_canceled', {});
          toast.info(CANCELED_MESSAGE);
          return { ok: false, canceled: true, error: CANCELED_MESSAGE };
        }
        log.error('generate_failed', { err });
        toast.error('Erro ao gerar imagem', { description: sanitizeError(err) });
        return { ok: false, error: sanitizeError(err) };
      } finally {
        inFlightRef.current = false;
        if (abortRef.current === controller) abortRef.current = null;
        setGenerating(false);
      }
    },
    [analyzeQuality, canGenerate, deps, queryClient],
  );

  const handleRunQualityScore = useCallback(async () => {
    if (!currentVariation?.imageUrl) return;
    const diagnosis = await analyzeQuality(
      currentVariation.imageUrl,
      deps.brief,
      deps.creativeControls,
    );
    setQualityDiagnosis(diagnosis);
    setVariations((prev) =>
      prev.map((variation, index) =>
        index === activeVariation
          ? { ...variation, qualityScore: diagnosis.total, qualityDiagnosis: diagnosis }
          : variation,
      ),
    );
    if (currentVariation.id) {
      // BUG-MAGICUP-SCOREUPDATE-PREFETCH-SILENT-FAIL FIX: { data: existing } without error check —
      // RLS failure silently used empty metadata, potentially overwriting stored quality diagnosis.
      const { data: existing, error: existingErr } = await supabase
        .from('magic_up_generations')
        .select('metadata,status')
        .eq('id', currentVariation.id)
        .maybeSingle();
      if (existingErr)
        logger.warn(
          '[magic-up] pre-fetch for score update failed, using empty metadata:',
          existingErr,
        );
      const metadata = toJsonRecord(existing?.metadata);
      const status = (existing?.status as MagicUpCurationStatus | null) || curationStatus;
      // BUG-MAGICUP-SCORE-SILENT-FAIL FIX: bare await swallowed RLS errors.
      const { error: scoreErr } = await supabase
        .from('magic_up_generations')
        .update({
          quality_score: diagnosis.total,
          metadata: {
            ...metadata,
            qualityScore: diagnosis.total,
            qualityDiagnosis: toJson(diagnosis),
            qualitySource: diagnosis.source,
            curation: toJson({
              ...toJsonRecord(metadata.curation),
              status,
              scoreUpdatedAt: new Date().toISOString(),
            }),
          },
        })
        .eq('id', currentVariation.id);
      if (scoreErr) {
        logger.warn('[magic-up] quality score UPDATE failed:', scoreErr);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['magic-up-history'] });
    }
    toast.success('Magic Score atualizado');
  }, [
    activeVariation,
    analyzeQuality,
    currentVariation,
    curationStatus,
    deps.brief,
    deps.creativeControls,
    queryClient,
  ]);

  const handleSetCurationStatus = useCallback(
    async (status: MagicUpCurationStatus) => {
      setCurationStatus(status);
      setVariations((prev) =>
        prev.map((variation, index) =>
          index === activeVariation ? { ...variation, curationStatus: status } : variation,
        ),
      );
      if (currentVariation?.id) {
        // BUG-MAGICUP-CURATIONUPDATE-PREFETCH-SILENT-FAIL FIX: { data: existing } without error
        // check — RLS failure silently used empty metadata, discarding stored quality scores.
        const { data: existing, error: existingErr } = await supabase
          .from('magic_up_generations')
          .select('metadata')
          .eq('id', currentVariation.id)
          .maybeSingle();
        if (existingErr)
          logger.warn(
            '[magic-up] pre-fetch for curation update failed, using empty metadata:',
            existingErr,
          );
        const metadata = toJsonRecord(existing?.metadata);
        // BUG-MAGICUP-CURATION-SILENT-FAIL FIX: bare await swallowed RLS errors;
        // optimistic local state (lines above) diverges from DB on failure.
        const { error: curationErr } = await supabase
          .from('magic_up_generations')
          .update({
            status,
            metadata: {
              ...metadata,
              curation: toJson({
                ...toJsonRecord(metadata.curation),
                status,
                updatedAt: new Date().toISOString(),
              }),
            },
          })
          .eq('id', currentVariation.id);
        if (curationErr) {
          logger.warn('[magic-up] curation status UPDATE failed:', curationErr);
          return;
        }
        queryClient.invalidateQueries({ queryKey: ['magic-up-history'] });
      }
    },
    [activeVariation, currentVariation?.id, queryClient],
  );

  const handleSelectWinningVariation = useCallback(
    (index: number) => {
      setActiveVariation(index);
      const selected = variations[index];
      if (selected?.qualityDiagnosis) setQualityDiagnosis(selected.qualityDiagnosis);
      if (selected?.curationStatus) setCurationStatus(selected.curationStatus);
      setVariations((prev) =>
        prev.map((variation, i) => ({ ...variation, isWinner: i === index })),
      );
      toast.success(`Variação ${index + 1} marcada como vencedora`);
    },
    [variations],
  );

  const handleDownload = useCallback(
    async (format: 'jpg' | 'png' = 'png') => {
      if (!currentVariation?.imageUrl) return;
      try {
        const resp = await fetch(currentVariation.imageUrl);
        const blob = await resp.blob();
        let finalBlob = blob;
        if (format === 'jpg' && blob.type !== 'image/jpeg') {
          const canvas = document.createElement('canvas');
          const img = new Image();
          img.crossOrigin = 'anonymous';
          const imageUrl = URL.createObjectURL(blob);
          await new Promise<void>((resolve, reject) => {
            img.onload = () => {
              canvas.width = img.width;
              canvas.height = img.height;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                reject(new Error('Canvas 2D context is unavailable'));
                return;
              }
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0);
              canvas.toBlob(
                (b) => {
                  if (!b) {
                    reject(new Error('Failed to convert image to JPEG'));
                    return;
                  }
                  finalBlob = b;
                  resolve();
                },
                'image/jpeg',
                0.85,
              );
            };
            img.onerror = () => reject(new Error('Failed to load image for JPEG conversion'));
            img.src = imageUrl;
          }).finally(() => {
            URL.revokeObjectURL(imageUrl);
          });
        }
        const url = URL.createObjectURL(finalBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `magic-up-${deps.selectedProduct?.sku || 'ad'}-${Date.now()}.${format}`;
        a.click();
        URL.revokeObjectURL(url);
      } catch {
        toast.error('Erro ao baixar imagem');
      }
    },
    [currentVariation, deps.selectedProduct],
  );

  const handleShare = useCallback(async () => {
    const share = prepareMagicUpShare(deps, currentVariation?.imageUrl ?? null);
    if (!share.ok) {
      toast.error(share.reason);
      return;
    }
    // `wa.me/?text=` so leva texto: o cliente recebe o nome do criativo, nao o
    // criativo. Quando o navegador sabe compartilhar arquivo (celular), o JPEG
    // vai junto; no desktop o link de texto continua sendo o fallback.
    const imageUrl = currentVariation?.imageUrl;
    if (imageUrl && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const response = await fetch(imageUrl);
        if (response.ok) {
          const blob = await response.blob();
          const file = new File([blob], magicUpShareFileName(deps), {
            type: blob.type || 'image/png',
          });
          const canShareFiles =
            typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
          if (canShareFiles) {
            await navigator.share({ files: [file], text: share.text });
            return;
          }
        }
      } catch (error) {
        // Cancelar o menu de compartilhamento nao e erro: nao abrir o wa.me por cima.
        if (error instanceof Error && error.name === 'AbortError') return;
        logger.warn('Magic Up share: arquivo indisponivel, caindo no link de texto', error);
      }
    }
    window.open(share.url, '_blank');
  }, [currentVariation, deps]);

  const handleToggleFavorite = useCallback(async () => {
    if (!currentVariation?.id) return;
    const newVal = !currentVariation.isFavorite;
    // Optimistic update
    setVariations((prev) =>
      prev.map((v, i) => (i === activeVariation ? { ...v, isFavorite: newVal } : v)),
    );
    const { error: favErr } = await supabase
      .from('magic_up_generations')
      .update({ is_favorite: newVal })
      .eq('id', currentVariation.id);
    if (favErr) {
      // BUG-MAGICUP-FAVORITE-ROLLBACK FIX: revert optimistic update on DB failure.
      setVariations((prev) =>
        prev.map((v, i) => (i === activeVariation ? { ...v, isFavorite: !newVal } : v)),
      );
      logger.warn('[magic-up] Toggle favorite failed — rolled back:', favErr);
    }
    queryClient.invalidateQueries({ queryKey: ['magic-up-history'] });
  }, [currentVariation, activeVariation, queryClient]);

  const handleToggleHistoryFavorite = useCallback(
    async (id: string, current: boolean) => {
      // BUG-MAGICUP-HISTORY-FAVORITE-SILENT-FAIL FIX: bare await swallowed errors.
      const { error: favErr } = await supabase
        .from('magic_up_generations')
        .update({ is_favorite: !current })
        .eq('id', id);
      if (favErr) logger.warn('[magic-up] Toggle history favorite failed:', favErr);
      queryClient.invalidateQueries({ queryKey: ['magic-up-history'] });
    },
    [queryClient],
  );

  const handleDeleteHistory = useCallback(
    async (id: string) => {
      // BUG-MAGICUP-DELETE-SILENT-FAIL FIX: bare await swallowed RLS denials;
      // the success toast fired even when the DB row was not deleted.
      const { error: delErr } = await supabase.from('magic_up_generations').delete().eq('id', id);
      if (delErr) {
        logger.warn('[magic-up] Delete history failed:', delErr);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['magic-up-history'] });
      toast.success('Imagem removida do histórico');
    },
    [queryClient],
  );

  const handleSelectHistory = useCallback((item: GenerationHistoryItem) => {
    const diagnosis = item.metadata?.qualityDiagnosis;
    const newVar: VariationItem = {
      id: item.id,
      imageUrl: item.generated_image_url,
      isFavorite: item.is_favorite,
      qualityScore: item.quality_score || undefined,
      qualityDiagnosis: diagnosis,
      curationStatus: item.status as MagicUpCurationStatus,
    };
    setVariations([newVar]);
    setActiveVariation(0);
    if (diagnosis) setQualityDiagnosis(diagnosis);
    if (item.status) setCurationStatus(item.status as MagicUpCurationStatus);
  }, []);

  return {
    generating,
    variations,
    activeVariation,
    setActiveVariation,
    currentVariation,
    canGenerate,
    setVariations,
    qualityDiagnosis,
    curationStatus,
    handleGenerate,
    cancelGeneration,
    handleDownload,
    handleShare,
    handleRunQualityScore,
    handleSetCurationStatus,
    handleSelectWinningVariation,
    handleToggleFavorite,
    handleToggleHistoryFavorite,
    handleDeleteHistory,
    handleSelectHistory,
  };
}
