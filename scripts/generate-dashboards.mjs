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
    annotations: { list: [] },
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
        options: { lanes: LANES, markers: MARKERS },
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

for (const [file, content] of [
  ['incident-story.json', incidentStory],
  ['dashboard.json', e2e],
]) {
  writeFileSync(join(DASHBOARDS, file), `${JSON.stringify(content, null, 2)}\n`);
}
