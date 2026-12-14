import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { makeQueryClient } from "@/test/renderWithQuery";
import { ConfirmProvider } from "@/components/common/ConfirmProvider";
import CotacaoMultiCanal from "./CotacaoMultiCanal";

// Auditoria 2026-12-14: `handleSearch` fazia setCarriers([]) sem aviso, entao
// buscar de novo descartava as cotaes ja recebidas num clique. O teste fixa que
// a segunda busca pede confirmacao e que cancelar preserva os resultados.

const searchRoutes = vi.fn();
let cotacoes: unknown[] = [];

vi.mock("@/components/ui/select", () => ({
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value?: string;
    onValueChange?: (v: string) => void;
    children?: ReactNode;
  }) => (
    <select
      aria-label="select-nativo"
      value={value ?? ""}
      onChange={(e) => onValueChange?.(e.target.value)}
    >
      <option value="">Selecione</option>
      {children}
    </select>
  ),
  SelectContent: ({ children }: { children?: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value?: string; children?: ReactNode }) => (
    <option value={value}>{children}</option>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
}));

vi.mock("@/components/layout/MainLayout", () => ({
  MainLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/hooks/auth/useAuth", () => ({
  useAuth: () => ({ user: { id: "u-1" }, isLoading: false, session: null }),
}));

vi.mock("@/hooks/logistics/useTransportadoraRotas", () => ({
  useTransportadoraRotas: () => ({
    rotas: [],
    cidades: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    searchRoutes,
    addRota: { mutate: vi.fn(), isPending: false },
    updateRota: { mutate: vi.fn(), isPending: false },
    deleteRota: { mutate: vi.fn(), isPending: false },
  }),
}));

vi.mock("@/hooks/logistics/useCotacoesMulticanal", () => ({
  useCotacoesMulticanal: () => ({
    cotacoes,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    createCotacao: { mutateAsync: vi.fn(), isPending: false },
    updateCotacao: { mutateAsync: vi.fn(), isPending: false },
    selectCotacao: vi.fn(),
  }),
}));

vi.mock("@/hooks/logistics/useRodonavesTracking", () => ({
  useRodonavesTracking: () => ({
    cotarOuRegistrar: vi.fn().mockResolvedValue(null),
    isLoading: false,
  }),
}));
vi.mock("@/hooks/logistics/useMelhorEnvio", () => ({
  useMelhorEnvio: () => ({ calcularFrete: vi.fn().mockResolvedValue(null), isLoading: false }),
}));
vi.mock("@/hooks/logistics/useLalamoveOrders", () => ({
  useLalamoveOrders: () => ({ calcularEntrega: vi.fn().mockResolvedValue(null), isLoading: false }),
}));
vi.mock("@/hooks/integrations/useEvolutionWhatsApp", () => ({
  useEvolutionWhatsApp: () => ({
    sendCotacao: vi.fn().mockResolvedValue(null),
    instancias: { data: [], isLoading: false, error: null },
  }),
}));
vi.mock("@/hooks/integrations/useCotacaoEmail", () => ({
  useCotacaoEmail: () => ({ sendCotacaoEmail: vi.fn().mockResolvedValue(null) }),
}));
vi.mock("@/hooks/integrations/useGeocoding", () => ({
  useGeocoding: () => ({ geocodeAddress: vi.fn().mockResolvedValue(null) }),
}));
vi.mock("@/hooks/security/useFeatureFlags", () => ({
  useFeatureFlags: () => ({ flags: [], isLoading: false, error: null }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null } }) },
  },
}));

function renderPage() {
  return render(
    <QueryClientProvider client={makeQueryClient()}>
      <MemoryRouter>
        <ConfirmProvider>
          <CotacaoMultiCanal />
        </ConfirmProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function preencherTrechoEBuscar() {
  const selects = screen.getAllByLabelText("select-nativo");
  fireEvent.change(selects[1], { target: { value: "SP" } });
  fireEvent.change(selects[2], { target: { value: "RJ" } });
  fireEvent.click(screen.getByRole("button", { name: /Buscar Transportadoras/i }));
}

const buscarBtn = () => screen.getByRole("button", { name: /Buscar Transportadoras/i });

describe("CotacaoMultiCanal - nova busca com cotacao em tela", () => {
  beforeEach(() => {
    searchRoutes.mockReset();
    searchRoutes.mockResolvedValue([]);
    cotacoes = [];
  });

  it("primeira busca (nada em tela) roda direto, sem perguntar", async () => {
    renderPage();
    preencherTrechoEBuscar();
    await waitFor(() => expect(searchRoutes).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByText(/nova busca apaga as cota/i),
    ).toBeNull();
  });

  it("com cotacao respondida em tela, a busca pede confirmacao e nao apaga nada", async () => {
    cotacoes = [
      {
        id: "c-1",
        canal: "api",
        status: "respondido",
        valor_cotado: 120,
        prazo_dias: 3,
      },
    ];
    renderPage();

    preencherTrechoEBuscar();

    const dialogo = await screen.findByRole("alertdialog");
    expect(dialogo.textContent).toMatch(/nova busca apaga as cota/i);
    // nada foi buscado nem apagado enquanto o usuario nao decide
    expect(searchRoutes).not.toHaveBeenCalled();
  });

  it("cancelar mantem os resultados; buscar de novo segue", async () => {
    cotacoes = [
      { id: "c-1", canal: "api", status: "respondido", valor_cotado: 120, prazo_dias: 3 },
    ];
    renderPage();
    preencherTrechoEBuscar();

    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: /manter atual/i }));
    expect(searchRoutes).not.toHaveBeenCalled();

    fireEvent.click(buscarBtn());
    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: /^buscar$/i }));
    await waitFor(() => expect(searchRoutes).toHaveBeenCalledTimes(1));
  });
});
