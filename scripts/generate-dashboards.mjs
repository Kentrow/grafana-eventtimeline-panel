// Writes the provisioned dashboards from tests/fixtures, so that they never drift from the fixtures of the unit tests.
// Each CSV file becomes a TestData "CSV content" query whose refId is the file name. Run with `npm run dashboards`;
// the CI fails when the committed dashboards differ from what this script writes.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(ROOT, 'tests', 'fixtures');
const DASHBOARDS = join(ROOT, 'provisioning', 'dashboards');
const DATASOURCE = { type: 'grafana-testdata-datasource', uid: 'trlxrdZVk' };
const PANEL_TYPE = 'kentrow-eventtimeline-panel';

/** The day of the Marseille incident, in the fixtures. */
const INCIDENT_DAY = { from: '2026-10-30T09:30:00.000Z', to: '2026-10-30T11:15:00.000Z' };

/** TestData queries for a fixture: name.csv, or every CSV file of the name/ directory. */
function queries(fixture) {
  const path = join(FIXTURES, fixture);
  const files = statSync(path, { throwIfNoEntry: false })?.isDirectory()
    ? readdirSync(path)
        .filter((f) => f.endsWith('.csv'))
        .sort()
        .map((f) => join(path, f))
    : [`${path}.csv`];
  return files.map((file) => ({
    datasource: DATASOURCE,
    refId: file
      .split('/')
      .pop()
      .replace(/\.csv$/, ''),
    scenarioId: 'csv_content',
    csvContent: readFileSync(file, 'utf8'),
  }));
}

/** A data link on the frames of some queries only, by an override: the other frames have no url column. */
function linkOverride(refIds, title) {
  return refIds.map((refId) => ({
    matcher: { id: 'byFrameRefID', options: refId },
    properties: [{ id: 'links', value: [{ title, url: '${__data.fields.url}', targetBlank: true }] }],
  }));
}

function panel(id, title, gridPos, { fixture, targets, options = {}, fieldConfig, description }) {
  return {
    id,
    type: PANEL_TYPE,
    title,
    description,
    datasource: DATASOURCE,
    gridPos,
    targets: targets ?? queries(fixture),
    options,
    fieldConfig: fieldConfig ?? { defaults: {}, overrides: [] },
  };
}

function textVariable(name, label, value) {
  return { type: 'textbox', name, label, query: value, current: { text: value, value }, options: [], hide: 0 };
}

function dashboard(uid, title, panels, extra = {}) {
  return {
    uid,
    title,
    tags: ['event-timeline'],
    editable: true,
    graphTooltip: 1,
    schemaVersion: 41,
    time: INCIDENT_DAY,
    timepicker: {},
    timezone: 'utc',
    refresh: '',
    links: [],
    // Annotations and the state history of the Grafana-managed alerts, shown in the Annotations lane of the panel.
    annotations: {
      list: [
        {
          builtIn: 1,
          datasource: { type: 'grafana', uid: '-- Grafana --' },
          enable: true,
          hide: true,
          iconColor: 'rgba(0, 211, 255, 1)',
          name: 'Annotations & Alerts',
          type: 'dashboard',
        },
      ],
    },
    templating: { list: [] },
    panels,
    ...extra,
  };
}

const LANES = [
  { name: 'Config', label: 'Configuration' },
  { name: 'Syslog' },
  { name: 'Alerts' },
  { name: 'Voice', label: 'Calls' },
  { name: 'Tickets' },
  { name: 'Deploy', label: 'Pipeline' },
];

const MARKERS = [
  { label: 'Incident start', value: '${incident_start}', color: 'red' },
  { label: 'Resolution', value: '${incident_end}', color: 'green' },
];

const incidentStory = dashboard(
  'event-timeline-incident-story',
  'Incident story: Marseille WAN saturation',
  [
    panel(
      1,
      'Incident story',
      { h: 12, w: 24, x: 0, y: 0 },
      {
        fixture: 'incident-story',
        description:
          'A manual QoS change saturates the WAN link of Marseille; calls degrade, a ticket is opened, and the compliance pipeline restores the configuration.',
        options: { lanes: LANES, markers: MARKERS, density: 'detailed' },
        fieldConfig: { defaults: {}, overrides: linkOverride(['config', 'tickets'], 'Open') },
      }
    ),
  ],
  {
    templating: {
      list: [
        textVariable('incident_start', 'Incident start', '2026-10-30T10:00:00Z'),
        textVariable('incident_end', 'Resolution', '2026-10-30T10:41:00Z'),
      ],
    },
  }
);

/** Small dashboard of the e2e tests. */
const e2e = dashboard(
  'event-timeline-e2e',
  'Event timeline e2e',
  [
    panel(
      1,
      'Incident story',
      { h: 12, w: 24, x: 0, y: 0 },
      {
        fixture: 'incident-story',
        options: { lanes: LANES, markers: MARKERS },
        fieldConfig: { defaults: {}, overrides: linkOverride(['config', 'tickets'], 'Open') },
      }
    ),
    panel(
      2,
      'No events',
      { h: 6, w: 24, x: 0, y: 12 },
      {
        targets: [{ datasource: DATASOURCE, refId: 'A', scenarioId: 'csv_content', csvContent: 'time,title\n' }],
      }
    ),
  ],
  {
    templating: {
      list: [
        textVariable('incident_start', 'Incident start', '2026-10-30T10:00:00Z'),
        textVariable('incident_end', 'Resolution', '2026-10-30T10:41:00Z'),
      ],
    },
  }
);

const PROMETHEUS = { type: 'prometheus', uid: 'prometheus' };

/** A range query of the Prometheus of the dev stack. */
const promql = (refId, expr) => ({
  datasource: PROMETHEUS,
  refId,
  expr,
  range: true,
  instant: false,
  legendFormat: '__auto',
});

/** The Prometheus recipes of the README, on the live metrics of dev/exporter and the alerts of dev/rules.yml. */
const live = dashboard(
  'event-timeline-live',
  'Event timeline live (Prometheus)',
  [
    {
      ...panel(
        1,
        'Alerts, saturation and link state',
        { h: 11, w: 24, x: 0, y: 0 },
        {
          targets: [
            promql('alerts', 'ALERTS{alertstate="firing", severity=~"critical|warning"}'),
            promql('saturation', 'rate(ifHCInOctets{ifName="wan0"}[2m]) * 8 / (ifHighSpeed * 1e6)'),
            promql('links', 'ifOperStatus'),
            promql('recording', 'cns:alert_firing'),
          ],
          description:
            'ALERTS read by presence, a saturation and a link state read by threshold, and a 0/1 recording rule.',
          // The labels of a series are not columns of its frame: a data link reads them as ${__field.labels.name}.
          fieldConfig: {
            defaults: {},
            overrides: [
              {
                matcher: { id: 'byFrameRefID', options: 'alerts' },
                properties: [
                  {
                    id: 'links',
                    value: [
                      {
                        title: 'Alert in Prometheus',
                        url: 'http://localhost:9090/alerts?search=${__field.labels.alertname}',
                        targetBlank: true,
                      },
                    ],
                  },
                ],
              },
            ],
          },
          options: {
            queries: {
              alerts: {
                mode: 'series',
                lane: 'Alerts',
                series: { detection: 'presence', titleTemplate: '${alertname} · ${instance}' },
              },
              saturation: {
                mode: 'series',
                lane: 'WAN saturation',
                series: { detection: 'threshold', threshold: 0.9, titleTemplate: 'WAN saturated ${instance}' },
              },
              links: {
                mode: 'series',
                lane: 'Links',
                series: { detection: 'threshold', threshold: 1.5, titleTemplate: 'Link down ${ifName} ${instance}' },
              },
              recording: {
                mode: 'series',
                lane: 'Recording rule',
                series: { detection: 'binary', titleTemplate: '${alertname} · ${instance}' },
              },
            },
          },
        }
      ),
      datasource: { type: 'datasource', uid: '-- Mixed --' },
    },
    {
      id: 2,
      type: 'timeseries',
      title: 'WAN utilization',
      datasource: PROMETHEUS,
      gridPos: { h: 8, w: 24, x: 0, y: 11 },
      targets: [{ ...promql('A', 'wan:utilization:ratio'), legendFormat: '{{instance}}' }],
      fieldConfig: {
        defaults: {
          unit: 'percentunit',
          min: 0,
          max: 1,
          thresholds: {
            mode: 'absolute',
            steps: [
              { color: 'green', value: null },
              { color: 'red', value: 0.9 },
            ],
          },
          custom: { thresholdsStyle: { mode: 'line' } },
        },
        overrides: [],
      },
      options: { tooltip: { mode: 'multi' }, legend: { displayMode: 'list', placement: 'bottom' } },
    },
  ],
  { time: { from: 'now-1h', to: 'now' }, refresh: '30s', timezone: '' }
);

/**
 * The ALERTS captured from the dev stack (scripts/capture-prometheus-fixture.mjs), played back by TestData as raw
 * frames on their own time range: the series mode, tested without a running Prometheus.
 */
const alertsFixture = JSON.parse(readFileSync(join(FIXTURES, 'prometheus-alerts.json'), 'utf8'));
const series = dashboard(
  'event-timeline-series',
  'Event timeline series (Prometheus fixture)',
  [
    panel(
      1,
      'ALERTS by presence',
      { h: 9, w: 24, x: 0, y: 0 },
      {
        targets: [
          {
            datasource: DATASOURCE,
            refId: 'alerts',
            scenarioId: 'raw_frame',
            rawFrameContent: JSON.stringify(alertsFixture.frames),
          },
        ],
        options: {
          queries: {
            alerts: { mode: 'series', lane: 'Alerts', series: { titleTemplate: '${alertname} · ${instance}' } },
          },
        },
      }
    ),
  ],
  {
    time: {
      from: new Date(alertsFixture.range.from).toISOString(),
      to: new Date(alertsFixture.range.to).toISOString(),
    },
  }
);

/** Dashboard of the e2e test of the Annotations lane, which adds an annotation: apart from the counts of the others. */
const annotations = dashboard('event-timeline-annotations', 'Event timeline annotations e2e', [
  panel(1, 'Deployments and annotations', { h: 8, w: 24, x: 0, y: 0 }, { fixture: 'deployments' }),
]);

/** large.csv, 5000 events over a day: the memory test of the e2e tests refreshes it a hundred times. */
const perf = dashboard(
  'event-timeline-perf',
  'Event timeline performance',
  [panel(1, '5000 events', { h: 12, w: 24, x: 0, y: 0 }, { fixture: 'large' })],
  { time: { from: '2026-10-30T00:00:00.000Z', to: '2026-10-31T00:00:00.000Z' } }
);

for (const [file, content] of [
  ['incident-story.json', incidentStory],
  ['dashboard.json', e2e],
  ['live.json', live],
  ['series.json', series],
  ['annotations.json', annotations],
  ['perf.json', perf],
]) {
  writeFileSync(join(DASHBOARDS, file), `${JSON.stringify(content, null, 2)}\n`);
}
