import type {
  MagicUpProduct,
  ProductColor,
  SelectedClient,
  Technique,
} from '@/hooks/intelligence/useMagicUpState';
import type { ScenePrompt } from '@/components/magic-up/PromptBank';
import type {
  MagicUpBrandKit,
  MagicUpBrief,
  MagicUpCampaign,
  MagicUpCopyPack,
  MagicUpCreativeControls,
  MagicUpQualityScore,
  MagicUpRefinement,
} from '@/pages/magic-up/magicUpStrategy';

export interface GenerationDeps {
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
