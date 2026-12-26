import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../render-helpers";

const acceptMock = vi.fn().mockResolvedValue(undefined);
const gateState = {
  mustAccept: false,
  missing: [] as Array<"terms" | "privacy">,
  accept: acceptMock,
  accepting: false,
  unavailable: false,
  isLoading: false,
  acceptError: null as unknown,
};

vi.mock("@/hooks/legal/useConsentGate", () => ({
  useConsentGate: () => gateState,
}));

import { ConsentGate } from "@/components/legal/ConsentGate";
import { CONSENT_VERSIONS, missingConsents } from "@/lib/legal/consent";

describe("missingConsents", () => {
  it("aponta os dois tipos quando nunca houve aceite", () => {
    expect(missingConsents([])).toEqual(["terms", "privacy"]);
  });

  it("nao cobra a versao ja aceita e cobra a que ficou para tras", () => {
    const accepted = [
      { kind: "terms", version: CONSENT_VERSIONS.terms, accepted_at: "2026-06-01T00:00:00Z" },
      { kind: "privacy", version: "2026-01-01", accepted_at: "2026-06-01T00:00:00Z" },
    ];
    expect(missingConsents(accepted)).toEqual(["privacy"]);
  });
});

describe("ConsentGate", () => {
  beforeEach(() => {
    acceptMock.mockClear();
    gateState.mustAccept = false;
    gateState.missing = [];
    gateState.accepting = false;
  });

  it("nao renderiza nada quando o aceite esta em dia", () => {
    renderWithProviders(<ConsentGate />, { route: "/dashboard" });
    expect(screen.queryByTestId("consent-gate-dialog")).not.toBeInTheDocument();
  });

  it("bloqueia ate marcar o checkbox e registra o aceite ao confirmar", async () => {
    gateState.mustAccept = true;
    gateState.missing = ["terms", "privacy"];

    renderWithProviders(<ConsentGate />, { route: "/dashboard" });

    expect(screen.getByTestId("consent-gate-dialog")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Termos de Uso" })).toHaveAttribute("href", "/termos");
    expect(screen.getByRole("link", { name: "Política de Privacidade" })).toHaveAttribute(
      "href",
      "/privacidade",
    );

    const button = screen.getByTestId("consent-gate-accept");
    expect(button).toBeDisabled();

    fireEvent.click(screen.getByTestId("consent-gate-checkbox"));
    await waitFor(() => expect(button).not.toBeDisabled());

    fireEvent.click(button);
    await waitFor(() => expect(acceptMock).toHaveBeenCalledTimes(1));
  });
});