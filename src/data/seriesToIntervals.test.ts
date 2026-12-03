import { readFileSync } from 'fs';
import { join } from 'path';
import { FieldType, toDataFrame } from '@grafana/data';
import { detectMode, intervalsOf, seriesToIntervals } from './seriesToIntervals';
import { loadFixture } from '../testing/fixtures';
import { DEFAULT_SERIES_OPTIONS, NormalizedEvent, SeriesOptions } from '../types';

const T0 = Date.parse('2026-10-30T10:00:00Z');
const STEP = 15_000;
/** Time of the nth scrape after 10:00. */
const at = (n: number) => T0 + n * STEP;
const RANGE = { from: at(0), to: at(40) };

/** Points at the scrapes n of `values`, null for a scrape without value. */
const points = (values: Array<number | null>, first = 0): Array<[number, number | null]> =>
  values.map((v, i) => [at(first + i), v]);

const opts = (overrides: Partial<SeriesOptions> = {}): SeriesOptions => ({ ...DEFAULT_SERIES_OPTIONS, ...overrides });

/** Intervals as `start-end` in scrapes, with the open ends. */
const run = (pts: Array<[number, number | null]>, overrides: Partial<SeriesOptions> = {}, range = RANGE) =>
  intervalsOf(pts, opts(overrides), range).map(
    (i) =>
      `${(i.start - T0) / STEP}-${i.end === undefined ? '' : (i.end - T0) / STEP}${i.open ? ` open:${i.open}` : ''}`
  );

describe('intervalsOf, presence', () => {
  const presence = { detection: 'presence' as const };

  it('makes each run of points an interval, ending one step after its last point', () => {
    const pts = [...points([1, 1, 1, 1], 5), ...points([1, 1, 1], 20)];
    expect(run(pts, presence)).toEqual(['5-9', '20-23']);
  });

  it('ends an interval at its last point without the step extension', () => {
    expect(run(points([1, 1, 1, 1], 5), { ...presence, extendByStep: false })).toEqual(['5-8']);
  });

  it('starts at the left edge, open, an interval active at the start of the range', () => {
    expect(run(points([1, 1, 1], 0), presence)).toEqual(['0-3 open:start']);
  });

  it('ends at the right edge, open, an interval still active at the end of the range', () => {
    expect(run(points([1, 1, 1], 38), presence)).toEqual(['38-40 open:end']);
  });

  it('keeps a step of width, open, for an interval that starts on the last point of the range', () => {
    expect(intervalsOf([[at(40), 1]], opts(presence), RANGE, STEP)).toEqual([
      { start: at(40), end: at(41), open: 'end', startIndex: 0 },
    ]);
  });

  it('gives nothing for an empty series', () => {
    expect(run([], presence)).toEqual([]);
  });

  it('gives a single point the width of the step given by the data, or else an instant event', () => {
    expect(intervalsOf([[at(10), 1]], opts(presence), RANGE, STEP)).toMatchObject([{ start: at(10), end: at(11) }]);
    expect(run([[at(10), 1]], presence)).toEqual(['10-']);
  });

  it('takes the median step, whatever the irregular gaps', () => {
    const pts: Array<[number, number | null]> = [
      [at(10), 1],
      [at(11), 1],
      [at(12), 1],
      [at(12) + 20_000, 1],
      [at(14) + 5_000, 1],
    ];
    expect(run(pts, presence)).toEqual([`10-${(at(14) + 5_000 + STEP - T0) / STEP}`]);
  });

  it('takes the step of the query over the gaps of a sparse presence series, whose points are far apart', () => {
    // A short alert every nine minutes, seen by one point of the query each time: the gaps are nine minutes long.
    const sparse: Array<[number, number | null]> = [
      [at(10), 1],
      [at(46), 1],
      [at(82), 1],
    ];
    const range = { from: at(0), to: at(100) };
    expect(intervalsOf(sparse, opts(presence), range, STEP).map((i) => [i.start, i.end])).toEqual([
      [at(10), at(11)],
      [at(46), at(47)],
      [at(82), at(83)],
    ]);
  });

  it('treats null and NaN values as inactive', () => {
    expect(run(points([1, 1, null, NaN, null, 1, 1], 5), presence)).toEqual(['5-7', '10-12']);
  });
});

describe('intervalsOf, binary', () => {
  const binary = { detection: 'binary' as const };

  it('closes an interval when the value falls to 0', () => {
    expect(run(points([0, 0, 1, 1, 1, 0, 0, 1, 0], 5), binary)).toEqual(['7-10', '12-13']);
  });

  it('keeps one interval across a missed scrape with a tolerance of 2.5 steps, two with 1', () => {
    const missed = [...points([0, 1, 1], 5), ...points([1, 1, 0], 9)];
    expect(run(missed, binary)).toEqual(['6-11']);
    expect(run(missed, { ...binary, gapTolerance: 1 })).toEqual(['6-8', '9-11']);
  });

  it('draws an interval shorter than the minimum duration as an instant event', () => {
    expect(run(points([0, 1, 0, 1, 1, 1, 1, 0], 5), { ...binary, minDuration: 3 * STEP })).toEqual(['6-', '8-12']);
  });
});

describe('intervalsOf, threshold', () => {
  it('is active above the threshold', () => {
    expect(run(points([0.4, 0.95, 0.97, 0.92, 0.5], 5), { detection: 'threshold', threshold: 0.9 })).toEqual(['6-9']);
  });

  it('is active below the threshold', () => {
    expect(
      run(points([5, 0.5, 0.2, 3], 5), { detection: 'threshold', threshold: 1, thresholdDirection: 'below' })
    ).toEqual(['6-8']);
  });
});

describe('detectMode', () => {
  it('reads a 0/1 series with zeros as binary', () => {
    expect(detectMode(points([0, 1, 1, 0]))).toBe('binary');
  });

  it('reads a series of ones, with or without gaps, as presence', () => {
    expect(detectMode([...points([1, 1], 0), ...points([1], 10)])).toBe('presence');
    expect(detectMode(points([1, null, 1]))).toBe('presence');
  });

  it('reads any other values as a threshold', () => {
    expect(detectMode(points([0.2, 0.95]))).toBe('threshold');
  });

  it('uses the detected mode when automatic', () => {
    expect(run(points([0, 1, 1, 0], 5))).toEqual(['6-8']);
  });
});

describe('seriesToIntervals', () => {
  /** A frame of one series, as Prometheus gives one per series. */
  const series = (labels: Record<string, string>, values: Array<number | null>, first = 5, refId = 'A') =>
    toDataFrame({
      refId,
      fields: [
        { name: 'Time', type: FieldType.time, values: values.map((_, i) => at(first + i)) },
        { name: 'Value', type: FieldType.number, values, labels, config: { interval: STEP } },
      ],
    });
  const alert = {
    __name__: 'ALERTS',
    alertname: 'WanSaturated',
    alertstate: 'firing',
    instance: 'fw-marseille',
    severity: 'critical',
  };
  const convert = (frames: Array<ReturnType<typeof series>>, query = {}): NormalizedEvent[] =>
    frames.flatMap((frame, frameIndex) => seriesToIntervals(frame, frameIndex, { mode: 'series', ...query }, RANGE));

  it('makes events of the intervals, titled by the alert name, coloured by the severity label', () => {
    const [event] = convert([series(alert, [1, 1, 1, 1])]);
    expect(event).toMatchObject({
      lane: 'A',
      type: 'alert',
      time: at(5),
      timeEnd: at(9),
      title: 'WanSaturated',
      severity: 'critical',
      labels: alert,
      sourceRef: { refId: 'A', frameIndex: 0, rowIndex: 0 },
    });
  });

  it('titles the events with a template of the labels, and puts them in the lane of the query', () => {
    const [event] = convert([series(alert, [1, 1])], {
      lane: 'Alerts',
      series: { titleTemplate: '${alertname} · ${instance}' },
    });
    expect([event.lane, event.title]).toEqual(['Alerts', 'WanSaturated · fw-marseille']);
  });

  it('names a series without alert name after its metric, or else its field', () => {
    expect(convert([series({ __name__: 'up', instance: 'x' }, [1])])[0].title).toBe('up');
    expect(convert([series({}, [1])])[0].title).toBe('Value');
  });

  it('keeps apart two series whose labels differ by one, such as pending and firing', () => {
    const pending = series({ ...alert, alertstate: 'pending' }, [1, 1], 3);
    const firing = series(alert, [1, 1, 1], 5);
    const events = convert([pending, firing]);
    expect(events.map((e) => [e.labels.alertstate, e.time, e.timeEnd])).toEqual([
      ['pending', at(3), at(5)],
      ['firing', at(5), at(8)],
    ]);
    expect(new Set(events.map((e) => e.id)).size).toBe(2);
  });

  it('gives an event the same id from one refresh to the next', () => {
    expect(convert([series(alert, [1, 1, 1])])[0].id).toBe(convert([series(alert, [1, 1, 1])])[0].id);
  });

  it('points an event to the row where its interval starts, and to its series field', () => {
    expect(convert([series(alert, [null, null, 1, 1])])[0].sourceRef).toEqual({
      refId: 'A',
      frameIndex: 0,
      rowIndex: 2,
      field: 'Value',
    });
  });

  it('takes the step of a single point from the interval that Grafana gives the time field', () => {
    const frame = toDataFrame({
      refId: 'A',
      fields: [
        { name: 'Time', type: FieldType.time, values: [at(20)], config: { interval: 60_000 } },
        { name: 'Value', type: FieldType.number, values: [1], labels: alert },
      ],
    });
    expect(seriesToIntervals(frame, 0, { mode: 'series' }, RANGE)[0]).toMatchObject({ time: at(20), timeEnd: at(24) });
  });

  it('converts every numeric field of a wide frame', () => {
    const wide = toDataFrame({
      refId: 'A',
      fields: [
        { name: 'Time', type: FieldType.time, values: [at(5), at(6)] },
        { name: 'a', type: FieldType.number, values: [1, 1], labels: { instance: 'a' } },
        { name: 'b', type: FieldType.number, values: [0, 1], labels: { instance: 'b' } },
      ],
    });
    expect(
      seriesToIntervals(wide, 0, { mode: 'series', series: { detection: 'binary' } }, RANGE).map(
        (e) => e.labels.instance
      )
    ).toEqual(['a', 'b']);
  });
});

describe('ALERTS of a real Prometheus (tests/fixtures/prometheus-alerts.json)', () => {
  // Captured from the dev stack by scripts/capture-prometheus-fixture.mjs: the frames that Grafana gives a panel at a
  // step of 60 s, and the firing periods read from the raw evaluations of Prometheus, every 15 s.
  const fixture: {
    range: { from: number; to: number };
    step: number;
    expected: Array<{ alertname: string; instance: string; start: number; end: number }>;
  } = JSON.parse(readFileSync(join(__dirname, '..', '..', 'tests', 'fixtures', 'prometheus-alerts.json'), 'utf8'));
  const frames = loadFixture('prometheus-alerts');
  const events = frames.flatMap((frame, i) => seriesToIntervals(frame, i, { mode: 'series' }, fixture.range));

  it('holds several alerts firing and resolving', () => {
    expect(new Set(fixture.expected.map((p) => p.alertname))).toEqual(new Set(['LinkDown', 'WanSaturated']));
    expect(fixture.expected.length).toBeGreaterThanOrEqual(5);
  });

  it('gives a bar per firing period, its bounds within a step of the evaluations of Prometheus', () => {
    expect(events).toHaveLength(fixture.expected.length);
    for (const period of fixture.expected) {
      const event = events.find(
        (e) =>
          e.labels.alertname === period.alertname &&
          e.labels.instance === period.instance &&
          Math.abs(e.time - period.start) <= fixture.step
      );
      expect([period, event?.title]).toEqual([period, period.alertname]);
      expect(Math.abs(event!.timeEnd! - period.end)).toBeLessThanOrEqual(fixture.step);
    }
  });

  it('reads ALERTS as a presence, coloured by its severity label', () => {
    expect(
      frames.every((f) => detectMode(f.fields[0].values.map((t, i) => [t, f.fields[1].values[i]])) === 'presence')
    ).toBe(true);
    expect(new Set(events.map((e) => e.severity))).toEqual(new Set(['critical', 'warning']));
  });
});
