import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Contrato do cron que fecha o pipeline do preco de personalizacao da Spot:
 * `supplier_customization_raw` (bronze) -> `product_customization_prices` (gold).
 * `fn_promote_customization_to_gold` existia em producao e nenhum agendamento a
 * executava desde junho/2026. Le o SQL do repo (nao toca o banco).
 */
const ROOT = path.resolve(import.meta.dirname, '../..');
const MIGRATIONS = path.join(ROOT, 'supabase/migrations');
const NOME = '20261223170000_cron_spot_customization_promote.sql';
const sql = readFileSync(path.join(MIGRATIONS, NOME), 'utf8');

describe('cron spot-cust-promote-daily (20261223170000)', () => {
  it('agenda o job diario chamando a promocao via fn_cron_safe_run', () => {
    expect(sql).toContain("'spot-cust-promote-daily'");
    expect(sql).toMatch(/cron\.schedule\(\s*'spot-cust-promote-daily',\s*'0 6 \* \* \*'/);
    expect(sql).toContain('fn_cron_safe_run(4402::bigint');
    expect(sql).toContain('fn_spot_customization_promote_tick()');
    // Sem advisory lock o job pode rodar concorrente com ele mesmo.
    expect(sql).toMatch(/fn_cron_safe_run\(\s*4402::bigint/);
  });

  it('desagenda antes de agendar, para ser reaplicavel', () => {
    expect(sql).toMatch(/cron\.unschedule\(jobid\)[\s\S]*jobname = 'spot-cust-promote-daily'/);
  });

  it('promove de verdade e nao reimplementa o upsert de precos', () => {
    expect(sql).toContain('public.fn_promote_customization_to_gold(p_supplier_id)');
    // A promocao e idempotente por ON CONFLICT na funcao existente; duplicar o
    // INSERT aqui criaria um segundo caminho de escrita divergente.
    expect(sql).not.toMatch(/INSERT INTO product_customization_prices/i);
  });

  it('marca o lote do bronze como processado', () => {
    expect(sql).toMatch(
      /UPDATE public\.supplier_customization_raw[\s\S]*SET status = 'processed', processed_at = now\(\)[\s\S]*WHERE supplier_id = p_supplier_id AND status = 'pending'/,
    );
  });

  it('preserva updated_at, que alimenta o alerta de bronze parado', () => {
    // raw_age_days vem de max(updated_at); se a promocao mexesse nesse campo o
    // alerta "preco de gravacao parado" sumiria toda noite.
    const bloco = sql.slice(sql.indexOf('UPDATE public.supplier_customization_raw'));
    expect(bloco).not.toMatch(/updated_at\s*=/);
  });

  it('registra a execucao em spot_stock_collect_log com fase propria', () => {
    expect(sql).toContain("('cust_promote', 'ok', now()");
    expect(sql).toContain("('cust_promote', 'error', now(), SQLERRM)");
  });

  it('tem rollback que remove cron e funcao', () => {
    const rb = path.join(ROOT, 'supabase/rollbacks/20261223170000_rollback.sql');
    expect(existsSync(rb)).toBe(true);
    const rollback = readFileSync(rb, 'utf8');
    expect(rollback).toContain("'spot-cust-promote-daily'");
    expect(rollback).toContain('DROP FUNCTION IF EXISTS public.fn_spot_customization_promote_tick');
  });

  it('e a ultima definicao de fn_spot_customization_promote_tick no repo', () => {
    const definem = readdirSync(MIGRATIONS)
      .filter((f: string) => f.endsWith('.sql'))
      .sort()
      .flatMap((f: string) => {
        const txt = readFileSync(path.join(MIGRATIONS, f), 'utf8');
        return [...txt.matchAll(/CREATE OR REPLACE FUNCTION public\.fn_spot_customization_promote_tick/g)].map(
          () => f,
        );
      });
    expect(definem.at(-1)).toBe(NOME);
  });
});
