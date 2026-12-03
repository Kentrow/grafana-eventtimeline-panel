/** How the frames of a query become events. */
export type QueryMode = 'events' | 'series' | 'logs' | 'ignore';

/** Columns of an event table: each one can be mapped to a field, or found by its name or type. */
export type EventRole = 'time' | 'timeEnd' | 'title' | 'text' | 'lane' | 'type' | 'severity' | 'id' | 'tags';

export const EVENT_ROLES: EventRole[] = ['time', 'timeEnd', 'title', 'text', 'lane', 'type', 'severity', 'id', 'tags'];

/** Field name of each role; an empty or missing one is found automatically. */
export type FieldMapping = Partial<Record<EventRole, string>>;

/** Options of one query, by refId. */
export interface QueryOptions {
  mode?: QueryMode;
  /** Lane of all the events of the query, unless a lane field gives one. */
  lane?: string;
}

export interface AnnotationOptions {
  /** Annotations of the dashboard in a lane of their own. */
  enabled: boolean;
  /** The first tag of an annotation is its lane. */
  laneByTag: boolean;
}

/** Options of the panel. Lanes, markers and appearance options come with the next milestones. */
export interface EventTimelineOptions {
  fieldMapping: FieldMapping;
  queries: Record<string, QueryOptions>;
  annotations: AnnotationOptions;
  /** Beyond this number of events, the latest ones are kept and a warning says so. */
  maxEvents: number;
}

export const DEFAULT_OPTIONS: EventTimelineOptions = {
  fieldMapping: {},
  queries: {},
  annotations: { enabled: true, laneByTag: false },
  maxEvents: 5000,
};

/** Row of a query frame that an event comes from, for the Grafana data links. */
export interface SourceRef {
  refId: string;
  frameIndex: number;
  rowIndex: number;
}

/**
 * Which ends of an interval the time range cuts: `start` when it began before the range, `end` when it goes on after
 * it. Truthy when the interval is open, as the `open` flag of the specification.
 */
export type OpenEnds = 'start' | 'end' | 'both';

export interface TimelineEvent {
  /** Stable: used to merge duplicates and by the links. */
  id: string;
  lane: string;
  /** Family of the event, gives its icon. */
  type: string;
  /** Start, epoch ms. */
  time: number;
  /** End, epoch ms; none for an instant event. */
  timeEnd?: number;
  open?: OpenEnds;
  title: string;
  /** Detail shown on hover. */
  text?: string;
  /** Resolved by the panel from the colour field. */
  color: string;
  /** Raw value of the colour field, for the tooltip and the legend. */
  severity?: string;
  tags?: string[];
  /** Every other field, for the data links and the tooltip. */
  labels: Record<string, string>;
  sourceRef: SourceRef;
}

/**
 * Event as the data gives it, before the panel resolves its colour: only a colour given by the data itself, such as
 * the colour of an annotation, is known.
 */
export type NormalizedEvent = Omit<TimelineEvent, 'color'> & { color?: string };

/** Something the panel corrected or left out, shown to the user. */
export interface NormalizeWarning {
  refId?: string;
  message: string;
}

/** Time range of the panel, epoch ms. */
export interface TimeBounds {
  from: number;
  to: number;
}
