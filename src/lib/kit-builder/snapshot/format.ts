/**
 * Formato do kit gravado em `custom_kits` e em `kit_templates`.
 *
 * - `box_data`: a caixa escolhida (`KitBox`) ou `null`.
 * - `items_data`: as linhas confirmadas (`KitItem[]`). Seleção temporária
 *   (comparação, prévia, sugestão da IA não aplicada, linha marcada para troca)
 *   é estado de tela e não é gravada.
 * - `personalization_data`: `{ box, items, __snapshot: { version }, __draft? }`.
 *   `__draft` (cliente, observações, percurso, etapa, briefing e origem) é do
 *   vendedor e não vai para modelo.
 *
 * Sem `__snapshot` é o formato antigo (versão 0), que continua abrindo. Mudança
 * incompatível sobe `KIT_SNAPSHOT_VERSION`: quem estiver numa versão anterior
 * recusa o kit em vez de regravar por cima do que não entende.
 */

export const KIT_SNAPSHOT_VERSION = 1;
export const KIT_SNAPSHOT_KEY = '__snapshot';

/** Folga larga sobre o maior kit real; serve de freio a dado corrompido. */
export const KIT_SNAPSHOT_MAX_ITEMS = 100;
export const KIT_SNAPSHOT_MAX_BYTES = 256 * 1024;
export const KIT_SNAPSHOT_MAX_DEPTH = 12;

export const KIT_SNAPSHOT_UNSUPPORTED_MESSAGE =
  'Este kit foi salvo por uma versão mais nova do Kit Maker. Atualize a página; os dados originais foram preservados.';

/** Recusa com texto escrito por nós: pode ir para a tela como está. */
export class KitSnapshotError extends Error {
  readonly userCopy: string;

  constructor(userCopy: string) {
    super(userCopy);
    this.name = 'KitSnapshotError';
    this.userCopy = userCopy;
  }
}

export function kitSnapshotRefusal(error: unknown): string | null {
  return error instanceof KitSnapshotError ? error.userCopy : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Falso quando o marcador é de uma versão que este código não conhece. */
export function isKitSnapshotSupported(personalizationData: unknown): boolean {
  if (!isRecord(personalizationData) || !(KIT_SNAPSHOT_KEY in personalizationData)) return true;
  const marker = personalizationData[KIT_SNAPSHOT_KEY];
  if (!isRecord(marker)) return false;
  const { version } = marker;
  return typeof version === 'number' && version >= 1 && version <= KIT_SNAPSHOT_VERSION;
}

export function withKitSnapshotVersion<T extends object>(personalizationData: T) {
  return { ...personalizationData, [KIT_SNAPSHOT_KEY]: { version: KIT_SNAPSHOT_VERSION } };
}

function depthOf(value: unknown, limit: number): number {
  if (typeof value !== 'object' || value === null) return 0;
  if (limit <= 0) return 1;
  return 1 + Math.max(0, ...Object.values(value).map((child) => depthOf(child, limit - 1)));
}

/** Motivo para não gravar, ou `null` quando o conteúdo está dentro dos limites. */
export function getKitSnapshotLimitError(snapshot: {
  box: unknown;
  items: readonly unknown[];
  personalization: unknown;
}): string | null {
  if (snapshot.items.length > KIT_SNAPSHOT_MAX_ITEMS) {
    return `O kit passa de ${KIT_SNAPSHOT_MAX_ITEMS} linhas de itens. Divida em kits menores.`;
  }
  if (depthOf(snapshot, KIT_SNAPSHOT_MAX_DEPTH) > KIT_SNAPSHOT_MAX_DEPTH) {
    return 'Os dados do kit têm uma estrutura fora do padrão e não foram salvos.';
  }
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot)).length;
  if (bytes > KIT_SNAPSHOT_MAX_BYTES) {
    return 'O kit ficou grande demais para salvar. Reduza itens ou observações.';
  }
  return null;
}
