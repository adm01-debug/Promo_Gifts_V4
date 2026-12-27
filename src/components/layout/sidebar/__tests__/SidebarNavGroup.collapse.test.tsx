/* eslint-disable @typescript-eslint/require-await */
/**
 * Na sidebar real (SidebarReorganized):
 *  1) mesmo em rota relevante o usuário colapsa o grupo "Orçamentos" pelo header;
 *  2) sem troca de pathname o grupo continua colapsado;
 *  3) o destaque do header depende do item ativo, não de aberto/fechado;
 *  4) trocar de rota reabre o grupo.
 */
import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// react-router-dom exports `Router` as a component value, not a type. Derive the
// data-router type from the factory's return instead.
type Router = ReturnType<typeof createMemoryRouter>;
import { TooltipProvider } from '@/components/ui/tooltip';
import { SidebarReorganized } from '../../SidebarReorganized';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    isAdmin: false,
    isDev: false,
    isSupervisorOrAbove: false,
    rolesLoaded: true,
    user: { id: 'u1' },
  }),
}));
vi.mock('@/hooks/auth', () => ({
  useRBAC: () => ({ hasPermission: () => true }),
}));
vi.mock('@/lib/routePrefetch', () => ({
  getPrefetchHandlers: () => ({ onMouseEnter: () => {}, onTouchStart: () => {} }),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));
vi.mock('../SidebarBrandHeader', () => ({ SidebarBrandHeader: () => null }));
vi.mock('../RestrictedRouteNotice', () => ({ RestrictedRouteNotice: () => null }));

function setupRouter(initialEntries: string[], initialIndex = 0): Router {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: <SidebarReorganized isOpen={false} onToggle={() => {}} />,
      },
    ],
    { initialEntries, initialIndex },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  return router;
}

function getGroupHeader(): HTMLButtonElement {
  return screen.getByRole('button', { name: /(recolher|expandir) grupo orçamentos/i }) as HTMLButtonElement;
}

function isCollapsed(): boolean {
  return getGroupHeader().getAttribute('aria-expanded') === 'false';
}

function getChildLink(label: string): HTMLElement | null {
  return screen.queryByRole('link', { name: new RegExp(`^${label}`, 'i') });
}

async function clickHeader() {
  // eslint-disable-next-line @typescript-eslint/require-await
  await act(async () => {
    fireEvent.click(getGroupHeader());
  });
}

async function go(router: Router, delta: number) {
  // eslint-disable-next-line @typescript-eslint/require-await
  await act(async () => {
    router.navigate(delta);
  });
}

async function pushTo(router: Router, path: string) {
  await act(async () => {
    await router.navigate(path);
  });
}

describe('SidebarNavGroup — colapso manual com auto-expansão ativa', () => {
  it('inicia auto-expandido em rota relevante (/orcamentos/novo) e mostra os 3 filhos', () => {
    setupRouter(['/orcamentos/novo']);
    expect(isCollapsed()).toBe(false);
    expect(getChildLink('Novo Orçamento')).toBeInTheDocument();
    expect(getChildLink('Orçamentos')).toBeInTheDocument();
    expect(getChildLink('Carrinhos')).toBeInTheDocument();
  });

  it('usuário pode colapsar manualmente clicando no header — filhos somem', async () => {
    setupRouter(['/orcamentos/novo']);
    expect(isCollapsed()).toBe(false);

    await clickHeader();

    expect(isCollapsed()).toBe(true);
    // CollapsibleContent só renderiza quando isOpen — filhos somem do DOM.
    expect(getChildLink('Novo Orçamento')).not.toBeInTheDocument();
    expect(getChildLink('Orçamentos')).not.toBeInTheDocument();
    expect(getChildLink('Carrinhos')).not.toBeInTheDocument();
  });

  it('após colapso manual, novo clique reabre o grupo (toggle simétrico)', async () => {
    setupRouter(['/orcamentos/novo']);
    await clickHeader(); // colapsa
    expect(isCollapsed()).toBe(true);

    await clickHeader(); // reabre
    expect(isCollapsed()).toBe(false);
    expect(getChildLink('Novo Orçamento')).toBeInTheDocument();
  });

  it('estado colapsado persiste em re-renders enquanto o pathname não mudar', async () => {
    const router = setupRouter(['/orcamentos/novo?a=1']);
    await clickHeader();
    expect(isCollapsed()).toBe(true);

    // Mudança APENAS de query (mesmo pathname) — não pode reabrir.
    await pushTo(router, '/orcamentos/novo?a=2');
    expect(isCollapsed()).toBe(true);

    await pushTo(router, '/orcamentos/novo?a=3&b=4');
    expect(isCollapsed()).toBe(true);

    // Hash-only também preserva.
    await pushTo(router, '/orcamentos/novo?a=3&b=4#topo');
    expect(isCollapsed()).toBe(true);
  });
});

describe('SidebarNavGroup — destaque visual do header consistente em ambos os estados', () => {
  function headerHasActiveStyle(): boolean {
    const cls = getGroupHeader().className;
    return cls.includes('text-primary/90') && cls.includes('bg-primary/[0.03]');
  }

  it.each([['/orcamentos/novo'], ['/orcamentos'], ['/carrinhos']])(
    'em %s o header tem destaque ativo, mesmo após colapso manual',
    async (path) => {
      setupRouter([path]);
      expect(headerHasActiveStyle()).toBe(true);

      await clickHeader();
      expect(isCollapsed()).toBe(true);
      // Destaque do header NÃO depende de isOpen — depende de hasActiveItem.
      expect(headerHasActiveStyle()).toBe(true);
    },
  );

  it('em rota neutra (/dashboard) o header NÃO tem destaque ativo, aberto ou colapsado', async () => {
    setupRouter(['/dashboard']);
    expect(headerHasActiveStyle()).toBe(false);

    await clickHeader(); // /dashboard ainda mantém defaultOpen=true => primeiro clique colapsa
    expect(isCollapsed()).toBe(true);
    expect(headerHasActiveStyle()).toBe(false);
  });
});

describe('SidebarNavGroup — alternância entre rotas relevantes re-aplica auto-expansão (contrato real)', () => {
  it('colapsado em /orcamentos/novo, ao navegar para /carrinhos o grupo VOLTA a expandir (computeAutoOpen reaplica)', async () => {
    const router = setupRouter(['/orcamentos/novo']);
    await clickHeader();
    expect(isCollapsed()).toBe(true);

    await pushTo(router, '/carrinhos');
    expect(isCollapsed()).toBe(false); // contrato: troca de rota reaplica auto-open
    expect(getChildLink('Carrinhos')).toBeInTheDocument();
  });

  it('colapsado em /orcamentos/novo, back para rota anterior /carrinhos também reaplica auto-open', async () => {
    const router = setupRouter(['/carrinhos', '/orcamentos/novo'], 1);
    await clickHeader();
    expect(isCollapsed()).toBe(true);

    await go(router, -1); // -> /carrinhos
    expect(isCollapsed()).toBe(false);
    expect(getChildLink('Carrinhos')).toBeInTheDocument();
  });

  it('forward após back também reaplica auto-open mesmo se o usuário tinha colapsado antes', async () => {
    const router = setupRouter(['/carrinhos', '/orcamentos/novo'], 1);
    await clickHeader(); // colapsa em /orcamentos/novo
    await go(router, -1); // back -> /carrinhos: expande
    expect(isCollapsed()).toBe(false);

    await clickHeader(); // colapsa em /carrinhos
    expect(isCollapsed()).toBe(true);

    await go(router, 1); // forward -> /orcamentos/novo: expande novamente
    expect(isCollapsed()).toBe(false);
    expect(getChildLink('Novo Orçamento')).toBeInTheDocument();
  });

  it('em rota neutra (/dashboard), o grupo respeita defaultOpen=true e o usuário pode colapsá-lo; ir a uma rota relevante reabre', async () => {
    const router = setupRouter(['/dashboard']);
    expect(isCollapsed()).toBe(false); // defaultOpen
    await clickHeader();
    expect(isCollapsed()).toBe(true);

    await pushTo(router, '/orcamentos/novo');
    expect(isCollapsed()).toBe(false);
    expect(getChildLink('Novo Orçamento')).toBeInTheDocument();
  });

  it('ao re-expandir após troca de rota, os 3 itens-filhos voltam visíveis E o destaque migra para o item correto', async () => {
    const router = setupRouter(['/orcamentos/novo']);
    await clickHeader();
    expect(isCollapsed()).toBe(true);

    await pushTo(router, '/carrinhos/abc-123');
    expect(isCollapsed()).toBe(false);

    const carrinhos = getChildLink('Carrinhos')!;
    expect(carrinhos.className).toContain('bg-primary/10'); // ativo
    expect(within(carrinhos).queryByText(/orçamentos/i)).toBeNull(); // não vazou
    const novo = getChildLink('Novo Orçamento')!;
    expect(novo.className).not.toContain('bg-primary/10');
  });
});
