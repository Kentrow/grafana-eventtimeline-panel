import { PanelModel } from '@grafana/data';
import {
  AnnotationOptions,
  EVENT_ROLES,
  EventTimelineOptions,
  FieldMapping,
  IconOption,
  LaneOption,
  MarkerOption,
  QueryMode,
  QueryOptions,
  SeriesOptions,
} from './types';

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
const flag = (value: unknown) => (typeof value === 'boolean' ? value : undefined);
/** A number, or a number written as text, at least `min`. */
const number = (value: unknown, min = -Infinity) => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n >= min ? n : undefined;
};
const oneOf = <T extends string>(value: unknown, values: readonly T[]) =>
  values.includes(value as T) ? (value as T) : undefined;

/** The defined entries only: an option left undefined takes its default. */
function defined<T extends object>(entries: { [K in keyof T]?: T[K] | undefined }): Partial<T> {
  return Object.fromEntries(Object.entries(entries).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** The items of a list read by `read`, those it cannot read left out; nothing for a value that is not a list. */
function list<T>(value: unknown, read: (item: unknown) => T | undefined): T[] | undefined {
  return Array.isArray(value) ? value.map(read).filter((item): item is T => item !== undefined) : undefined;
}

function lane(item: unknown): LaneOption | undefined {
  if (typeof item === 'string') {
    return item.trim() ? { name: item.trim() } : undefined;
  }
  const name = isObject(item) ? text(item.name)?.trim() : undefined;
  return name && isObject(item)
    ? {
        name,
        ...defined<LaneOption>({ label: text(item.label), color: text(item.color), collapsed: flag(item.collapsed) }),
      }
    : undefined;
}

function marker(item: unknown): MarkerOption | undefined {
  if (!isObject(item)) {
    return undefined;
  }
  const value = typeof item.value === 'number' ? String(item.value) : text(item.value);
  return value
    ? { label: text(item.label) ?? '', value, ...defined<MarkerOption>({ color: text(item.color) }) }
    : undefined;
}

function icon(item: unknown): IconOption | undefined {
  return isObject(item) && text(item.type) && text(item.icon)
    ? { type: item.type as string, icon: item.icon as string }
    : undefined;
}

function series(value: unknown): Partial<SeriesOptions> | undefined {
  if (!isObject(value)) {
    return undefined;
  }
  const options = defined<SeriesOptions>({
    detection: oneOf(value.detection, ['auto', 'presence', 'binary', 'threshold'] as const),
    threshold: number(value.threshold),
    thresholdDirection: oneOf(value.thresholdDirection, ['above', 'below'] as const),
    gapTolerance: number(value.gapTolerance, 0),
    extendByStep: flag(value.extendByStep),
    minDuration: number(value.minDuration, 0),
    titleTemplate: text(value.titleTemplate),
  });
  return Object.keys(options).length ? options : undefined;
}

function queries(value: unknown): Record<string, QueryOptions> | undefined {
  if (!isObject(value)) {
    return undefined;
  }
  const result: Record<string, QueryOptions> = {};
  for (const [refId, query] of Object.entries(value)) {
    if (isObject(query)) {
      result[refId] = defined<QueryOptions>({
        mode: oneOf<QueryMode>(query.mode, ['events', 'series', 'logs', 'ignore']),
        lane: text(query.lane),
        series: series(query.series),
      });
    }
  }
  return result;
}

function fieldMapping(value: unknown): FieldMapping | undefined {
  if (!isObject(value)) {
    return undefined;
  }
  return Object.fromEntries(
    EVENT_ROLES.flatMap((role) => (text(value[role]) !== undefined ? [[role, value[role]]] : []))
  );
}

function annotations(value: unknown): Partial<AnnotationOptions> | undefined {
  if (!isObject(value)) {
    return undefined;
  }
  // The first drafts named a tag for the lane by tag: any tag name means the option is on.
  const byTag = typeof value.laneByTag === 'string' ? value.laneByTag.trim() !== '' : flag(value.laneByTag);
  return defined<AnnotationOptions>({ enabled: flag(value.enabled), laneByTag: byTag });
}

/**
 * Options in the current shape: those the panel knows, of the right type. Unknown options and values of a wrong type
 * are left out, so that their defaults apply and the panel never breaks on options saved by another version or edited
 * by hand in the panel JSON.
 */
export function sanitizeOptions(options: Partial<EventTimelineOptions>): Partial<EventTimelineOptions> {
  const o: Loose = isObject(options) ? options : {};
  return defined<EventTimelineOptions>({
    fieldMapping: fieldMapping(o.fieldMapping) as EventTimelineOptions['fieldMapping'] | undefined,
    queries: queries(o.queries),
    lanes: list(o.lanes, lane),
    showEmptyLanes: flag(o.showEmptyLanes),
    maxRowsPerLane: number(o.maxRowsPerLane, 1),
    rowHeight: number(o.rowHeight, 1),
    density: oneOf(o.density, ['compact', 'detailed'] as const),
    clusterPx: number(o.clusterPx, 0),
    showLegend: flag(o.showLegend),
    iconMap: list(o.iconMap, icon),
    markers: list(o.markers, marker),
    showDeltas: flag(o.showDeltas),
    annotations: annotations(o.annotations) as AnnotationOptions | undefined,
    maxEvents: number(o.maxEvents, 1),
  });
}

/**
 * Brings options saved by an older version of the plugin to the current shape. Grafana calls it when the plugin
 * version of a panel differs from the installed one; the dashboard keeps the old options until it is saved.
 */
export function migrateOptions(panel: PanelModel<Partial<EventTimelineOptions>>): Partial<EventTimelineOptions> {
  return sanitizeOptions(panel.options);
}
