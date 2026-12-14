import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";

const captureException = vi.fn();
vi.mock("@sentry/react", () => ({ captureException: (...a: unknown[]) => captureException(...a) }));

const insert = vi.fn().mockResolvedValue({ error: null });
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u1" } } }) },
    from: () => ({ insert }),
  },
}));

import { WidgetErrorBoundary } from "./WidgetErrorBoundary";

function Explode(): ReactNode {
  throw new Error("falha do widget");
}

describe("WidgetErrorBoundary", () => {
  const originalError = console.error;
  beforeEach(() => {
    vi.clearAllMocks();
    console.error = vi.fn();
  });
  afterEach(() => {
    console.error = originalError;
  });

  it("manda o erro do widget para o Sentry com o nome do widget", () => {
    render(
      <WidgetErrorBoundary widgetName="PainelCustos">
        <Explode />
      </WidgetErrorBoundary>,
    );

    expect(captureException).toHaveBeenCalledTimes(1);
    const [erro, contexto] = captureException.mock.calls[0];
    expect(erro).toBeInstanceOf(Error);
    expect((erro as Error).message).toBe("falha do widget");
    expect(contexto.tags.widget).toBe("PainelCustos");
  });

  it("continua gravando na tabela error_events", async () => {
    render(
      <WidgetErrorBoundary widgetName="PainelCustos">
        <Explode />
      </WidgetErrorBoundary>,
    );

    await vi.waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    expect(insert.mock.calls[0][0].error_message).toBe("falha do widget");
  });
});