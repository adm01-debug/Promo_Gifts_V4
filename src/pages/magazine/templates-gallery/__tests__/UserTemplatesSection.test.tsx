import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const svc = vi.hoisted(() => ({
  list: vi.fn(),
  rename: vi.fn(),
  setShared: vi.fn(),
  remove: vi.fn(),
}));
const mag = vi.hoisted(() => ({
  create: vi.fn(),
  updateBranding: vi.fn(),
  updateContent: vi.fn(),
}));
const navigate = vi.hoisted(() => vi.fn());

vi.mock('@/services/magazineUserTemplatesService', () => ({
  magazineUserTemplatesService: svc,
  USER_TEMPLATE_NAME_MAX: 120,
}));
vi.mock('@/services/magazineService', () => ({ magazineService: mag }));
vi.mock('react-router-dom', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useNavigate: () => navigate,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { UserTemplatesSection } from '../UserTemplatesSection';

const mine = {
  id: 't1',
  name: 'Meu azul',
  templateId: 'catalog-list',
  ownerId: 'u1',
  organizationId: 'org1',
  sharedInOrg: false,
  branding: { colors: { primary: '#1' } },
  content: { showPrice: false },
  createdAt: '',
  updatedAt: '',
};
const fromOrg = { ...mine, id: 't2', name: 'Da casa', ownerId: 'u2', sharedInOrg: true };

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <UserTemplatesSection userId="u1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('UserTemplatesSection', () => {
  beforeEach(() => {
    Object.values(svc).forEach((f) => f.mockReset());
    Object.values(mag).forEach((f) => f.mockReset());
    navigate.mockReset();
  });

  it('mostra estado vazio', async () => {
    svc.list.mockResolvedValue([]);
    renderSection();
    expect(await screen.findByText(/ainda não salvou templates/i)).toBeInTheDocument();
  });

  it('mostra erro com repetir', async () => {
    svc.list.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce([mine]);
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: /tentar de novo/i }));
    expect(await screen.findByText('Meu azul')).toBeInTheDocument();
  });

  it('"Usar" cria a revista, aplica cores e conteúdo e navega', async () => {
    svc.list.mockResolvedValue([mine, fromOrg]);
    mag.create.mockResolvedValue({ id: 'm9' });
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: /usar template/i }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/magazine/m9'));
    expect(mag.create).toHaveBeenCalledWith({
      ownerId: 'u1',
      organizationId: 'org1',
      templateId: 'catalog-list',
    });
    expect(mag.updateBranding).toHaveBeenCalledWith('m9', { colors: { primary: '#1' } });
    expect(mag.updateContent).toHaveBeenCalledWith('m9', { showPrice: false });
  });

  it('aba da organização não oferece renomear/excluir para template alheio', async () => {
    svc.list.mockResolvedValue([mine, fromOrg]);
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: /da organização/i }));
    expect(await screen.findByText('Da casa')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /excluir da casa/i })).toBeNull();
  });

  it('excluir pede confirmação e chama o serviço', async () => {
    svc.list.mockResolvedValue([mine]);
    svc.remove.mockResolvedValue(undefined);
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: /excluir meu azul/i }));
    expect(svc.remove).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: /^excluir$/i }));
    await waitFor(() => expect(svc.remove).toHaveBeenCalledWith('t1'));
  });
});
