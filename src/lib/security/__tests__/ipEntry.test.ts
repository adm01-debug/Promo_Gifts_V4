import { describe, expect, it } from 'vitest';
import { ipEntryMatches, isValidIpEntry } from '../ipEntry';

describe('isValidIpEntry', () => {
  it.each([
    '203.0.113.9',
    ' 10.0.0.1 ',
    '203.0.113.0/24',
    '10.0.0.0/8',
    '2804:14c:1::1',
    '::1',
    '1:2:3:4:5:6:7:8',
  ])('aceita %s', (value) => expect(isValidIpEntry(value)).toBe(true));

  it.each([
    '',
    '203.0.113',
    '256.1.1.1',
    '203.0.113.0/33',
    '203.0.113.0/',
    '1.2.3.4/24/2',
    'abc',
    '1:2:3',
    '1::2::3',
    'gggg::1',
    '2804::/32',
  ])('recusa %s', (value) => expect(isValidIpEntry(value)).toBe(false));
});

describe('ipEntryMatches', () => {
  it.each([
    ['203.0.113.9', '203.0.113.9', true],
    ['203.0.113.0/24', '203.0.113.200', true],
    ['203.0.113.128/25', '203.0.113.127', false],
    ['2804:14C::1', '2804:14c::1', true],
    ['203.0.113.0/24', '2804:14c::1', false],
  ])('%s cobre %s: %s', (entry, ip, expected) => {
    expect(ipEntryMatches(entry, ip)).toBe(expected);
  });
});
