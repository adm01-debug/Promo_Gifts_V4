/**
 * Q24 — Fábrica determinística de dados de teste.
 *
 * Fonte do padrão: `docs/testing/DETERMINISTIC_TEST_DATA_STRATEGY.md` §8.
 *
 * Regra: nenhum teste inventa ID, e-mail, SKU ou data "na mão". Tudo vem
 * daqui, com namespace derivado de `TEST_RUN_ID + TEST_WORKER_ID`, para que:
 *  - duas execuções concorrentes nunca colidam no banco de teste;
 *  - o mesmo teste, na mesma execução, gere exatamente os mesmos valores;
 *  - o reset seja possível olhando só o namespace (`namespacePrefix()`).
 *
 * Variáveis de ambiente:
 *  - `TEST_RUN_ID`     — id da execução (default: `run-<timestamp>-<rand>`);
 *  - `TEST_WORKER_ID`  — id do worker (default: `0`);
 *  - `TEST_DATASET`    — `smoke` | `full` (default: `smoke`);
 *  - `TEST_FIXED_NOW`  — ISO-8601; congela `now()` para datas estáveis.
 */

export type TestDataset = 'smoke' | 'full';

/** Relógio congelável: só o que o padrão precisa (`Date`). */
export interface Clock {
  now: () => Date;
}

let fallbackRunId: string | null = null;

function detectRunId(): string {
  const fromEnv = process.env.TEST_RUN_ID?.trim();
  if (fromEnv) return fromEnv;
  // Fallback estável dentro da mesma execução: sem env, o id nasce uma única
  // vez por processo e é reutilizado em todas as chamadas.
  if (!fallbackRunId) {
    fallbackRunId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
  return fallbackRunId;
}

/** Namespace de tudo que este worker cria. Único por run + worker. */
export function namespacePrefix(): string {
  const worker = (process.env.TEST_WORKER_ID ?? '0').trim() || '0';
  return `${detectRunId()}-w${worker}`;
}

/** Dataset ativo. `smoke` por padrão — full precisa ser explícito. */
export function dataset(): TestDataset {
  return process.env.TEST_DATASET?.trim() === 'full' ? 'full' : 'smoke';
}

/**
 * Quantos registros o dataset ativo deve gerar.
 * Smoke: mínimo isolado (1). Full: extensivo (25) — nunca o mesmo conjunto.
 */
export function datasetSize(): number {
  return dataset() === 'full' ? 25 : 1;
}

function fixedNow(): Date | null {
  const raw = process.env.TEST_FIXED_NOW?.trim();
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

const defaultClock: Clock = {
  now: () => fixedNow() ?? new Date(),
};

let clock: Clock = defaultClock;

/** Substitui o relógio (testes que provam o determinismo). */
export function setClock(next: Clock): void {
  clock = next;
}

/** Restaura o relógio padrão (env `TEST_FIXED_NOW` ou relógio real). */
export function resetClock(): void {
  clock = defaultClock;
}

/** Instante atual do relógio ativo. */
export function now(): Date {
  return clock.now();
}

/** Data ISO de `now()` — o formato que os inserts usam. */
export function nowIso(): string {
  return now().toISOString();
}

/** `now() + deltaMs` como ISO. */
export function isoOffset(deltaMs: number): string {
  return new Date(now().getTime() + deltaMs).toISOString();
}

const DAY_MS = 86_400_000;

export function daysFromNow(days: number): string {
  return isoOffset(days * DAY_MS);
}

/**
 * Hash estável (FNV-1a 32 bits) — determinístico entre execuções e
 * independente do `Math.random()`.
 */
export function stableHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Inteiro estável em `[min, max]` a partir de uma semente textual. */
export function stableInt(seed: string, min: number, max: number): number {
  if (max < min) throw new Error(`stableInt: max (${max}) < min (${min})`);
  return min + (stableHash(seed) % (max - min + 1));
}

export interface IdOptions {
  /** Sufixo humano para depurar no banco: `quote-<ns>-pagamento`. */
  label?: string;
  /** Contador dentro de um mesmo label (listas). Default: 0. */
  index?: number;
}

/**
 * ID com namespace. Mesmo `label` + `index` dentro da mesma run/worker
 * produzem sempre o mesmo valor.
 */
export function testId(prefix: string, opts: IdOptions = {}): string {
  const { label, index = 0 } = opts;
  const parts = [prefix, namespacePrefix()];
  if (label) parts.push(label);
  if (index) parts.push(String(index));
  return parts.join('-');
}

/** UUID determinístico derivado de `seed` (formato v4 válido). */
export function testUuid(seed: string): string {
  const hex = (n: number) => n.toString(16).padStart(8, '0');
  const h1 = stableHash(`a:${seed}`);
  const h2 = stableHash(`b:${seed}`);
  const h3 = stableHash(`c:${seed}`);
  const raw = (hex(h1) + hex(h2) + hex(h3) + hex(stableHash(`d:${seed}`))).slice(0, 32);
  const variant = (0x8 | (parseInt(raw[16]!, 16) & 0x3)).toString(16);
  return [
    raw.slice(0, 8),
    raw.slice(8, 12),
    `4${raw.slice(13, 16)}`,
    `${variant}${raw.slice(17, 20)}`,
    raw.slice(20, 32),
  ].join('-');
}

/** E-mail único por namespace, aceito por qualquer validação de formato. */
export function testEmail(label = 'user', index = 0): string {
  const local = `${label}.${namespacePrefix()}`.toLowerCase().replace(/[^a-z0-9.-]/g, '-');
  return index ? `${local}.${index}@example.test` : `${local}@example.test`;
}

/** SKU/CNPJ-like numérico estável, útil para campos únicos. */
export function testCode(label: string, length = 8): string {
  const digits = String(stableHash(`${namespacePrefix()}:${label}`)).padStart(10, '0');
  return digits.slice(0, length);
}

export interface BuildOptions {
  count?: number;
  overrides?: (index: number) => Record<string, unknown>;
}

/**
 * Constrói `count` registros determinísticos.
 * Cada item recebe `id` e `_index`; `overrides` pode sobrescrever campo a campo.
 */
export function buildRecords<T extends Record<string, unknown>>(
  base: (index: number) => T,
  opts: BuildOptions = {},
): T[] {
  const count = opts.count ?? datasetSize();
  return Array.from({ length: count }, (_, index) => {
    const record = base(index);
    return {
      ...record,
      ...(opts.overrides?.(index) ?? {}),
      id: (record as { id?: string }).id ?? testUuid(`${namespacePrefix()}:${index}`),
      _index: index,
    } as T;
  });
}

/** `true` quando `value` carrega o namespace desta run/worker. */
export function belongsToNamespace(value: string): boolean {
  return value.includes(namespacePrefix());
}

/** Lista de IDs a limpar no reset — fonte única do teardown. */
export function resetTargets(ids: string[]): string[] {
  const prefix = namespacePrefix();
  return ids.filter((id) => id.includes(prefix));
}
