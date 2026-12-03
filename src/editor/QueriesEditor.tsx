import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2, StandardEditorProps } from '@grafana/data';
import { Combobox, InlineField, InlineSwitch, Input, RadioButtonGroup, useStyles2 } from '@grafana/ui';
import { DEFAULT_SERIES_OPTIONS, QueryMode, QueryOptions, SeriesDetection, SeriesOptions } from '../types';

const MODES: Array<{ value: QueryMode; label: string; description: string }> = [
  { value: 'events', label: 'Events', description: 'A table, one row per event' },
  { value: 'series', label: 'Series', description: 'Numeric series turned into intervals, such as Prometheus alerts' },
  { value: 'logs', label: 'Logs', description: 'Log lines, such as from Loki: one event per line' },
  { value: 'ignore', label: 'Ignore', description: 'Not shown' },
];

const DETECTIONS: Array<{ value: SeriesDetection; label: string; description: string }> = [
  {
    value: 'auto',
    label: 'Automatic',
    description: '0/1 values are binary, ones alone a presence, others a threshold',
  },
  { value: 'presence', label: 'Presence', description: 'Active while the series has points, such as ALERTS' },
  { value: 'binary', label: 'Binary', description: 'Active while the value is 1' },
  { value: 'threshold', label: 'Threshold', description: 'Active while the value is above or below the threshold' },
];

const LABEL_WIDTH = 16;

/** A number typed in, applied on blur; empty for the default. */
const NumberField = ({
  label,
  ariaLabel,
  value,
  onChange,
  tooltip,
}: {
  label: string;
  ariaLabel: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  tooltip: string;
}) => (
  <InlineField label={label} labelWidth={LABEL_WIDTH} tooltip={tooltip}>
    <Input
      type="number"
      width={12}
      aria-label={ariaLabel}
      defaultValue={value ?? ''}
      onBlur={(e) => {
        const number = parseFloat(e.currentTarget.value);
        onChange(Number.isFinite(number) ? number : undefined);
      }}
    />
  </InlineField>
);

/** Options of the conversion of the series of a query into intervals. */
const SeriesFields = ({
  refId,
  options,
  onChange,
}: {
  refId: string;
  options: Partial<SeriesOptions>;
  onChange: (change: Partial<SeriesOptions>) => void;
}) => {
  const detection = options.detection ?? DEFAULT_SERIES_OPTIONS.detection;
  return (
    <>
      <InlineField label="Detection" labelWidth={LABEL_WIDTH}>
        <Combobox<SeriesDetection>
          aria-label={`Detection of query ${refId}`}
          width={20}
          options={DETECTIONS}
          value={detection}
          onChange={(option) => onChange({ detection: option.value })}
        />
      </InlineField>
      {detection !== 'presence' && (
        <>
          <NumberField
            label="Threshold"
            ariaLabel={`Threshold of query ${refId}`}
            value={options.threshold}
            onChange={(threshold) => onChange({ threshold })}
            tooltip={`Value of the active state, ${DEFAULT_SERIES_OPTIONS.threshold} by default.`}
          />
          <InlineField label="Active" labelWidth={LABEL_WIDTH}>
            <RadioButtonGroup<'above' | 'below'>
              size="sm"
              options={[
                { value: 'above', label: 'Above' },
                { value: 'below', label: 'Below' },
              ]}
              value={options.thresholdDirection ?? DEFAULT_SERIES_OPTIONS.thresholdDirection}
              onChange={(thresholdDirection) => onChange({ thresholdDirection })}
            />
          </InlineField>
        </>
      )}
      <NumberField
        label="Gap tolerance"
        ariaLabel={`Gap tolerance of query ${refId}`}
        value={options.gapTolerance}
        onChange={(gapTolerance) => onChange({ gapTolerance })}
        tooltip={`Steps without point before an interval closes, ${DEFAULT_SERIES_OPTIONS.gapTolerance} by default: a missed scrape does not cut it.`}
      />
      <NumberField
        label="Min duration (ms)"
        ariaLabel={`Min duration of query ${refId}`}
        value={options.minDuration}
        onChange={(minDuration) => onChange({ minDuration })}
        tooltip="Shorter intervals are drawn as instant events."
      />
      <InlineField
        label="Extend by step"
        labelWidth={LABEL_WIDTH}
        tooltip="An interval ends one step after its last point."
      >
        <InlineSwitch
          aria-label={`Extend by step of query ${refId}`}
          value={options.extendByStep ?? DEFAULT_SERIES_OPTIONS.extendByStep}
          onChange={(e) => onChange({ extendByStep: e.currentTarget.checked })}
        />
      </InlineField>
      <InlineField
        label="Title"
        labelWidth={LABEL_WIDTH}
        grow
        tooltip="Labels of the series as ${label}; empty for the alert name, or the metric name."
      >
        <Input
          aria-label={`Title template of query ${refId}`}
          placeholder="${alertname} · ${instance}"
          defaultValue={options.titleTemplate ?? ''}
          onBlur={(e) => onChange({ titleTemplate: e.currentTarget.value.trim() || undefined })}
        />
      </InlineField>
    </>
  );
};

/** Mode and lane of each query of the panel, and of the queries saved in the options that returned nothing. */
export const QueriesEditor = ({ value, onChange, context }: StandardEditorProps<Record<string, QueryOptions>>) => {
  const styles = useStyles2(getStyles);
  const queries = value ?? {};
  const refIds = [...new Set([...(context.data ?? []).map((f) => f.refId ?? ''), ...Object.keys(queries)])].filter(
    Boolean
  );
  const update = (refId: string, change: QueryOptions) =>
    onChange({ ...queries, [refId]: { ...queries[refId], ...change } });
  if (refIds.length === 0) {
    return <div className={styles.none}>No query returned data.</div>;
  }
  return (
    <div className={styles.list}>
      {refIds.map((refId) => (
        <div key={refId} className={styles.query}>
          <div className={styles.header}>
            <strong data-testid="query-refid">{refId}</strong>
            <Input
              aria-label={`Lane of query ${refId}`}
              placeholder={`Lane (default: lane column, else ${refId})`}
              defaultValue={queries[refId]?.lane ?? ''}
              onBlur={(e) => update(refId, { lane: e.currentTarget.value.trim() || undefined })}
            />
          </div>
          <RadioButtonGroup<QueryMode>
            size="sm"
            options={MODES}
            value={queries[refId]?.mode ?? 'events'}
            onChange={(mode) => update(refId, { mode })}
          />
          {queries[refId]?.mode === 'series' && (
            <SeriesFields
              refId={refId}
              options={queries[refId]?.series ?? {}}
              onChange={(change) => update(refId, { series: { ...queries[refId]?.series, ...change } })}
            />
          )}
        </div>
      ))}
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  list: css({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1.5),
  }),
  query: css({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
  }),
  header: css({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
  }),
  none: css({
    color: theme.colors.text.secondary,
  }),
});
