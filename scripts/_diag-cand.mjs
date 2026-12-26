import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const log = readFileSync('supabase/MIGRATIONS_SYNC_LOG.md', 'utf8').split('\n');
const pend = new Set();
for (const l of log) {
  if (!l.trimStart().startsWith('|')) continue;
  const c = l.split('|').slice(1, -1).map((x) => x.trim().replace(/`/g, ''));
  if (c[0] && /^20\d{12}$/.test(c[0]) && c.join(' ').toLowerCase().includes('pendente')) pend.add(c[0]);
}
const repo = readdirSync('supabase/migrations').map((f) => f.slice(0, 14)).filter((v) => /^20\d{12}$/.test(v));
const out = repo.filter((v) => pend.has(v) && v >= '20261201');
writeFileSync('/tmp/all.json', JSON.stringify(out));
console.log('candidatas', out.length);
