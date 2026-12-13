import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { computeCiVitality, DEFAULT_THRESHOLDS, type CiRun } from "./ci-vitality.ts";

const NOW = new Date("2026-12-13T12:00:00.000Z");

function run(name: string, status: string, conclusion: string | null, horasAtras: number): CiRun {
  const ts = new Date(NOW.getTime() - horasAtras * 3_600_000).toISOString();
  return { name, status, conclusion, created_at: ts, updated_at: ts };
}

function success(name: string, horasAtras: number): CiRun {
  return run(name, "completed", "success", horasAtras);
}

Deno.test("ci-vitality: CI saudavel => ok", () => {
  const r = computeCiVitality({
    runs: [run("Static Checks", "completed", "success", 0.5), run("CodeQL", "completed", "failure", 1)],
    successRuns: [success("Static Checks", 0.5)],
    now: NOW,
  });
  assertEquals(r.verdict, "ok");
  assertEquals(r.horas_sem_sucesso, 0.5);
  assertEquals(r.runs_em_fila, 0);
});

Deno.test("ci-vitality: run em fila acima do limite => fila_travada", () => {
  const r = computeCiVitality({
    runs: [run("Static Checks", "queued", null, 9), success("CodeQL", 0.2)],
    successRuns: [success("CodeQL", 0.2)],
    now: NOW,
  });
  assertEquals(r.verdict, "fila_travada");
  assertEquals(r.runs_em_fila, 1);
  assertEquals(r.runs_fila_antiga, 1);
});

Deno.test("ci-vitality: fila recente nao acusa o Actions", () => {
  const r = computeCiVitality({
    runs: [run("Static Checks", "queued", null, 0.2), success("CodeQL", 0.2)],
    successRuns: [success("CodeQL", 0.2)],
    now: NOW,
  });
  assertEquals(r.verdict, "ok");
  assertEquals(r.runs_em_fila, 1);
  assertEquals(r.runs_fila_antiga, 0);
});

Deno.test("ci-vitality: startup_failure em massa => startup_failure", () => {
  const runs = Array.from({ length: DEFAULT_THRESHOLDS.minStartupFailure }, (_, i) =>
    run(`wf-${i}`, "completed", "startup_failure", 0.1)
  );
  const r = computeCiVitality({ runs, successRuns: [success("CodeQL", 0.2)], now: NOW });
  assertEquals(r.verdict, "startup_failure");
  assertEquals(r.runs_startup_failure, DEFAULT_THRESHOLDS.minStartupFailure);
});

Deno.test("ci-vitality: ultimo sucesso velho => sem_sucesso", () => {
  const r = computeCiVitality({
    runs: [run("Static Checks", "completed", "failure", 0.4)],
    successRuns: [success("CodeQL", 20)],
    now: NOW,
  });
  assertEquals(r.verdict, "sem_sucesso");
  assertEquals(r.horas_sem_sucesso, 20);
});

Deno.test("ci-vitality: nenhum sucesso na janela => sem_sucesso", () => {
  const r = computeCiVitality({
    runs: [run("Static Checks", "completed", "cancelled", 0.4)],
    successRuns: [],
    now: NOW,
  });
  assertEquals(r.verdict, "sem_sucesso");
  assertEquals(r.horas_sem_sucesso, null);
});

Deno.test("ci-vitality: workflow ativo sem success entra na lista de sem sucesso", () => {
  const r = computeCiVitality({
    runs: [
      run("P0 Suites", "completed", "failure", 1),
      run("P0 Suites", "completed", "failure", 3),
      run("Static Checks", "completed", "success", 1),
    ],
    successRuns: [success("Static Checks", 1)],
    now: NOW,
  });
  const nomes = r.workflows_sem_sucesso.map((w) => w.workflow);
  assertEquals(nomes, ["P0 Suites"]);
  assertEquals(r.workflows_sem_sucesso[0].horas_sem_sucesso, null);
});

Deno.test("ci-vitality: limiares sao injetaveis", () => {
  const r = computeCiVitality(
    { runs: [run("Static Checks", "queued", null, 1)], successRuns: [success("CodeQL", 0.2)], now: NOW },
    { maxHorasNaFila: 0.5 },
  );
  assertEquals(r.verdict, "fila_travada");
});
