// Writes the generated fixtures of tests/fixtures: large.csv, 5000 events in 8 lanes over a day, for the performance
// budgets of the specification (section 10). Deterministic: the CI fails when the committed file differs from what
// this script writes. Run with `npm run fixtures`.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(ROOT, 'tests', 'fixtures');

/** Small seeded random generator (mulberry32): the same numbers on every run. */
function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LANES = ['Alerts', 'Config', 'Deploy', 'Tickets', 'Syslog', 'Calls', 'Backups', 'Jobs'];
const TYPES = { Alerts: 'alert', Config: 'config', Deploy: 'deploy', Tickets: 'ticket', Syslog: 'log' };
const SEVERITIES = ['critical', 'error', 'warning', 'warning', 'info', 'info', 'info', 'resolved'];
const DAY = Date.parse('2026-10-30T00:00:00Z');
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');

const next = random(42);
const rows = ['time,timeEnd,title,lane,type,severity,device'];
for (let i = 0; i < 5000; i++) {
  const lane = LANES[Math.floor(next() * LANES.length)];
  const start = DAY + Math.floor(next() * 86_400) * 1000;
  // A third of the events last from one minute to two hours.
  const end = next() < 0.33 ? start + Math.floor(60 + next() * 7200) * 1000 : undefined;
  const severity = SEVERITIES[Math.floor(next() * SEVERITIES.length)];
  const device = `dev-${String(Math.floor(next() * 200)).padStart(3, '0')}`;
  rows.push(
    [iso(start), end ? iso(end) : '', `${lane} event ${i}`, lane, TYPES[lane] ?? '', severity, device].join(',')
  );
}
writeFileSync(join(FIXTURES, 'large.csv'), `${rows.join('\n')}\n`);
