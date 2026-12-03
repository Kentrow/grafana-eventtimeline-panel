/** How the frames of a query become events. */
export type QueryMode = 'events' | 'series' | 'logs' | 'ignore';

/** Columns of an event table: each one can be mapped to a field, or found by its name or type. */
export type EventRole = 'time' | 'timeEnd' | 'title' | 'text' | 'lane' | 'type' | 'severity' | 'id' | 'tags';

export const EVENT_ROLES: EventRole[] = ['time', 'timeEnd', 'title', 'text', 'lane', 'type', 'severity', 'id', 'tags'];

/** Field name of each role; an empty or missing one is found automatically. */
export type FieldMapping = Partial<Record<EventRole, string>>;

/** How a numeric series tells when its state is active. */
export type SeriesDetection = 'auto' | 'presence' | 'binary' | 'threshold';

/** Conversion of a numeric series into intervals (series mode). */
export interface SeriesOptions {
  detection: SeriesDetection;
  /** Activation threshold of the binary and threshold detections. */
  threshold: number;
  thresholdDirection: 'above' | 'below';
  /** Multiple of the step beyond which a gap between two active points closes the interval. */
  gapTolerance: number;
  /** The interval ends one step after its last active point. */
  extendByStep: boolean;
  /** Shorter intervals, in ms, are drawn as instant events. */
  minDuration: number;
  /** Title of the events, with the labels of the series as ${label}; empty for the alert name or series name. */
  titleTemplate: string;
}

export const DEFAULT_SERIES_OPTIONS: SeriesOptions = {
  detection: 'auto',
  threshold: 0.5,
  thresholdDirection: 'above',
  gapTolerance: 2.5,
  extendByStep: true,
  minDuration: 0,
  titleTemplate: '',
};

/** Options of one query, by refId. */
export interface QueryOptions {
  mode?: QueryMode;
  /** Lane of all the events of the query, unless a lane field gives one. */
  lane?: string;
  /** Options of the series mode. */
  series?: Partial<SeriesOptions>;
}

export interface AnnotationOptions {
  /** Annotations of the dashboard in a lane of their own. */
  enabled: boolean;
  /** The first tag of an annotation is its lane. */
  laneByTag: boolean;
}

/** A lane listed in the options: its place in the order, its label and the colour of its border. */
export interface LaneOption {
  name: string;
  /** May hold dashboard variables. */
  label?: string;
  color?: string;
  collapsed?: boolean;
}

/** A named vertical line, at a fixed time or a dashboard variable. */
export interface MarkerOption {
  label: string;
  /** ISO timestamp, epoch ms, or a dashboard variable such as `${incident_start}`. */
  value: string;
  color?: string;
}

/** Icon of the events of a type, from the Grafana icon set. */
export interface IconOption {
  type: string;
  icon: string;
}

export type Density = 'compact' | 'detailed';

/** Options of the panel. */
export interface EventTimelineOptions {
  fieldMapping: FieldMapping;
  queries: Record<string, QueryOptions>;
  lanes: LaneOption[];
  showEmptyLanes: boolean;
  /** Rows of a lane for overlapping events; the next overlapping ones are drawn over the last row. */
  maxRowsPerLane: number;
  rowHeight: number;
  /** Detailed: titles right of the dots, and deltas. Compact below 500 px of width anyway. */
  density: Density;
  /** Dots closer than this, in px, are grouped. */
  clusterPx: number;
  showLegend: boolean;
  iconMap: IconOption[];
  markers: MarkerOption[];
  /** Difference of each event to the first marker, on hover and in the detailed mode. */
  showDeltas: boolean;
  annotations: AnnotationOptions;
  /** Beyond this number of events, the latest ones are kept and a warning says so. */
  maxEvents: number;
}

export const DEFAULT_OPTIONS: EventTimelineOptions = {
  fieldMapping: {},
  queries: {},
  lanes: [],
  showEmptyLanes: false,
  maxRowsPerLane: 4,
  rowHeight: 24,
  density: 'compact',
  clusterPx: 12,
  showLegend: true,
  iconMap: [
    { type: 'alert', icon: 'bell' },
    { type: 'deploy', icon: 'rocket' },
    { type: 'config', icon: 'cog' },
    { type: 'ticket', icon: 'clipboard-alt' },
    { type: 'log', icon: 'file-alt' },
    { type: 'user', icon: 'user' },
  ],
  markers: [],
  showDeltas: true,
  annotations: { enabled: true, laneByTag: false },
  maxEvents: 5000,
};

/** Row of a query frame that an event comes from, for the Grafana data links. */
export interface SourceRef {
  refId: string;
  frameIndex: number;
  rowIndex: number;
  /** The row is one of an annotation frame (`data.annotations`), not of a query frame. */
  annotation?: boolean;
  /** Field that the event stands for, such as the field of a series: its links come first. */
  field?: string;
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
export type NormalizedEvent = Omit<TimelineEvent, 'color'> & {
  color?: string;
  /** Name of the field of the source frame whose value is the severity, to colour it with its own field config. */
  severityField?: string;
};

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
