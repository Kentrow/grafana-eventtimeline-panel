// Captures tests/fixtures/prometheus-alerts.json from the dev stack (`npm run server`, running for half an hour or
// more): the frames that Grafana gives a panel for ALERTS{alertstate="firing"} over the last `minutes` (40 by default),
// at a coarse step of 60 s as on a long time range, and the firing periods of the alerts read from the raw evaluations
// of Prometheus, every 15 s: what the intervals of the series mode must match, within a step.
// Run with `node scripts/capture-prometheus-fixture.mjs [minutes]`.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GRAFANA = process.env.GRAFANA_URL ?? 'http://localhost:3000';
const PROMETHEUS = process.env.PROMETHEUS_URL ?? 'http://localhost:9090';
const EXPR = 'ALERTS{alertstate="firing"}';
const STEP = 60_000;
const EVALUATION = 15_000;

const minutes = Number(process.argv[2] ?? 40);
const to = Math.floor(Date.now() / STEP) * STEP;
const from = to - minutes * 60_000;

async function json(url, init) {
  const response = await fetch(url, init);
  if (!response.ok) {
    throw new Error(`${url}: ${response.status} ${await response.text()}`);
  }
  return response.json();
}

// The frames as a panel gets them: through the Grafana query API and the Prometheus data source.
const result = await json(`${GRAFANA}/api/ds/query`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    from: String(from),
    to: String(to),
    queries: [
      {
        refId: 'alerts',
        datasource: { type: 'prometheus', uid: 'prometheus' },
        expr: EXPR,
        range: true,
        instant: false,
        interval: '1m',
        intervalMs: STEP,
        maxDataPoints: minutes,
      },
    ],
  }),
});
const frames = result.results.alerts.frames;

// The raw evaluations of the alerts, every 15 s: a firing period is a run of evaluations without a gap.
const raw = await json(
  `${PROMETHEUS}/api/v1/query?${new URLSearchParams({ query: `${EXPR}[${minutes}m]`, time: String(to / 1000) })}`
);
const expected = raw.data.result.flatMap(({ metric, values }) => {
  const times = values.map(([t]) => Math.round(t * 1000));
  const periods = [];
  let start = times[0];
  times.forEach((t, i) => {
    const next = times[i + 1];
    if (next === undefined || next - t > 1.5 * EVALUATION) {
      periods.push({ alertname: metric.alertname, instance: metric.instance, start, end: t + EVALUATION });
      start = next;
    }
  });
  return periods;
});
expected.sort((a, b) => a.start - b.start || a.instance.localeCompare(b.instance));

const fixture = { range: { from, to }, step: STEP, expected, frames };
writeFileSync(join(ROOT, 'tests', 'fixtures', 'prometheus-alerts.json'), `${JSON.stringify(fixture, null, 2)}\n`);
console.log(
  `${frames.length} frames, ${expected.length} firing periods from ${new Date(from).toISOString()} to ${new Date(to).toISOString()}`
);
