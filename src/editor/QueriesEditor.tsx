import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2, StandardEditorProps } from '@grafana/data';
import { Input, RadioButtonGroup, useStyles2 } from '@grafana/ui';
import { QueryMode, QueryOptions } from '../types';

/** Modes offered in the editor. The series mode comes with the conversion of series into intervals. */
const MODES: Array<{ value: QueryMode; label: string; description: string }> = [
  { value: 'events', label: 'Events', description: 'A table, one row per event' },
  { value: 'logs', label: 'Logs', description: 'Log lines, such as from Loki: one event per line' },
  { value: 'ignore', label: 'Ignore', description: 'Not shown' },
];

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
