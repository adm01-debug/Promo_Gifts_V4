import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DEFAULT_MAGAZINE_CONTENT, type Magazine } from '@/types/magazine';
import { MagazinePublishedMenuItems } from '../components/MagazineRecipientActions';

vi.mock('@/components/envio-cliente/EnviarAoClienteDialog', () => ({
  EnviarAoClienteDialog: () => null,
}));

const rascunho: Magazine = {
  id: 'rev-1',
  ownerId: 'vend-1',
  organizationId: null,
  title: 'Revista',
  subtitle: '',
  templateId: 'editorial-magazine',
  branding: {
    clientName: null,
    clientLogoUrl: null,
    clientCrmId: null,
    colors: { primary: '#000', secondary: '#000', text: '#000' },
    category: null,
  },
  content: DEFAULT_MAGAZINE_CONTENT,
  items: [],
  pageOrder: null,
  status: 'draft',
  publicToken: null,
  viewCount: 0,
  publishedAt: null,
  archivedAt: null,
  createdAt: '2027-01-01T00:00:00Z',
  updatedAt: '2027-01-01T00:00:00Z',
  editVersion: 1,
};

function menu(pode: boolean, onSendPdf = vi.fn()) {
  render(
    <DropdownMenu open>
      <DropdownMenuTrigger>menu</DropdownMenuTrigger>
      <DropdownMenuContent>
        <MagazinePublishedMenuItems
          magazine={rascunho}
          onSend={vi.fn()}
          onWho={vi.fn()}
          onSendPdf={onSendPdf}
          podeEnviarPdf={() => pode}
        />
      </DropdownMenuContent>
    </DropdownMenu>,
  );
  return onSendPdf;
}

describe('revista: Enviar PDF ao cliente', () => {
  it('aparece para o dono ou supervisor, mesmo sem publicar (não há link)', () => {
    const onSendPdf = menu(true);
    fireEvent.click(screen.getByTestId('magazine-send-pdf-rev-1'));
    expect(onSendPdf).toHaveBeenCalledWith(rascunho);
    expect(screen.queryByTestId('magazine-send-rev-1')).toBeNull();
  });

  it('não aparece para quem não pode', () => {
    menu(false);
    expect(screen.queryByTestId('magazine-send-pdf-rev-1')).toBeNull();
  });
});
