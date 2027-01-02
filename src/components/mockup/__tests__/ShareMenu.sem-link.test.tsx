/**
 * ShareMenu — E739 (regra do dono: Gifts não tem link público).
 *
 * O menu do mockup só pode OFERECER o download local (PNG/PDF). "Copiar link",
 * WhatsApp e e-mail mandavam uma URL assinada de 7 dias que abre sem login —
 * foram retirados. Este teste clica no gatilho, abre o menu de verdade e prova
 * que nenhum item oferece link. O download continua.
 *
 * Execução: npx vitest run src/components/mockup/__tests__/ShareMenu.sem-link.test.tsx
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ShareMenu } from '@/components/mockup/ShareMenu';

const resolveMockupAssetUrlMock = vi.fn((url: string) => Promise.resolve(url));

vi.mock('@/lib/mockup-storage', () => ({
  resolveMockupAssetUrl: (url: string) => resolveMockupAssetUrlMock(url),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const downloadClicks: string[] = [];
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;
const originalOpen = window.open;

function renderMenu() {
  return render(<ShareMenu mockupUrl="https://storage.example/private/mockup.png" productName="Caneca" techniqueName="Laser" />);
}

// O gatilho do Radix DropdownMenu abre no pointerdown (botão primário), não no click puro.
async function abrirMenu() {
  const trigger = screen.getByRole('button', { name: 'Compartilhar mockup' });
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.click(trigger);
  return screen.findAllByRole('menuitem');
}

beforeEach(() => {
  resolveMockupAssetUrlMock.mockClear();
  downloadClicks.length = 0;
  URL.createObjectURL = vi.fn(() => 'blob:mockup');
  URL.revokeObjectURL = vi.fn();
  window.open = vi.fn();
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(new Blob(['png'], { type: 'image/png' })),
      }),
    ),
  );
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(() => Promise.resolve()) },
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloadClicks.push(this.download);
  });
});

afterEach(() => {
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  window.open = originalOpen;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ShareMenu — E739: o menu não oferece link', () => {
  it('abre o menu e só oferece Download PNG e Download PDF — nada de link, WhatsApp ou e-mail', async () => {
    renderMenu();
    await abrirMenu();

    const items = await screen.findAllByRole('menuitem');
    const labels = items.map((item) => item.textContent?.trim());

    expect(labels).toEqual(['Download PNG', 'Download PDF']);
    expect(screen.queryByText(/copiar link/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/whatsapp/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/e-?mail/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/compartilhar/i)).not.toBeInTheDocument();
  });

  it('não grava nada na área de transferência ao abrir o menu', async () => {
    renderMenu();
    await abrirMenu();

    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
    expect(window.open).not.toHaveBeenCalled();
  });

  it('Download PNG continua baixando o arquivo', async () => {
    renderMenu();
    await abrirMenu();
    fireEvent.click(await screen.findByText('Download PNG'));

    await waitFor(() => expect(downloadClicks).toContain('mockup-Caneca.png'));
    expect(resolveMockupAssetUrlMock).toHaveBeenCalledWith('https://storage.example/private/mockup.png');
    expect(window.open).not.toHaveBeenCalled();
  });
});