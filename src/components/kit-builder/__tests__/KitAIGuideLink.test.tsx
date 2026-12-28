import { describe, it, expect } from 'vitest';
import * as RTL from '@testing-library/react';
import { screen, fireEvent } from '@testing-library/react';
import { KitAIGuideLink } from '../KitAIGuideLink';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';

// O host do guia lê `?guia=` via `useSearchParams`; sem Router o componente
// explode. Envolve cada render num MemoryRouter em vez de mudar cada chamada.
const render = (ui: ReactNode, opts?: Parameters<typeof RTL.render>[1]) =>
  RTL.render(ui, {
    ...opts,
    wrapper: ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>,
  });


describe('KitAIGuideLink', () => {
  it('abre o guia direto no capítulo de IA', async () => {
    render(<KitAIGuideLink />);

    fireEvent.click(screen.getByRole('button', { name: 'Ver como funciona' }));

    expect(await screen.findByText(/a IA sugere uma composição completa/)).toBeInTheDocument();
  });
});
