import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * SLO 4 — tempo de resposta a incidente (docs/SLO.md).
 *
 * A tabela `bot_detection_log` guarda a deteccao automatica e o campo booleano
 * `blocked` diz se ela virou mitigacao. Nao existe timestamp da mitigacao, entao
 * o intervalo deteccao->mitigacao nao tem como ser medido; o que da para medir
 * sem inventar numero e a cobertura: quantas deteccoes foram efetivamente
 * bloqueadas e quantos IPs reincidentes em falha de login ficaram sem bloqueio.
 */
export const SECURITY_WINDOW_DAYS = 30;
/** Mínimo de detecções para o veredito valer (não classificar com 3 linhas). */
export const MIN_DETECTIONS = 10;
/** Falhas de login do mesmo IP que caracterizam reincidência. */
export const REPEAT_FAILURE_THRESHOLD = 5;
export const SECURITY_ROW_LIMIT = 5000;

export type SecurityStatus = 'bom' | 'atencao' | 'sem_dados';

export interface SecuritySource {
  table: 'bot_detection_log' | 'login_attempts';
  rows: number;
  /** Preenchido quando a leitura falhou (RLS, rede): a fonte está cega, não vazia. */
  error: string | null;
}

export interface SecurityLevelsResult {
  windowDays: number;
  /** Detecções automáticas de bot no período. */
  detections: number;
  /** Detecções que viraram bloqueio. */
  mitigated: number;
  /** Detecções registradas sem bloqueio. */
  unmitigated: number;
  /** IPs distintos que geraram detecção. */
  detectedIps: number;
  /** IPs com falha de login repetida (>= REPEAT_FAILURE_THRESHOLD). */
  reincidentIps: number;
  /** Reincidentes sem nenhuma detecção bloqueada no período. */
  reincidentWithoutBlock: number;
  loginAttempts: number;
  loginFailures: number;
  failureRate: number | null;
  status: SecurityStatus;
  lastDetectionAt: string | null;
  sources: SecuritySource[];
}

interface BotRow {
  ip_address: string | null;
  blocked: boolean | null;
  created_at: string;
}

interface LoginRow {
  ip_address: string | null;
  success: boolean | null;
  created_at: string;
}

export function buildSecurityLevels(
  botRows: BotRow[],
  loginRows: LoginRow[],
  windowDays: number,
  sources: SecuritySource[] = [],
): SecurityLevelsResult {
  const detectedIps = new Set<string>();
  const blockedIps = new Set<string>();
  let mitigated = 0;
  let lastDetectionAt: string | null = null;

  for (const row of botRows) {
    if (row.ip_address) detectedIps.add(row.ip_address);
    if (row.blocked === true) {
      mitigated += 1;
      if (row.ip_address) blockedIps.add(row.ip_address);
    }
    if (!lastDetectionAt || row.created_at > lastDetectionAt) lastDetectionAt = row.created_at;
  }

  const failuresByIp = new Map<string, number>();
  let loginFailures = 0;
  for (const row of loginRows) {
    if (row.success !== false) continue;
    loginFailures += 1;
    if (!row.ip_address) continue;
    failuresByIp.set(row.ip_address, (failuresByIp.get(row.ip_address) ?? 0) + 1);
  }

  let reincidentIps = 0;
  let reincidentWithoutBlock = 0;
  for (const [ip, count] of failuresByIp) {
    if (count < REPEAT_FAILURE_THRESHOLD) continue;
    reincidentIps += 1;
    if (!blockedIps.has(ip)) reincidentWithoutBlock += 1;
  }

  const unmitigated = botRows.length - mitigated;
  const blindSource = sources.some((s) => s.error !== null);
  const status: SecurityStatus =
    botRows.length < MIN_DETECTIONS && reincidentIps === 0
      ? 'sem_dados'
      : blindSource || unmitigated > 0 || reincidentWithoutBlock > 0
        ? 'atencao'
        : 'bom';

  return {
    windowDays,
    detections: botRows.length,
    mitigated,
    unmitigated,
    detectedIps: detectedIps.size,
    reincidentIps,
    reincidentWithoutBlock,
    loginAttempts: loginRows.length,
    loginFailures,
    failureRate: loginRows.length === 0 ? null : Number((loginFailures / loginRows.length).toFixed(4)),
    status,
    lastDetectionAt,
    sources,
  };
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'falha desconhecida';
}

async function readSource<T>(
  table: SecuritySource['table'],
  select: string,
  since: string,
): Promise<{ rows: T[]; source: SecuritySource }> {
  const { data, error } = await supabase
    .from(table)
    .select(select)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(SECURITY_ROW_LIMIT);

  const rows = (data ?? []) as T[];
  return {
    rows,
    source: { table, rows: rows.length, error: error ? errorMessage(error) : null },
  };
}

export async function fetchSecurityLevels(): Promise<SecurityLevelsResult> {
  const since = new Date(Date.now() - SECURITY_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const [bot, login] = await Promise.all([
    readSource<BotRow>('bot_detection_log', 'ip_address, blocked, created_at', since),
    readSource<LoginRow>('login_attempts', 'ip_address, success, created_at', since),
  ]);

  const bothFailed = bot.source.error !== null && login.source.error !== null;
  if (bothFailed) throw new Error(bot.source.error ?? 'falha ao ler as fontes de segurança');

  return buildSecurityLevels(bot.rows, login.rows, SECURITY_WINDOW_DAYS, [bot.source, login.source]);
}

export function useSecurityLevels() {
  return useQuery({
    queryKey: ['security-levels', SECURITY_WINDOW_DAYS],
    queryFn: fetchSecurityLevels,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}