import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type * as CalModuleNS from '@/hooks/calendar/useCommemorativeCalendar';
import CommemorativeCalendarPage from '../CommemorativeCalendarPage';

type CalModule = typeof CalModuleNS;
type CommemorativeDate = CalModuleNS.CommemorativeDate;

const calendarState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const productsState = { data: undefined as unknown, isLoading: false, error: null as unknown };
const productsSpy = vi.fn();

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
const authState = { isAdmin: false };
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => authState }));
vi.mock('@/components/calendar/date-admin/DateAdminDialog', () => ({
  DateAdminDialog: () => <button type="button">Gerenciar datas</button>,
}));

vi.mock('@/hooks/calendar/useCommemorativeCalendar', async (importOriginal) => {
  const actual = await importOriginal<CalModule>();
  return {
    ...actual,
    useCommemorativeCalendar: () => calendarState,
    useProductsByCommemorativeDate: (id: string | null, page: number) => {
      productsSpy(id, page);
      return productsState;
    },
  };
});

function data(over: Partial<CommemorativeDate> = {}): CommemorativeDate {
  return {
    id: 'd1',
    name: 'Natal',
    slug: 'natal',
    dateDay: 25,
    dateMonth: 12,
    isFixedDate: true,
    variableDateRule: null,
    category: 'comercial',
    targetAudience: null,
    iconName: null,
    colorHex: '#FF0000',
    campaignStartDays: 30,
    isFeatured: true,
    formattedDate: '25/12',
    monthName: 'Dezembro',
    productCount: 3994,
    ...over,
  };
}

function montar(rota = '/calendario-comemorativo') {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <CommemorativeCalendarPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  calendarState.data = undefined;
  calendarState.isLoading = false;
  calendarState.error = null;
  productsState.data = undefined;
  productsState.isLoading = false;
  productsState.error = null;
  productsSpy.mockReset();
});

describe('CommemorativeCalendarPage', () => {
  it('mostra o titulo e os 12 meses', () => {
    calendarState.data = [data()];
    montar();
    expect(screen.getByTestId('page-title-calendario')).toHaveTextContent('Calendário de datas');
    expect(screen.getAllByTestId('month-card')).toHaveLength(12);
  });

  it('mostra a contagem de produtos de cada data', () => {
    calendarState.data = [data()];
    montar();
    const chips = screen.getAllByTestId('date-chip');
    expect(chips).toHaveLength(1);
    expect(chips[0]).toHaveTextContent('3994');
  });

  it('soma os vinculos de todas as datas', () => {
    calendarState.data = [
      data(),
      data({ id: 'd2', slug: 'ano-novo', dateMonth: 1, productCount: 2839 }),
    ];
    montar();
    expect(screen.getByTestId('total-vinculos')).toHaveTextContent('6833');
  });

  it('nao busca produtos antes de escolher a data', () => {
    calendarState.data = [data()];
    montar();
    expect(productsSpy).toHaveBeenCalledWith(null, 0);
    expect(screen.queryByTestId('date-products-panel')).not.toBeInTheDocument();
  });

  it('abre o painel da data vinda da query string', () => {
    calendarState.data = [data()];
    productsState.data = {
      products: [
        {
          linkId: 'l1',
          productId: 'p1',
          name: 'Caneca natalina',
          sku: 'CN-1',
          imageUrl: null,
          salePrice: 19.9,
          isActive: true,
          isFeatured: false,
          relevanceScore: 50,
          customMessage: null,
        },
      ],
      total: 3994,
    };
    montar('/calendario-comemorativo?data=natal');
    expect(productsSpy).toHaveBeenCalledWith('d1', 0);
    expect(screen.getByTestId('date-products-panel')).toHaveTextContent('3994 produto(s)');
    expect(screen.getByTestId('date-product-card')).toHaveTextContent('Caneca natalina');
  });

  it('liga o produto da data a tela de detalhe', () => {
    calendarState.data = [data()];
    productsState.data = {
      products: [
        {
          linkId: 'l1',
          productId: 'p1',
          name: 'Caneca natalina',
          sku: 'CN-1',
          imageUrl: null,
          salePrice: null,
          isActive: true,
          isFeatured: false,
          relevanceScore: 0,
          customMessage: null,
        },
      ],
      total: 1,
    };
    montar('/calendario-comemorativo?data=natal');
    expect(screen.getByTestId('date-product-card')).toHaveAttribute('href', '/produto/p1');
  });

  it('avisa quando a data nao tem produto ligado', () => {
    calendarState.data = [data({ productCount: 0 })];
    productsState.data = { products: [], total: 0 };
    montar('/calendario-comemorativo?data=natal');
    expect(screen.getByText('Nenhum produto ligado a esta data ainda.')).toBeInTheDocument();
  });

  it('filtra por "so com produtos"', () => {
    calendarState.data = [
      data(),
      data({ id: 'd2', slug: 'vazia', name: 'Data vazia', dateMonth: 2, productCount: 0 }),
    ];
    montar();
    expect(screen.getAllByTestId('date-chip')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /Só com produtos/ }));
    const chips = screen.getAllByTestId('date-chip');
    expect(chips).toHaveLength(1);
    expect(chips[0]).toHaveTextContent('Natal');
  });

  it('filtra por categoria', () => {
    calendarState.data = [
      data(),
      data({ id: 'd2', slug: 'dia-pais', name: 'Dia dos Pais', category: 'geral', dateMonth: 8 }),
    ];
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Geral' }));
    const chips = screen.getAllByTestId('date-chip');
    expect(chips).toHaveLength(1);
    expect(chips[0]).toHaveTextContent('Dia dos Pais');
  });

  it('avisa quando o calendario falha', () => {
    calendarState.error = new Error('permission denied');
    montar();
    expect(screen.getByText('Não foi possível carregar o calendário.')).toBeInTheDocument();
  });
});

describe('CommemorativeCalendarPage — cadastro', () => {
  it('só o administrador vê "Gerenciar datas"', () => {
    calendarState.data = [data()];
    authState.isAdmin = false;
    const { unmount } = render(<CommemorativeCalendarPage />, { wrapper: MemoryRouter });
    expect(screen.queryByRole('button', { name: 'Gerenciar datas' })).toBeNull();
    unmount();

    authState.isAdmin = true;
    render(<CommemorativeCalendarPage />, { wrapper: MemoryRouter });
    expect(screen.getByRole('button', { name: 'Gerenciar datas' })).toBeTruthy();
  });
});
