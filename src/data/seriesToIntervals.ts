import { DataFrame, FieldType, getFieldDisplayName } from '@grafana/data';
import { hashId, toEpochMs, toText } from './fields';
import {
  DEFAULT_SERIES_OPTIONS,
  NormalizedEvent,
  OpenEnds,
  QueryOptions,
  SeriesDetection,
  SeriesOptions,
  TimeBounds,
} from '../types';

/** An interval of a series, in epoch ms. */
export interface Interval {
  start: number;
  /** None for an interval drawn as an instant event. */
  end?: number;
  open?: OpenEnds;
  /** Index of the point where the interval starts, in the points given. */
  startIndex: number;
}

type Point = [number, number | null];

const isValue = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Lower median of the gaps between consecutive times: the step of the series, whatever a few missed scrapes. */
function medianStep(times: number[]): number | undefined {
  const gaps = times
    .slice(1)
    .map((t, i) => t - times[i])
    .filter((g) => g > 0)
    .sort((a, b) => a - b);
  return gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : undefined;
}

/**
 * Mode of a series: 0/1 values with zeros are binary, ones alone (with gaps or nulls) a presence, any other values a
 * threshold.
 */
export function detectMode(points: Point[]): Exclude<SeriesDetection, 'auto'> {
  const values = points.map((p) => p[1]).filter(isValue);
  if (values.every((v) => v === 0 || v === 1)) {
    return values.some((v) => v === 0) ? 'binary' : 'presence';
  }
  return 'threshold';
}

/**
 * Intervals of the active points of a series (section 4.2 of the specification). An interval opens at the first active
 * point, and closes at an inactive point, at a gap longer than `gapTolerance` steps, or at the end of the series; it
 * ends one step after its last active point when `extendByStep`. An interval active since the start of the range, or
 * still active at its end, reaches that edge and is open there. The step is that of the query when known, such as the
 * interval that Grafana gives the field of a Prometheus series, else the median gap between points: a presence series
 * only has points while active, and its gaps can be much longer than its step.
 */
export function intervalsOf(
  points: Point[],
  options: SeriesOptions,
  range: TimeBounds,
  queryStep?: number
): Interval[] {
  const sorted = points
    .map(([t, v], index) => ({ t, v, index }))
    .filter((p) => Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);
  const step = queryStep || (medianStep(sorted.map((p) => p.t)) ?? 0);
  const tolerance = options.gapTolerance * step;
  const mode = options.detection === 'auto' ? detectMode(points) : options.detection;
  const active = (v: number | null) => {
    if (!isValue(v)) {
      return false;
    }
    if (mode === 'presence') {
      return true;
    }
    return options.thresholdDirection === 'below' ? v <= options.threshold : v >= options.threshold;
  };

  const intervals: Interval[] = [];
  let current: { start: number; last: number; startIndex: number; first: boolean } | undefined;
  const finish = (atEnd: boolean) => {
    if (!current) {
      return;
    }
    const openStart = current.first && current.start - range.from <= tolerance;
    const openEnd = atEnd && range.to - current.last <= tolerance;
    const start = openStart ? Math.min(current.start, range.from) : current.start;
    let end: number | undefined = openEnd ? range.to : current.last + (options.extendByStep ? step : 0);
    // Still active on the last point of the range: one step of width, open, rather than nothing.
    if (openEnd && end <= start && step > 0) {
      end = start + step;
    }
    if (end <= start || (!openEnd && end - start < options.minDuration)) {
      end = undefined;
    }
    const open: OpenEnds | undefined =
      openStart && openEnd && end !== undefined
        ? 'both'
        : openStart
          ? 'start'
          : openEnd && end !== undefined
            ? 'end'
            : undefined;
    intervals.push({ start, end, open, startIndex: current.startIndex });
    current = undefined;
  };
  sorted.forEach((point, i) => {
    if (!active(point.v)) {
      finish(false);
      return;
    }
    if (current && point.t - current.last > tolerance) {
      finish(false);
    }
    if (current) {
      current.last = point.t;
    } else {
      current = { start: point.t, last: point.t, startIndex: point.index, first: i === 0 };
    }
  });
  finish(true);
  return intervals;
}

/** Title of a series: its template filled with its labels, else its alert name, its metric name or its field name. */
function seriesTitle(template: string, labels: Record<string, string>, fallback: string): string {
  const filled = template.replace(/\$\{([^}]+)\}/g, (_m, name: string) => labels[name.trim()] ?? '').trim();
  return filled || labels.alertname || labels.__name__ || fallback;
}

/**
 * Events of a frame of a query in series mode: each numeric field is a series (Prometheus gives a frame per series),
 * its intervals become events whose labels are those of the series.
 */
export function seriesToIntervals(
  frame: DataFrame,
  frameIndex: number,
  query: QueryOptions,
  range: TimeBounds
): NormalizedEvent[] {
  const options: SeriesOptions = { ...DEFAULT_SERIES_OPTIONS, ...query.series };
  const refId = frame.refId ?? '';
  const timeField = frame.fields.find((f) => f.type === FieldType.time);
  if (!timeField) {
    return [];
  }
  const times = timeField.values.map((t) => toEpochMs(t) ?? NaN);
  const lane = query.lane?.trim() || refId || 'Series';
  const events: NormalizedEvent[] = [];
  for (const field of frame.fields.filter((f) => f.type === FieldType.number)) {
    const labels: Record<string, string> = {};
    Object.entries(field.labels ?? {}).forEach(([key, value]) => {
      const text = toText(value);
      if (text !== undefined) {
        labels[key] = text;
      }
    });
    const points: Point[] = times.map((t, i) => [t, field.values[i] ?? null]);
    const title = seriesTitle(options.titleTemplate, labels, getFieldDisplayName(field, frame));
    const key = JSON.stringify(Object.entries(labels).sort(([a], [b]) => a.localeCompare(b)));
    for (const interval of intervalsOf(
      points,
      options,
      range,
      field.config.interval ?? timeField.config.interval ?? undefined
    )) {
      events.push({
        id: hashId([refId, field.name, key, interval.start]),
        lane,
        type: labels.alertname ? 'alert' : lane,
        time: interval.start,
        timeEnd: interval.end,
        open: interval.open,
        title,
        severity: labels.severity,
        labels,
        sourceRef: { refId, frameIndex, rowIndex: interval.startIndex, field: field.name },
      });
    }
  }
  return events;
}
