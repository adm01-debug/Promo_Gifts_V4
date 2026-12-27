/**
 * O `secure-upload` devolve só o caminho no bucket privado `personalization-images`.
 * A prévia precisa assinar esse caminho e a `generate-mockup` só aceita logoUrl
 * http(s); o valor salvo no kit continua sendo o caminho (URL assinada expira).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { KitItemPersonalization } from '@/lib/kit-builder';

const PATH = 'verified/kit-maker/artwork/logo.png';
const SIGNED = `https://storage.test/object/sign/personalization-images/${PATH}?token=t`;

const mocks = vi.hoisted(() => ({
  createSignedUrl: vi.fn(),
  from: vi.fn(),
  invokeEdge: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: mocks.from } },
}));
vi.mock('@/lib/edge/safeInvokeCall', () => ({
  invokeEdge: mocks.invokeEdge,
  newIdempotencyKey: () => 'idem-test',
}));
vi.mock('@/components/admin/ImageUploadButton', () => ({ ImageUploadButton: () => null }));
vi.mock('@/components/mockup/MockupSwitchNotice', () => ({
  useMockupKillSwitch: () => ({ isBlocked: false }),
  MockupSwitchNotice: () => null,
}));
vi.mock('sonner', () => ({
  toast: { error: mocks.toastError, info: vi.fn(), success: vi.fn() },
}));

import { PersonalizationPreview } from '@/components/kit-builder/PersonalizationConfig';

const PERSONALIZATION: KitItemPersonalization = {
  enabled: true,
  techniqueName: 'Laser',
  artworkUrl: PATH,
};

function renderPreview(onChange = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <PersonalizationPreview
        displayName="Garrafa"
        imageUrl="https://cdn.test/garrafa.png"
        dimensoes={{ widthCm: 8, heightCm: 20 }}
        personalization={PERSONALIZATION}
        onChange={onChange}
      />
    </QueryClientProvider>,
  );
  return onChange;
}

describe('PersonalizationPreview - arte em bucket privado', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.from.mockReturnValue({ createSignedUrl: mocks.createSignedUrl });
    mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl: SIGNED }, error: null });
    mocks.invokeEdge.mockResolvedValue({
      data: { mockupUrl: 'https://cdn.test/mockup.png' },
      error: null,
    });
  });

  it('mostra a arte com URL assinada, não com o caminho do bucket', async () => {
    renderPreview();

    const art = await screen.findByAltText('Arte enviada para personalização');
    expect(art).toHaveAttribute('src', SIGNED);
    expect(mocks.from).toHaveBeenCalledWith('personalization-images');
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(PATH, 3600);
  });

  it('envia a URL assinada à generate-mockup e mantém o caminho no kit', async () => {
    const onChange = renderPreview();

    fireEvent.click(screen.getByRole('button', { name: 'Gerar personalização' }));

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(mocks.invokeEdge).toHaveBeenCalledWith(
      'generate-mockup',
      expect.objectContaining({ body: expect.objectContaining({ logoUrl: SIGNED }) }),
    );
    expect(onChange).toHaveBeenCalledWith({
      ...PERSONALIZATION,
      generatedMockupUrl: 'https://cdn.test/mockup.png',
    });
  });

  it('não chama a edge quando a arte não pode ser assinada', async () => {
    mocks.createSignedUrl.mockResolvedValue({ data: null, error: new Error('not found') });
    const onChange = renderPreview();

    fireEvent.click(screen.getByRole('button', { name: 'Gerar personalização' }));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        'Não foi possível gerar a prévia',
        expect.anything(),
      ),
    );
    expect(mocks.invokeEdge).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });
});
