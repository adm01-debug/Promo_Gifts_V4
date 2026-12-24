import { describe, expect, it } from 'vitest';
import {
  ESSENTIAL_HEADERS,
  compareHeaders,
  extractVercelHeaders,
  normalizeHeaderValue,
  parseHeadersFile,
} from '../../scripts/check-security-headers.mjs';

const vercelConfig = (headers) => ({
  headers: [{ source: '/(.*)', headers }],
});

const HEADERS_FILE = `
/*

  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(self), geolocation=()
  Content-Security-Policy: default-src 'self'; frame-ancestors 'none'
`;

const matchingVercel = vercelConfig([
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains; preload' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
  { key: 'Content-Security-Policy', value: "default-src 'self'; frame-ancestors 'none'" },
]);

describe('normalizeHeaderValue', () => {
  it('ignora caixa e espaço em volta de separadores', () => {
    expect(normalizeHeaderValue('DENY')).toBe('deny');
    expect(normalizeHeaderValue('camera=(),microphone=(self)')).toBe(
      normalizeHeaderValue('  camera=() ,  microphone=(self) '),
    );
  });
});

describe('extractVercelHeaders', () => {
  it('lê o bloco coringa e ignora outros sources', () => {
    const map = extractVercelHeaders({
      headers: [
        { source: '/(.*)', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] },
        { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'max-age=1' }] },
      ],
    });
    expect(map.has('x-frame-options')).toBe(true);
    expect(map.has('cache-control')).toBe(false);
  });

  it('devolve mapa vazio para config sem headers', () => {
    expect(extractVercelHeaders({}).size).toBe(0);
    expect(extractVercelHeaders(null).size).toBe(0);
  });
});

describe('parseHeadersFile', () => {
  it('associa headers à regra anterior e ignora comentários', () => {
    const { rules, orphans } = parseHeadersFile(HEADERS_FILE);
    expect(orphans).toEqual([]);
    const wildcard = rules.get('/*');
    expect(wildcard.size).toBe(6);
    expect(wildcard.get('x-frame-options')).toBe('DENY');
  });

  it('mantém regras distintas separadas', () => {
    const { rules } = parseHeadersFile(
      '/sw.js\n  Cache-Control: no-store\n/assets/*\n  Cache-Control: max-age=1\n',
    );
    expect(rules.get('/sw.js').get('cache-control')).toBe('no-store');
    expect(rules.get('/assets/*').get('cache-control')).toBe('max-age=1');
  });

  it('sinaliza linha de header antes de qualquer regra', () => {
    const { orphans } = parseHeadersFile('  X-Frame-Options: DENY\n');
    expect(orphans).toHaveLength(1);
    expect(orphans[0].line).toBe(1);
  });
});

describe('compareHeaders', () => {
  it('não acusa nada quando os dois arquivos batem', () => {
    const { rules } = parseHeadersFile(HEADERS_FILE);
    expect(compareHeaders(extractVercelHeaders(matchingVercel), rules)).toEqual([]);
  });

  it('acusa valor divergente (o caso de 2026-05-24 do Permissions-Policy)', () => {
    const { rules } = parseHeadersFile(
      HEADERS_FILE.replace('microphone=(self)', 'microphone=(self), magnetometer=()'),
    );
    const problems = compareHeaders(extractVercelHeaders(matchingVercel), rules);
    expect(problems).toHaveLength(1);
    expect(problems[0].kind).toBe('value-mismatch');
    expect(problems[0].header).toBe('permissions-policy');
  });

  it('acusa header essencial ausente no vercel.json', () => {
    const config = vercelConfig(
      matchingVercel.headers[0].headers.filter((h) => h.key !== 'X-Frame-Options'),
    );
    const { rules } = parseHeadersFile(HEADERS_FILE);
    const problems = compareHeaders(extractVercelHeaders(config), rules);
    expect(problems.map((p) => p.kind)).toContain('missing-in-vercel');
  });

  it('acusa header essencial ausente no espelho documental', () => {
    const { rules } = parseHeadersFile(HEADERS_FILE.replace(/\n\s*Referrer-Policy:.*\n/, '\n'));
    const problems = compareHeaders(extractVercelHeaders(matchingVercel), rules);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ kind: 'missing-in-headers', header: 'referrer-policy' });
  });

  it('acusa header essencial presente só no espelho', () => {
    const { rules } = parseHeadersFile(`${HEADERS_FILE}  X-XSS-Protection: 1\n`);
    const problems = compareHeaders(extractVercelHeaders(matchingVercel), rules, [
      ...ESSENTIAL_HEADERS,
      'x-xss-protection',
    ]);
    expect(problems).toEqual([{ kind: 'missing-in-vercel', header: 'x-xss-protection' }]);
    expect(ESSENTIAL_HEADERS).not.toContain('x-xss-protection');
  });
});
