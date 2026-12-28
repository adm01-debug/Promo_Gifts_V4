import '@testing-library/jest-dom';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitTemplates } from '../KitTemplates';

const m = vi.hoisted(() => ({
  templates: [] as unknown[],
  error: null as string | null,
  clone: vi.fn(),
  navigate: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => m.navigate,
}));
vi.mock('@/hooks/kit-builder/useKitTemplates', () => ({
  useKitTemplates: () => ({
    templates: m.templates,
    isLoading: false,
    templatesError: m.error,
    refetchTemplates: m.refetch,
    cloneTemplate: m.clone,
    isCloning: false,
  }),
}));

const template = (id: string, name: string) => ({
  id,
  name,
  description: 'Curado pela administração',
  icon: 'Package',
  items_data: [{ id: 'p1' }],
});
const view = (visible = true) =>
  render(
    <MemoryRouter>
      <KitTemplates visible={visible} />
    </MemoryRouter>,
  );

beforeEach(() => {
  m.templates = [template('t1', 'Kit Onboarding 2027')];
  m.error = null;
  m.clone.mockReset().mockResolvedValue({ id: 'kit-novo' });
  m.navigate.mockReset();
  m.refetch.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('kits em destaque no começo do montador', () => {
  it('mostra só o que o administrador cadastrou', () => {
    view();
    expect(screen.getByText('Kit Onboarding 2027')).toBeInTheDocument();
    expect(screen.queryByText('Kit Boas-Vindas')).not.toBeInTheDocument();
  });

  it('escolher um destaque cria um kit novo e abre o montador nele', async () => {
    view();
    await userEvent.click(screen.getByRole('button', { name: /Kit Onboarding 2027/ }));
    expect(m.clone).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));
    await waitFor(() =>
      expect(m.navigate).toHaveBeenCalledWith('/montar-kit?kit=kit-novo&origin=template'),
    );
  });

  it('some sem destaque cadastrado ou com o kit já começado', () => {
    m.templates = [];
    expect(view().container).toBeEmptyDOMElement();
    cleanup();
    m.templates = [template('t1', 'Kit Onboarding 2027')];
    expect(view(false).container).toBeEmptyDOMElement();
  });

  it('oferece tentar de novo quando a consulta falha', async () => {
    m.templates = [];
    m.error = 'offline';
    view();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(m.refetch).toHaveBeenCalled();
  });
});
