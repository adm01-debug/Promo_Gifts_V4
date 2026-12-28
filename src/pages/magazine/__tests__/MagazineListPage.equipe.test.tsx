/**
 * Sem o link público, a equipe continua abrindo, editando, duplicando, excluindo
 * e mandando a revista finalizada pelo "Enviar PDF ao cliente".
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_MAGAZINE_CONTENT, type Magazine } from '@/types/magazine';
import MagazineListPage from '../MagazineListPage';

const revista: Magazine = {
  id: 'rev-1',
  ownerId: 'vend-1',
  organizationId: null,
  title: 'Revista da equipe',
  subtitle: '',
  templateId: 'editorial-magazine',
  branding: {
    clientName: 'Cliente Exemplo',
    clientLogoUrl: null,
    clientCrmId: null,
    colors: { primary: '#000', secondary: '#000', text: '#000' },
    category: null,
  },
  content: DEFAULT_MAGAZINE_CONTENT,
  items: [],
  pageOrder: null,
  status: 'published',
  publicToken: 'a'.repeat(48),
  viewCount: 7,
  publishedAt: '2027-01-01T00:00:00Z',
  archivedAt: null,
  createdAt: '2027-01-01T00:00:00Z',
  updatedAt: '2027-01-01T00:00:00Z',
  editVersion: 1,
};

vi.mock('@/services/magazineService', () => ({
  magazineService: {
    listOverview: vi.fn(() => Promise.resolve([revista])),
    countItemsByMagazine: vi.fn(() => Promise.resolve(new Map([['rev-1', 3]]))),
  },
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'vend-1' }, isSupervisorOrAbove: false }),
}));
vi.mock('../hooks/useMagazineGoldImport', () => ({ useMagazineGoldImport: () => undefined }));
vi.mock('../hooks/useBluePremiumTheme', () => ({ useBluePremiumTheme: () => undefined }));
vi.mock('../components/MagazineCardThumbnail', () => ({ MagazineCardThumbnail: () => null }));
vi.mock('@/components/envio-cliente/EnviarAoClienteDialog', () => ({
  EnviarAoClienteDialog: ({ materialId }: { materialId: string }) => (
    <div data-testid="envio-cliente">{materialId}</div>
  ),
}));

describe('MagazineListPage — revista finalizada', () => {
  it('abre a revista dentro do sistema e mantém as ações da equipe', async () => {
    render(
      <HelmetProvider>
        <MemoryRouter>
          <MagazineListPage />
        </MemoryRouter>
      </HelmetProvider>,
    );

    const card = await screen.findByTestId('magazine-card-rev-1');
    expect(within(card).getByText('Finalizada')).toBeInTheDocument();
    expect(within(card).getByText('Cliente Exemplo')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /abrir revista/i })).toHaveAttribute(
      'href',
      '/magazine/rev-1/print',
    );

    fireEvent.pointerDown(within(card).getByTestId('magazine-menu-rev-1'), {
      button: 0,
      ctrlKey: false,
    });
    expect(await screen.findByRole('menuitem', { name: /editar/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /duplicar/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /excluir/i })).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /ver pública|enviar para cliente|quem abriu/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('magazine-send-pdf-rev-1'));
    expect(await screen.findByTestId('envio-cliente')).toHaveTextContent('rev-1');
  });
});
