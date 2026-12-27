/**
 * Trocar de produto com uma geração no ar: a resposta é do produto anterior e não
 * pode aparecer no novo. A imagem já foi paga, então segue para o histórico.
 */
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { useMagicUpGeneration } from '@/hooks/intelligence/useMagicUpGeneration';
import type { GenerationDeps } from '@/hooks/intelligence/useMagicUpGeneration.types';
import {
  DEFAULT_BRAND_KIT,
  DEFAULT_BRIEF,
  DEFAULT_CREATIVE_CONTROLS,
  buildCopyPack,
  buildMagicScore,
} from '@/pages/magic-up/magicUpStrategy';

const mocks = vi.hoisted(() => ({ invokeMock: vi.fn(), insertMock: vi.fn() }));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ insert: mocks.insertMock }) },
}));
vi.mock('@/hooks/intelligence/magicUpPersistence', () => ({
  storeMagicUpImage: vi.fn(async (_user: string, url: string) => ({ url, saved: url })),
  toJson: (value: unknown) => value,
  toJsonRecord: () => ({}),
}));
vi.mock('@/lib/edge/safeInvokeCall', () => ({
  invokeEdge: mocks.invokeMock,
  newIdempotencyKey: () => 'key-1',
}));

const product = (id: string, name: string) => ({
  id,
  name,
  sku: id.toUpperCase(),
  images: [],
  primary_image_url: `https://example.com/${id}.png`,
});

const deps = (selectedProduct: GenerationDeps['selectedProduct']): GenerationDeps => ({
  selectedProduct,
  currentImage: 'https://example.com/product.png',
  logoPreview: 'https://example.com/logo.png',
  effectivePrompt: 'Cenário corporativo',
  selectedColor: null,
  selectedTechnique: null,
  selectedLocationName: null,
  selectedScene: null,
  selectedClient: null,
  userId: 'user-1',
  brief: DEFAULT_BRIEF,
  creativeControls: DEFAULT_CREATIVE_CONTROLS,
  qualityScore: buildMagicScore({
    hasProduct: true,
    hasLogo: true,
    hasClient: false,
    hasTechnique: false,
    hasBrief: true,
    channel: DEFAULT_BRIEF.channel,
  }),
  copyPack: buildCopyPack({
    productName: 'Caneta',
    clientName: undefined,
    cta: DEFAULT_BRIEF.cta,
    tone: DEFAULT_BRIEF.tone,
    channel: DEFAULT_BRIEF.channel,
  }),
  fullPromptPreview: 'Prompt',
  activeCampaign: null,
  brandKit: DEFAULT_BRAND_KIT,
  brandNotes: '',
  activeRefinement: null,
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

describe('useMagicUpGeneration — produto trocado durante a geração', () => {
  let deliver: () => void;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.insertMock.mockReturnValue({
      select: () => ({ single: () => Promise.resolve({ data: { id: 'gen-1' }, error: null }) }),
    });
    mocks.invokeMock.mockImplementation((name: string) => {
      if (name !== 'generate-ad-image') return Promise.resolve({ data: null, error: null });
      return new Promise((resolve) => {
        deliver = () => resolve({ data: { imageUrl: 'https://example.com/ad.png' }, error: null });
      });
    });
  });

  it('não entrega no produto novo a imagem pedida para o anterior', async () => {
    const { result, rerender } = renderHook((p) => useMagicUpGeneration(deps(p)), {
      wrapper,
      initialProps: product('prod-1', 'Caneta'),
    });
    let pending: ReturnType<typeof result.current.handleGenerate>;
    act(() => {
      pending = result.current.handleGenerate();
    });
    rerender(product('prod-2', 'Garrafa'));
    await act(async () => {
      deliver();
      await expect(pending).resolves.toMatchObject({ ok: false, canceled: true });
    });

    expect(result.current.variations).toHaveLength(0);
    expect(mocks.insertMock).toHaveBeenCalledWith(
      expect.objectContaining({ product_id: 'prod-1' }),
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith('A imagem de Caneta ficou salva no histórico.');
  });

  it('a fila em lote não paga outra geração depois da troca', async () => {
    const { result, rerender } = renderHook((p) => useMagicUpGeneration(deps(p)), {
      wrapper,
      initialProps: product('prod-1', 'Caneta'),
    });
    const stale = result.current.handleGenerate;
    rerender(product('prod-2', 'Garrafa'));

    await act(async () => {
      await expect(stale()).resolves.toMatchObject({ ok: false, canceled: true });
    });
    expect(mocks.invokeMock).not.toHaveBeenCalled();
  });
});
