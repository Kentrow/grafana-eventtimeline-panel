import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { DataFrame } from '@grafana/data';
import { TimelinePanel } from './components/TimelinePanel';
import { normalize } from './data/normalize';
import { clusterPoints, severityRank } from './layout/cluster';
import { glyphBoxes } from './layout/geometry';
import { assignLanes, stackLanes } from './layout/lanes';
import { timeScale } from './layout/scale';
import { loadFixture } from './testing/fixtures';
import { panelProps, timeRangeOf } from './testing/panel';
import { DEFAULT_OPTIONS } from './types';

// Performance budgets of the specification (section 10), on large.csv: 5000 events in 8 lanes over a day. Run apart
// and in band with `npm run test:perf`: timings mean nothing while other tests share the CPU. Each measure is the best
// of five after a warm-up, the least disturbed by the rest of the machine. jsdom is slower than a browser: the budgets
// hold there with room to spare. The shared runners of the CI are about twice as slow as a developer laptop:
// PERF_BUDGET_FACTOR scales the budgets there (2 in the CI workflow, 1 by default).
const FACTOR = Number(process.env.PERF_BUDGET_FACTOR ?? 1);
const budget = (ms: number) => ms * FACTOR;

const DAY = { from: Date.parse('2026-10-30T00:00:00Z'), to: Date.parse('2026-10-31T00:00:00Z') };
const RANGE = timeRangeOf(DAY.from, DAY.to);

const best = (run: () => void, times = 5) => {
  run();
  return Math.min(
    ...Array.from({ length: times }, () => {
      const start = performance.now();
      run();
      return performance.now() - start;
    })
  );
};

/** The first `n` rows of a frame. */
const firstRows = (frame: DataFrame, n: number): DataFrame => ({
  ...frame,
  length: n,
  fields: frame.fields.map((f) => ({ ...f, values: f.values.slice(0, n) })),
});

const [large] = loadFixture('large');
const props = (frame: DataFrame) => panelProps([frame], {}, {}, { timeRange: RANGE, width: 1200, height: 400 });

/** Time to draw the panel from scratch, as on a first load or a new query result. */
const firstDraw = (frame: DataFrame) =>
  best(() => {
    const { unmount } = render(<TimelinePanel {...props(frame)} />);
    unmount();
  });

describe('large.csv', () => {
  it('draws 2000 events in 8 lanes, in a panel of 1200 by 400 px, in less than 150 ms', () => {
    const frame = firstRows(large, 2000);
    render(<TimelinePanel {...props(frame)} />);
    expect(screen.getAllByTestId('lane-label')).toHaveLength(8);
    expect(screen.getAllByTestId('event').length + screen.queryAllByTestId('group').length).toBeGreaterThan(500);
    expect(firstDraw(frame)).toBeLessThan(budget(150));
  });

  it('draws 5000 events in less than 400 ms', () => {
    expect(firstDraw(large)).toBeLessThan(budget(400));
  });

  it('lays out and groups 5000 events again in less than 50 ms when the time range changes', () => {
    const { events } = normalize({ series: [large] }, DEFAULT_OPTIONS, DAY);
    const placed = events.map((e, index) => ({ index, lane: e.lane, time: e.time, timeEnd: e.timeEnd }));
    const ranks = events.map((e) => severityRank(e.severity));
    // Zoomed on the afternoon: the scale changes, the events stay.
    const scale = timeScale({ from: DAY.from + 12 * 3_600_000, to: DAY.to }, 100, 1188);
    const layout = () => {
      const lanes = assignLanes(placed, DEFAULT_OPTIONS);
      const { tops } = stackLanes(lanes, DEFAULT_OPTIONS.rowHeight);
      const boxes = glyphBoxes(lanes, tops, scale, DEFAULT_OPTIONS.rowHeight, events.length);
      const items = lanes.flatMap((lane, l) =>
        lane.items.map(({ event, row }) => ({
          index: event.index,
          lane: l,
          row,
          x: boxes[event.index].x + boxes[event.index].w / 2,
          point: boxes[event.index].point,
          rank: ranks[event.index],
        }))
      );
      return clusterPoints(items, DEFAULT_OPTIONS.clusterPx);
    };
    expect(layout().groups.length).toBeGreaterThan(0);
    expect(best(layout)).toBeLessThan(budget(50));
  });

  it('follows the pointer from event to event among 2000 within a frame, 16 ms', () => {
    render(<TimelinePanel {...props(firstRows(large, 2000))} />);
    const glyphs = screen.getAllByTestId('event').slice(0, 40);
    let i = 0;
    const time = best(() => fireEvent.mouseMove(glyphs[i++ % glyphs.length]), 20);
    expect(screen.getByTestId('event-tooltip')).toBeInTheDocument();
    expect(time).toBeLessThan(budget(16));
  });
});
