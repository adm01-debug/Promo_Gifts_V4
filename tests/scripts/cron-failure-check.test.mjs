import { describe, expect, it } from 'vitest';
import { schedulePeriodMinutes } from '../../scripts/cron-failure-check.mjs';

/**
 * A periodicidade derivada do `schedule` decide o limiar de "job parado" em
 * scripts/cron-failure-check.mjs. Errar para MAIS gera alarme falso; errar para
 * MENOS esconde um cron morto. Quando a sintaxe não é coberta, a função devolve
 * `null` e o job NÃO entra como achado — ausência de interpretação não é
 * ausência de execução. Estes casos travam esse contrato.
 */
describe('schedulePeriodMinutes', () => {
  it('interpreta */N minutos', () => {
    expect(schedulePeriodMinutes('*/15 * * * *')).toBe(15);
    expect(schedulePeriodMinutes('*/5 * * * *')).toBe(5);
    expect(schedulePeriodMinutes('*/60 * * * *')).toBe(60);
  });

  it('interpreta minuto fixo de hora em hora (o caso do spot-stock-fast-sync)', () => {
    expect(schedulePeriodMinutes('40 * * * *')).toBe(60);
    expect(schedulePeriodMinutes('15 * * * *')).toBe(60);
    expect(schedulePeriodMinutes('0 * * * *')).toBe(60);
  });

  it('interpreta a cada N horas', () => {
    expect(schedulePeriodMinutes('41 */6 * * *')).toBe(360);
    expect(schedulePeriodMinutes('5 */2 * * *')).toBe(120);
  });

  it('interpreta diário', () => {
    expect(schedulePeriodMinutes('19 5 * * *')).toBe(1440);
    expect(schedulePeriodMinutes('45 8 * * *')).toBe(1440);
  });

  it('interpreta semanal (dia-da-semana fixo)', () => {
    expect(schedulePeriodMinutes('19 5 * * 1')).toBe(10080);
  });

  it('interpreta os atalhos @hourly, @daily e @weekly', () => {
    expect(schedulePeriodMinutes('@hourly')).toBe(60);
    expect(schedulePeriodMinutes('@daily')).toBe(1440);
    expect(schedulePeriodMinutes('@midnight')).toBe(1440);
    expect(schedulePeriodMinutes('@weekly')).toBe(10080);
  });

  it('devolve null — em vez de chutar — para o que não cobre', () => {
    // Dia-do-mês ou mês específicos: periodicidade não é constante.
    expect(schedulePeriodMinutes('0 0 1 * *')).toBeNull();
    expect(schedulePeriodMinutes('0 0 * 3 *')).toBeNull();
    // Listas e faixas: periodicidade irregular.
    expect(schedulePeriodMinutes('0 9,17 * * *')).toBeNull();
    expect(schedulePeriodMinutes('0 9-17 * * *')).toBeNull();
    expect(schedulePeriodMinutes('0 0 * * 1-5')).toBeNull();
    // Atalhos sem periodicidade útil aqui.
    expect(schedulePeriodMinutes('@monthly')).toBeNull();
    expect(schedulePeriodMinutes('@reboot')).toBeNull();
    // Malformados.
    expect(schedulePeriodMinutes('')).toBeNull();
    expect(schedulePeriodMinutes('* * *')).toBeNull();
    expect(schedulePeriodMinutes('nonsense')).toBeNull();
    expect(schedulePeriodMinutes(null)).toBeNull();
    expect(schedulePeriodMinutes(undefined)).toBeNull();
    expect(schedulePeriodMinutes(42)).toBeNull();
    // */0 e */N absurdo não viram periodicidade.
    expect(schedulePeriodMinutes('*/0 * * * *')).toBeNull();
    expect(schedulePeriodMinutes('*/120 * * * *')).toBeNull();
    expect(schedulePeriodMinutes('0 */48 * * *')).toBeNull();
  });

  it('tolera espaço extra e caixa alta nos atalhos', () => {
    expect(schedulePeriodMinutes('  40   *  *  *  * ')).toBe(60);
    expect(schedulePeriodMinutes('@DAILY')).toBe(1440);
  });
});
