import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { KitAIGuideLink } from '../KitAIGuideLink';

describe('KitAIGuideLink', () => {
  it('abre o guia direto no capítulo de IA', async () => {
    render(<KitAIGuideLink />);

    fireEvent.click(screen.getByRole('button', { name: 'Ver como funciona' }));

    expect(await screen.findByText(/a IA sugere uma composição completa/)).toBeInTheDocument();
  });
});
