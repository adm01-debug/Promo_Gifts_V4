import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { ArtworkColorPicker } from '@/components/kit-builder/ArtworkColorPicker';
import {
  artworkRecipients,
  useApplyArtworkToTargets,
  type ArtworkTarget,
} from '@/hooks/kit-builder/useApplyArtworkToTargets';
import { artworkUrlsFromPersonalization } from '@/hooks/kit-builder/useKitArtworkHistory';
import type { KitItemPersonalization } from '@/lib/kit-builder/types';

vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

function target(
  key: string,
  personalization: KitItemPersonalization,
  allowsArtwork = true,
): ArtworkTarget {
  return { key, allowsArtwork, personalization, onChange: vi.fn() };
}

function isClickable(
  action: unknown,
): action is { onClick: (event: React.MouseEvent<HTMLButtonElement>) => void } {
  return typeof action === 'object' && action !== null && 'onClick' in action;
}

describe('cores da arte', () => {
  it('aceita Pantone digitado e recusa texto livre', () => {
    const onToggle = vi.fn();
    render(<ArtworkColorPicker value={[]} onToggle={onToggle} />);
    const input = screen.getByLabelText('Cores da arte');

    fireEvent.change(input, { target: { value: 'azul' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Cor não reconhecida');
    expect(onToggle).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '286 c' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onToggle).toHaveBeenCalledWith('Pantone 286 C');
  });
});

describe('aplicar a arte a vários itens', () => {
  const source = target('a', { enabled: true, artworkUrl: 'logo.png' });
  const other = target('b', { enabled: true, artworkUrl: 'antigo.png' });
  const disabled = target('c', { enabled: false });
  const noPrint = target('d', { enabled: true }, false);
  const targets = [source, other, disabled, noPrint];

  it('só alcança item personalizado que aceita gravação', () => {
    expect(artworkRecipients(targets, 'a').map((t) => t.key)).toEqual(['b']);
  });

  it('aplica, e o desfazer devolve a arte anterior', () => {
    const { result, rerender } = renderHook((current) => useApplyArtworkToTargets(current), {
      initialProps: targets,
    });
    result.current('a');
    expect(other.onChange).toHaveBeenCalledWith({
      enabled: true,
      artworkUrl: 'logo.png',
      generatedMockupUrl: undefined,
    });
    expect(disabled.onChange).not.toHaveBeenCalled();

    const applied = target('b', { enabled: true, artworkUrl: 'logo.png' });
    rerender([source, applied, disabled, noPrint]);
    const action = vi.mocked(toast.success).mock.calls[0]?.[1]?.action;
    render(
      <button type="button" onClick={(e) => isClickable(action) && action.onClick(e)}>
        desfazer
      </button>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'desfazer' }));
    expect(applied.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ artworkUrl: 'antigo.png' }),
    );
  });
});

describe('artes já enviadas', () => {
  it('lê a arte da caixa e dos itens de um kit salvo', () => {
    expect(
      artworkUrlsFromPersonalization({
        box: { artworkUrl: 'caixa.png' },
        items: { x: { artworkUrl: 'item.png' }, y: { enabled: false } },
      }),
    ).toEqual(['caixa.png', 'item.png']);
    expect(artworkUrlsFromPersonalization(null)).toEqual([]);
  });
});
