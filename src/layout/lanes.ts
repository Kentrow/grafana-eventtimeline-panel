import { LaneOption } from '../types';

/** What the layout needs of an event. */
interface Placeable {
  lane: string;
  time: number;
  timeEnd?: number;
}

export interface LaneItem<T> {
  event: T;
  /** Row of the lane, from 0. */
  row: number;
  /** Beyond the maximum number of rows: drawn on the last row, for the grouping to come. */
  overflow: boolean;
}

export interface LaneLayout<T> {
  name: string;
  label: string;
  color?: string;
  collapsed: boolean;
  /** Rows used, at least one. */
  rows: number;
  items: Array<LaneItem<T>>;
}

export interface LaneConfig {
  lanes: LaneOption[];
  showEmptyLanes: boolean;
  maxRowsPerLane: number;
  /** Lanes collapsed or expanded since, by name, over the collapsed option of the lanes. */
  collapsed?: Record<string, boolean>;
}

/**
 * Rows of the events of a lane, sorted by start, greedily: each event takes the first row free at its start. A row is free when its
 * last event ended before, or ended exactly then for two intervals.
 */
function placeRows<T extends Placeable>(events: T[], maxRows: number): { items: Array<LaneItem<T>>; rows: number } {
  const ends: number[] = [];
  const intervalEnds: boolean[] = [];
  const items = events.map((event) => {
    const isInterval = event.timeEnd !== undefined;
    const end = event.timeEnd ?? event.time;
    let row = ends.findIndex((e, r) => e < event.time || (e === event.time && isInterval && intervalEnds[r]));
    const overflow = row === -1 && ends.length >= maxRows;
    if (row === -1) {
      row = overflow ? maxRows - 1 : ends.length;
    }
    ends[row] = overflow ? Math.max(ends[row], end) : end;
    intervalEnds[row] = isInterval;
    return { event, row, overflow };
  });
  return { items, rows: Math.max(1, ends.length) };
}

/**
 * Lanes of the events: those of the options first, in their order, then the others in the order of their first event;
 * a lane of the options without events only when asked.
 */
export function assignLanes<T extends Placeable>(events: T[], config: LaneConfig): Array<LaneLayout<T>> {
  const byLane = new Map<string, T[]>();
  [...events]
    .sort((a, b) => a.time - b.time)
    .forEach((e) => {
      const list = byLane.get(e.lane);
      if (list) {
        list.push(e);
      } else {
        byLane.set(e.lane, [e]);
      }
    });
  const configured = new Map(config.lanes.filter((l) => l.name).map((l) => [l.name, l]));
  const names = [
    ...[...configured.keys()].filter((name) => byLane.has(name) || config.showEmptyLanes),
    ...[...byLane.keys()].filter((name) => !configured.has(name)),
  ];
  const maxRows = Math.max(1, Math.floor(config.maxRowsPerLane) || 1);
  return names.map((name) => {
    const option = configured.get(name);
    const collapsed = config.collapsed?.[name] ?? Boolean(option?.collapsed);
    // A collapsed lane has one row: its overlapping events are drawn over each other.
    const { items, rows } = placeRows(byLane.get(name) ?? [], collapsed ? 1 : maxRows);
    return {
      name,
      label: option?.label?.trim() || name,
      color: option?.color || undefined,
      collapsed,
      rows,
      items,
    };
  });
}

/** Top and height of each lane, one row height per row, and the height of them all. */
export function stackLanes(lanes: Array<Pick<LaneLayout<unknown>, 'rows'>>, rowHeight: number) {
  const tops: number[] = [];
  const heights: number[] = [];
  let total = 0;
  for (const lane of lanes) {
    tops.push(total);
    heights.push(lane.rows * rowHeight);
    total += lane.rows * rowHeight;
  }
  return { tops, heights, total };
}

/** Average width of a character of the labels, in px: the text is not measured. */
const CHAR_WIDTH = 7;
/** Margins of a label, and its collapse chevron, in px. */
const LABEL_PADDING = 36;

/** Width of the column of the lane labels: the longest label, between 80 px and 30 % of the panel. */
export function labelColumnWidth(labels: string[], panelWidth: number): number {
  const longest = Math.max(0, ...labels.map((l) => l.length));
  return Math.round(Math.min(Math.max(longest * CHAR_WIDTH + LABEL_PADDING, 80), Math.max(80, panelWidth * 0.3)));
}
