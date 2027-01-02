import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dbInvoke } from '@/lib/db/postgrest';
import { KitMakerLanding } from '@/components/kit-builder/KitMakerLanding';
import type { KitBox, KitItem } from '@/lib/kit-builder';

vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: vi.fn() }));

const templateState = vi.hoisted(() => ({
  templates: [] as Array<Record<string, unknown>>,
  templatesError: null as string | null,
}));

vi.mock('@/hooks/kit-builder', () => ({
  useKitTemplates: () => ({
    templates: templateState.templates,
    isLoading: false,
    templatesError: templateState.templatesError,
    refetchTemplates: vi.fn().mockResolvedValue(undefined),
    cloneTemplate: vi.fn().mockResolvedValue(null),
    isCloning: false,
  }),
}));

const featuredState = vi.hoisted(() => ({ ids: [] as string[], isError: false }));

vi.mock('@/hooks/kit-builder/useFeaturedKits', () => ({
  useFeaturedKitIds: () => ({
    data: featuredState.isError ? undefined : featuredState.ids,
    isLoading: false,
    isError: featuredState.isError,
    refetch: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock('@/components/kit-builder/KitAIPromptDialog', () => ({
  KitAIPromptDialog: () => <button type="button">Montar com IA</button>,
}));

vi.mock('@/components/kit-builder/KitOccasionSelector', () => ({
  KitOccasionSelector: () => <div data-testid="occasion-selector" />,
}));

const FEATURED_PRODUCTS = [
  {
    id: 'product-1',
    name: 'Garrafa Térmica Eco',
    sku: 'GT-001',
    sale_price: 49.9,
    primary_image_url: 'https://cdn.example.test/garrafa.jpg',
    images: [],
    product_type: 'product',
  },
  {
    id: 'product-2',
    name: 'Caderno Executivo',
    sku: 'CE-001',
    sale_price: 27.4,
    primary_image_url: 'https://cdn.example.test/caderno.jpg',
    images: [],
    product_type: 'product',
  },
  {
    id: 'packaging-1',
    name: 'Caixa que não deve aparecer como produto',
    sku: 'CX-001',
    sale_price: 18.9,
    primary_image_url: 'https://cdn.example.test/caixa.jpg',
    images: [],
    product_type: 'packaging',
  },
];

const FEATURED_KITS = [
  {
    id: 'kit-1',
    name: 'Kit Executivo',
    description: 'Composição curada',
    category: 'Corporativo',
    color: '#2563eb',
    icon: 'Package',
    tag: 'Executivo',
    cover_image_url: 'https://cdn.example.test/kit.jpg',
    box_data: null,
    items_data: [{ id: 'product-1' }, { id: 'product-2' }],
    personalization_data: {},
    total_price: 149.9,
    volume_usage_percent: 70,
    usage_count: 4,
    is_active: true,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z',
  },
];

function renderLanding(overrides: Partial<ComponentProps<typeof KitMakerLanding>> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props: ComponentProps<typeof KitMakerLanding> = {
    occasion: null,
    onOccasionChange: vi.fn(),
    onApplyAISuggestion: vi.fn(),
    onStart: vi.fn(),
    aiCatalogBoxes: [],
    aiCatalogItems: [],
    ...overrides,
  };

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <KitMakerLanding {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return props;
}

describe('KitMakerLanding', () => {
  beforeEach(() => {
    vi.mocked(dbInvoke).mockReset();
    templateState.templates = FEATURED_KITS;
    templateState.templatesError = null;
    featuredState.ids = ['kit-1'];
    featuredState.isError = false;
  });

  it('renders the two intentional journeys, visual benefits, and real featured catalog media', async () => {
    vi.mocked(dbInvoke).mockImplementation(async (args) => ({
      records:
        args.filters && 'product_type' in args.filters
          ? FEATURED_PRODUCTS.filter((product) => product.product_type === 'packaging')
          : FEATURED_PRODUCTS,
      count: 3,
    }));
    renderLanding();

    expect(screen.getByRole('heading', { name: 'Kit Maker', level: 1 })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Começar pelos itens', level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Começar pela caixa', level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Validação inteligente')).toBeInTheDocument();
    expect(screen.getByText('Caixas recomendadas')).toBeInTheDocument();
    expect(screen.getByText('Personalização completa')).toBeInTheDocument();
    expect(screen.getByText('Orçamento em tempo real')).toBeInTheDocument();

    await waitFor(() => expect(screen.getByAltText('Kit Kit Executivo')).toBeInTheDocument());
    expect(await screen.findByAltText('Produtos em destaque para montar um kit')).toHaveAttribute(
      'src',
      'https://cdn.example.test/garrafa.jpg',
    );
    expect(screen.queryByText('Caixa que não deve aparecer como produto')).not.toBeInTheDocument();
    expect(screen.getByText('Corporativo · 2 itens')).toBeInTheDocument();
    expect(dbInvoke).toHaveBeenCalledWith(
      expect.objectContaining({
        table: 'products',
        filters: { active: true, is_featured: true },
        select: expect.stringContaining('product_type'),
      }),
    );
  });

  it('opens the shared guide from both tutorial actions when it is available', () => {
    const onOpenTutorial = vi.fn();
    renderLanding({ onOpenTutorial });

    fireEvent.click(screen.getByRole('button', { name: 'Ver tutoriais' }));
    fireEvent.click(screen.getByRole('button', { name: 'Como funciona?' }));
    expect(onOpenTutorial).toHaveBeenCalledTimes(2);
  });

  it('starts each flow explicitly instead of relying on a decorative card', async () => {
    vi.mocked(dbInvoke).mockResolvedValue({ records: [], count: 0 });
    const onStart = vi.fn();
    renderLanding({ onStart });

    fireEvent.click(screen.getByRole('button', { name: /começar pelos itens/i }));
    fireEvent.click(screen.getByRole('button', { name: /começar pela caixa/i }));

    expect(onStart).toHaveBeenNthCalledWith(1, 'items-first', 'manual');
    expect(onStart).toHaveBeenNthCalledWith(2, 'box-first', 'manual');
  });

  it('has a truthful empty-state when the catalog has no highlighted product', async () => {
    templateState.templates = [];
    vi.mocked(dbInvoke).mockResolvedValue({ records: [], count: 0 });
    renderLanding();

    expect(
      await screen.findByText('Os destaques ainda não foram definidos no catálogo.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /abrir biblioteca/i })).toHaveAttribute(
      'href',
      '/meus-kits',
    );
  });

  it('shows only the chosen kits, in the chosen order, without limit of five', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    templateState.templates = names.map((n) => ({ ...FEATURED_KITS[0], id: n, name: `Kit ${n}` }));
    featuredState.ids = ['C', 'A', 'B', 'D', 'E', 'F', 'inativo'];
    vi.mocked(dbInvoke).mockResolvedValue({ records: [], count: 0 });
    renderLanding();

    expect(
      screen.getAllByRole('img', { name: /^Kit Kit / }).map((i) => i.getAttribute('alt')),
    ).toEqual(['C', 'A', 'B', 'D', 'E', 'F'].map((n) => `Kit Kit ${n}`));
    expect(screen.queryByText('Kit G')).not.toBeInTheDocument();
  });

  it('stays empty when nothing was chosen, even with templates and catalog items available', () => {
    featuredState.ids = [];
    vi.mocked(dbInvoke).mockResolvedValue({ records: [], count: 0 });
    renderLanding({
      aiCatalogItems: [{ id: 'item-1', name: 'Caderno', price: 30 } as KitItem],
      aiCatalogBoxes: [{ id: 'box-1', name: 'Caixa', price: 15 } as KitBox],
    });

    expect(
      screen.getByText('Os destaques ainda não foram definidos no catálogo.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Kit Executivo')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /montar este kit|usar template/i })).toBeNull();
  });

  it('keeps both journeys available and offers a retry when featured catalog data cannot be read', async () => {
    templateState.templates = [];
    vi.mocked(dbInvoke).mockRejectedValue(new Error('permission denied'));
    templateState.templatesError = 'permission denied';
    const onStart = vi.fn();
    renderLanding({ onStart });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os destaques do catálogo.',
    );
    expect(screen.getByRole('button', { name: /tentar novamente/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /começar pelos itens/i }));
    expect(onStart).toHaveBeenCalledWith('items-first', 'manual');
  });

  it('keeps cached templates visible when a background refresh fails', async () => {
    vi.mocked(dbInvoke).mockRejectedValue(new Error('permission denied'));
    templateState.templatesError = 'permission denied';
    renderLanding();

    expect(await screen.findByAltText('Kit Kit Executivo')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('surfaces a failure to read the chosen list instead of showing an empty showcase', async () => {
    featuredState.isError = true;
    vi.mocked(dbInvoke).mockResolvedValue({ records: [], count: 0 });
    renderLanding();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os destaques do catálogo.',
    );
    expect(screen.getByRole('button', { name: /tentar novamente/i })).toBeInTheDocument();
  });
});
