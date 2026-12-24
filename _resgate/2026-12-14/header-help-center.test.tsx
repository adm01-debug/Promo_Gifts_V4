import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { Header } from "@/components/Header";

const { mockNavigate } = vi.hoisted(() => ({ mockNavigate: vi.fn() }));

vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({
    pathname: "/dashboard",
    search: "",
    hash: "",
    state: null,
    key: "default",
  }),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
}));

vi.mock("@/hooks/useNotifications", () => ({
  useHeaderNotifications: () => ({
    notifications: [],
    unreadCount: 0,
    markAllRead: vi.fn(),
    markRead: vi.fn(),
    isLoading: false,
  }),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "user-1", email: "a@b.c" } }),
}));

vi.mock("@/hooks/useFeedback", () => ({
  useSendFeedback: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const tr: Record<string, string> = {
        "header.help": "Ajuda e feedback",
        "header.helpCenter": "Central de ajuda",
        "header.userMenu": "Menu do usuario",
        "header.myProfile": "Meu perfil",
        "header.logout": "Sair",
        "header.changeTheme": "Mudar tema",
        "header.themeLight": "Claro",
        "header.themeDark": "Escuro",
        "header.themeSystem": "Sistema",
        "nav.settings": "Configuracoes",
        "header.searchPlaceholder": "Buscar...",
        "header.searchLabel": "Buscar",
        "header.openNavMenu": "Abrir menu",
        "feedback.title": "Enviar feedback",
      };
      return tr[key] ?? key;
    },
  }),
}));

const renderHeader = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Header />
    </QueryClientProvider>,
  );

describe("Header - central de ajuda alcancavel", () => {
  beforeEach(() => {
    mockNavigate.mockClear();
  });

  it("o menu do usuario abre a central de ajuda em /help", async () => {
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByRole("button", { name: "Menu do usuario" }));

    const item = await screen.findByText("Central de ajuda");
    await user.click(item);

    expect(mockNavigate).toHaveBeenCalledWith("/help");
  });
});