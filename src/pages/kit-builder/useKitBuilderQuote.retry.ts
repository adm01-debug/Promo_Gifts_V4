export interface RetryableQuoteOperation {
  id: string;
  fingerprint: string;
  kitGroupId: string;
  sourceKitId: string | null;
}

const QUOTE_RETRY_STORAGE_PREFIX = 'kit-maker:quote-retry:';

/**
 * Session-scoped retry receipts survive a refresh after the server commits but
 * before the browser receives the response. Both key and value contain only
 * a compact hash and operation identifiers, never client/quote details.
 *
 * The database still owns correctness: if a (very unlikely) hash collision
 * selected the wrong request id, create_kit_quote_transactional rejects the
 * different payload hash instead of producing a second quote.
 */
export function fingerprintKey(fingerprint: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < fingerprint.length; index += 1) {
    hash ^= fingerprint.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${QUOTE_RETRY_STORAGE_PREFIX}${(hash >>> 0).toString(16)}`;
}

export function writeRetryReceipt(operation: RetryableQuoteOperation): void {
  try {
    globalThis.sessionStorage?.setItem(operation.fingerprint, JSON.stringify(operation));
  } catch {
    // An unavailable storage must not prevent a commercially valid submission.
  }
}

export function clearRetryReceipt(fingerprint: string): void {
  try {
    globalThis.sessionStorage?.removeItem(fingerprint);
  } catch {
    // Best-effort cleanup only; the server checks the full payload hash.
  }
}
