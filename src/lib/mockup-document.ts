/**
 * Número e data impressos nas fichas de aprovação (documento timbrado).
 *
 * Ponto único: quando o banco tiver a numeração sequencial oficial, ela entra
 * aqui. Até lá o número é o dia de criação do registro (America/Sao_Paulo) mais
 * o começo do id dele.
 */
import { formatIsoDate, todayInSaoPaulo } from '@/lib/lead-time/formatDate';

interface MockupRecordArea {
  name: string;
  logoWidth: number;
  logoHeight: number;
}

interface MockupRecord {
  recordId: string;
  createdAt: string;
  area?: MockupRecordArea;
}

// Registro gravado de cada imagem desta sessão. `id` e `created_at` não mudam.
const records = new Map<string, MockupRecord>();

/** Guarda o registro recém-gravado e devolve o id dele. */
export function rememberMockupRecord(
  mockupUrl: string,
  row: { id?: string; created_at?: string } | null,
  area?: MockupRecordArea,
): string | null {
  if (!row?.id) return null;
  if (row.created_at && !Number.isNaN(Date.parse(row.created_at))) {
    records.set(mockupUrl, { recordId: row.id, createdAt: row.created_at, area });
  }
  return row.id;
}

/** Sem registro gravado a ficha sai com a data de hoje e o número marcado como provisório. */
export function mockupDocumentIdentity(
  mockupUrl: string,
  now: Date = new Date(),
): { documentNumber: string; date: string } {
  const record = records.get(mockupUrl);
  const day = todayInSaoPaulo(record ? new Date(record.createdAt) : now);
  const suffix = record
    ? record.recordId.replace(/-/g, '').slice(0, 8).toUpperCase()
    : 'PROVISORIO';
  return { documentNumber: `MK-${day.replace(/-/g, '')}-${suffix}`, date: formatIsoDate(day) };
}

/** Área que gerou a imagem gravada; `null` quando não há registro nesta sessão. */
export function mockupRecordArea(mockupUrl: string): MockupRecordArea | null {
  return records.get(mockupUrl)?.area ?? null;
}
