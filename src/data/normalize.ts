import { DataFrame, Field, FieldType } from '@grafana/data';
import { annotationEvents } from './annotations';
import { dedupe } from './dedupe';
import { fieldName, findField, firstLine, hashId, splitTags, toEpochMs, toText } from './fields';
import { seriesToIntervals } from './seriesToIntervals';
import {
  EVENT_ROLES,
  EventRole,
  EventTimelineOptions,
  FieldMapping,
  NormalizedEvent,
  NormalizeWarning,
  OpenEnds,
  QueryOptions,
  TimeBounds,
} from '../types';

export interface Normalized {
  events: NormalizedEvent[];
  warnings: NormalizeWarning[];
}

/** Column names of each role, in the conventions of the Grafana annotations, found when the role is not mapped. */
const ROLE_NAMES: Record<EventRole, string[]> = {
  time: ['time', 'timestamp'],
  timeEnd: ['timeEnd', 'time_end', 'end', 'endTime'],
  title: ['title'],
  text: ['text', 'message', 'description', 'line'],
  lane: ['lane', 'source', 'category'],
  type: ['type', 'kind', 'event_type'],
  severity: ['severity', 'level', 'status', 'state', 'priority'],
  id: ['id', 'uid', 'fingerprint', 'alertId'],
  tags: ['tags'],
};

type RoleFields = Partial<Record<EventRole, Field>>;

/**
 * Field of each role: the mapped field, else a field of a known name, else the first time fields for the start and the
 * end and the first string field for the title. A field has one role at most.
 */
function roleFields(frame: DataFrame, mapping: FieldMapping): RoleFields {
  const roles: RoleFields = {};
  const taken = new Set<Field>();
  const assign = (role: EventRole, field: Field | undefined) => {
    if (field && !roles[role] && !taken.has(field)) {
      roles[role] = field;
      taken.add(field);
    }
  };
  EVENT_ROLES.forEach((role) => assign(role, findField(frame, mapping[role])));
  EVENT_ROLES.forEach((role) => ROLE_NAMES[role].forEach((name) => assign(role, findField(frame, name))));
  const free = (type: FieldType) => frame.fields.find((f) => f.type === type && !taken.has(f));
  assign('time', free(FieldType.time));
  if (roles.time) {
    assign('timeEnd', free(FieldType.time));
  }
  assign('title', free(FieldType.string));
  return roles;
}

/** Counts of the rows that a query corrected or left out, made into warnings at the end. */
interface QueryIssues {
  noTime: boolean;
  missingTime: number;
  reversed: number;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

function issueWarnings(refId: string, issues: QueryIssues): NormalizeWarning[] {
  const warnings: NormalizeWarning[] = [];
  if (issues.noTime) {
    warnings.push({ refId, message: 'No time column: map one in the Time option of Data.' });
  }
  const { missingTime: missing, reversed } = issues;
  if (missing) {
    const verb = plural(missing, 'row has no start time and is', 'rows have no start time and are');
    warnings.push({ refId, message: `${missing} ${verb} not shown.` });
  }
  if (reversed) {
    const what = plural(
      reversed,
      'event ends before it starts: its start and end were',
      'events end before they start: their start and end were'
    );
    warnings.push({ refId, message: `${reversed} ${what} swapped.` });
  }
  return warnings;
}

/** Labels of the fields of a frame, such as the labels of a Prometheus series. */
const fieldLabels = (frame: DataFrame) => Object.assign({}, ...frame.fields.map((f) => f.labels ?? {}));

/** Events of a table, one row per event. */
function tableEvents(
  frame: DataFrame,
  frameIndex: number,
  query: QueryOptions,
  mapping: FieldMapping,
  issues: QueryIssues
): NormalizedEvent[] {
  const refId = frame.refId ?? '';
  const roles = roleFields(frame, mapping);
  if (!roles.time) {
    issues.noTime = true;
    return [];
  }
  const roleSet = new Set(Object.values(roles));
  const others = frame.fields.filter((f) => !roleSet.has(f));
  const shared = fieldLabels(frame);
  const value = (role: EventRole, row: number) => roles[role]?.values[row];
  const events: NormalizedEvent[] = [];
  for (let row = 0; row < frame.length; row++) {
    let time = toEpochMs(value('time', row));
    if (time === undefined) {
      issues.missingTime++;
      continue;
    }
    let timeEnd = toEpochMs(value('timeEnd', row));
    if (timeEnd !== undefined && timeEnd < time) {
      [time, timeEnd] = [timeEnd, time];
      issues.reversed++;
    }
    const lane = toText(value('lane', row)) ?? (query.lane?.trim() || refId || 'Events');
    const title = toText(value('title', row)) ?? (frame.name || refId);
    const id = toText(value('id', row));
    const labels: Record<string, string> = { ...shared };
    others.forEach((f) => {
      const text = toText(f.values[row]);
      if (text !== undefined) {
        labels[fieldName(f)] = text;
      }
    });
    events.push({
      id: id !== undefined ? `${refId}/${id}` : hashId([lane, time, title]),
      lane,
      type: toText(value('type', row)) ?? lane,
      time,
      timeEnd: timeEnd === time ? undefined : timeEnd,
      title,
      text: toText(value('text', row)),
      severity: toText(value('severity', row)),
      severityField: roles.severity ? roles.severity.name : undefined,
      tags: splitTags(value('tags', row)),
      labels,
      sourceRef: { refId, frameIndex, rowIndex: row },
    });
  }
  return events;
}

/** Fields of a Loki frame that are not labels of the line. */
const LOG_FIELDS = new Set(['labels', 'time', 'line', 'tsns', 'id', 'labeltypes']);

const stringLabels = (value: unknown): Record<string, string> => {
  const labels: Record<string, string> = {};
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    Object.entries(value).forEach(([key, v]) => {
      const text = toText(v);
      if (text !== undefined) {
        labels[key] = text;
      }
    });
  }
  return labels;
};

/** Events of a Loki frame: one instant event per line. */
function logEvents(frame: DataFrame, frameIndex: number, query: QueryOptions, issues: QueryIssues): NormalizedEvent[] {
  const refId = frame.refId ?? '';
  const timeField = findField(frame, 'Time') ?? frame.fields.find((f) => f.type === FieldType.time);
  if (!timeField) {
    issues.noTime = true;
    return [];
  }
  const lineField =
    findField(frame, 'Line') ??
    frame.fields.find((f) => f.type === FieldType.string && !LOG_FIELDS.has(f.name.toLowerCase()));
  const labelsField = findField(frame, 'labels');
  const idField = findField(frame, 'id');
  const others = frame.fields.filter(
    (f) => f !== timeField && f !== lineField && !LOG_FIELDS.has(f.name.toLowerCase())
  );
  const lane = query.lane?.trim() || refId || 'Logs';
  const events: NormalizedEvent[] = [];
  for (let row = 0; row < frame.length; row++) {
    const time = toEpochMs(timeField.values[row]);
    if (time === undefined) {
      issues.missingTime++;
      continue;
    }
    const line = toText(lineField?.values[row]) ?? '';
    const labels = { ...stringLabels(lineField?.labels), ...stringLabels(labelsField?.values[row]) };
    others.forEach((f) => {
      const text = toText(f.values[row]);
      if (text !== undefined) {
        labels[fieldName(f)] = text;
      }
    });
    const id = toText(idField?.values[row]);
    events.push({
      id: id !== undefined ? `${refId}/${id}` : hashId([lane, time, line]),
      lane,
      type: 'log',
      time,
      title: firstLine(line) || frame.name || refId,
      text: line || undefined,
      severity: labels.detected_level ?? labels.level,
      labels,
      sourceRef: { refId, frameIndex, rowIndex: row },
    });
  }
  return events;
}

/**
 * Events of the frames of the queries, in the order of the frames and their rows, before any merge or cut. Frames of a
 * query in series mode are converted into intervals, which needs the time range to tell the intervals cut by it; the
 * extent of the data stands for it when none is given.
 */
export function framesToEvents(frames: DataFrame[], options: EventTimelineOptions, range?: TimeBounds): Normalized {
  const events: NormalizedEvent[] = [];
  const issues = new Map<string, QueryIssues>();
  frames.forEach((frame, frameIndex) => {
    const refId = frame.refId ?? '';
    const query = options.queries[refId] ?? {};
    const mode = query.mode ?? 'events';
    if (mode === 'ignore') {
      return;
    }
    if (mode === 'series') {
      events.push(...seriesToIntervals(frame, frameIndex, query, range ?? { from: -Infinity, to: Infinity }));
      return;
    }
    if (!issues.has(refId)) {
      issues.set(refId, { noTime: false, missingTime: 0, reversed: 0 });
    }
    const queryIssues = issues.get(refId)!;
    events.push(
      ...(mode === 'logs'
        ? logEvents(frame, frameIndex, query, queryIssues)
        : tableEvents(frame, frameIndex, query, options.fieldMapping, queryIssues))
    );
  });
  const warnings = [...issues].flatMap(([refId, queryIssues]) => issueWarnings(refId, queryIssues));
  return { events, warnings };
}

const openEnds = (start: boolean, end: boolean): OpenEnds | undefined =>
  start && end ? 'both' : start ? 'start' : end ? 'end' : undefined;

/**
 * Events of the time range: instant events within it, bounds included, and intervals that overlap it, cut at its
 * bounds with their cut ends marked open.
 */
export function clipToRange(events: NormalizedEvent[], range: TimeBounds): NormalizedEvent[] {
  const clipped: NormalizedEvent[] = [];
  for (const event of events) {
    const { time, timeEnd } = event;
    if (timeEnd === undefined) {
      if (time >= range.from && time <= range.to) {
        clipped.push(event);
      }
      continue;
    }
    if (timeEnd < range.from || time > range.to) {
      continue;
    }
    if (time >= range.from && timeEnd <= range.to) {
      clipped.push(event);
      continue;
    }
    const open = openEnds(
      time < range.from || event.open === 'start' || event.open === 'both',
      timeEnd > range.to || event.open === 'end' || event.open === 'both'
    );
    clipped.push({ ...event, time: Math.max(time, range.from), timeEnd: Math.min(timeEnd, range.to), open });
  }
  return clipped;
}

/**
 * Events of the queries and of the dashboard annotations, as the panel draws them: merged by id, cut at the time
 * range, sorted by start, and no more than the maximum number of events, the latest ones.
 */
export function normalize(
  data: { series: DataFrame[]; annotations?: DataFrame[] },
  options: EventTimelineOptions,
  range: TimeBounds
): Normalized {
  const fromFrames = framesToEvents(data.series, options, range);
  const annotations = options.annotations.enabled ? annotationEvents(data.annotations ?? [], options.annotations) : [];
  let events = clipToRange(dedupe([...fromFrames.events, ...annotations]), range).sort((a, b) => a.time - b.time);
  const warnings = [...fromFrames.warnings];
  if (events.length > options.maxEvents) {
    warnings.push({
      message: `${events.length} events: only the latest ${options.maxEvents} are shown (Max events option).`,
    });
    events = events.slice(events.length - options.maxEvents);
  }
  return { events, warnings };
}
