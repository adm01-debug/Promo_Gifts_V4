import { describe, it, expect } from 'vitest';
import {
  capturesStatus,
  countWraparoundStatus,
  deadTupleRatio,
  deadTupleStatus,
  lastVacuumAt,
  retentionStatus,
  formatBytes,
  formatCount,
  formatDurationMs,
  formatPct,
  formatSignedBytes,
  formatCapturedAt,
  freshnessStatus,
  growthStatus,
  isEmptyTelemetry,
  maxGrowthBytes,
  parseOpsInfraTelemetry,
  wraparoundStatus,
  GROWTH_CRITICAL_BYTES,
  GROWTH_WARN_BYTES,
  RETAINED_CRITICAL_BYTES,
  type OpsRetentionRow,
  type OpsTableGrowthRow,
  type OpsWraparoundRow,
} from '@/lib/ops/infra-telemetry';

const growthRow = (delta: number): OpsTableGrowthRow => ({
  schema_name: 'public',
  table_name: 'products',
  first_bytes: 1000,
  last_bytes: 1000 + delta,
  delta_bytes: delta,
  live_tup: 10,
  first_captured_at: '2026-11-01T00:00:00Z',
  last_captured_at: '2026-11-20T00:00:00Z',
});

const wrapRow = (
  metric: string,
  pct: number | null,
  numeric: number | null = null,
  unit = 'pct',
): OpsWraparoundRow => ({
  metric,
  object_name: 'public.orders',
  value_numeric: numeric,
  value_pct: pct,
  unit,
});

describe('formatBytes / formatSignedBytes', () => {
  it('formata unidades binárias e trata ausência de dado', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.50 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.00 MB');
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes(Number.NaN)).toBe('—');
  });

  it('mostra sinal explícito na variação', () => {
    expect(formatSignedBytes(2048)).toBe('+2.00 KB');
    expect(formatSignedBytes(-2048)).toBe('-2.00 KB');
    expect(formatSignedBytes(0)).toBe('0 B');
    expect(formatSignedBytes(null)).toBe('—');
  });
});

describe('formatDurationMs / formatCount / formatPct / formatCapturedAt', () => {
  it('escala ms até horas', () => {
    expect(formatDurationMs(12.345)).toBe('12.35 ms');
    expect(formatDurationMs(2500)).toBe('2.50 s');
    expect(formatDurationMs(120_000)).toBe('2.0 min');
    expect(formatDurationMs(null)).toBe('—');
  });

  it('inteiro com milhar pt-BR e percentual com duas casas', () => {
    expect(formatCount(1234567)).toBe('1.234.567');
    expect(formatCount(null)).toBe('—');
    expect(formatPct(87.456)).toBe('87.46%');
    expect(formatPct(null)).toBe('—');
  });

  it('data inválida degrada para travessão', () => {
    expect(formatCapturedAt(null)).toBe('—');
    expect(formatCapturedAt('não é data')).toBe('—');
    expect(formatCapturedAt('2026-11-20T12:00:00Z')).not.toBe('—');
  });
});

describe('growthStatus', () => {
  it('classifica pelo crescimento absoluto na janela', () => {
    expect(growthStatus(0)).toBe('ok');
    expect(growthStatus(GROWTH_WARN_BYTES - 1)).toBe('ok');
    expect(growthStatus(GROWTH_WARN_BYTES)).toBe('warn');
    expect(growthStatus(GROWTH_CRITICAL_BYTES)).toBe('critical');
    expect(growthStatus(null)).toBe('unknown');
  });
});

describe('wraparoundStatus', () => {
  it('usa percentual quando existe', () => {
    expect(wraparoundStatus(wrapRow('xid_age', 10))).toBe('ok');
    expect(wraparoundStatus(wrapRow('xid_age', 75))).toBe('warn');
    expect(wraparoundStatus(wrapRow('sequence_pct_used', 92))).toBe('critical');
  });

  it('cai para faixa de bytes em replication slot sem percentual', () => {
    expect(
      wraparoundStatus(wrapRow('replication_slot_retained_bytes', null, 10 * 1024 * 1024, 'bytes')),
    ).toBe('ok');
    expect(
      wraparoundStatus(
        wrapRow('replication_slot_retained_bytes', null, RETAINED_CRITICAL_BYTES, 'bytes'),
      ),
    ).toBe('critical');
  });

  it('sem percentual nem bytes devolve desconhecido', () => {
    expect(wraparoundStatus(wrapRow('toast_pct_of_heap', null, null))).toBe('unknown');
  });
});

describe('freshnessStatus', () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

  it('detecta cron parado', () => {
    expect(freshnessStatus(null)).toBe('unknown');
    expect(freshnessStatus(daysAgo(0))).toBe('ok');
    expect(freshnessStatus(daysAgo(3))).toBe('warn');
    expect(freshnessStatus(daysAgo(30))).toBe('critical');
  });
});

describe('parseOpsInfraTelemetry', () => {
  it('janela sem dados devolve estrutura vazia, não quebra', () => {
    const parsed = parseOpsInfraTelemetry(null);
    expect(parsed.window_days).toBe(30);
    expect(parsed.captured_at).toEqual({ table_size: null, pgss: null, wraparound: null });
    expect(parsed.table_growth).toEqual([]);
    expect(parsed.pgss_top).toEqual([]);
    expect(parsed.wraparound).toEqual([]);
    expect(parsed.pgss_summary).toEqual({ labels: 0, calls: 0, total_exec_time: 0 });
    expect(isEmptyTelemetry(parsed)).toBe(true);
  });

  it('preserva payload completo e normaliza números textuais', () => {
    const parsed = parseOpsInfraTelemetry({
      window_days: 7,
      captured_at: {
        table_size: '2026-11-20T00:00:00Z',
        pgss: null,
        wraparound: '2026-11-19T00:00:00Z',
      },
      table_growth: [growthRow(4096)],
      pgss_summary: { labels: '3', calls: '120', total_exec_time: '987.5' },
      pgss_top: [],
      wraparound: [wrapRow('xid_age', 80)],
    });
    expect(parsed.window_days).toBe(7);
    expect(parsed.pgss_summary).toEqual({ labels: 3, calls: 120, total_exec_time: 987.5 });
    expect(parsed.table_growth).toHaveLength(1);
    expect(isEmptyTelemetry(parsed)).toBe(false);
  });
});

describe('agregados da tela', () => {
  it('conta riscos por estado', () => {
    const tally = countWraparoundStatus([
      wrapRow('xid_age', 10),
      wrapRow('mxid_age', 80),
      wrapRow('sequence_pct_used', 95),
      wrapRow('toast_pct_of_heap', null, null),
    ]);
    expect(tally).toEqual({ ok: 1, warn: 1, critical: 1, unknown: 1 });
  });

  it('maior crescimento da lista', () => {
    expect(maxGrowthBytes([])).toBe(0);
    expect(maxGrowthBytes([growthRow(10), growthRow(5000), growthRow(100)])).toBe(5000);
  });
});

describe('tuplas mortas', () => {
  const row = (live: number | null, dead: number | null) => ({
    n_live_tup: live,
    n_dead_tup: dead,
  });

  it('calcula a fração de mortas sobre vivas + mortas', () => {
    expect(deadTupleRatio(row(80, 20))).toBeCloseTo(0.2);
    expect(deadTupleRatio(row(0, 0))).toBeNull();
    expect(deadTupleRatio(row(null, 5))).toBeNull();
  });

  it('classifica: até 20% ok, acima de 20% atenção, acima de 50% crítico', () => {
    expect(deadTupleStatus(row(62776, 8216))).toBe('ok');
    expect(deadTupleStatus(row(80, 20))).toBe('ok');
    expect(deadTupleStatus(row(79, 21))).toBe('warn');
    expect(deadTupleStatus(row(50, 50))).toBe('warn');
    expect(deadTupleStatus(row(49, 51))).toBe('critical');
    expect(deadTupleStatus(row(0, 0))).toBe('unknown');
  });

  it('usa o vacuum mais recente entre manual e autovacuum', () => {
    expect(
      lastVacuumAt({
        last_autovacuum: '2026-12-08T10:00:00Z',
        last_vacuum: '2026-12-09T03:00:00Z',
      }),
    ).toBe('2026-12-09T03:00:00Z');
    expect(lastVacuumAt({ last_autovacuum: null, last_vacuum: null })).toBeNull();
    expect(lastVacuumAt({ last_autovacuum: 'lixo', last_vacuum: null })).toBeNull();
  });
});

describe('retenção de dados', () => {
  const ativa: OpsRetentionRow = {
    tabela: 'frontend_telemetry',
    janela: '30 dias',
    job: 'frontend-telemetry-retention',
    registros: 143149,
    mais_antigo: '2026-05-21T20:35:50Z',
    vencidos: 130000,
    agenda: '40 3 * * *',
    ativo: true,
    ultima_execucao: '2026-12-10T03:40:02Z',
    ultimo_status: 'succeeded',
  };

  it('job ausente (migration não aplicada) é crítico', () => {
    expect(retentionStatus({ ...ativa, job: null, agenda: null, ativo: null })).toBe('critical');
  });

  it('job desligado ou com última execução falha é crítico', () => {
    expect(retentionStatus({ ...ativa, ativo: false })).toBe('critical');
    expect(retentionStatus({ ...ativa, ultimo_status: 'failed' })).toBe('critical');
  });

  it('execução em andamento (running) não conta como falha', () => {
    expect(retentionStatus({ ...ativa, ultimo_status: 'running' })).toBe('ok');
  });

  it('agendado e ainda sem execução: atenção se há vencidos, sem dado se não há', () => {
    expect(retentionStatus({ ...ativa, ultima_execucao: null, ultimo_status: null })).toBe('warn');
    expect(
      retentionStatus({ ...ativa, ultima_execucao: null, ultimo_status: null, vencidos: 0 }),
    ).toBe('unknown');
  });

  it('agendado com execução bem-sucedida é ok', () => {
    expect(retentionStatus(ativa)).toBe('ok');
  });

  it('parse devolve listas vazias quando a RPC ainda não tem dead_tuples/retention', () => {
    const parsed = parseOpsInfraTelemetry({ window_days: 30 });
    expect(parsed.dead_tuples).toEqual([]);
    expect(parsed.retention).toEqual([]);
  });

  it('parse mantém só linhas com tabela', () => {
    const parsed = parseOpsInfraTelemetry({
      dead_tuples: [
        { tabela: 'stock_snapshots', n_live_tup: 10, n_dead_tup: 1 },
        { n_live_tup: 1 },
      ],
      retention: [ativa, null, { job: 'sem-tabela' }],
    });
    expect(parsed.dead_tuples.map((r) => r.tabela)).toEqual(['stock_snapshots']);
    expect(parsed.retention).toHaveLength(1);
  });
});

describe('TOAST e frescor por série', () => {
  it('TOAST vale pelo tamanho, não pela razão sobre o heap', () => {
    expect(wraparoundStatus(wrapRow('toast_pct_of_heap', 21700, 1_777_664))).toBe('ok');
    expect(wraparoundStatus(wrapRow('toast_pct_of_heap', 10, 6 * 1024 ** 3))).toBe('critical');
  });

  it('captura semanal de quatro dias atrás continua saudável', () => {
    const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

    expect(
      capturesStatus({ pgss: daysAgo(4), table_size: daysAgo(0), wraparound: daysAgo(0) }),
    ).toBe('ok');
    expect(capturesStatus({ pgss: daysAgo(4), table_size: daysAgo(5) })).toBe('critical');
    expect(capturesStatus({})).toBe('unknown');
  });
});
