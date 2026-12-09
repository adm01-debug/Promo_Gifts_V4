/**
 * Saúde da gravação — RPC `admin_health_check_gravacao` (wrapper admin de
 * `fn_health_check_gravacao`). Somente admin ou acima; para os demais o banco
 * responde 42501 e o hook marca `permissionDenied` (o cabeçalho some).
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';

export type EngravingHealthStatus = 'CRITICO' | 'DEGRADADO' | 'SAUDAVEL';

export interface EngravingHealthAlert {
  paradoxo: string;
  severidade: string;
  descricao: string;
  count: number | null;
  acao: string | null;
}

export interface EngravingHealthCheck {
  status_geral: EngravingHealthStatus;
  timestamp: string | null;
  alertas: EngravingHealthAlert[];
  funcoes_rpc: Record<string, boolean>;
  cobertura: {
    produtos_ativos: number;
    com_tecnica: number;
    sem_tecnica: number;
    pct_cobertura: number;
  } | null;
}

const STATUS: ReadonlyArray<EngravingHealthStatus> = ['SAUDAVEL', 'DEGRADADO', 'CRITICO'];

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Normaliza o jsonb da RPC (campos ausentes não quebram a tela). */
export function parseEngravingHealth(raw: unknown): EngravingHealthCheck {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const status = STATUS.includes(r.status_geral as EngravingHealthStatus)
    ? (r.status_geral as EngravingHealthStatus)
    : null;
  if (!status) throw new Error('Resposta inválida do check de saúde da gravação.');

  const alertas = Array.isArray(r.alertas)
    ? r.alertas.map((a) => {
        const x = (typeof a === 'object' && a !== null ? a : {}) as Record<string, unknown>;
        return {
          paradoxo: String(x.paradoxo ?? ''),
          severidade: String(x.severidade ?? ''),
          descricao: String(x.descricao ?? ''),
          count: typeof x.count === 'number' ? x.count : null,
          acao: typeof x.acao === 'string' ? x.acao : null,
        };
      })
    : [];

  const rpc = (
    typeof r.funcoes_rpc === 'object' && r.funcoes_rpc !== null ? r.funcoes_rpc : {}
  ) as Record<string, unknown>;
  const funcoes_rpc = Object.fromEntries(Object.entries(rpc).map(([k, v]) => [k, v === true]));

  const c = r.cobertura as Record<string, unknown> | undefined;
  return {
    status_geral: status,
    timestamp: typeof r.timestamp === 'string' ? r.timestamp : null,
    alertas,
    funcoes_rpc,
    cobertura: c
      ? {
          produtos_ativos: num(c.produtos_ativos),
          com_tecnica: num(c.com_tecnica),
          sem_tecnica: num(c.sem_tecnica),
          pct_cobertura: num(c.pct_cobertura),
        }
      : null,
  };
}

export const ENGRAVING_HEALTH_KEY = 'engraving-health-check';

export function useEngravingHealthCheck(enabled = true) {
  const query = useQuery({
    queryKey: [ENGRAVING_HEALTH_KEY],
    enabled,
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<EngravingHealthCheck> => {
      const { data, error } = await untypedRpc('admin_health_check_gravacao');
      if (error) {
        const e = new Error(error.message || 'Falha ao consultar a saúde da gravação') as Error & {
          code?: string;
        };
        e.code = error.code;
        throw e;
      }
      return parseEngravingHealth(data);
    },
  });

  const code = (query.error as (Error & { code?: string }) | null)?.code;
  return { ...query, permissionDenied: code === '42501' };
}
