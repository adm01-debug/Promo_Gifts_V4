/**
 * Idempotencia da geracao PAGA do Magic Up (`generate-ad-image`).
 *
 * Problema real: `invokeEdge` repete a requisicao em falha de rede/timeout
 * (`maxRetries = 2`). Quando o provedor JA gerou a imagem e a resposta se perdeu
 * no caminho, o retry vira uma SEGUNDA geracao paga e uma segunda reserva de cota
 * para o mesmo clique do vendedor (o pior caso medido: 3 imagens cobradas por 1
 * intencao).
 *
 * Solucao sem DDL: guarda de idempotencia no isolate do edge.
 *  - `in_flight`: a mesma intencao (mesmo usuario + mesma Idempotency-Key) esta
 *    rodando -> o segundo pedido recebe 409 `generation_in_progress` em vez de
 *    disparar outro provedor.
 *  - `done`: resultado guardado por `IDEMPOTENCY_TTL_MS` -> o retry recebe o
 *    MESMO corpo (mesma imagem) com `Idempotency-Replayed: true`, sem cobrar.
 *  - falha do provedor -> `release`, para que uma nova tentativa legitima rode.
 *
 * Limite conhecido: o cache vive na memoria do isolate. Duas instancias do edge
 * em paralelo (ou um isolate reciclado) nao compartilham a guarda; cobrir isso
 * exigiria tabela propria (DDL) e fica registrado como pendencia, nao como verde.
 */

/** Janela em que um resultado pode ser reaproveitado por retry. */
export const IDEMPOTENCY_TTL_MS = 5 * 60_000;

/** Teto de chaves vivas no isolate (imagem base64 e grande; nao acumular). */
export const IDEMPOTENCY_MAX_KEYS = 32;

export type IdempotencyOutcome =
  | { kind: 'proceed'; handle: string }
  | { kind: 'replay'; status: number; body: unknown }
  | { kind: 'in_flight' };

type Entry =
  | { state: 'in_flight'; at: number }
  | { state: 'done'; at: number; status: number; body: unknown };

export interface IdempotencyStore {
  reserve(scope: string, rawKey: string, now?: number): IdempotencyOutcome;
  complete(handle: string, status: number, body: unknown, now?: number): void;
  release(handle: string): void;
  size(): number;
}

/**
 * Store em memoria com TTL e teto de chaves. `scope` separa usuarios: a mesma
 * key de dois vendedores diferentes nao colide.
 */
export function createIdempotencyStore(
  ttlMs: number = IDEMPOTENCY_TTL_MS,
  maxKeys: number = IDEMPOTENCY_MAX_KEYS,
): IdempotencyStore {
  const entries = new Map<string, Entry>();

  const sweep = (now: number): void => {
    for (const [handle, entry] of entries) {
      if (now - entry.at > ttlMs) entries.delete(handle);
    }
  };

  const evictOldest = (): void => {
    let oldestHandle: string | null = null;
    let oldestAt = Number.POSITIVE_INFINITY;
    for (const [handle, entry] of entries) {
      if (entry.at < oldestAt) {
        oldestAt = entry.at;
        oldestHandle = handle;
      }
    }
    if (oldestHandle) entries.delete(oldestHandle);
  };

  return {
    reserve(scope, rawKey, now = Date.now()) {
      sweep(now);
      const handle = `${scope}\u0000${rawKey}`;
      const existing = entries.get(handle);
      if (existing) {
        if (existing.state === 'in_flight') return { kind: 'in_flight' };
        return { kind: 'replay', status: existing.status, body: existing.body };
      }
      while (entries.size >= maxKeys) evictOldest();
      entries.set(handle, { state: 'in_flight', at: now });
      return { kind: 'proceed', handle };
    },

    complete(handle, status, body, now = Date.now()) {
      const existing = entries.get(handle);
      if (!existing || existing.state !== 'in_flight') return;
      entries.set(handle, { state: 'done', at: now, status, body });
    },

    release(handle) {
      const existing = entries.get(handle);
      if (existing && existing.state === 'in_flight') entries.delete(handle);
    },

    size() {
      return entries.size;
    },
  };
}