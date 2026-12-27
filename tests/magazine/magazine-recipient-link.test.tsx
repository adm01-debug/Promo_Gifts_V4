import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const openRecipientLink = vi.fn();
const reportRecipientProgress = vi.fn();

vi.mock('@/services/magazineRecipientService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/magazineRecipientService')>();
  return {
    ...actual,
    openRecipientLink: (...args: unknown[]) => openRecipientLink(...args),
    reportRecipientProgress: (...args: unknown[]) => reportRecipientProgress(...args),
  };
});

vi.mock('@/pages/magazine/PublicMagazineView', () => ({
  default: ({ tokenOverride }: { tokenOverride?: string }) => (
    <div data-testid="public-view">token:{tokenOverride}</div>
  ),
}));

import { buildRecipientUrl } from '@/services/magazineRecipientService';
import RecipientMagazineView from '@/pages/magazine/RecipientMagazineView';
import {
  buildWhatsAppMessage,
  recipientErrorMessage,
} from '@/pages/magazine/components/MagazineSendToClientDialog';
import { describePlace } from '@/pages/magazine/components/MagazineRecipientsDialog';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/r/:code" element={<RecipientMagazineView />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  openRecipientLink.mockReset();
  reportRecipientProgress.mockReset();
});

describe('buildRecipientUrl', () => {
  it('sem subdomínio usa <origem>/r/<código>', () => {
    expect(
      buildRecipientUrl(
        { code: 'abcdefghij', companySlug: 'acme' },
        { origin: 'https://www.promogifts.com.br/', subdomain: false },
      ),
    ).toBe('https://www.promogifts.com.br/r/abcdefghij');
  });

  it('com subdomínio usa o nome da empresa', () => {
    expect(
      buildRecipientUrl({ code: 'abcdefghij', companySlug: 'acai-cia-ltda' }, { subdomain: true }),
    ).toBe('https://acai-cia-ltda.promogifts.com.br/abcdefghij');
  });
});

describe('textos do envio e do painel', () => {
  it('mensagem do WhatsApp usa o primeiro nome e o link', () => {
    expect(
      buildWhatsAppMessage({
        contactName: '  Maria Souza ',
        companyName: 'Açaí & Cia',
        magazineTitle: 'Natal 2026',
        url: 'https://x/r/abcdefghij',
      }),
    ).toBe(
      'Olá, Maria! Preparei a revista "Natal 2026" com produtos para a Açaí & Cia: https://x/r/abcdefghij',
    );
  });

  it('erros do banco viram mensagens para o vendedor, sem vazar o texto técnico', () => {
    expect(recipientErrorMessage(new Error('magazine_not_published'))).toMatch(
      /Publique a revista/,
    );
    expect(recipientErrorMessage(new Error('forbidden'))).toMatch(/não tem acesso/);
    expect(recipientErrorMessage(new Error('duplicate key value violates…'))).toBe(
      'Não foi possível gerar o link. Tente de novo.',
    );
  });

  it('local: cidade/UF, país estrangeiro entre parênteses e falta de dado', () => {
    expect(describePlace({ city: 'São Paulo', region: 'SP', country: 'BR' })).toBe('São Paulo/SP');
    expect(describePlace({ city: 'Lisboa', region: '11', country: 'PT' })).toBe('Lisboa/11 (PT)');
    expect(describePlace({ city: null, region: null, country: null })).toBe(
      'Local não identificado',
    );
  });
});

describe('RecipientMagazineView (/r/:code)', () => {
  it('código fora do formato mostra indisponível sem chamar o servidor', async () => {
    renderAt('/r/ABC');
    expect(await screen.findByTestId('recipient-magazine-unavailable')).toBeInTheDocument();
    expect(openRecipientLink).not.toHaveBeenCalled();
  });

  it('abre a revista com o token devolvido e repassa o slug do endereço', async () => {
    openRecipientLink.mockResolvedValue({ status: 'ok', publicToken: 'tok123', openId: 'o1' });
    renderAt('/r/abcdefghij?s=acme');
    expect(await screen.findByTestId('public-view')).toHaveTextContent('token:tok123');
    await waitFor(() => expect(openRecipientLink).toHaveBeenCalledTimes(1));
    expect(openRecipientLink.mock.calls[0][0]).toMatchObject({ code: 'abcdefghij', slug: 'acme' });
    expect(typeof openRecipientLink.mock.calls[0][0].fingerprint).toBe('string');
  });

  it('link desativado mostra mensagem para pedir novo link', async () => {
    openRecipientLink.mockResolvedValue({ status: 'invalid' });
    renderAt('/r/abcdefghij');
    expect(await screen.findByTestId('recipient-magazine-unavailable')).toHaveTextContent(
      /Peça um novo link/,
    );
  });
});
