/**
 * O verso da previa era a mesma foto do produto espelhada (scaleX(-1)). Isso
 * dava ao cliente a impressao de estar vendo a traseira do item, quando o
 * catalogo guarda uma unica foto por produto.
 * Ref.: anexo A, linhas 22/32/47 (previa frente/verso).
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { KitItemPersonalization } from '@/lib/kit-builder';

vi.mock('@/components/mockup/MockupSwitchNotice', () => ({
  useMockupKillSwitch: () => ({ isBlocked: false }),
  MockupSwitchNotice: () => null,
}));
vi.mock('@/hooks/mockup/mockupGenerationService', () => ({
  generateMockupApi: vi.fn(),
}));

import { PersonalizationPreview } from '@/components/kit-builder/PersonalizationConfig';

const personalization = (over: Partial<KitItemPersonalization> = {}): KitItemPersonalization =>
  ({ enabled: true, techniqueName: 'Silk', ...over }) as KitItemPersonalization;

const wrap = (node: React.ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
};

const base = {
  displayName: 'Caneca termica',
  imageUrl: 'https://cdn.example/caneca.png',
  onChange: () => {},
  savedArtworkUrls: [],
};

describe('previa de personalizacao - verso sem foto real', () => {
  it('nao espelha a foto do produto no verso', () => {
    const { container } = wrap(
      <PersonalizationPreview
        {...base}
        personalization={personalization({ positionCode: 'VERSO' })}
      />,
    );
    const imgs = Array.from(container.querySelectorAll('img'));
    expect(imgs.length).toBeGreaterThan(0);
    for (const img of imgs) {
      expect(img.style.transform).not.toContain('scaleX(-1)');
    }
  });

  it('avisa que o verso e ilustrativo quando nao ha previa gerada', () => {
    wrap(
      <PersonalizationPreview
        {...base}
        personalization={personalization({ positionCode: 'VERSO', artworkUrl: undefined })}
      />,
    );
    expect(
      screen.getByText(/Imagem ilustrativa: o cat[a-z?]*logo n[a-z?]*o tem foto do verso/),
    ).toBeTruthy();
  });

  it('no verso sem arte nao oferece o bloco de envio da frente', () => {
    wrap(
      <PersonalizationPreview
        {...base}
        personalization={personalization({ positionCode: 'VERSO', artworkUrl: undefined })}
      />,
    );
    expect(screen.queryByText('Envie ou reutilize uma arte')).toBeNull();
  });
});
