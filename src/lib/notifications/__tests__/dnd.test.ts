import { describe, expect, it } from 'vitest';
import { brasiliaToUtc, utcToBrasilia } from '../dnd';

const AT = new Date('2026-12-27T12:00:00Z');

describe('não perturbe: Brasília ↔ UTC', () => {
  it.each([
    ['22:00', '01:00'],
    ['07:30', '10:30'],
    ['21:00', '00:00'],
    ['00:00', '03:00'],
  ])('%s em Brasília é %s em UTC, e volta', (local, utc) => {
    expect(brasiliaToUtc(local, AT)).toBe(utc);
    expect(utcToBrasilia(utc, AT)).toBe(local);
  });

  it('aceita o formato com segundos e devolve vazio para valor inválido', () => {
    expect(utcToBrasilia('01:00:00', AT)).toBe('22:00');
    expect(brasiliaToUtc('', AT)).toBe('');
    expect(utcToBrasilia('25:00', AT)).toBe('');
  });
});
