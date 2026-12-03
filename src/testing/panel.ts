import {
  DataFrame,
  dateTime,
  EventBusSrv,
  getDefaultTimeRange,
  InterpolateFunction,
  LoadingState,
  PanelProps,
  TimeRange,
} from '@grafana/data';
import { DEFAULT_OPTIONS, EventTimelineOptions } from '../types';

/**
 * replaceVariables of a dashboard with these variables: $name, ${name} and ${name:csv} give the values joined by
 * commas, or what a format function makes of them (a string for a single value, as Grafana gives).
 */
export const dashboardVariables =
  (variables: Record<string, string[]>): InterpolateFunction =>
  (text, _scopedVars, format) =>
    text.replace(/\$\{(\w+)(?::csv)?\}|\$(\w+)/g, (match, braced, plain) => {
      const values = variables[braced ?? plain];
      if (!values) {
        return match;
      }
      return typeof format === 'function' ? format(values.length === 1 ? values[0] : values) : values.join(',');
    });

/** Absolute time range between two ISO times or epochs in ms. */
export const timeRangeOf = (from: string | number, to: string | number): TimeRange => {
  const [f, t] = [dateTime(from), dateTime(to)];
  return { from: f, to: t, raw: { from: f, to: t } };
};

/** Props of the panel in a 1200 x 400 px panel of a dashboard with the given variables, and other props. */
export const panelProps = (
  series: DataFrame[],
  options: Partial<EventTimelineOptions> = {},
  variables: Record<string, string[]> = {},
  props: Partial<PanelProps<EventTimelineOptions>> = {}
): PanelProps<EventTimelineOptions> => {
  const timeRange = props.timeRange ?? getDefaultTimeRange();
  return {
    id: 1,
    title: 'Event timeline',
    data: { state: LoadingState.Done, series, timeRange },
    timeRange,
    timeZone: 'utc',
    options: { ...DEFAULT_OPTIONS, ...options },
    fieldConfig: { defaults: {}, overrides: [] },
    transparent: false,
    width: 1200,
    height: 400,
    renderCounter: 0,
    eventBus: new EventBusSrv(),
    onOptionsChange: jest.fn(),
    onFieldConfigChange: jest.fn(),
    onChangeTimeRange: jest.fn(),
    replaceVariables: dashboardVariables(variables),
    ...props,
  };
};
