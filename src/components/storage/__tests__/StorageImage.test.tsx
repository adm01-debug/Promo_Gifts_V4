import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect } from 'vitest';

const resolved = vi.fn();
vi.mock('@/lib/storage/signed-url', () => ({
  useStorageImageUrl: (url: string | null | undefined) => resolved(url),
}));

import { StorageImage } from '../StorageImage';

describe('StorageImage', () => {
  it('usa a URL assinada devolvida pelo hook em bucket privado', () => {
    resolved.mockReturnValue('https://proj.supabase.co/storage/v1/object/sign/supplier-logos/a.png?token=x');
    render(
      <StorageImage
        src="https://proj.supabase.co/storage/v1/object/public/supplier-logos/a.png"
        alt="Logo"
      />,
    );
    expect(screen.getByAltText('Logo')).toHaveAttribute(
      'src',
      'https://proj.supabase.co/storage/v1/object/sign/supplier-logos/a.png?token=x',
    );
  });

  it('nao renderiza nada quando nao ha URL', () => {
    resolved.mockReturnValue(null);
    const { container } = render(<StorageImage src={null} alt="Logo" />);
    expect(container.querySelector('img')).toBeNull();
  });

  it('repassa atributos de imagem para o <img>', () => {
    resolved.mockReturnValue('https://x/y.png');
    render(<StorageImage src="https://x/y.png" alt="Thumb" className="h-8 w-8" loading="lazy" />);
    const img = screen.getByAltText('Thumb');
    expect(img).toHaveClass('h-8', 'w-8');
    expect(img).toHaveAttribute('loading', 'lazy');
  });
});
