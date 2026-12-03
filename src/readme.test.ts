import { readFileSync } from 'fs';
import { join } from 'path';
import { normalize } from './data/normalize';
import { assignLanes } from './layout/lanes';
import { csvToFrame } from './testing/fixtures';
import { DEFAULT_OPTIONS } from './types';

// The quick start of the README must keep working: its CSV is the quick-start fixture.
describe('README', () => {
  const readme = readFileSync(join(__dirname, 'README.md'), 'utf8');
  const csv = readme
    .match(/```csv\n([\s\S]*?)```/)![1]
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();

  it('has the quick-start fixture as quick start', () => {
    expect(csv).toBe(readFileSync(join(__dirname, '..', 'tests', 'fixtures', 'quick-start.csv'), 'utf8').trim());
  });

  it('draws the six events of the quick start in five lanes, without warning, on its time range', () => {
    const range = { from: Date.parse('2026-10-30T09:45:00Z'), to: Date.parse('2026-10-30T11:15:00Z') };
    expect(readme).toContain('2026-10-30 09:45:00');
    const { events, warnings } = normalize({ series: [csvToFrame(csv, 'A')] }, DEFAULT_OPTIONS, range);
    expect(warnings).toEqual([]);
    expect(events).toHaveLength(6);
    expect(assignLanes(events, DEFAULT_OPTIONS).map((l) => l.name)).toEqual([
      'Config',
      'Alerts',
      'Calls',
      'Tickets',
      'Deploy',
    ]);
  });

  it('documents every recipe of the specification', () => {
    for (const recipe of [
      'Prometheus alerts',
      'A saturation, or a link state, by threshold',
      'Key logs from Loki',
      'Configuration changes from Oxidized or GitLab',
      'Deployments',
      'Tickets from GLPI or ServiceNow',
      'Annotations and Grafana-managed alerts',
      'Markers from dashboard variables',
    ]) {
      expect(readme).toContain(`### ${recipe}`);
    }
  });
});
