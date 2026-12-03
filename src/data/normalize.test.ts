import { DataFrame, FieldType, toDataFrame } from '@grafana/data';
import { clipToRange, framesToEvents, normalize } from './normalize';
import { loadAnnotations, loadFixture } from '../testing/fixtures';
import { DEFAULT_OPTIONS, EventTimelineOptions, NormalizedEvent } from '../types';

const t = (hhmm: string) => Date.parse(`2026-10-30T${hhmm}:00Z`);
const RANGE = { from: t('09:00'), to: t('12:00') };
const iso = (ms: number | undefined) => (ms === undefined ? '-' : new Date(ms).toISOString().slice(11, 16));

/** One line per event, for readable expectations. */
const summary = (e: NormalizedEvent) =>
  `${iso(e.time)} ${iso(e.timeEnd)}${e.open ? ` open:${e.open}` : ''} [${e.lane}/${e.type}] ${e.title}` +
  (e.severity ? ` (${e.severity})` : '');

const options = (overrides: Partial<EventTimelineOptions> = {}): EventTimelineOptions => ({
  ...DEFAULT_OPTIONS,
  ...overrides,
});

/** Frame of one event at 10:00 with these extra string columns. */
const frameWith = (columns: Record<string, string>, refId = 'A'): DataFrame =>
  toDataFrame({
    refId,
    fields: [
      { name: 'time', type: FieldType.time, values: [t('10:00')] },
      ...Object.entries(columns).map(([name, value]) => ({ name, type: FieldType.string, values: [value] })),
    ],
  });

const onlyEvent = (frames: DataFrame[], opts = options()) => {
  const { events } = framesToEvents(frames, opts);
  expect(events).toHaveLength(1);
  return events[0];
};

describe('framesToEvents, events mode', () => {
  describe('finds each column by its name', () => {
    it.each([
      ['title', 'title'],
      ['text', 'text'],
      ['text', 'message'],
      ['text', 'description'],
      ['text', 'line'],
      ['lane', 'lane'],
      ['lane', 'source'],
      ['lane', 'category'],
      ['type', 'type'],
      ['type', 'kind'],
      ['type', 'event_type'],
      ['severity', 'severity'],
      ['severity', 'level'],
      ['severity', 'status'],
      ['severity', 'state'],
      ['severity', 'priority'],
    ] as const)('%s from a column named %s', (role, name) => {
      const event = onlyEvent([frameWith({ title: 'A title', [name]: 'found' })]);
      expect(event[role]).toBe('found');
    });

    it.each(['id', 'uid', 'fingerprint', 'alertId'])('id from a column named %s, within its query', (name) => {
      expect(onlyEvent([frameWith({ [name]: 'abc' }, 'Q')]).id).toBe('Q/abc');
    });

    it('tags from a comma-separated tags column', () => {
      expect(onlyEvent([frameWith({ tags: 'deploy, marseille' })]).tags).toEqual(['deploy', 'marseille']);
    });

    it.each(['timeEnd', 'time_end', 'end', 'endTime'])('the end from a column named %s', (name) => {
      const frame = toDataFrame({
        fields: [
          { name: 'time', type: FieldType.time, values: [t('10:00')] },
          { name, type: FieldType.string, values: ['2026-10-30T10:05:00Z'] },
        ],
      });
      expect(onlyEvent([frame]).timeEnd).toBe(t('10:05'));
    });
  });

  it('takes the first time field as the start and the second as the end', () => {
    const frame = toDataFrame({
      fields: [
        { name: 'opened_at', type: FieldType.time, values: [t('10:12')] },
        { name: 'closed_at', type: FieldType.time, values: [t('11:05')] },
      ],
    });
    const event = onlyEvent([frame]);
    expect([event.time, event.timeEnd]).toEqual([t('10:12'), t('11:05')]);
  });

  it('reads a start column named time or timestamp of any type, without a time field', () => {
    const iso = toDataFrame({
      fields: [{ name: 'timestamp', type: FieldType.string, values: ['2026-10-30T10:00:00Z'] }],
    });
    const seconds = toDataFrame({ fields: [{ name: 'Time', type: FieldType.number, values: [t('10:00') / 1000] }] });
    expect(onlyEvent([iso]).time).toBe(t('10:00'));
    expect(onlyEvent([seconds]).time).toBe(t('10:00'));
  });

  it('takes as title the first string column that has no other role', () => {
    const event = onlyEvent([frameWith({ lane: 'Config', id: '7', message: 'details', device: 'fw-marseille' })]);
    expect(event.title).toBe('fw-marseille');
    expect(event.text).toBe('details');
  });

  it('names an event without a title column after its frame, or else its query', () => {
    const named = toDataFrame({
      name: 'Deploys',
      refId: 'A',
      fields: [{ name: 'time', type: FieldType.time, values: [t('10:00')] }],
    });
    const unnamed = toDataFrame({ refId: 'B', fields: [{ name: 'time', type: FieldType.time, values: [t('10:00')] }] });
    expect(framesToEvents([named, unnamed], options()).events.map((e) => e.title)).toEqual(['Deploys', 'B']);
  });

  it('uses the mapped columns, before the columns found by name', () => {
    const [tickets] = loadFixture('tickets');
    const fieldMapping = {
      time: 'opened_at',
      timeEnd: 'closed_at',
      severity: 'priority',
      title: 'title',
      id: 'number',
    };
    const events = framesToEvents([tickets], options({ fieldMapping })).events;
    expect(events.map(summary)).toEqual([
      '10:12 11:05 [tickets/tickets] INC0012345 Calls dropping at the Marseille site (1 - Critical)',
      '10:25 - [tickets/tickets] INC0012351 Slow CRM in Marseille (3 - Moderate)',
    ]);
    expect(events[0].id).toBe('tickets/INC0012345');
  });

  it('maps every role explicitly', () => {
    const frame = frameWith({
      a: 'Title',
      b: 'Text',
      c: 'Lane',
      d: 'kind',
      e: 'high',
      f: 'x1',
      g: 'one,two',
      h: '2026-10-30T10:30:00Z',
    });
    const fieldMapping = {
      time: 'time',
      timeEnd: 'h',
      title: 'a',
      text: 'b',
      lane: 'c',
      type: 'd',
      severity: 'e',
      id: 'f',
      tags: 'g',
    };
    expect(onlyEvent([frame], options({ fieldMapping }))).toMatchObject({
      time: t('10:00'),
      timeEnd: t('10:30'),
      title: 'Title',
      text: 'Text',
      lane: 'Lane',
      type: 'kind',
      severity: 'high',
      id: 'A/x1',
      tags: ['one', 'two'],
    });
  });

  it('does not give a mapped column a second role found by name', () => {
    const frame = frameWith({ severity: 'critical', status: 'firing' });
    const event = onlyEvent([frame], options({ fieldMapping: { title: 'severity', severity: 'status' } }));
    expect([event.title, event.severity]).toEqual(['critical', 'firing']);
  });

  it('finds the columns by name in a frame that lacks a mapped column', () => {
    const event = onlyEvent(
      [frameWith({ title: 'Change', severity: 'warning' })],
      options({ fieldMapping: { severity: 'priority' } })
    );
    expect(event.severity).toBe('warning');
  });

  it('puts the events in the lane of their lane column, else of their query, else in their query', () => {
    const queries = { A: { lane: 'Changes' } };
    const withColumn = frameWith({ title: 'x', lane: 'Config' }, 'A');
    const withoutColumn = frameWith({ title: 'y' }, 'A');
    const otherQuery = frameWith({ title: 'z' }, 'Tickets');
    const events = framesToEvents([withColumn, withoutColumn, otherQuery], options({ queries })).events;
    expect(events.map((e) => e.lane)).toEqual(['Config', 'Changes', 'Tickets']);
  });

  it('names the field of the severity, to colour the event with its field config', () => {
    expect(onlyEvent([frameWith({ title: 'x', level: 'warning' })]).severityField).toBe('level');
    expect(onlyEvent([frameWith({ title: 'x' })]).severityField).toBeUndefined();
  });

  it('gives an event without a type the type of its lane', () => {
    expect(onlyEvent([frameWith({ title: 'x', lane: 'Deploy' })]).type).toBe('Deploy');
  });

  it('gives an event without an id a stable id from its lane, start and title', () => {
    const first = onlyEvent([frameWith({ title: 'Change', lane: 'Config' })]).id;
    expect(onlyEvent([frameWith({ title: 'Change', lane: 'Config' }, 'B')]).id).toBe(first);
    expect(onlyEvent([frameWith({ title: 'Other', lane: 'Config' })]).id).not.toBe(first);
  });

  it('keeps every other column, and the labels of the fields, as labels', () => {
    const frame = toDataFrame({
      fields: [
        { name: 'time', type: FieldType.time, values: [t('10:00')] },
        { name: 'title', type: FieldType.string, values: ['Change'] },
        { name: 'url', type: FieldType.string, values: ['https://oxidized.example.net/1042'] },
        { name: 'revision', type: FieldType.number, values: [1042] },
        { name: 'empty', type: FieldType.string, values: [null] },
        { name: 'value', type: FieldType.number, values: [1], labels: { instance: 'fw-marseille' } },
      ],
    });
    expect(onlyEvent([frame]).labels).toEqual({
      url: 'https://oxidized.example.net/1042',
      revision: '1042',
      value: '1',
      instance: 'fw-marseille',
    });
  });

  it('points each event to its row of its frame', () => {
    const [config] = loadFixture('config-changes');
    const [deploys] = loadFixture('deployments');
    const events = framesToEvents([config, deploys], options()).events;
    expect(events[4].sourceRef).toEqual({ refId: 'deployments', frameIndex: 1, rowIndex: 1 });
  });

  it('swaps an end before the start, and warns about it', () => {
    const { events, warnings } = framesToEvents(loadFixture('deployments'), options());
    expect(events.map(summary)[2]).toBe('11:15 11:20 [Deploy/Deploy] pipeline #1240 (info)');
    expect(warnings).toEqual([
      { refId: 'deployments', message: '1 event ends before it starts: its start and end were swapped.' },
    ]);
  });

  it('makes an event that ends when it starts, or has no end, an instant event', () => {
    const frame = toDataFrame({
      fields: [
        { name: 'time', type: FieldType.time, values: [t('10:00'), t('10:05')] },
        { name: 'timeEnd', type: FieldType.time, values: [t('10:00'), null] },
      ],
    });
    const { events } = framesToEvents([frame], options());
    expect(events).toHaveLength(2);
    expect(events.map((e) => 'timeEnd' in e && e.timeEnd !== undefined)).toEqual([false, false]);
  });

  it('leaves out the rows without a start, and warns about them', () => {
    const frame = toDataFrame({
      refId: 'A',
      fields: [{ name: 'time', type: FieldType.time, values: [t('10:00'), null, null] }],
    });
    const { events, warnings } = framesToEvents([frame], options());
    expect(events).toHaveLength(1);
    expect(warnings).toEqual([{ refId: 'A', message: '2 rows have no start time and are not shown.' }]);
  });

  it('warns about a frame without a start column', () => {
    const frame = toDataFrame({ refId: 'A', fields: [{ name: 'title', type: FieldType.string, values: ['x'] }] });
    expect(framesToEvents([frame], options())).toEqual({
      events: [],
      warnings: [{ refId: 'A', message: 'No time column: map one in the Time option of Data.' }],
    });
  });

  it('shows nothing of a query in ignore mode', () => {
    const queries = { A: { mode: 'ignore' as const } };
    expect(framesToEvents([frameWith({ title: 'x' })], options({ queries }))).toEqual({ events: [], warnings: [] });
  });
});

describe('framesToEvents, logs mode', () => {
  const queries = { B: { mode: 'logs' as const } };

  it('makes each line an instant event, its first line as title, its level as severity', () => {
    const events = framesToEvents(loadFixture('loki-syslog'), options({ queries })).events;
    expect(events.map(summary)).toEqual([
      '10:41 - [B/log] msg="configuration changed" user=pipeline interface=ge-0/0/1 qos=wan-default',
      '10:06 - [B/log] level=error msg="interface ge-0/0/1 output drops above threshold" drops=18234 (error)',
      '10:00 - [B/log] level=info msg="commit complete" (info)',
      '10:00 - [B/log] level=warn msg="configuration changed" user=jdupont interface=ge-0/0/1 qos=test-lab (warn)',
    ]);
  });

  it('keeps the whole line as text, the Loki id and the labels of the stream', () => {
    const event = framesToEvents(loadFixture('loki-syslog'), options({ queries })).events[2];
    expect(event.text).toBe('level=info msg="commit complete"\nconfiguration revision 1042 saved to flash');
    expect(event.id).toBe('B/1793354405000000000_4f2a9c11');
    expect(event.labels).toEqual({ job: 'syslog', host: 'fw-marseille', level: 'info' });
  });

  it('puts the lines in the lane of their query', () => {
    const events = framesToEvents(
      loadFixture('loki-syslog'),
      options({ queries: { B: { mode: 'logs', lane: 'Config' } } })
    ).events;
    expect(new Set(events.map((e) => e.lane))).toEqual(new Set(['Config']));
  });

  it('shortens a long first line', () => {
    const frame = toDataFrame({
      refId: 'B',
      fields: [
        { name: 'Time', type: FieldType.time, values: [t('10:00')] },
        { name: 'Line', type: FieldType.string, values: ['x'.repeat(300)], labels: { job: 'syslog' } },
      ],
    });
    const event = onlyEvent([frame], options({ queries }));
    expect(event.title).toBe(`${'x'.repeat(119)}…`);
    expect(event.labels).toEqual({ job: 'syslog' });
  });
});

describe('clipToRange', () => {
  const event = (time: string, timeEnd?: string): NormalizedEvent => ({
    id: `${time}-${timeEnd}`,
    lane: 'L',
    type: 'L',
    time: t(time),
    timeEnd: timeEnd ? t(timeEnd) : undefined,
    title: 'x',
    labels: {},
    sourceRef: { refId: 'A', frameIndex: 0, rowIndex: 0 },
  });
  const clip = (events: NormalizedEvent[]) => clipToRange(events, { from: t('10:00'), to: t('11:00') }).map(summary);

  it('keeps the instant events of the range, its bounds included', () => {
    expect(clip([event('09:59'), event('10:00'), event('10:30'), event('11:00'), event('11:01')])).toEqual([
      '10:00 - [L/L] x',
      '10:30 - [L/L] x',
      '11:00 - [L/L] x',
    ]);
  });

  it('leaves out the intervals outside the range', () => {
    expect(clip([event('09:00', '09:59'), event('11:01', '11:30')])).toEqual([]);
  });

  it('cuts the intervals at the bounds of the range and marks the cut ends open', () => {
    expect(
      clip([event('09:30', '10:15'), event('10:45', '11:30'), event('09:00', '12:00'), event('10:10', '10:20')])
    ).toEqual([
      '10:00 10:15 open:start [L/L] x',
      '10:45 11:00 open:end [L/L] x',
      '10:00 11:00 open:both [L/L] x',
      '10:10 10:20 [L/L] x',
    ]);
  });

  it('keeps the open end that an interval already had', () => {
    const running: NormalizedEvent = { ...event('09:30', '10:40'), open: 'end' };
    expect(clip([running])).toEqual(['10:00 10:40 open:both [L/L] x']);
  });
});

describe('normalize', () => {
  const readme = () => [...loadFixture('config-changes'), ...loadFixture('deployments')];

  it('reads the recipes of the README, sorted by time, within the time range', () => {
    const { events, warnings } = normalize({ series: readme() }, options(), RANGE);
    expect(events.map(summary)).toEqual([
      '09:12 - [Config/config] Scheduled backup of the running configuration (info)',
      '09:30 09:34 [Deploy/Deploy] pipeline #1231 (info)',
      '10:00 - [Config/config] Manual change: QoS profile of ge-0/0/1 set to test-lab (warning)',
      '10:38 10:41 [Deploy/Deploy] pipeline #1234 (info)',
      '10:41 - [Config/config] Compliance pipeline restored the QoS profile (resolved)',
      '11:15 11:20 [Deploy/Deploy] pipeline #1240 (info)',
    ]);
    expect(warnings).toHaveLength(1);
  });

  it('cuts the events at the time range', () => {
    const { events } = normalize({ series: readme() }, options(), { from: t('09:32'), to: t('10:40') });
    expect(events.map(summary)).toEqual([
      '09:32 09:34 open:start [Deploy/Deploy] pipeline #1231 (info)',
      '10:00 - [Config/config] Manual change: QoS profile of ge-0/0/1 set to test-lab (warning)',
      '10:38 10:40 open:end [Deploy/Deploy] pipeline #1234 (info)',
    ]);
  });

  it('merges the events of the same id', () => {
    const first = frameWith({ id: 'INC1', title: 'Opened', status: 'new' }, 'A');
    const again = toDataFrame({
      refId: 'A',
      fields: [
        { name: 'time', type: FieldType.time, values: [t('10:30')] },
        { name: 'id', type: FieldType.string, values: ['INC1'] },
        { name: 'title', type: FieldType.string, values: ['Resolved'] },
        { name: 'url', type: FieldType.string, values: ['https://servicenow.example.net/INC1'] },
      ],
    });
    const { events } = normalize({ series: [first, again] }, options(), RANGE);
    expect(events.map(summary)).toEqual(['10:30 - [A/A] Resolved']);
  });

  it('adds the annotations of the dashboard in their lane, unless disabled', () => {
    const annotations = loadAnnotations('annotations-alerts');
    const shown = normalize({ series: readme(), annotations }, options(), RANGE).events;
    expect(shown.filter((e) => e.lane === 'Annotations')).toHaveLength(5);
    const hidden = normalize(
      { series: readme(), annotations },
      options({ annotations: { enabled: false, laneByTag: false } }),
      RANGE
    );
    expect(hidden.events.filter((e) => e.lane === 'Annotations')).toHaveLength(0);
  });

  it('keeps the latest events beyond the maximum, and warns about it', () => {
    const { events, warnings } = normalize({ series: readme() }, options({ maxEvents: 4 }), RANGE);
    expect(events.map((e) => iso(e.time))).toEqual(['10:00', '10:38', '10:41', '11:15']);
    expect(warnings).toContainEqual({ message: '6 events: only the latest 4 are shown (Max events option).' });
  });

  it('turns the series of a query in series mode into intervals, cut at the time range', () => {
    const times = Array.from({ length: 8 }, (_, i) => t('10:00') + i * 15_000);
    const frame = toDataFrame({
      refId: 'P',
      fields: [
        { name: 'Time', type: FieldType.time, values: times },
        { name: 'Value', type: FieldType.number, values: [0, 1, 1, 1, 0, 0, 0, 0], labels: { alertname: 'LinkDown' } },
      ],
    });
    const queries = { P: { mode: 'series' as const, lane: 'Alerts' } };
    const { events } = normalize({ series: [frame] }, options({ queries }), RANGE);
    expect(events.map(summary)).toEqual(['10:00 10:01 [Alerts/alert] LinkDown']);
    expect([events[0].time, events[0].timeEnd]).toEqual([times[1], times[4]]);
  });

  it('gives no event and no warning without data', () => {
    expect(normalize({ series: [] }, options(), RANGE)).toEqual({ events: [], warnings: [] });
  });
});
