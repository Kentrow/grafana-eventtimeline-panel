import { TimeBounds } from '../types';

/** Times of a range to abscissas, and back. */
export interface TimeScale {
  toPx(ms: number): number;
  /** Time of an abscissa, within the range. */
  toTime(px: number): number;
}

export function timeScale(range: TimeBounds, x0: number, x1: number): TimeScale {
  const span = Math.max(range.to - range.from, 1);
  const width = Math.max(x1 - x0, 1);
  return {
    toPx: (ms) => x0 + ((ms - range.from) / span) * width,
    toTime: (px) => Math.min(range.to, Math.max(range.from, range.from + ((px - x0) / width) * span)),
  };
}

/** Grafana's interval date formats (systemDateFormats.interval) that label the ticks. */
export type TickUnit = 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year';

export interface Ticks {
  values: number[];
  unit: TickUnit;
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Steps of the ticks shorter than a month, in ms. */
const STEPS = [1, 2, 5, 10, 15, 30]
  .map((s) => s * SECOND)
  .concat([1, 2, 5, 10, 15, 30].map((m) => m * MINUTE))
  .concat([1, 2, 3, 6, 12].map((h) => h * HOUR))
  .concat([1, 2, 7, 14].map((d) => d * DAY));

/** Steps of months, for longer ranges. */
const MONTH_STEPS = [1, 2, 3, 6, 12, 24, 60, 120];

/**
 * Ticks of the time axis: the shortest round step that keeps them `minSpacing` px apart, aligned on the round times
 * of the time zone, whose offset from UTC in minutes `utcOffset` gives (that of the start of the range is used for
 * the whole range).
 */
export function timeTicks(
  range: TimeBounds,
  width: number,
  utcOffset: (ms: number) => number = () => 0,
  minSpacing = 80
): Ticks {
  const span = range.to - range.from;
  if (span <= 0 || width <= 0) {
    return { values: [], unit: 'second' };
  }
  const minStep = (span / width) * minSpacing;
  const offset = utcOffset(range.from) * MINUTE;
  const step = STEPS.find((s) => s >= minStep);
  if (step !== undefined) {
    const values: number[] = [];
    for (let local = Math.ceil((range.from + offset) / step) * step; local - offset <= range.to; local += step) {
      values.push(local - offset);
    }
    const unit: TickUnit = step < MINUTE ? 'second' : step < DAY ? (span > DAY ? 'hour' : 'minute') : 'day';
    return { values, unit };
  }
  const months = MONTH_STEPS.find((m) => m * 30 * DAY >= minStep) ?? MONTH_STEPS[MONTH_STEPS.length - 1];
  const start = new Date(range.from + offset);
  let index = start.getUTCFullYear() * 12 + start.getUTCMonth();
  index = Math.ceil(index / months) * months;
  const values: number[] = [];
  for (;;) {
    const local = Date.UTC(Math.floor(index / 12), index % 12, 1);
    if (local - offset > range.to) {
      break;
    }
    if (local - offset >= range.from) {
      values.push(local - offset);
    }
    index += months;
  }
  return { values, unit: months >= 12 ? 'year' : 'month' };
}
