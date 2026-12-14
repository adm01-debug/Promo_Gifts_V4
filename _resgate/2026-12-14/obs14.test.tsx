import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TelemetriaCabecalho } from "./TelemetriaCabecalho";

function renderizar(over: Partial<Parameters<typeof TelemetriaCabecalho>[0]> = {}) {
  const props = {
    semRegistros: false,
    recarregando: false,
    onExportCSV: vi.fn(),
    onExportPDF: vi.fn(),
    onLimpar: vi.fn(),
    onAtualizar: vi.fn(),
    ...over,
  };
  render(<TelemetriaCabecalho {...props} />);
  return props;
}

describe("TelemetriaCabecalho", () => {
  it("identifica a tela e mantém as quatro ações do painel", () => {
    renderizar();
    expect(screen.getByText("Telemetria Nexus")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /csv/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /pdf/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /limpar/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /sync/i })).toBeEnabled();
  });

  it("sem registro, exportar fica bloqueado mas limpar continua possível", () => {
    renderizar({ semRegistros: true });
    expect(screen.getByRole("button", { name: /csv/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /pdf/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /limpar/i })).toBeEnabled();
  });

  it("durante a recarga só o Sync fica bloqueado", () => {
    renderizar({ recarregando: true });
    expect(screen.getByRole("button", { name: /sync/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /csv/i })).toBeEnabled();
  });

  it("cada botão dispara a ação certa, uma vez por clique", () => {
    const props = renderizar();
    fireEvent.click(screen.getByRole("button", { name: /csv/i }));
    fireEvent.click(screen.getByRole("button", { name: /pdf/i }));
    fireEvent.click(screen.getByRole("button", { name: /sync/i }));
    expect(props.onExportCSV).toHaveBeenCalledTimes(1);
    expect(props.onExportPDF).toHaveBeenCalledTimes(1);
    expect(props.onAtualizar).toHaveBeenCalledTimes(1);
  });

  it("limpar não apaga no clique: pede confirmação antes", () => {
    const props = renderizar();
    fireEvent.click(screen.getByRole("button", { name: /limpar/i }));
    expect(props.onLimpar).not.toHaveBeenCalled();
    expect(
      screen.getByText(/apagar telemetria com mais de 7 dias/i),
    ).toBeInTheDocument();
  });

  it("cancelar a confirmação não apaga nada", () => {
    const props = renderizar();
    fireEvent.click(screen.getByRole("button", { name: /limpar/i }));
    fireEvent.click(screen.getByRole("button", { name: /cancelar/i }));
    expect(props.onLimpar).not.toHaveBeenCalled();
  });

  it("confirmar apaga uma vez", () => {
    const props = renderizar();
    fireEvent.click(screen.getByRole("button", { name: /limpar/i }));
    fireEvent.click(screen.getByRole("button", { name: /^apagar$/i }));
    expect(props.onLimpar).toHaveBeenCalledTimes(1);
  });
});