import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SocialLoginSection } from '../SocialLoginSection';

vi.mock('../SocialLoginButtons', () => ({
  SocialLoginButtons: () => <button type="button">Continuar com Google</button>,
}));

const respond = (body: unknown, ok = true) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status: ok ? 200 : 500 }));

describe('SocialLoginSection', () => {
  afterEach(() => vi.restoreAllMocks());

  it('mostra o botão quando o provedor está ligado no servidor', async () => {
    const fetchMock = respond({ external: { email: true, google: true } });
    render(<SocialLoginSection />);
    expect(await screen.findByRole('button', { name: 'Continuar com Google' })).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/\/auth\/v1\/settings$/);
  });

  it.each([
    ['desligado', { external: { email: true, google: false } }, true],
    ['ausente da resposta', { external: {} }, true],
    ['com o servidor em erro', { external: { google: true } }, false],
  ])('não mostra o botão com o provedor %s', async (_caso, body, ok) => {
    const fetchMock = respond(body, ok);
    const { container } = render(<SocialLoginSection />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });
});
