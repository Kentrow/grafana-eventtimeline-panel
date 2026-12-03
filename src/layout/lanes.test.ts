import { assignLanes, labelColumnWidth, stackLanes } from './lanes';

const t = (hhmm: string) => Date.parse(`2026-10-30T${hhmm}:00Z`);

interface Ev {
  id: string;
  lane: string;
  time: number;
  timeEnd?: number;
}

const ev = (id: string, lane: string, time: string, timeEnd?: string): Ev => ({
  id,
  lane,
  time: t(time),
  timeEnd: timeEnd ? t(timeEnd) : undefined,
});

const config = { lanes: [], showEmptyLanes: false, maxRowsPerLane: 4 };

/** Row of each event of a lane, as id:row, with a ! when it overflows. */
const rows = (events: Ev[], maxRowsPerLane = 4) =>
  assignLanes(events, { ...config, maxRowsPerLane })[0].items.map(
    (i) => `${i.event.id}:${i.row}${i.overflow ? '!' : ''}`
  );

describe('assignLanes', () => {
  it('puts three overlapping events on three rows, and a fourth after the first one back on row 0', () => {
    const events = [
      ev('a', 'L', '10:00', '10:30'),
      ev('b', 'L', '10:10', '10:40'),
      ev('c', 'L', '10:20', '10:50'),
      ev('d', 'L', '10:35', '10:45'),
    ];
    expect(rows(events)).toEqual(['a:0', 'b:1', 'c:2', 'd:0']);
    expect(assignLanes(events, config)[0].rows).toBe(3);
  });

  it('marks the events beyond the maximum number of rows, drawn on the last row', () => {
    const events = ['a', 'b', 'c'].map((id) => ev(id, 'L', '10:00', '11:00'));
    expect(rows(events, 2)).toEqual(['a:0', 'b:1', 'c:1!']);
  });

  it('stacks instant events at the same time, and an instant event within an interval', () => {
    expect(rows([ev('a', 'L', '10:00'), ev('b', 'L', '10:00'), ev('c', 'L', '10:01')])).toEqual(['a:0', 'b:1', 'c:0']);
    expect(rows([ev('bar', 'L', '10:00', '10:30'), ev('dot', 'L', '10:10')])).toEqual(['bar:0', 'dot:1']);
  });

  it('keeps on one row an interval that starts when the previous one ends', () => {
    expect(rows([ev('a', 'L', '10:00', '10:30'), ev('b', 'L', '10:30', '10:45')])).toEqual(['a:0', 'b:0']);
  });

  it('places events in time order whatever their order', () => {
    expect(rows([ev('late', 'L', '10:20', '10:25'), ev('early', 'L', '10:00', '10:30')])).toEqual([
      'early:0',
      'late:1',
    ]);
  });

  it('gives a lane per value, in the order of their first event', () => {
    const lanes = assignLanes(
      [ev('a', 'Alerts', '10:06'), ev('b', 'Config', '10:00'), ev('c', 'Alerts', '10:30')],
      config
    );
    expect(lanes.map((l) => [l.name, l.label, l.items.length])).toEqual([
      ['Config', 'Config', 1],
      ['Alerts', 'Alerts', 2],
    ]);
  });

  it('puts the lanes of the options first, in their order, with their label and colour', () => {
    const lanes = assignLanes([ev('a', 'Alerts', '10:06'), ev('b', 'Config', '10:00'), ev('c', 'Voice', '10:08')], {
      ...config,
      lanes: [{ name: 'Voice', label: 'Calls', color: 'purple' }, { name: 'Alerts' }, { name: 'Tickets' }],
    });
    expect(lanes.map((l) => `${l.name}|${l.label}|${l.color ?? ''}`)).toEqual([
      'Voice|Calls|purple',
      'Alerts|Alerts|',
      'Config|Config|',
    ]);
  });

  it('shows the empty lanes of the options when asked, on one row', () => {
    const lanes = assignLanes([ev('a', 'Alerts', '10:06')], {
      ...config,
      showEmptyLanes: true,
      lanes: [{ name: 'Tickets' }],
    });
    expect(lanes.map((l) => [l.name, l.rows])).toEqual([
      ['Tickets', 1],
      ['Alerts', 1],
    ]);
  });

  it('draws a collapsed lane on one row, its overlapping events over it', () => {
    const events = [ev('a', 'L', '10:00', '10:30'), ev('b', 'L', '10:10', '10:40')];
    const [lane] = assignLanes(events, { ...config, lanes: [{ name: 'L', collapsed: true }] });
    expect([lane.collapsed, lane.rows, lane.items.map((i) => i.row)]).toEqual([true, 1, [0, 0]]);
  });

  it('gives no lane without events', () => {
    expect(assignLanes([], config)).toEqual([]);
  });
});

describe('stackLanes', () => {
  it('stacks the lanes, each one row height per row', () => {
    const lanes = assignLanes([ev('a', 'A', '10:00', '10:30'), ev('b', 'A', '10:10'), ev('c', 'B', '10:00')], config);
    expect(stackLanes(lanes, 24)).toEqual({ tops: [0, 48], heights: [48, 24], total: 72 });
  });
});

describe('labelColumnWidth', () => {
  it('fits the longest label, between 80 px and 30 % of the panel', () => {
    expect(labelColumnWidth(['A'], 1000)).toBe(80);
    expect(labelColumnWidth(['Configuration changes'], 1000)).toBeGreaterThan(80);
    expect(labelColumnWidth(['x'.repeat(200)], 1000)).toBe(300);
  });
});
